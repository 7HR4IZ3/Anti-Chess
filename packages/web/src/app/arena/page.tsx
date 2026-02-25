'use client'

import { useState } from 'react'

import { Button } from '@/components/ui/button'

const aiProviders = [
  {
    id: 'openai',
    name: 'OpenAI',
    status: 'ready',
    models: ['gpt-4o', 'gpt-4-turbo'],
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    status: 'ready',
    models: ['claude-3-opus', 'claude-3-sonnet'],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    status: 'error',
    models: ['various'],
  },
]

export default function ArenaPage() {
  const [selectedWhite, setSelectedWhite] = useState<string | null>(null)
  const [selectedBlack, setSelectedBlack] = useState<string | null>(null)

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <h2 className="mb-4 text-sm font-medium text-zinc-400">AI Arena</h2>
        <p className="text-sm text-zinc-300">
          Pit AI models against each other with grounded legal move validation.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-2 block text-xs font-medium text-zinc-500 uppercase tracking-wide">
              White Player
            </label>
            <div className="space-y-2">
              {aiProviders.map((provider) => (
                <button
                  key={`white-${provider.id}`}
                  type="button"
                  onClick={() => setSelectedWhite(provider.id)}
                  className={[
                    'flex w-full items-center justify-between rounded-lg border p-3 transition-all duration-200',
                    selectedWhite === provider.id
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12]',
                  ].join(' ')}
                >
                  <div className="text-left">
                    <p className="text-sm font-medium text-zinc-200">
                      {provider.name}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {provider.models.join(', ')}
                    </p>
                  </div>
                  <span
                    className={[
                      'h-2 w-2 rounded-full',
                      provider.status === 'ready'
                        ? 'bg-emerald-400'
                        : 'bg-rose-400',
                    ].join(' ')}
                  />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-zinc-500 uppercase tracking-wide">
              Black Player
            </label>
            <div className="space-y-2">
              {aiProviders.map((provider) => (
                <button
                  key={`black-${provider.id}`}
                  type="button"
                  onClick={() => setSelectedBlack(provider.id)}
                  className={[
                    'flex w-full items-center justify-between rounded-lg border p-3 transition-all duration-200',
                    selectedBlack === provider.id
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12]',
                  ].join(' ')}
                >
                  <div className="text-left">
                    <p className="text-sm font-medium text-zinc-200">
                      {provider.name}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {provider.models.join(', ')}
                    </p>
                  </div>
                  <span
                    className={[
                      'h-2 w-2 rounded-full',
                      provider.status === 'ready'
                        ? 'bg-emerald-400'
                        : 'bg-rose-400',
                    ].join(' ')}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6">
          <Button
            className="w-full bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
            disabled={!selectedWhite || !selectedBlack}
          >
            Start AI Battle
          </Button>
        </div>
      </section>

      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <h2 className="mb-4 text-sm font-medium text-zinc-400">
          Recent Battles
        </h2>
        <div className="text-sm text-zinc-500">
          No battles yet. Start one above to see results here.
        </div>
      </section>
    </div>
  )
}
