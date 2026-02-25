'use client'

import { useMutation, useQuery } from 'convex/react'
import {
  Brain,
  KeyRound,
  Play,
  Save,
  ShieldCheck,
  WandSparkles,
} from 'lucide-react'
import Image from 'next/image'
import { useEffect, useMemo, useState } from 'react'

import { useAuth } from '@/components/auth/auth-provider'
import { Button } from '@/components/ui/button'
import {
  PROVIDER_CATALOG,
  type AIProviderId,
  getProvider,
} from '@/lib/ai-catalog'
import { api } from '@chess/convex'

type ThinkMode = 'fast' | 'balanced' | 'deep'

export default function ArenaPage() {
  const { authToken } = useAuth()
  const config = useQuery(
    api.ai.getArenaConfig,
    authToken ? { authToken } : 'skip'
  )
  const battles = useQuery(
    api.ai.getRecentBattles,
    authToken ? { authToken, limit: 8 } : 'skip'
  )

  const setProviderKey = useMutation(api.ai.setProviderKey)
  const clearProviderKey = useMutation(api.ai.clearProviderKey)
  const saveArenaProfile = useMutation(api.ai.saveArenaProfile)
  const createArenaBattle = useMutation(api.ai.createArenaBattle)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const [whiteProvider, setWhiteProvider] = useState<AIProviderId>('openai')
  const [blackProvider, setBlackProvider] = useState<AIProviderId>('anthropic')
  const [whiteModel, setWhiteModel] = useState('gpt-4o')
  const [blackModel, setBlackModel] = useState('claude-3-7-sonnet')
  const [temperature, setTemperature] = useState(0.7)
  const [maxTurns, setMaxTurns] = useState(120)
  const [thinkMode, setThinkMode] = useState<ThinkMode>('balanced')
  const [allowSpeculativeMoves, setAllowSpeculativeMoves] = useState(true)
  const [autoStartOnReady, setAutoStartOnReady] = useState(true)
  const [systemPrompt, setSystemPrompt] = useState('')
  const [keyInputs, setKeyInputs] = useState<Record<AIProviderId, string>>({
    openai: '',
    anthropic: '',
    google: '',
    openrouter: '',
  })

  useEffect(() => {
    if (!config) {
      return
    }

    setWhiteProvider(
      (config.profile.whiteProvider as AIProviderId | undefined) ?? 'openai'
    )
    setBlackProvider(
      (config.profile.blackProvider as AIProviderId | undefined) ?? 'anthropic'
    )
    setWhiteModel(
      config.profile.whiteModel ?? getProvider('openai')?.models[0] ?? 'gpt-4o'
    )
    setBlackModel(
      config.profile.blackModel ??
        getProvider('anthropic')?.models[0] ??
        'claude-3-7-sonnet'
    )
    setTemperature(config.profile.temperature)
    setMaxTurns(config.profile.maxTurns)
    setThinkMode(config.profile.thinkMode as ThinkMode)
    setAllowSpeculativeMoves(config.profile.allowSpeculativeMoves)
    setAutoStartOnReady(config.profile.autoStartOnReady)
    setSystemPrompt(config.profile.systemPrompt ?? '')
  }, [config])

  const keyStatus = useMemo(() => {
    const map: Record<
      AIProviderId,
      { hasKey: boolean; maskedKey: string | null }
    > = {
      openai: { hasKey: false, maskedKey: null },
      anthropic: { hasKey: false, maskedKey: null },
      google: { hasKey: false, maskedKey: null },
      openrouter: { hasKey: false, maskedKey: null },
    }

    for (const row of config?.keys ?? []) {
      map[row.provider as AIProviderId] = {
        hasKey: row.hasKey,
        maskedKey: row.maskedKey ?? null,
      }
    }

    return map
  }, [config?.keys])

  const whiteProviderModels = getProvider(whiteProvider)?.models ?? []
  const blackProviderModels = getProvider(blackProvider)?.models ?? []
  const canStartBattle =
    keyStatus[whiteProvider]?.hasKey &&
    keyStatus[blackProvider]?.hasKey &&
    whiteModel &&
    blackModel

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.04] to-white/[0.01] p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-emerald-400/80">
              AI Arena
            </p>
            <h2 className="mt-2 text-xl font-semibold text-zinc-100">
              Agent Configuration
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              Configure provider keys, choose models for each side, and tune
              battle behavior.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-black/20 px-3 py-2 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Local account-scoped keys
            </span>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <div className="mb-4 flex items-center gap-2 text-zinc-200">
          <KeyRound className="h-4 w-4" />
          <h3 className="text-sm font-medium">Provider API Keys</h3>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          {PROVIDER_CATALOG.map((provider) => {
            const status = keyStatus[provider.id]

            return (
              <div
                key={provider.id}
                className="rounded-xl border border-white/[0.06] bg-black/20 p-3"
                style={{ boxShadow: `inset 0 0 0 1px ${provider.color}22` }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Image
                      src={provider.iconUrl}
                      alt=""
                      width={20}
                      height={20}
                      className="h-5 w-5 rounded"
                    />
                    <div>
                      <p className="text-sm font-medium text-zinc-100">
                        {provider.name}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {provider.description}
                      </p>
                    </div>
                  </div>
                  <span
                    className={[
                      'rounded px-2 py-0.5 text-xs',
                      status.hasKey
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-zinc-700/40 text-zinc-400',
                    ].join(' ')}
                  >
                    {status.hasKey ? 'Configured' : 'Missing'}
                  </span>
                </div>

                <div className="mt-3 flex gap-2">
                  <input
                    type="password"
                    value={keyInputs[provider.id]}
                    onChange={(event) =>
                      setKeyInputs((state) => ({
                        ...state,
                        [provider.id]: event.target.value,
                      }))
                    }
                    placeholder={status.maskedKey ?? `${provider.name} API key`}
                    className="flex-1 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/40 focus:outline-none"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={
                      !keyInputs[provider.id].trim() || busy || !authToken
                    }
                    onClick={async () => {
                      if (!authToken) return

                      setBusy(true)
                      setError('')
                      setSuccess('')
                      try {
                        await setProviderKey({
                          authToken,
                          provider: provider.id,
                          apiKey: keyInputs[provider.id],
                        })
                        setKeyInputs((state) => ({
                          ...state,
                          [provider.id]: '',
                        }))
                        setSuccess(`${provider.name} key saved.`)
                      } catch (saveError) {
                        setError(
                          saveError instanceof Error
                            ? saveError.message
                            : `Failed to save ${provider.name} key`
                        )
                      } finally {
                        setBusy(false)
                      }
                    }}
                  >
                    Save
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!status.hasKey || busy || !authToken}
                    onClick={async () => {
                      if (!authToken) return

                      setBusy(true)
                      setError('')
                      setSuccess('')
                      try {
                        await clearProviderKey({
                          authToken,
                          provider: provider.id,
                        })
                        setSuccess(`${provider.name} key cleared.`)
                      } catch (clearError) {
                        setError(
                          clearError instanceof Error
                            ? clearError.message
                            : `Failed to clear ${provider.name} key`
                        )
                      } finally {
                        setBusy(false)
                      }
                    }}
                  >
                    Clear
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <div className="mb-4 flex items-center gap-2 text-zinc-200">
          <Brain className="h-4 w-4" />
          <h3 className="text-sm font-medium">Battle Setup</h3>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <PlayerConfigurator
            label="White Agent"
            provider={whiteProvider}
            model={whiteModel}
            providerModels={whiteProviderModels}
            keyReady={keyStatus[whiteProvider]?.hasKey}
            onProviderChange={(value) => {
              const next = value as AIProviderId
              setWhiteProvider(next)
              setWhiteModel(getProvider(next)?.models[0] ?? '')
            }}
            onModelChange={setWhiteModel}
          />

          <PlayerConfigurator
            label="Black Agent"
            provider={blackProvider}
            model={blackModel}
            providerModels={blackProviderModels}
            keyReady={keyStatus[blackProvider]?.hasKey}
            onProviderChange={(value) => {
              const next = value as AIProviderId
              setBlackProvider(next)
              setBlackModel(getProvider(next)?.models[0] ?? '')
            }}
            onModelChange={setBlackModel}
          />
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-white/[0.06] bg-black/20 p-3">
            <div className="flex items-center justify-between text-sm">
              <label className="text-zinc-300">Temperature</label>
              <span className="text-zinc-500">{temperature.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1.2}
              step={0.05}
              value={temperature}
              onChange={(event) => setTemperature(Number(event.target.value))}
              className="w-full"
            />

            <div className="flex items-center justify-between text-sm">
              <label className="text-zinc-300">Max turns</label>
              <input
                type="number"
                min={20}
                max={400}
                value={maxTurns}
                onChange={(event) => setMaxTurns(Number(event.target.value))}
                className="w-24 rounded border border-white/[0.08] bg-white/[0.02] px-2 py-1 text-right text-zinc-200"
              />
            </div>

            <div className="flex items-center gap-2 text-sm">
              {(['fast', 'balanced', 'deep'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setThinkMode(mode)}
                  className={[
                    'rounded border px-2 py-1 text-xs uppercase',
                    thinkMode === mode
                      ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                      : 'border-white/[0.08] text-zinc-400',
                  ].join(' ')}
                >
                  {mode}
                </button>
              ))}
            </div>

            <label className="flex items-center justify-between text-sm text-zinc-300">
              Allow speculative moves
              <input
                type="checkbox"
                checked={allowSpeculativeMoves}
                onChange={(event) =>
                  setAllowSpeculativeMoves(event.target.checked)
                }
              />
            </label>
            <label className="flex items-center justify-between text-sm text-zinc-300">
              Auto-start when ready
              <input
                type="checkbox"
                checked={autoStartOnReady}
                onChange={(event) => setAutoStartOnReady(event.target.checked)}
              />
            </label>
          </div>

          <div className="space-y-3 rounded-xl border border-white/[0.06] bg-black/20 p-3">
            <p className="text-sm text-zinc-300">System prompt</p>
            <textarea
              value={systemPrompt}
              onChange={(event) => setSystemPrompt(event.target.value)}
              placeholder="Optional global prompt (strategy style, verbosity, risk profile...)"
              className="h-36 w-full rounded-lg border border-white/[0.08] bg-white/[0.02] p-2.5 text-sm text-zinc-100 placeholder:text-zinc-600"
            />
            <div className="flex gap-2">
              {[
                {
                  label: 'Tactical',
                  prompt:
                    'Prioritize short tactical combinations and forcing lines.',
                },
                {
                  label: 'Positional',
                  prompt:
                    'Prioritize long-term structure and positional imbalances.',
                },
                {
                  label: 'Aggressive',
                  prompt:
                    'Prefer high-pressure lines and initiative over material.',
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setSystemPrompt(preset.prompt)}
                  className="rounded border border-white/[0.08] px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy || !authToken}
            onClick={async () => {
              if (!authToken) return

              setBusy(true)
              setError('')
              setSuccess('')
              try {
                await saveArenaProfile({
                  authToken,
                  defaultProvider: whiteProvider,
                  whiteProvider,
                  blackProvider,
                  whiteModel,
                  blackModel,
                  systemPrompt,
                  temperature,
                  maxTurns,
                  thinkMode,
                  allowSpeculativeMoves,
                  autoStartOnReady,
                })
                setSuccess('Arena profile saved.')
              } catch (saveError) {
                setError(
                  saveError instanceof Error
                    ? saveError.message
                    : 'Failed to save profile'
                )
              } finally {
                setBusy(false)
              }
            }}
          >
            <Save className="mr-1.5 h-4 w-4" />
            Save Profile
          </Button>

          <Button
            className="bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
            disabled={!canStartBattle || busy || !authToken}
            onClick={async () => {
              if (!authToken) return

              setBusy(true)
              setError('')
              setSuccess('')
              try {
                await createArenaBattle({
                  authToken,
                  whiteProvider,
                  whiteModel,
                  blackProvider,
                  blackModel,
                  variant: 'aiChess',
                })
                setSuccess(
                  'Battle queued. It will appear in recent battles shortly.'
                )
              } catch (battleError) {
                setError(
                  battleError instanceof Error
                    ? battleError.message
                    : 'Failed to start battle'
                )
              } finally {
                setBusy(false)
              }
            }}
          >
            <Play className="mr-1.5 h-4 w-4" />
            Start AI Battle
          </Button>

          <Button
            variant="outline"
            onClick={() =>
              setSystemPrompt(
                'You are an anti-chess agent. Prefer legal forcing lines and avoid deterministic repetition unless winning.'
              )
            }
          >
            <WandSparkles className="mr-1.5 h-4 w-4" />
            Apply Starter Prompt
          </Button>
        </div>
      </section>

      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <h3 className="mb-3 text-sm font-medium text-zinc-300">
          Recent Battles
        </h3>
        {(battles ?? []).length === 0 ? (
          <p className="text-sm text-zinc-500">
            No battles yet. Start one above.
          </p>
        ) : (
          <div className="space-y-2">
            {(battles ?? []).map((battle) => (
              <div
                key={battle._id}
                className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2"
              >
                <div className="text-sm text-zinc-200">
                  <span className="font-medium">{battle.whiteModel}</span>
                  <span className="mx-2 text-zinc-600">vs</span>
                  <span className="font-medium">{battle.blackModel}</span>
                </div>
                <span className="rounded bg-white/[0.06] px-2 py-0.5 text-xs text-zinc-400">
                  {battle.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {success ? (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {success}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function PlayerConfigurator({
  label,
  provider,
  model,
  providerModels,
  keyReady,
  onProviderChange,
  onModelChange,
}: {
  label: string
  provider: AIProviderId
  model: string
  providerModels: string[]
  keyReady: boolean
  onProviderChange: (value: string) => void
  onModelChange: (value: string) => void
}) {
  return (
    <div className="space-y-3 rounded-xl border border-white/[0.06] bg-black/20 p-3">
      <p className="text-xs uppercase tracking-wide text-zinc-500">{label}</p>

      <select
        value={provider}
        onChange={(event) => onProviderChange(event.target.value)}
        className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-zinc-200"
      >
        {PROVIDER_CATALOG.map((candidate) => (
          <option key={candidate.id} value={candidate.id}>
            {candidate.name}
          </option>
        ))}
      </select>

      <select
        value={model}
        onChange={(event) => onModelChange(event.target.value)}
        className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-zinc-200"
      >
        {providerModels.map((candidate) => (
          <option key={candidate} value={candidate}>
            {candidate}
          </option>
        ))}
      </select>

      <p className="text-xs text-zinc-500">
        {keyReady
          ? 'Provider key configured.'
          : 'Set API key above to enable this provider.'}
      </p>
    </div>
  )
}
