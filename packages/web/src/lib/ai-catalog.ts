export type AIProviderId =
  | 'openai'
  | 'openai_oauth'
  | 'anthropic'
  | 'google'
  | 'openrouter'

export type AuthMethod = 'api_key' | 'oauth'

export type ProviderCatalog = {
  id: AIProviderId
  name: string
  iconUrl: string
  color: string
  description: string
  authMethods: AuthMethod[]
  models: string[]
}

export const PROVIDER_CATALOG: ProviderCatalog[] = [
  {
    id: 'openai_oauth',
    name: 'OpenAI OAuth',
    iconUrl: 'https://cdn.simpleicons.org/openai/10A37F',
    color: '#10A37F',
    description: 'ChatGPT OAuth (access token + account id)',
    authMethods: ['oauth'],
    models: [
      'gpt-5.3-codex',
      'gpt-5.3-codex-spark',
      'gpt-5.2-codex',
      'gpt-5.2',
      'gpt-5.1-codex-max',
      'gpt-5.1',
      'gpt-5.1-codex',
      'gpt-5-codex',
      'gpt-5-codex-mini',
      'gpt-5',
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    iconUrl: 'https://cdn.simpleicons.org/openai/412991',
    color: '#412991',
    description: 'Reasoning, coding, and multimodal capabilities',
    authMethods: ['api_key', 'oauth'],
    models: [
      'o3',
      'o4-mini',
      'gpt-4.1',
      'gpt-4.1-mini',
      'gpt-4o',
      'gpt-4o-mini',
      'gpt-4-turbo',
    ],
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    iconUrl: 'https://cdn.simpleicons.org/anthropic/191919',
    color: '#191919',
    description: 'Long context and instruction following',
    authMethods: ['api_key'],
    models: [
      'claude-sonnet-4-20250514',
      'claude-sonnet-4',
      'claude-3-7-sonnet-20250219',
      'claude-3-5-sonnet-20241022',
      'claude-3-5-haiku-20241022',
      'claude-3-haiku-20240307',
    ],
  },
  {
    id: 'google',
    name: 'Google',
    iconUrl: 'https://cdn.simpleicons.org/google/4285F4',
    color: '#4285F4',
    description: 'Multimodal and fast generation',
    authMethods: ['api_key'],
    models: [
      'gemini-2.5-pro-preview-06-05',
      'gemini-2.0-flash',
      'gemini-2.0-flash-lite',
      'gemini-1.5-pro',
      'gemini-1.5-flash',
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    iconUrl: 'https://cdn.simpleicons.org/openrouter/94A3B8',
    color: '#94A3B8',
    description: 'Unified access to 300+ models',
    authMethods: ['api_key'],
    models: [
      'openrouter/auto',
      'openai/o3',
      'openai/o4-mini',
      'anthropic/claude-sonnet-4',
      'google/gemini-2.5-pro',
      'meta-llama/llama-4-maverick',
      'deepseek/deepseek-chat',
    ],
  },
]

export function getProvider(providerId: AIProviderId) {
  return PROVIDER_CATALOG.find((provider) => provider.id === providerId)
}
