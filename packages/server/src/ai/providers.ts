type GenerateTextResult = {
  text: string
}

type GenerateTextFn = (input: {
  model: unknown
  prompt: string
  maxTokens?: number
  temperature?: number
}) => Promise<GenerateTextResult>

type OpenRouterFactory = (options: {
  apiKey: string
  headers?: Record<string, string>
}) => (modelId: string) => unknown

type ChatGptOauthFactory = (options?: {
  autoRefresh?: boolean
  credentials?: {
    accessToken: string
    accountId: string
    refreshToken?: string
  }
}) => (modelId: string) => unknown

type OpenAIFactory = (options: {
  apiKey: string
}) => (modelId: string) => unknown

export type AiProviderKind = 'openrouter' | 'chatgpt-oauth' | 'chatgpt-api-key'

export type AiGenerateInput = {
  provider: AiProviderKind
  model: string
  prompt: string
  maxTokens?: number
  temperature?: number
}

export type AiGenerateResult = {
  provider: AiProviderKind
  model: string
  text: string
}

export type ProviderHealth = {
  provider: AiProviderKind
  available: boolean
  reason?: string
}

type RuntimeDependencies = {
  generateText: GenerateTextFn
  createOpenRouter?: OpenRouterFactory
  createChatGPTOAuth?: ChatGptOauthFactory
  createOpenAI?: OpenAIFactory
}

export class AiProviderAdapter {
  constructor(
    private readonly depsLoader: () => Promise<RuntimeDependencies> = defaultDepsLoader,
    private readonly getEnv: () => Record<string, string | undefined> = () =>
      Bun.env
  ) {}

  async generate(input: AiGenerateInput): Promise<AiGenerateResult> {
    const deps = await this.depsLoader()
    const env = this.getEnv()

    const sharedArgs = {
      prompt: input.prompt,
      maxTokens: input.maxTokens,
      temperature: input.temperature,
    }

    if (input.provider === 'openrouter') {
      const apiKey = env.OPENROUTER_API_KEY

      if (!apiKey) {
        throw new Error('openrouter.api-key.missing')
      }

      if (!deps.createOpenRouter) {
        throw new Error('openrouter.provider.missing')
      }

      const openrouter = deps.createOpenRouter({ apiKey })
      const result = await deps.generateText({
        model: openrouter(input.model),
        ...sharedArgs,
      })

      return {
        provider: input.provider,
        model: input.model,
        text: result.text,
      }
    }

    if (input.provider === 'chatgpt-oauth') {
      const accessToken = env.CHATGPT_OAUTH_ACCESS_TOKEN
      const accountId = env.CHATGPT_OAUTH_ACCOUNT_ID

      if (!deps.createChatGPTOAuth) {
        throw new Error('chatgpt.oauth.provider.missing')
      }

      const provider = deps.createChatGPTOAuth(
        accessToken && accountId
          ? {
              autoRefresh: true,
              credentials: {
                accessToken,
                accountId,
                refreshToken: env.CHATGPT_OAUTH_REFRESH_TOKEN,
              },
            }
          : {
              autoRefresh: true,
            }
      )

      const result = await deps.generateText({
        model: provider(input.model),
        ...sharedArgs,
      })

      return {
        provider: input.provider,
        model: input.model,
        text: result.text,
      }
    }

    const apiKey = env.OPENAI_API_KEY

    if (!apiKey) {
      throw new Error('chatgpt.api-key.missing')
    }

    if (!deps.createOpenAI) {
      throw new Error('chatgpt.api-key.provider.missing')
    }

    const openai = deps.createOpenAI({ apiKey })
    const result = await deps.generateText({
      model: openai(input.model),
      ...sharedArgs,
    })

    return {
      provider: input.provider,
      model: input.model,
      text: result.text,
    }
  }

  async health(): Promise<ProviderHealth[]> {
    const checks: ProviderHealth[] = []
    const env = this.getEnv()

    try {
      const deps = await this.depsLoader()

      checks.push({
        provider: 'openrouter',
        available:
          Boolean(deps.createOpenRouter) && Boolean(env.OPENROUTER_API_KEY),
        reason: !deps.createOpenRouter
          ? 'openrouter.provider.not-installed'
          : !env.OPENROUTER_API_KEY
            ? 'openrouter.api-key.missing'
            : undefined,
      })

      checks.push({
        provider: 'chatgpt-oauth',
        available: Boolean(deps.createChatGPTOAuth),
        reason: !deps.createChatGPTOAuth
          ? 'chatgpt.oauth.provider.not-installed'
          : undefined,
      })

      checks.push({
        provider: 'chatgpt-api-key',
        available: Boolean(deps.createOpenAI) && Boolean(env.OPENAI_API_KEY),
        reason: !deps.createOpenAI
          ? 'openai.provider.not-installed'
          : !env.OPENAI_API_KEY
            ? 'openai.api-key.missing'
            : undefined,
      })

      return checks
    } catch (error) {
      const reason =
        error instanceof Error
          ? error.message
          : 'provider.health.unexpected-error'

      return [
        {
          provider: 'openrouter',
          available: false,
          reason,
        },
        {
          provider: 'chatgpt-oauth',
          available: false,
          reason,
        },
        {
          provider: 'chatgpt-api-key',
          available: false,
          reason,
        },
      ]
    }
  }
}

async function defaultDepsLoader(): Promise<RuntimeDependencies> {
  const dynamicImport = new Function(
    'moduleName',
    'return import(moduleName)'
  ) as (moduleName: string) => Promise<unknown>

  const aiModule = (await dynamicImport('ai')) as {
    generateText?: GenerateTextFn
  }

  if (!aiModule.generateText) {
    throw new Error('vercel-ai-sdk.missing')
  }

  const deps: RuntimeDependencies = {
    generateText: aiModule.generateText,
  }

  deps.createOpenRouter = await loadFactory<OpenRouterFactory>(
    dynamicImport,
    '@openrouter/ai-sdk-provider',
    'createOpenRouter'
  )

  deps.createChatGPTOAuth = await loadFactory<ChatGptOauthFactory>(
    dynamicImport,
    'ai-sdk-provider-chatgpt-oauth',
    'createChatGPTOAuth'
  )

  deps.createOpenAI = await loadFactory<OpenAIFactory>(
    dynamicImport,
    '@ai-sdk/openai',
    'createOpenAI'
  )

  return deps
}

async function loadFactory<TFactory>(
  dynamicImport: (moduleName: string) => Promise<unknown>,
  moduleName: string,
  exportName: string
): Promise<TFactory | undefined> {
  try {
    const loaded = await dynamicImport(moduleName)

    if (
      loaded &&
      typeof loaded === 'object' &&
      exportName in loaded &&
      typeof (loaded as Record<string, unknown>)[exportName] === 'function'
    ) {
      return (loaded as Record<string, unknown>)[exportName] as TFactory
    }

    return undefined
  } catch {
    return undefined
  }
}
