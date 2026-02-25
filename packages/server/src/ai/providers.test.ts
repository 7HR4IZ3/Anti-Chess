import { AiProviderAdapter } from './providers'

describe('AiProviderAdapter', () => {
  test('reports provider health with missing dependencies', async () => {
    const adapter = new AiProviderAdapter(
      async () => ({
        generateText: async () => ({ text: 'ok' }),
      }),
      () => ({})
    )

    const health = await adapter.health()

    const openrouter = health.find(
      (provider) => provider.provider === 'openrouter'
    )
    const oauth = health.find(
      (provider) => provider.provider === 'chatgpt-oauth'
    )
    const apiKey = health.find(
      (provider) => provider.provider === 'chatgpt-api-key'
    )

    expect(openrouter?.available).toBe(false)
    expect(oauth?.available).toBe(false)
    expect(apiKey?.available).toBe(false)
  })

  test('generates with openrouter when dependency and api key are present', async () => {
    const adapter = new AiProviderAdapter(
      async () => ({
        generateText: async ({ model, prompt }) => ({
          text: `${String(model)}::${prompt}`,
        }),
        createOpenRouter:
          ({ apiKey }) =>
          (modelId) =>
            `openrouter(${apiKey})/${modelId}`,
      }),
      () => ({ OPENROUTER_API_KEY: 'or-key' })
    )

    const result = await adapter.generate({
      provider: 'openrouter',
      model: 'openai/gpt-4o-mini',
      prompt: 'hello',
    })

    expect(result.provider).toBe('openrouter')
    expect(result.text).toContain('openrouter(or-key)/openai/gpt-4o-mini')
  })

  test('fails chatgpt api key mode when OPENAI_API_KEY is missing', async () => {
    const adapter = new AiProviderAdapter(
      async () => ({
        generateText: async () => ({ text: 'ok' }),
        createOpenAI:
          ({ apiKey }) =>
          (modelId) =>
            `${apiKey}:${modelId}`,
      }),
      () => ({})
    )

    await expect(
      adapter.generate({
        provider: 'chatgpt-api-key',
        model: 'gpt-4o-mini',
        prompt: 'hello',
      })
    ).rejects.toThrow('chatgpt.api-key.missing')
  })
})
