'use client'

import { useMutation, useQuery } from 'convex/react'
import {
  Brain,
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
  Clapperboard,
  KeyRound,
  Loader2,
  Play,
  Plus,
  Save,
  ShieldCheck,
  Swords,
  Trash2,
  Unplug,
  WandSparkles,
  Zap,
} from 'lucide-react'
import Image from 'next/image'
import { useEffect, useMemo, useState } from 'react'

import { useAuth } from '@/components/auth/auth-provider'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import {
  PROVIDER_CATALOG,
  type AIProviderId,
  getProvider,
} from '@/lib/ai-catalog'
import { api } from '@chess/convex'
import { cn } from '@/lib/utils'

type ThinkMode = 'fast' | 'balanced' | 'deep'

const thinkModeConfig = {
  fast: { icon: Zap, label: 'Speed', description: 'Quick decisions' },
  balanced: { icon: Brain, label: 'Balance', description: 'Speed & depth' },
  deep: {
    icon: CircleDollarSign,
    label: 'Depth',
    description: 'Thorough analysis',
  },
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
  const clearProviderKey = useMutation(api.ai.clearProviderKey)
  const saveArenaProfile = useMutation(api.ai.saveArenaProfile)
  const createArenaBattle = useMutation(api.ai.createArenaBattle)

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
  const [allowSpeculativeMoves, setAllowSpeculativeMoves] = useState(true)
  const [autoStartOnReady, setAutoStartOnReady] = useState(true)
  const [systemPrompt, setSystemPrompt] = useState('')

  const [expandedSection, setExpandedSection] = useState<string | null>(
    'battle'
  )
  const [keyModalOpen, setKeyModalOpen] = useState(false)
  const [selectedProviderForKey, setSelectedProviderForKey] =
    useState<AIProviderId | null>(null)
  const [keyInput, setKeyInput] = useState('')
  const [dropdownOpen, setDropdownOpen] = useState<string | null>(null)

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
        maskedKey: row.maskedKey,
      }
    }
    return map
  }, [config?.keys])

  const canStart =
    keyStatus[whiteProvider]?.hasKey && keyStatus[blackProvider]?.hasKey

  const openKeyModal = (provider: AIProviderId) => {
    setSelectedProviderForKey(provider)
    setKeyInput('')
    setKeyModalOpen(true)
  }

  const handleSaveKey = async () => {
    if (!authToken || !selectedProviderForKey || !keyInput.trim()) return
    setBusy(true)
    setError('')
    try {
      await setProviderKey({
        authToken,
        provider: selectedProviderForKey,
        apiKey: keyInput,
      })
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
    setBusy(true)
    setError('')
    try {
      await createArenaBattle({
        authToken,
        whiteProvider,
        whiteModel,
        blackProvider,
        blackModel,
        variant: 'aiChess',
      })
      setSuccess('Battle started!')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start battle')
    } finally {
      setBusy(false)
    }
  }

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
        allowSpeculativeMoves,
        autoStartOnReady,
      })
      setSuccess('Profile saved!')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setBusy(false)
    }
  }

  const toggleSection = (section: string) => {
    setExpandedSection(expandedSection === section ? null : section)
    setDropdownOpen(null)
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500">
            <Swords className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-zinc-100">AI Arena</h1>
            <p className="text-xs text-zinc-500">Battle of agents</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          <span>Your keys stay local</span>
        </div>
      </div>

      {/* Battle Arena */}
      <div className="grid gap-4 lg:grid-cols-2">
        <AgentCard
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
          isOpen={dropdownOpen === 'white'}
          onToggleDropdown={(open) => setDropdownOpen(open ? 'white' : null)}
        />
        <AgentCard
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
          isOpen={dropdownOpen === 'black'}
          onToggleDropdown={(open) => setDropdownOpen(open ? 'black' : null)}
        />
      </div>

      {/* VS Banner */}
      <div className="hidden lg:flex items-center justify-center -mt-2 mb-2">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-r from-zinc-800 to-zinc-900 border border-zinc-700">
          <span className="text-sm font-black text-violet-400">VS</span>
        </div>
      </div>

      {/* Collapsible Sections */}
      <div className="space-y-2">
        {/* Parameters */}
        <CollapsibleSection
          title="Battle Parameters"
          icon={Settings2}
          isOpen={expandedSection === 'params'}
          onToggle={() => toggleSection('params')}
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-400">
                    Temperature
                  </label>
                  <span className="font-mono text-xs text-zinc-500">
                    {temperature.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.2}
                  step={0.05}
                  value={temperature}
                  onChange={(e) => setTemperature(Number(e.target.value))}
                  className="w-full accent-violet-500"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-400">
                    Max Turns
                  </label>
                  <input
                    type="number"
                    min={20}
                    max={400}
                    value={maxTurns}
                    onChange={(e) => setMaxTurns(Number(e.target.value))}
                    className="w-16 rounded border border-white/[0.08] bg-white/[0.02] px-2 py-0.5 text-right text-xs"
                  />
                </div>
                <input
                  type="range"
                  min={20}
                  max={400}
                  step={10}
                  value={maxTurns}
                  onChange={(e) => setMaxTurns(Number(e.target.value))}
                  className="w-full accent-violet-500"
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-zinc-400">
                Think Mode
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  Object.entries(thinkModeConfig) as [
                    ThinkMode,
                    typeof thinkModeConfig.fast,
                  ][]
                ).map(([mode, cfg]) => {
                  const Icon = cfg.icon
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setThinkMode(mode)}
                      className={cn(
                        'flex flex-col items-center gap-1 rounded-lg border p-2 transition-all',
                        thinkMode === mode
                          ? 'border-violet-500 bg-violet-500/10'
                          : 'border-white/[0.06] hover:border-white/[0.12]'
                      )}
                    >
                      <Icon
                        className={cn(
                          'h-4 w-4',
                          thinkMode === mode
                            ? 'text-violet-400'
                            : 'text-zinc-500'
                        )}
                      />
                      <span
                        className={cn(
                          'text-[10px] font-medium',
                          thinkMode === mode
                            ? 'text-violet-300'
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
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-xs text-zinc-400">
                <input
                  type="checkbox"
                  checked={allowSpeculativeMoves}
                  onChange={(e) => setAllowSpeculativeMoves(e.target.checked)}
                  className="rounded border-zinc-600 bg-transparent text-violet-500"
                />
                Speculative moves
              </label>
              <label className="flex items-center gap-2 text-xs text-zinc-400">
                <input
                  type="checkbox"
                  checked={autoStartOnReady}
                  onChange={(e) => setAutoStartOnReady(e.target.checked)}
                  className="rounded border-zinc-600 bg-transparent text-violet-500"
                />
                Auto-start
              </label>
            </div>
          </div>
        </CollapsibleSection>

        {/* System Prompt */}
        <CollapsibleSection
          title="System Prompt"
          icon={WandSparkles}
          isOpen={expandedSection === 'prompt'}
          onToggle={() => toggleSection('prompt')}
        >
          <div className="space-y-3">
            <textarea
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="Give your agents a personality..."
              className="h-24 w-full resize-none rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm placeholder:text-zinc-600"
            />
            <div className="flex flex-wrap gap-2">
              {quickPrompts.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setSystemPrompt(p.prompt)}
                  className="rounded-full border border-white/[0.08] px-3 py-1 text-[10px] text-zinc-400 hover:border-violet-500/50 hover:text-violet-300"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </CollapsibleSection>

        {/* API Keys */}
        <CollapsibleSection
          title="API Keys"
          icon={KeyRound}
          isOpen={expandedSection === 'keys'}
          onToggle={() => toggleSection('keys')}
          badge={`${Object.values(keyStatus).filter((k) => k.hasKey).length} configured`}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            {PROVIDER_CATALOG.map((provider) => {
              const status = keyStatus[provider.id]
              return (
                <div
                  key={provider.id}
                  className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <Image
                      src={provider.iconUrl}
                      alt=""
                      width={20}
                      height={20}
                      className="h-5 w-5 rounded"
                    />
                    <span className="text-sm text-zinc-200">
                      {provider.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {status.hasKey ? (
                      <>
                        <span className="text-[10px] text-emerald-400">
                          {status.maskedKey?.slice(0, 8) ?? '••••••'}...
                        </span>
                        <button
                          onClick={() => handleClearKey(provider.id)}
                          className="rounded p-1 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => openKeyModal(provider.id)}
                        className="flex items-center gap-1 rounded bg-amber-500/10 px-2 py-1 text-[10px] text-amber-400 hover:bg-amber-500/20"
                      >
                        <Plus className="h-3 w-3" /> Add
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </CollapsibleSection>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={handleSaveProfile}
          disabled={busy || !authToken}
        >
          <Save className="mr-1.5 h-3.5 w-3.5" /> Save
        </Button>
        <Button
          className="bg-violet-500 text-violet-950 hover:bg-violet-400"
          size="sm"
          onClick={handleStartBattle}
          disabled={!canStart || busy || !authToken}
        >
          {busy ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="mr-1.5 h-3.5 w-3.5" />
          )}
          Start Battle
        </Button>
      </div>

      {/* Recent Battles */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-zinc-400">
          <Clapperboard className="h-4 w-4" />
          <span className="text-sm font-medium">Recent Battles</span>
        </div>
        {(battles ?? []).length === 0 ? (
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] py-8 text-center">
            <Swords className="mx-auto h-8 w-8 text-zinc-600" />
            <p className="mt-2 text-sm text-zinc-500">No battles yet</p>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {(battles ?? []).map((battle) => (
              <div
                key={battle._id}
                className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-zinc-300">
                    {battle.whiteModel.split('-')[0]}
                  </span>
                  <span className="text-zinc-600">vs</span>
                  <span className="text-xs font-medium text-zinc-300">
                    {battle.blackModel.split('-')[0]}
                  </span>
                </div>
                <span
                  className={cn(
                    'rounded px-2 py-0.5 text-[10px] uppercase',
                    battle.status === 'completed'
                      ? 'bg-emerald-500/10 text-emerald-400'
                      : battle.status === 'running'
                        ? 'bg-blue-500/10 text-blue-400'
                        : 'bg-zinc-700 text-zinc-400'
                  )}
                >
                  {battle.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Key Modal */}
      <Modal
        open={keyModalOpen}
        title={`${selectedProviderForKey ? getProvider(selectedProviderForKey)?.name : ''} API Key`}
        description="Enter your API key. It stays local and is never sent to our servers."
        onClose={() => setKeyModalOpen(false)}
      >
        <div className="space-y-4">
          <input
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="sk-..."
            className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setKeyModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveKey} disabled={!keyInput.trim() || busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Key'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Toasts */}
      {success && <Toast message={success} type="success" />}
      {error && <Toast message={error} type="error" />}
    </div>
  )
}

function CollapsibleSection({
  title,
  icon: Icon,
  isOpen,
  onToggle,
  children,
  badge,
}: {
  title: string
  icon: React.ElementType
  isOpen: boolean
  onToggle: () => void
  children: React.ReactNode
  badge?: string
}) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02]">
      <button
        onClick={onToggle}
        className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-white/[0.02]"
      >
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-zinc-400" />
          <span className="text-sm font-medium text-zinc-200">{title}</span>
          {badge && (
            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-400">
              {badge}
            </span>
          )}
        </div>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-zinc-500" />
        ) : (
          <ChevronDown className="h-4 w-4 text-zinc-500" />
        )}
      </button>
      {isOpen && (
        <div className="border-t border-white/[0.06] bg-black/20 p-4">
          {children}
        </div>
      )}
    </div>
  )
}

function AgentCard({
  label,
  color,
  provider,
  model,
  onProviderChange,
  onModelChange,
  hasKey,
  onConfigureKey,
  isOpen,
  onToggleDropdown,
}: {
  label: string
  color: 'white' | 'black'
  provider: AIProviderId
  model: string
  onProviderChange: (p: AIProviderId) => void
  onModelChange: (m: string) => void
  hasKey: boolean
  onConfigureKey: () => void
  isOpen: boolean
  onToggleDropdown: (open: boolean) => void
}) {
  const isWhite = color === 'white'
  const providerInfo = getProvider(provider)
  const models = providerInfo?.models ?? []

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-xl border p-4',
        isWhite
          ? 'border-white/10 bg-gradient-to-br from-white/5 to-transparent'
          : 'border-zinc-700 bg-gradient-to-br from-zinc-800/50 to-transparent'
      )}
    >
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-lg text-sm font-black',
              isWhite ? 'bg-white text-zinc-900' : 'bg-zinc-700 text-zinc-100'
            )}
          >
            {label[0]}
          </div>
          <span className="text-sm font-medium text-zinc-300">
            {label} Agent
          </span>
        </div>
        {!hasKey && (
          <button
            onClick={onConfigureKey}
            className="flex items-center gap-1 rounded bg-amber-500/10 px-2 py-1 text-[10px] text-amber-400 hover:bg-amber-500/20"
          >
            <Unplug className="h-3 w-3" /> Setup
          </button>
        )}
      </div>

      {/* Provider Dropdown */}
      <div className="mb-2">
        <label className="mb-1.5 block text-[10px] uppercase tracking-wider text-zinc-500">
          Provider
        </label>
        <div className="relative">
          <button
            onClick={() => onToggleDropdown(!isOpen)}
            className="flex w-full items-center justify-between rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm"
          >
            <span className="flex items-center gap-2">
              {providerInfo && (
                <Image
                  src={providerInfo.iconUrl}
                  alt=""
                  width={16}
                  height={16}
                  className="h-4 w-4 rounded"
                />
              )}
              {providerInfo?.name}
            </span>
            <ChevronDown className="h-4 w-4 text-zinc-500" />
          </button>
          {isOpen && (
            <div className="absolute z-10 mt-1 w-full rounded-lg border border-white/[0.08] bg-zinc-900 py-1 shadow-xl">
              {PROVIDER_CATALOG.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    onProviderChange(p.id)
                    onToggleDropdown(false)
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-zinc-300 hover:bg-white/[0.04]"
                >
                  <Image
                    src={p.iconUrl}
                    alt=""
                    width={16}
                    height={16}
                    className="h-4 w-4 rounded"
                  />
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Model Dropdown */}
      <div className="mb-2">
        <label className="mb-1.5 block text-[10px] uppercase tracking-wider text-zinc-500">
          Model
        </label>
        <div className="relative">
          <button
            onClick={() => hasKey && onToggleDropdown(!isOpen)}
            disabled={!hasKey}
            className={cn(
              'flex w-full items-center justify-between rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm',
              !hasKey && 'opacity-50 cursor-not-allowed'
            )}
          >
            <span className="truncate">{model || 'Select model'}</span>
            <ChevronDown className="h-4 w-4 text-zinc-500" />
          </button>
          {isOpen && hasKey && (
            <div className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-white/[0.08] bg-zinc-900 py-1 shadow-xl">
              {models.map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    onModelChange(m)
                    onToggleDropdown(false)
                  }}
                  className="block w-full px-3 py-2 text-left text-sm text-zinc-300 hover:bg-white/[0.04]"
                >
                  {m}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 text-[10px]">
        {hasKey ? (
          <>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span className="text-emerald-400">Ready</span>
          </>
        ) : (
          <>
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            <span className="text-amber-400">Configure API key</span>
          </>
        )}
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
        'fixed bottom-4 right-4 rounded-lg border px-4 py-3 text-sm animate-in fade-in slide-in-from-bottom-2',
        type === 'success'
          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
          : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
      )}
    >
      {message}
    </div>
  )
}

// Icon components
function Settings2({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M12 3v6l4 2" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 15v6" />
      <path d="M9 6V3" />
      <path d="M15 6V3" />
      <path d="M9 18v3" />
      <path d="M15 18v3" />
    </svg>
  )
}
