export type AIProviderId = 'openai' | 'anthropic' | 'google' | 'openrouter'

export type ProviderCatalog = {
  id: AIProviderId
  name: string
  iconUrl: string
  color: string
  description: string
  models: string[]
}

export const PROVIDER_CATALOG: ProviderCatalog[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    iconUrl: 'https://cdn.simpleicons.org/openai/412991',
    color: '#412991',
    description: 'General-purpose reasoning and tool-friendly models',
    models: ['gpt-4.1', 'gpt-4o', 'gpt-4o-mini'],
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    iconUrl: 'https://cdn.simpleicons.org/anthropic/191919',
    color: '#191919',
    description: 'Long-context and instruction-following focused models',
    models: ['claude-3-7-sonnet', 'claude-3-5-sonnet', 'claude-3-5-haiku'],
  },
  {
    id: 'google',
    name: 'Google',
    iconUrl: 'https://cdn.simpleicons.org/google/4285F4',
    color: '#4285F4',
    description: 'Gemini family for multimodal and fast generation',
    models: ['gemini-2.5-pro', 'gemini-2.0-flash', 'gemini-1.5-pro'],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    iconUrl: 'https://cdn.simpleicons.org/openrouter/94A3B8',
    color: '#94A3B8',
    description: 'Unified routing across many upstream model providers',
    models: [
      'openrouter/auto',
      'openai/gpt-4.1-mini',
      'anthropic/claude-3.5-sonnet',
    ],
  },
]

export function getProvider(providerId: AIProviderId) {
  return PROVIDER_CATALOG.find((provider) => provider.id === providerId)
}
