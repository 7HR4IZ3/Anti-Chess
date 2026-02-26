'use client'

import { useAction, useMutation, useQuery } from 'convex/react'
import {
  Brain,
  ChevronDown,
  ChevronRight,
  Circle,
  Clapperboard,
  Crown,
  Eye,
  Flame,
  Gamepad2,
  KeyRound,
  Loader2,
  Play,
  Plus,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
  Swords,
  Trash2,
  Unplug,
  WandSparkles,
  Zap,
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useAuth } from '@/components/auth/auth-provider'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import {
  PROVIDER_CATALOG,
  type AIProviderId,
  getProvider,
} from '@/lib/ai-catalog'
import { api, type Id } from '@chess/convex'
import { cn } from '@/lib/utils'

type ThinkMode = 'fast' | 'balanced' | 'deep'

const thinkModeConfig = {
  fast: { icon: Zap, label: 'Blitz', description: 'Lightning fast' },
  balanced: { icon: Brain, label: 'Balanced', description: 'Speed & depth' },
  deep: { icon: WandSparkles, label: 'Deep', description: 'Maximum analysis' },
}

const quickPrompts = [
  {
    label: 'Tactical',
    prompt: 'Prioritize short tactical combinations and forcing lines.',
  },
  {
    label: 'Positional',
    prompt: 'Prioritize long-term structure and positional imbalances.',
  },
  {
    label: 'Aggressive',
    prompt: 'Prefer high-pressure lines and initiative over material.',
  },
  {
    label: 'Anti-Chess',
    prompt:
      'You are an anti-chess agent. Prefer legal forcing lines and avoid repetition unless winning.',
  },
]

