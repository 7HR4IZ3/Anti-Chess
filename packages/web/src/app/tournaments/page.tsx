'use client'

import { useMutation, useQuery } from 'convex/react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import {
  Calendar,
  Clock,
  Plus,
  RefreshCcw,
  Trophy,
  Users,
  Zap,
} from 'lucide-react'

import { useAuth } from '@/components/auth/auth-provider'
import { Button } from '@/components/ui/button'
import { api } from '@chess/convex'

type TournamentFormat = 'single_elimination' | 'swiss' | 'round_robin'

const formatOptions: Array<{
  value: TournamentFormat
  label: string
  icon: string
}> = [
  { value: 'single_elimination', label: 'Single Elimination', icon: 'bracket' },
  { value: 'swiss', label: 'Swiss System', icon: 'ladder' },
  { value: 'round_robin', label: 'Round Robin', icon: 'loop' },
]

const timeControlPresets = [
  { value: '1+0', label: 'Bullet' },
  { value: '3+2', label: 'Blitz' },
  { value: '5+3', label: 'Blitz' },
  { value: '10+0', label: 'Rapid' },
  { value: '15+10', label: 'Rapid' },
  { value: '30+0', label: 'Classical' },
]

export default function TournamentsPage() {
  const router = useRouter()
  const { authToken } = useAuth()

  const tournaments = useQuery(
    api.tournaments.listTournaments,
    authToken ? { authToken, limit: 40 } : 'skip'
  )

  const createTournament = useMutation(api.tournaments.createTournament)
  const joinTournament = useMutation(api.tournaments.joinTournament)
  const leaveTournament = useMutation(api.tournaments.leaveTournament)

  const [name, setName] = useState('')
  const [format, setFormat] = useState<TournamentFormat>('single_elimination')
  const [maxParticipants, setMaxParticipants] = useState(32)
  const [allowAgents, setAllowAgents] = useState(true)
  const [timeControl, setTimeControl] = useState('3+2')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const resetForm = () => {
    setName('')
    setDescription('')
    setFormat('single_elimination')
    setMaxParticipants(32)
    setAllowAgents(true)
    setTimeControl('3+2')
  }

  return (
    <div className="space-y-8">
      {/* Hero Header */}
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-emerald-500/[0.08] via-white/[0.04] to-transparent p-6 md:p-8">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-emerald-500/5 via-transparent to-transparent" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/15">
              <Trophy className="h-6 w-6 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-emerald-400/80">
                Tournament Hub
              </p>
              <h2 className="text-2xl font-bold text-zinc-100">
                Create & Compete
              </h2>
            </div>
          </div>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400">
            Build bracket events, Swiss ladders, and round-robin leagues. Invite
            players or add AI agents to create unique competitive experiences.
          </p>
        </div>
      </section>

      {/* Create Tournament Form */}
      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.04]">
              <Plus className="h-4 w-4 text-zinc-400" />
            </div>
            <h3 className="text-base font-semibold text-zinc-200">
              Create Tournament
            </h3>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={resetForm}
            className="text-zinc-500 hover:text-zinc-300"
          >
            <RefreshCcw className="mr-1.5 h-3.5 w-3.5" />
            Reset
          </Button>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {/* Name */}
          <div className="space-y-2">
            <label className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Tournament Name
            </label>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Enter tournament name"
              className="w-full rounded-lg border border-white/[0.08] bg-black/20 px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 transition-colors focus:border-emerald-500/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
            />
          </div>

          {/* Format */}
          <div className="space-y-2">
            <label className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Format
            </label>
            <div className="grid grid-cols-3 gap-2">
              {formatOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFormat(option.value)}
                  className={[
                    'rounded-lg border px-3 py-2.5 text-center text-sm font-medium transition-all duration-200',
                    format === option.value
                      ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                      : 'border-white/[0.08] bg-black/20 text-zinc-400 hover:border-white/[0.15] hover:text-zinc-300',
                  ].join(' ')}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* Time Control */}
          <div className="space-y-2">
            <label className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Time Control
            </label>
            <div className="flex flex-wrap gap-2">
              {timeControlPresets.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setTimeControl(preset.value)}
                  className={[
                    'rounded-lg border px-3 py-2 text-sm font-medium transition-all duration-200',
                    timeControl === preset.value
                      ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                      : 'border-white/[0.08] bg-black/20 text-zinc-400 hover:border-white/[0.15] hover:text-zinc-300',
                  ].join(' ')}
                >
                  {preset.value}
                </button>
              ))}
            </div>
          </div>

          {/* Max Participants */}
          <div className="space-y-2">
            <label className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Max Participants
            </label>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={4}
                max={256}
                step={4}
                value={maxParticipants}
                onChange={(event) =>
                  setMaxParticipants(Number(event.target.value))
                }
                className="flex-1 accent-emerald-500"
              />
              <span className="w-16 rounded-lg border border-white/[0.08] bg-black/20 px-3 py-2 text-center text-sm font-medium text-zinc-200">
                {maxParticipants}
              </span>
            </div>
          </div>
        </div>

        {/* Description */}
        <div className="mt-5 space-y-2">
          <label className="text-xs font-medium uppercase tracking-wider text-zinc-500">
            Description <span className="text-zinc-600">(optional)</span>
          </label>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Describe your tournament, rules, prizes, or any special instructions..."
            rows={3}
            className="w-full rounded-lg border border-white/[0.08] bg-black/20 px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 transition-colors focus:border-emerald-500/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
          />
        </div>

        {/* Options */}
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-white/[0.08] bg-black/20 px-4 py-2.5 transition-colors hover:border-white/[0.12]">
            <input
              type="checkbox"
              checked={allowAgents}
              onChange={(event) => setAllowAgents(event.target.checked)}
              className="h-4 w-4 rounded border-zinc-600 bg-transparent text-emerald-500 focus:ring-emerald-500/40"
            />
            <span className="text-sm text-zinc-300">Allow AI agents</span>
          </label>
        </div>

        {/* Submit */}
        <div className="mt-6 flex items-center gap-3">
          <Button
            className="bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
            disabled={creating || !authToken || !name.trim()}
            onClick={async () => {
              if (!authToken) return

              setCreating(true)
              setError('')
              setSuccess('')

              try {
                const created = await createTournament({
                  authToken,
                  name,
                  format,
                  maxParticipants,
                  allowAgents,
                  timeControl,
                  description,
                })

                setSuccess('Tournament created!')
                router.push(`/tournaments/${created.tournamentId}`)
              } catch (createError) {
                setError(
                  createError instanceof Error
                    ? createError.message
                    : 'Failed to create tournament'
                )
              } finally {
                setCreating(false)
              }
            }}
          >
            {creating ? (
              <>
                <RefreshCcw className="h-4 w-4 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                Create Tournament
              </>
            )}
          </Button>
        </div>

        {error && (
          <p className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
            {error}
          </p>
        )}
      </section>

      {/* Tournament List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium uppercase tracking-wider text-zinc-500">
            Active & Upcoming
          </h3>
          <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-xs text-zinc-400">
            {tournaments?.length ?? 0}
          </span>
        </div>

        {(tournaments ?? []).length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.02] py-12 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/[0.04]">
              <Trophy className="h-8 w-8 text-zinc-600" />
            </div>
            <p className="text-sm text-zinc-500">No tournaments yet</p>
            <p className="mt-1 text-xs text-zinc-600">
              Create one above to get started
            </p>
          </div>
        ) : (
          <div className="grid gap-3">
            {(tournaments ?? []).map((tournament) => (
              <TournamentCard
                key={tournament.tournamentId}
                tournament={tournament}
                authToken={authToken}
                busyId={busyId}
                onJoin={async () => {
                  if (!authToken) return
                  setBusyId(tournament.tournamentId)
                  setError('')
                  setSuccess('')
                  try {
                    await joinTournament({
                      authToken,
                      tournamentId: tournament.tournamentId,
                    })
                  } catch (joinError) {
                    setError(
                      joinError instanceof Error
                        ? joinError.message
                        : 'Failed to join'
                    )
                  } finally {
                    setBusyId(null)
                  }
                }}
                onLeave={async () => {
                  if (!authToken) return
                  setBusyId(tournament.tournamentId)
                  setError('')
                  setSuccess('')
                  try {
                    await leaveTournament({
                      authToken,
                      tournamentId: tournament.tournamentId,
                    })
                  } catch (leaveError) {
                    setError(
                      leaveError instanceof Error
                        ? leaveError.message
                        : 'Failed to leave'
                    )
                  } finally {
                    setBusyId(null)
                  }
                }}
                onOpen={() =>
                  router.push(`/tournaments/${tournament.tournamentId}`)
                }
              />
            ))}
          </div>
        )}
      </section>

      {success && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">
          {success}
        </p>
      )}
    </div>
  )
}

function TournamentCard({
  tournament,
  authToken,
  busyId,
  onJoin,
  onLeave,
  onOpen,
}: {
  tournament: {
    tournamentId: string
    name: string
    format: TournamentFormat
    status: 'upcoming' | 'live' | 'completed'
    maxParticipants: number
    participantCount: number
    joined: boolean
    allowAgents: boolean
    startAt?: number
    timeControl?: string
    createdAt: number
  }
  authToken: string | null
  busyId: string | null
  onJoin: () => void
  onLeave: () => void
  onOpen: () => void
}) {
  const isLive = tournament.status === 'live'
  const isUpcoming = tournament.status === 'upcoming'
  const isFull = tournament.participantCount >= tournament.maxParticipants

  return (
    <div className="group relative overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 transition-all duration-200 hover:border-white/[0.12] hover:bg-white/[0.04]">
      {/* Status indicator */}
      {isLive && (
        <div className="absolute right-4 top-4 flex items-center gap-1.5">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span className="text-[10px] font-medium uppercase tracking-wider text-emerald-400">
            Live
          </span>
        </div>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          {/* Badges */}
          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
              {formatLabel(tournament.format)}
            </span>
            {tournament.allowAgents && (
              <span className="rounded-md bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-violet-400">
                +Agents
              </span>
            )}
          </div>

          {/* Name */}
          <Link
            href={`/tournaments/${tournament.tournamentId}`}
            className="block text-lg font-semibold text-zinc-100 transition-colors hover:text-emerald-400"
          >
            {tournament.name}
          </Link>

          {/* Meta */}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              {tournament.participantCount}/{tournament.maxParticipants} players
            </span>
            {tournament.timeControl && (
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                {tournament.timeControl}
              </span>
            )}
            {tournament.startAt && (
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                {formatDate(tournament.startAt)}
              </span>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex shrink-0 gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onOpen}
            className="border-white/[0.08] text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-100"
          >
            Open
          </Button>
          {tournament.joined ? (
            <Button
              variant="outline"
              size="sm"
              disabled={
                busyId === tournament.tournamentId || !authToken || !isUpcoming
              }
              onClick={onLeave}
              className="border-rose-500/30 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
            >
              {busyId === tournament.tournamentId ? 'Leaving...' : 'Leave'}
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={
                busyId === tournament.tournamentId ||
                !authToken ||
                !isUpcoming ||
                isFull
              }
              onClick={onJoin}
              className="bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
            >
              {isFull
                ? 'Full'
                : busyId === tournament.tournamentId
                  ? 'Joining...'
                  : 'Join'}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

function formatLabel(format: TournamentFormat) {
  if (format === 'single_elimination') return 'Bracket'
  if (format === 'round_robin') return 'Round Robin'
  return 'Swiss'
}

function formatDate(timestamp: number) {
  const date = new Date(timestamp)
  const now = new Date()
  const diffMs = date.getTime() - now.getTime()
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))

  if (diffHours < 0) return 'Started'
  if (diffHours < 1) return 'Soon'
  if (diffHours < 24) return `${diffHours}h`
  if (diffHours < 48) return 'Tomorrow'
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