export default function ArenaPage() {
  const { authToken } = useAuth()
  const config = useQuery(
    api.ai.getArenaConfig,
    authToken ? { authToken } : 'skip'
  )
  const battles = useQuery(
    api.ai.getRecentBattles,
    authToken ? { authToken, limit: 6 } : 'skip'
  )

  const setProviderKey = useMutation(api.ai.setProviderKey)
  const setProviderOAuth = useMutation(api.ai.setProviderOAuth)
  const clearProviderKey = useMutation(api.ai.clearProviderKey)
  const abortBattle = useMutation(api.ai.abortBattle)
  const saveArenaProfile = useMutation(api.ai.saveArenaProfile)
  const createArenaBattle = useMutation(api.ai.createArenaBattle)
  const processBattle = useAction(api.aiActions.processBattle)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)

  const [whiteProvider, setWhiteProvider] = useState<AIProviderId>('openai')
  const [blackProvider, setBlackProvider] = useState<AIProviderId>('anthropic')
  const [whiteModel, setWhiteModel] = useState('')
  const [blackModel, setBlackModel] = useState('')

  const [temperature, setTemperature] = useState(0.7)
  const [maxTurns, setMaxTurns] = useState(120)
  const [thinkMode, setThinkMode] = useState<ThinkMode>('balanced')
  const [systemPrompt, setSystemPrompt] = useState('')

  const [showSettings, setShowSettings] = useState(false)
  const [keyModalOpen, setKeyModalOpen] = useState(false)
  const [selectedProviderForKey, setSelectedProviderForKey] =
    useState<AIProviderId | null>(null)
  const [keyInput, setKeyInput] = useState('')
  const [oauthAccessToken, setOauthAccessToken] = useState('')
  const [oauthAccountId, setOauthAccountId] = useState('')
  const [oauthRefreshToken, setOauthRefreshToken] = useState('')
  const [startChoiceOpen, setStartChoiceOpen] = useState(false)
  const [selectedBattleId, setSelectedBattleId] =
    useState<Id<'aiBattles'> | null>(null)
  const [battleActionBusy, setBattleActionBusy] = useState(false)
  const modalThinkingRef = useRef<HTMLDivElement | null>(null)

  const selectedBattleDetail = useQuery(
    api.ai.getBattleDetail,
    authToken && selectedBattleId
      ? { authToken, battleId: selectedBattleId }
      : 'skip'
  )

  useEffect(() => {
    if (!config) return
    setWhiteProvider((config.profile.whiteProvider as AIProviderId) ?? 'openai')
    setBlackProvider(
      (config.profile.blackProvider as AIProviderId) ?? 'anthropic'
    )
    setWhiteModel(config.profile.whiteModel ?? '')
    setBlackModel(config.profile.blackModel ?? '')
    setTemperature(config.profile.temperature)
    setMaxTurns(config.profile.maxTurns)
    setThinkMode((config.profile.thinkMode as ThinkMode) ?? 'balanced')
    setSystemPrompt(config.profile.systemPrompt ?? '')
  }, [config])

  const keyStatus = useMemo(() => {
    const map: Record<
      AIProviderId,
      { hasKey: boolean; maskedKey: string | null }
    > = {
      openai: { hasKey: false, maskedKey: null },
      openai_oauth: { hasKey: false, maskedKey: null },
      anthropic: { hasKey: false, maskedKey: null },
      google: { hasKey: false, maskedKey: null },
      openrouter: { hasKey: false, maskedKey: null },
    }
    for (const row of config?.keys ?? []) {
      map[row.provider as AIProviderId] = {
        hasKey: row.hasKey,
        maskedKey: row.maskedKey,
      }
    }
    return map
  }, [config?.keys])

  const canStart =
    keyStatus[whiteProvider]?.hasKey && keyStatus[blackProvider]?.hasKey
  const runningBattle = useMemo(
    () => (battles ?? []).find((b) => b.status === 'running') ?? null,
    [battles]
  )
  const queuedBattle = useMemo(
    () => (battles ?? []).find((b) => b.status === 'queued') ?? null,
    [battles]
  )

  const selectedBattle = selectedBattleDetail?.battle ?? null
  const selectedBattleTurns = selectedBattleDetail?.turns ?? []

  useEffect(() => {
    if (!selectedBattleId || !modalThinkingRef.current) return
    modalThinkingRef.current.scrollTop = modalThinkingRef.current.scrollHeight
  }, [selectedBattleId, selectedBattleTurns.length])

  const openKeyModal = (provider: AIProviderId) => {
    setSelectedProviderForKey(provider)
    setKeyInput('')
    setOauthAccessToken('')
    setOauthAccountId('')
    setOauthRefreshToken('')
    setKeyModalOpen(true)
  }

  const handleSaveKey = async () => {
    if (!authToken || !selectedProviderForKey) return
    setBusy(true)
    setError('')
    try {
      if (selectedProviderForKey === 'openai_oauth') {
        if (!oauthAccessToken.trim() || !oauthAccountId.trim())
          throw new Error('OAuth access token and account id required')
        await setProviderOAuth({
          authToken,
          provider: 'openai_oauth',
          accessToken: oauthAccessToken,
          accountId: oauthAccountId,
          refreshToken: oauthRefreshToken || undefined,
        })
      } else {
        if (!keyInput.trim()) throw new Error('API key required')
        await setProviderKey({
          authToken,
          provider: selectedProviderForKey,
          apiKey: keyInput,
        })
      }
      setSuccess(`${getProvider(selectedProviderForKey)?.name} key saved!`)
      setKeyModalOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save key')
    } finally {
      setBusy(false)
    }
  }

  const handleClearKey = async (provider: AIProviderId) => {
    if (!authToken) return
    setBusy(true)
    setError('')
    try {
      await clearProviderKey({ authToken, provider })
      setSuccess(`${getProvider(provider)?.name} key removed`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to clear key')
    } finally {
      setBusy(false)
    }
  }

  const handleStartBattle = async () => {
    if (!authToken || !canStart) return
    if (runningBattle) {
      setStartChoiceOpen(true)
      return
    }
    await createAndMaybeRunBattle(true)
  }

  const createAndMaybeRunBattle = async (startNow: boolean) => {
    if (!authToken || !canStart) return
    setBusy(true)
    setError('')
    try {
      const created = await createArenaBattle({
        authToken,
        whiteProvider,
        whiteModel,
        blackProvider,
        blackModel,
        variant: 'aiChess',
      })
      if (startNow) {
        setBattleActionBusy(true)
        void processBattle({ authToken, battleId: created.battleId }).finally(
          () => setBattleActionBusy(false)
        )
        setSuccess('Battle started! Watch the replay.')
      } else {
        setSuccess('Battle queued.')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start battle')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!authToken || !queuedBattle || runningBattle || battleActionBusy) return
    setBattleActionBusy(true)
    void processBattle({ authToken, battleId: queuedBattle._id }).finally(() =>
      setBattleActionBusy(false)
    )
  }, [authToken, queuedBattle, runningBattle, battleActionBusy, processBattle])

  const handleSaveProfile = async () => {
    if (!authToken) return
    setBusy(true)
    setError('')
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
        allowSpeculativeMoves: true,
        autoStartOnReady: true,
      })
      setSuccess('Profile saved!')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setBusy(false)
    }
  }

  const handleAbortBattle = async (battleId: Id<'aiBattles'>) => {
    if (!authToken) return
    setBattleActionBusy(true)
    setError('')
    try {
      await abortBattle({ authToken, battleId })
      setSuccess('Battle aborted.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to abort battle')
    } finally {
      setBattleActionBusy(false)
    }
  }

  const configuredKeys = Object.values(keyStatus).filter((k) => k.hasKey).length
  const isOAuthProvider = selectedProviderForKey === 'openai_oauth'

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-zinc-100">
      {/* Animated Background */}
      <div className="fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-950/50 via-[#0a0a0f] to-[#0a0a0f]" />
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] rounded-full bg-emerald-500/10 blur-[100px] animate-pulse" />
        <div
          className="absolute bottom-0 right-1/4 w-[400px] h-[400px] rounded-full bg-violet-500/8 blur-[80px] animate-pulse"
          style={{ animationDelay: '1.5s' }}
        />
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-amber-500/5 blur-[100px]"
          style={{ animationDelay: '3s' }}
        />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 py-10">
        {/* Hero Header */}
        <header className="mb-12 text-center">
          <div className="relative mx-auto mb-6 inline-flex">
            <div className="absolute inset-0 animate-pulse blur-2xl bg-emerald-500/40" />
            <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-emerald-400 to-emerald-600 shadow-2xl shadow-emerald-500/30">
              <Swords className="h-12 w-12 text-black" />
            </div>
          </div>
          <h1 className="mb-3 bg-gradient-to-r from-white via-zinc-200 to-zinc-400 bg-clip-text text-5xl font-black tracking-tight text-transparent">
            AI ARENA
          </h1>
          <p className="mx-auto max-w-md text-lg text-zinc-500">
            Watch AI models battle for supremacy on the chess board
          </p>
          <div className="mt-6 flex items-center justify-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span className="text-sm text-zinc-400">
              <span className="text-emerald-400 font-bold">
                {configuredKeys}
              </span>
              /{PROVIDER_CATALOG.length} providers ready
            </span>
          </div>
        </header>

        {/* Battle Arena - Main Stage */}
        <section className="mb-12">
          {/* Running Battle Banner */}
          {runningBattle && (
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20">
              <div className="flex items-center gap-4 px-6 py-2.5 rounded-full bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/20 border border-amber-500/40 backdrop-blur-xl shadow-lg shadow-amber-500/20">
                <Circle className="h-2.5 w-2.5 animate-pulse fill-amber-400 text-amber-400" />
                <span className="font-semibold text-amber-300">
                  Battle in Progress
                </span>
                <div className="h-4 w-px bg-amber-500/30" />
                <Link href={`/arena/battle/${runningBattle._id}`}>
                  <Button
                    size="sm"
                    className="bg-amber-500 hover:bg-amber-400 text-black font-bold h-7 px-3"
                  >
                    <Eye className="mr-1.5 h-3.5 w-3.5" /> Watch
                  </Button>
                </Link>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => handleAbortBattle(runningBattle._id)}
                  disabled={battleActionBusy}
                  className="h-7 w-7 hover:bg-rose-500/30"
                >
                  <Circle className="h-3.5 w-3.5 text-rose-400 fill-rose-400" />
                </Button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-[1fr_auto_1fr] gap-6 items-center">
            {/* White Fighter */}
            <FighterCard
              label="White"
              color="white"
              provider={whiteProvider}
              model={whiteModel}
              onProviderChange={(p) => {
                setWhiteProvider(p)
                setWhiteModel(getProvider(p)?.models[0] ?? '')
              }}
              onModelChange={setWhiteModel}
              hasKey={keyStatus[whiteProvider]?.hasKey}
              onConfigureKey={() => openKeyModal(whiteProvider)}
              keyStatus={keyStatus}
              isLeading={runningBattle?.whiteProvider === whiteProvider}
            />

            {/* VS Center */}
            <div className="flex flex-col items-center gap-4">
              <button
                onClick={handleStartBattle}
                disabled={!canStart || busy || !authToken}
                className={cn(
                  'group relative flex items-center justify-center transition-all duration-300',
                  canStart
                    ? 'cursor-pointer hover:scale-105 active:scale-95'
                    : 'cursor-not-allowed opacity-40'
                )}
              >
                <div className="absolute inset-0 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 opacity-60 blur-2xl transition-opacity group-hover:opacity-100 group-hover:blur-3xl" />
                <div className="relative flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-zinc-900 via-black to-zinc-900 border-2 border-emerald-500/50 shadow-2xl shadow-emerald-500/20">
                  {busy ? (
                    <Loader2 className="h-10 w-10 animate-spin text-emerald-400" />
                  ) : (
                    <div className="text-center">
                      <Play className="mx-auto h-10 w-10 text-emerald-400 fill-emerald-400/10" />
                      <span className="mt-1 block text-xs font-bold text-emerald-400 tracking-widest">
                        BATTLE
                      </span>
                    </div>
                  )}
                </div>
              </button>
              <button
                onClick={() => setShowSettings(!showSettings)}
                className={cn(
                  'flex items-center gap-2 px-4 py-2 rounded-full border transition-all text-sm',
                  showSettings
                    ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                    : 'border-white/10 text-zinc-400 hover:border-white/20 hover:text-zinc-300'
                )}
              >
                <Settings2 className="h-4 w-4" />
                Settings
                {showSettings ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {/* Black Fighter */}
            <FighterCard
              label="Black"
              color="black"
              provider={blackProvider}
              model={blackModel}
              onProviderChange={(p) => {
                setBlackProvider(p)
                setBlackModel(getProvider(p)?.models[0] ?? '')
              }}
              onModelChange={setBlackModel}
              hasKey={keyStatus[blackProvider]?.hasKey}
              onConfigureKey={() => openKeyModal(blackProvider)}
              keyStatus={keyStatus}
              isLeading={runningBattle?.blackProvider === blackProvider}
            />
          </div>

          {/* Settings Panel */}
          {showSettings && (
            <SettingsPanel
              temperature={temperature}
              maxTurns={maxTurns}
              thinkMode={thinkMode}
              systemPrompt={systemPrompt}
              onTemperatureChange={setTemperature}
              onMaxTurnsChange={setMaxTurns}
              onThinkModeChange={setThinkMode}
              onSystemPromptChange={setSystemPrompt}
              onSave={handleSaveProfile}
              busy={busy}
              quickPrompts={quickPrompts}
              onConfigureKey={openKeyModal}
              keyStatus={keyStatus}
              handleClearKey={handleClearKey}
            />
          )}
        </section>

        {/* Recent Battles */}
        <section>
          <div className="flex items-center gap-3 mb-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04] border border-white/[0.08]">
              <Clapperboard className="h-5 w-5 text-zinc-400" />
            </div>
            <h2 className="text-xl font-bold text-zinc-100">Recent Battles</h2>
          </div>

          {(battles ?? []).length === 0 ? (
            <div className="flex flex-col items-center py-16 rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.02]">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/[0.04]">
                <Gamepad2 className="h-8 w-8 text-zinc-600" />
              </div>
              <p className="text-lg text-zinc-500">No battles yet</p>
              <p className="text-sm text-zinc-600">
                Start your first battle above!
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {(battles ?? []).map((battle) => (
                <Link
                  key={battle._id}
                  href={`/arena/battle/${battle._id}`}
                  className="group relative overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 transition-all hover:border-emerald-500/30 hover:bg-white/[0.04]"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/0 via-emerald-500/[0.03] to-emerald-500/0 opacity-0 transition-opacity group-hover:opacity-100" />
                  <div className="relative flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div
                        className={cn(
                          'flex h-11 w-11 items-center justify-center rounded-xl',
                          battle.status === 'completed'
                            ? 'bg-emerald-500/15'
                            : battle.status === 'running'
                              ? 'bg-blue-500/15'
                              : battle.status === 'aborted'
                                ? 'bg-amber-500/15'
                                : 'bg-zinc-800'
                        )}
                      >
                        {battle.status === 'completed' ? (
                          <Crown className="h-5 w-5 text-emerald-400" />
                        ) : battle.status === 'running' ? (
                          <Flame className="h-5 w-5 text-blue-400 animate-pulse" />
                        ) : battle.status === 'aborted' ? (
                          <Circle className="h-4 w-4 text-amber-400 fill-amber-400/20" />
                        ) : (
                          <Circle className="h-4 w-4 text-zinc-500" />
                        )}
                      </div>
                      <div>
                        <p className="font-semibold text-zinc-200 text-sm">
                          {formatModelLabel(
                            battle.whiteProvider as AIProviderId,
                            battle.whiteModel
                          )}{' '}
                          <span className="text-zinc-600">vs</span>{' '}
                          {formatModelLabel(
                            battle.blackProvider as AIProviderId,
                            battle.blackModel
                          )}
                        </p>
                        <p
                          className={cn(
                            'text-xs mt-0.5',
                            battle.status === 'completed'
                              ? 'text-emerald-400'
                              : battle.status === 'running'
                                ? 'text-blue-400'
                                : battle.status === 'aborted'
                                  ? 'text-amber-400'
                                  : 'text-zinc-500'
                          )}
                        >
                          {battle.result ?? battle.status}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-5 w-5 text-zinc-600 transition-transform group-hover:translate-x-1 group-hover:text-emerald-400" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Modals */}
      <Modal
        open={keyModalOpen}
        title={
          selectedProviderForKey
            ? `${getProvider(selectedProviderForKey)?.name} API Key`
            : ''
        }
        description={
          isOAuthProvider
            ? 'Enter ChatGPT OAuth credentials'
            : 'Enter your API key'
        }
        onClose={() => setKeyModalOpen(false)}
      >
        <div className="space-y-4">
          {isOAuthProvider ? (
            <>
              <input
                type="password"
                value={oauthAccessToken}
                onChange={(e) => setOauthAccessToken(e.target.value)}
                placeholder="OAuth access token"
                className="w-full rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500"
              />
              <input
                type="text"
                value={oauthAccountId}
                onChange={(e) => setOauthAccountId(e.target.value)}
                placeholder="Account ID"
                className="w-full rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500"
              />
              <input
                type="password"
                value={oauthRefreshToken}
                onChange={(e) => setOauthRefreshToken(e.target.value)}
                placeholder="Refresh token (optional)"
                className="w-full rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500"
              />
            </>
          ) : (
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="sk-..."
              className="w-full rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500"
            />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setKeyModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveKey}
              disabled={
                busy ||
                (isOAuthProvider
                  ? !oauthAccessToken.trim() || !oauthAccountId.trim()
                  : !keyInput.trim())
              }
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={startChoiceOpen}
        title="Battle Running"
        description="A battle is already in progress. Queue or start now?"
        onClose={() => setStartChoiceOpen(false)}
      >
        <div className="space-y-3">
          <Button
            className="w-full bg-emerald-500 text-emerald-950 hover:bg-emerald-400 font-semibold"
            onClick={() => {
              setStartChoiceOpen(false)
              createAndMaybeRunBattle(true)
            }}
          >
            <Flame className="mr-2 h-4 w-4" /> Start Immediately
          </Button>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              setStartChoiceOpen(false)
              createAndMaybeRunBattle(false)
            }}
          >
            Queue for Later
          </Button>
        </div>
      </Modal>

      <Modal
        open={!!selectedBattleId}
        title="Battle Details"
        onClose={() => setSelectedBattleId(null)}
      >
        {selectedBattle ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] p-4">
              <p className="text-lg font-semibold text-zinc-100">
                {selectedBattle.whiteModel} vs {selectedBattle.blackModel}
              </p>
              <p
                className={cn(
                  'mt-1 text-sm',
                  selectedBattle.status === 'completed'
                    ? 'text-emerald-400'
                    : selectedBattle.status === 'running'
                      ? 'text-blue-400'
                      : 'text-zinc-500'
                )}
              >
                {selectedBattle.status}{' '}
                {selectedBattle.result && `- ${selectedBattle.result}`}
              </p>
            </div>
            {(selectedBattle.status === 'queued' ||
              selectedBattle.status === 'running') && (
              <Button
                variant="outline"
                className="w-full border-rose-500/30 text-rose-400 hover:bg-rose-500/10"
                onClick={() => handleAbortBattle(selectedBattle._id)}
                disabled={battleActionBusy}
              >
                <Circle className="mr-2 h-4 w-4 fill-rose-400" /> Abort Battle
              </Button>
            )}
            <Link
              href={`/arena/battle/${selectedBattle._id}`}
              className="flex w-full items-center justify-center rounded-xl bg-emerald-500 px-4 py-3 font-medium text-emerald-950 hover:bg-emerald-400"
            >
              <Eye className="mr-2 h-4 w-4" /> View Full Replay
            </Link>
            {selectedBattleTurns.length > 0 && (
              <div
                ref={modalThinkingRef}
                className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-white/[0.06] bg-black/30 p-3"
              >
                {selectedBattleTurns.slice(-5).map((turn) => (
                  <div
                    key={turn._id}
                    className="rounded-lg border border-white/[0.04] bg-white/[0.02] p-2 text-xs"
                  >
                    <div className="flex items-center justify-between text-zinc-500">
                      <span>
                        Turn {turn.sequence + 1} - {turn.actorColor}
                      </span>
                      <span>
                        {formatModelLabel(
                          turn.provider as AIProviderId,
                          turn.model
                        )}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-zinc-300">
                      {turn.selectedMoveUci ?? '-'}{' '}
                      {!turn.accepted && (
                        <span className="text-rose-400">
                          ({turn.rejectionReason})
                        </span>
                      )}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <p className="text-zinc-500">Battle no longer available</p>
        )}
      </Modal>

      {success && <Toast message={success} type="success" />}
      {error && <Toast message={error} type="error" />}
    </div>
  )
}

function FighterCard({
  label,
  color,
  provider,
  model,
  onProviderChange,
  onModelChange,
  hasKey,
  onConfigureKey,
  keyStatus,
  isLeading,
}: {
  label: string
  color: 'white' | 'black'
  provider: AIProviderId
  model: string
  onProviderChange: (p: AIProviderId) => void
  onModelChange: (m: string) => void
  hasKey: boolean
  onConfigureKey: () => void
  keyStatus: Record<AIProviderId, { hasKey: boolean; maskedKey: string | null }>
  isLeading?: boolean
}) {
  const isWhite = color === 'white'
  const providerInfo = getProvider(provider)
  const models = providerInfo?.models ?? []

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border transition-all duration-300',
        isWhite
          ? 'border-white/[0.08] bg-gradient-to-br from-white/[0.06] to-transparent hover:border-white/[0.12]'
          : 'border-white/[0.06] bg-gradient-to-br from-zinc-800/[0.3] to-transparent hover:border-white/[0.1]'
      )}
    >
      <div
        className={cn(
          'absolute top-0 left-0 right-0 h-px',
          isWhite
            ? 'bg-gradient-to-r from-transparent via-white/20 to-transparent'
            : 'bg-gradient-to-r from-transparent via-white/10 to-transparent'
        )}
      />
      <div className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold',
                isWhite
                  ? 'bg-gradient-to-br from-zinc-100 to-zinc-300 text-zinc-900'
                  : 'bg-gradient-to-br from-zinc-700 to-zinc-900 text-zinc-100'
              )}
            >
              {label[0]}
            </div>
            <div>
              <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                {label}
              </span>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-zinc-200 text-sm">
                  {label} Agent
                </span>
                {isLeading && (
                  <Sparkles className="h-3.5 w-3.5 text-amber-400 animate-pulse" />
                )}
              </div>
            </div>
          </div>
          {!hasKey && (
            <button
              onClick={onConfigureKey}
              className="flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-400 hover:bg-amber-500/20 transition-colors"
            >
              <Unplug className="h-3 w-3" /> Setup
            </button>
          )}
        </div>
        <div className="mb-3">
          <label className="mb-2 block text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Provider
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {PROVIDER_CATALOG.slice(0, 6).map((p) => (
              <button
                key={p.id}
                onClick={() => onProviderChange(p.id)}
                className={cn(
                  'flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs transition-all',
                  provider === p.id
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-white/[0.06] text-zinc-400 hover:border-white/[0.12] hover:bg-white/[0.04]'
                )}
              >
                <Image
                  src={p.iconUrl}
                  alt=""
                  width={12}
                  height={12}
                  className="h-3 w-3 rounded"
                  unoptimized
                />
                <span className="truncate">{p.name.split(' ')[0]}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="mb-2 block text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Model
          </label>
          {!hasKey ? (
            <div className="rounded-lg border border-white/[0.04] bg-black/30 px-3 py-2.5 text-xs text-zinc-600 text-center">
              Configure API key first
            </div>
          ) : (
            <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto rounded-lg border border-white/[0.04] bg-black/30 p-1.5">
              {models.slice(0, 12).map((m) => (
                <button
                  key={m}
                  onClick={() => onModelChange(m)}
                  className={cn(
                    'truncate rounded-md px-2 py-1 text-xs transition-all',
                    model === m
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.04]'
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function SettingsPanel({
  temperature,
  maxTurns,
  thinkMode,
  systemPrompt,
  onTemperatureChange,
  onMaxTurnsChange,
  onThinkModeChange,
  onSystemPromptChange,
  onSave,
  busy,
  quickPrompts,
  onConfigureKey,
  keyStatus,
  handleClearKey,
}: {
  temperature: number
  maxTurns: number
  thinkMode: ThinkMode
  systemPrompt: string
  onTemperatureChange: (v: number) => void
  onMaxTurnsChange: (v: number) => void
  onThinkModeChange: (v: ThinkMode) => void
  onSystemPromptChange: (v: string) => void
  onSave: () => void
  busy: boolean
  quickPrompts: { label: string; prompt: string }[]
  onConfigureKey: (p: AIProviderId) => void
  keyStatus: Record<AIProviderId, { hasKey: boolean; maskedKey: string | null }>
  handleClearKey: (p: AIProviderId) => void
}) {
  return (
    <div className="mt-8 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6 animate-in slide-in-from-top-2 fade-in duration-200">
      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-300">
            <Settings2 className="h-4 w-4 text-emerald-400" /> Parameters
          </h3>
          <div>
            <label className="mb-2.5 flex items-center justify-between text-sm text-zinc-400">
              <span>Temperature</span>
              <span className="font-mono text-emerald-400">
                {temperature.toFixed(2)}
              </span>
            </label>
            <input
              type="range"
              min={0}
              max={1.2}
              step={0.05}
              value={temperature}
              onChange={(e) => onTemperatureChange(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-zinc-800 accent-emerald-500"
            />
          </div>
          <div>
            <label className="mb-2.5 flex items-center justify-between text-sm text-zinc-400">
              <span>Max Turns</span>
              <input
                type="number"
                min={20}
                max={400}
                value={maxTurns}
                onChange={(e) => onMaxTurnsChange(Number(e.target.value))}
                className="w-16 rounded border border-white/[0.08] bg-zinc-800 px-2 py-1 text-right text-emerald-400 text-sm"
              />
            </label>
            <input
              type="range"
              min={20}
              max={400}
              step={10}
              value={maxTurns}
              onChange={(e) => onMaxTurnsChange(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-zinc-800 accent-emerald-500"
            />
          </div>
          <div>
            <label className="mb-2.5 block text-sm text-zinc-400">
              Think Mode
            </label>
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(thinkModeConfig).map(([mode, cfg]) => {
                const Icon = cfg.icon
                return (
                  <button
                    key={mode}
                    onClick={() => onThinkModeChange(mode as ThinkMode)}
                    className={cn(
                      'flex flex-col items-center gap-1 rounded-xl border p-3 transition-all',
                      thinkMode === mode
                        ? 'border-emerald-500/40 bg-emerald-500/10'
                        : 'border-white/[0.06] hover:border-white/[0.12]'
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4 w-4',
                        thinkMode === mode
                          ? 'text-emerald-400'
                          : 'text-zinc-500'
                      )}
                    />
                    <span
                      className={cn(
                        'text-xs font-medium',
                        thinkMode === mode
                          ? 'text-emerald-300'
                          : 'text-zinc-500'
                      )}
                    >
                      {cfg.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-300">
            <WandSparkles className="h-4 w-4 text-violet-400" /> System Prompt
          </h3>
          <textarea
            value={systemPrompt}
            onChange={(e) => onSystemPromptChange(e.target.value)}
            placeholder="Give your agents a personality..."
            className="h-[180px] w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.04] p-3 text-sm text-zinc-300 placeholder-zinc-600 focus:border-violet-500/40 focus:outline-none"
          />
          <div className="flex flex-wrap gap-2">
            {quickPrompts.map((p) => (
              <button
                key={p.label}
                onClick={() => onSystemPromptChange(p.prompt)}
                className="rounded-full border border-white/[0.06] px-3 py-1 text-xs text-zinc-500 hover:border-violet-500/40 hover:text-violet-300 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-300">
              <KeyRound className="h-4 w-4 text-amber-400" /> API Keys
            </h3>
            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-400">
              {Object.values(keyStatus).filter((k) => k.hasKey).length}{' '}
              configured
            </span>
          </div>
          <div className="space-y-2">
            {PROVIDER_CATALOG.map((provider) => {
              const status = keyStatus[provider.id]
              return (
                <div
                  key={provider.id}
                  className="flex items-center justify-between rounded-xl border border-white/[0.04] bg-white/[0.02] p-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <Image
                      src={provider.iconUrl}
                      alt=""
                      width={18}
                      height={18}
                      className="h-4.5 w-4.5 rounded"
                      unoptimized
                    />
                    <span className="text-sm text-zinc-300">
                      {provider.name}
                    </span>
                  </div>
                  {status.hasKey ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-emerald-400/70">
                        {status.maskedKey?.slice(0, 6)}...
                      </span>
                      <button
                        onClick={() => handleClearKey(provider.id)}
                        className="rounded p-1 text-zinc-600 hover:bg-rose-500/20 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => onConfigureKey(provider.id)}
                      className="flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 text-xs text-amber-400 hover:bg-amber-500/20 transition-colors"
                    >
                      <Plus className="h-3 w-3" /> Add
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          <Button onClick={onSave} disabled={busy} className="w-full mt-2">
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save Profile
          </Button>
        </div>
      </div>
    </div>
  )
}

function Toast({
  message,
  type,
}: {
  message: string
  type: 'success' | 'error'
}) {
  return (
    <div
      className={cn(
        'fixed bottom-6 right-6 rounded-xl border px-5 py-3.5 text-sm shadow-2xl animate-in slide-in-from-bottom-2',
        type === 'success'
          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
          : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
      )}
    >
      {message}
    </div>
  )
}

function formatModelLabel(provider: AIProviderId, model: string) {
  const providerInfo = getProvider(provider)
  if (!providerInfo) return model
  const knownModel = providerInfo.models.find((c) => c === model)
  return knownModel ?? model
}
