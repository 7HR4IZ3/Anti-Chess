'use client'

import { useMutation, useQuery } from 'convex/react'
import { useParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import {
  Calendar,
  Clock,
  Crown,
  Grid3X3,
  List,
  Plus,
  Bot,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react'

import { useAuth } from '@/components/auth/auth-provider'
import { Button } from '@/components/ui/button'
import { api } from '@chess/convex'
import type { Id } from '@chess/convex'

type ViewMode = 'bracket' | 'standings'

export default function TournamentDetailPage() {
  const { authToken } = useAuth()
  const params = useParams<{ id: string }>()
  const tournamentId = params.id

  const data = useQuery(
    api.tournaments.getTournament,
    authToken && tournamentId ? { authToken, tournamentId } : 'skip'
  )

  const joinTournament = useMutation(api.tournaments.joinTournament)
  const leaveTournament = useMutation(api.tournaments.leaveTournament)
  const addAgent = useMutation(api.tournaments.addAgent)
  const removeAgent = useMutation(api.tournaments.removeAgent)

  const [viewMode, setViewMode] = useState<ViewMode>('bracket')
  const [agentName, setAgentName] = useState('')
  const [agentProvider, setAgentProvider] = useState('')
  const [agentModel, setAgentModel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const canJoin = useMemo(() => {
    if (!data) return false
    return (
      !data.joined &&
      data.tournament.status === 'upcoming' &&
      data.tournament.participantCount < data.tournament.maxParticipants
    )
  }, [data])

  if (!data) {
    return (
      <div className="flex min-h-[200px] items-center justify-center">
        <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-5 py-3 text-sm text-zinc-400">
          <div className="h-4 w-4 animate-spin rounded-full border border-zinc-600 border-t-emerald-500" />
          Loading tournament...
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-white/[0.04] to-white/[0.01] p-5 md:p-6">
        <div className="absolute right-0 top-0 p-6 opacity-10">
          <Trophy className="h-32 w-32 text-emerald-500" />
        </div>

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl">
            {/* Badges */}
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-white/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                {formatLabel(data.tournament.format)}
              </span>
              <StatusBadge status={data.tournament.status} />
              {data.canManage && (
                <span className="rounded-md bg-amber-500/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                  <Crown className="mr-1 inline h-3 w-3" />
                  Manager
                </span>
              )}
            </div>

            {/* Title */}
            <h1 className="text-2xl font-bold text-zinc-100 md:text-3xl">
              {data.tournament.name}
            </h1>

            {/* Description */}
            {data.tournament.description ? (
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                {data.tournament.description}
              </p>
            ) : null}

            {/* Meta */}
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-zinc-500">
              <span className="flex items-center gap-1.5">
                <Users className="h-4 w-4" />
                {data.tournament.participantCount}/
                {data.tournament.maxParticipants} players
              </span>
              {data.tournament.timeControl && (
                <span className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4" />
                  {data.tournament.timeControl}
                </span>
              )}
              {data.tournament.startAt && (
                <span className="flex items-center gap-1.5">
                  <Calendar className="h-4 w-4" />
                  {new Date(data.tournament.startAt).toLocaleDateString(
                    'en-US',
                    {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    }
                  )}
                </span>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex shrink-0 gap-2">
            {data.joined ? (
              <Button
                variant="outline"
                disabled={busy || !authToken || !canLeave(data)}
                onClick={async () => {
                  if (!authToken) return
                  setBusy(true)
                  setError('')
                  setSuccess('')
                  try {
                    await leaveTournament({ authToken, tournamentId })
                    setSuccess('You left the tournament.')
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Failed to leave')
                  } finally {
                    setBusy(false)
                  }
                }}
                className="border-rose-500/30 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
              >
                {busy ? 'Leaving...' : 'Leave'}
              </Button>
            ) : (
              <Button
                className="bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
                disabled={busy || !authToken || !canJoin}
                onClick={async () => {
                  if (!authToken) return
                  setBusy(true)
                  setError('')
                  setSuccess('')
                  try {
                    await joinTournament({ authToken, tournamentId })
                    setSuccess('You joined the tournament!')
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Failed to join')
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                {busy ? 'Joining...' : 'Join Tournament'}
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* View Toggle */}
      <section className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setViewMode('bracket')}
          className={[
            'flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all duration-200',
            viewMode === 'bracket'
              ? 'bg-emerald-500/15 text-emerald-400'
              : 'text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-300',
          ].join(' ')}
        >
          <Grid3X3 className="h-4 w-4" />
          Bracket Tree
        </button>
        <button
          type="button"
          onClick={() => setViewMode('standings')}
          className={[
            'flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all duration-200',
            viewMode === 'standings'
              ? 'bg-emerald-500/15 text-emerald-400'
              : 'text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-300',
          ].join(' ')}
        >
          <List className="h-4 w-4" />
          Standings
        </button>
      </section>

      {/* Bracket / Standings View */}
      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        {viewMode === 'bracket' ? (
          data.bracket ? (
            <BracketView rounds={data.bracket} />
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/[0.04]">
                <Grid3X3 className="h-8 w-8 text-zinc-600" />
              </div>
              <p className="text-sm text-zinc-400">Bracket view</p>
              <p className="mt-1 text-xs text-zinc-600">
                Available for single elimination tournaments
              </p>
            </div>
          )
        ) : (
          <StandingsView standings={data.standings} />
        )}
      </section>

      {/* Participants */}
      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-semibold text-zinc-200">
            <Users className="h-5 w-5 text-zinc-400" />
            Participants
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-xs text-zinc-400">
              {data.standings.length}
            </span>
          </h3>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.standings.map((entry, index) => (
            <div
              key={entry.participantId}
              className="group relative overflow-hidden rounded-lg border border-white/[0.06] bg-black/20 p-3 transition-all duration-200 hover:border-white/[0.12]"
            >
              {/* Rank indicator */}
              {index < 3 && (
                <div className="absolute right-2 top-2">
                  {index === 0 && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-[10px] font-bold text-amber-400">
                      1
                    </span>
                  )}
                  {index === 1 && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-400/20 text-[10px] font-bold text-zinc-400">
                      2
                    </span>
                  )}
                  {index === 2 && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-500/20 text-[10px] font-bold text-orange-400">
                      3
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/[0.04] text-sm font-semibold text-zinc-300">
                  {entry.entryType === 'agent' ? (
                    <Bot className="h-5 w-5 text-violet-400" />
                  ) : (
                    entry.displayName.charAt(0).toUpperCase()
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-zinc-100">
                    {entry.displayName}
                  </p>
                  <p className="flex items-center gap-2 text-xs text-zinc-500">
                    <span className="font-semibold text-emerald-400">
                      {entry.points.toFixed(1)} pts
                    </span>
                    <span>•</span>
                    <span>
                      {entry.wins}W-{entry.draws}D-{entry.losses}L
                    </span>
                  </p>
                </div>
              </div>

              {data.canManage && entry.entryType === 'agent' && (
                <button
                  type="button"
                  className="mt-2 w-full rounded border border-rose-500/20 bg-rose-500/5 py-1.5 text-xs text-rose-400 transition-colors hover:bg-rose-500/10"
                  onClick={async () => {
                    if (!authToken) return
                    setBusy(true)
                    setError('')
                    setSuccess('')
                    try {
                      await removeAgent({
                        authToken,
                        tournamentId,
                        participantId:
                          entry.participantId as Id<'tournamentParticipants'>,
                      })
                      setSuccess('Agent removed.')
                    } catch (e) {
                      setError(
                        e instanceof Error ? e.message : 'Failed to remove'
                      )
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  <Trash2 className="mr-1 inline h-3 w-3" />
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Add Agent Form */}
        {data.canManage && data.tournament.allowAgents && (
          <div className="mt-5 rounded-lg border border-white/[0.08] bg-black/20 p-4">
            <h4 className="mb-3 flex items-center gap-2 text-sm font-medium text-zinc-200">
              <Bot className="h-4 w-4 text-violet-400" />
              Add AI Agent
            </h4>
            <div className="grid gap-3 md:grid-cols-3">
              <input
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                placeholder="Agent name (e.g. Stockfish)"
                className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600"
              />
              <input
                value={agentProvider}
                onChange={(e) => setAgentProvider(e.target.value)}
                placeholder="Provider (optional)"
                className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600"
              />
              <input
                value={agentModel}
                onChange={(e) => setAgentModel(e.target.value)}
                placeholder="Model (optional)"
                className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600"
              />
            </div>
            <Button
              className="mt-3 bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
              disabled={busy || !authToken || !agentName.trim()}
              onClick={async () => {
                if (!authToken) return
                setBusy(true)
                setError('')
                setSuccess('')
                try {
                  await addAgent({
                    authToken,
                    tournamentId,
                    agentName,
                    agentProvider,
                    agentModel,
                  })
                  setAgentName('')
                  setAgentProvider('')
                  setAgentModel('')
                  setSuccess('Agent added!')
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Failed to add')
                } finally {
                  setBusy(false)
                }
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Add Agent
            </Button>
          </div>
        )}
      </section>

      {/* Notifications */}
      {success && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {success}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}
    </div>
  )
}

function StatusBadge({
  status,
}: {
  status: 'upcoming' | 'live' | 'completed'
}) {
  if (status === 'live') {
    return (
      <span className="flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
        Live
      </span>
    )
  }

  if (status === 'completed') {
    return (
      <span className="rounded-md bg-zinc-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
        Completed
      </span>
    )
  }

  return (
    <span className="rounded-md bg-blue-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-blue-400">
      Upcoming
    </span>
  )
}

function BracketView({
  rounds,
}: {
  rounds: Array<{
    round: number
    name: string
    matches: Array<{
      matchId: string
      white: string
      black: string
      status: 'ready' | 'pending'
    }>
  }>
}) {
  return (
    <div className="overflow-x-auto pb-4">
      <div className="flex min-w-max gap-6">
        {rounds.map((round, roundIndex) => (
          <div key={round.round} className="w-[240px] flex-none">
            <div className="mb-3 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                {round.name}
              </p>
              <p className="mt-0.5 text-[10px] text-zinc-600">
                {round.matches.length} match
                {round.matches.length !== 1 ? 'es' : ''}
              </p>
            </div>
            <div
              className="flex flex-col"
              style={{
                rowGap: `${Math.max(16, 16 * 2 ** roundIndex)}px`,
                paddingTop: `${Math.max(0, 8 * (2 ** roundIndex - 1))}px`,
              }}
            >
              {round.matches.map((match) => (
                <div
                  key={match.matchId}
                  className="relative overflow-hidden rounded-lg border border-white/[0.08] bg-black/30"
                >
                  <div className="p-3">
                    <p className="mb-2 text-[9px] uppercase tracking-wider text-zinc-600">
                      {match.matchId}
                    </p>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between rounded bg-white/[0.03] px-2 py-1.5">
                        <span className="truncate text-sm text-zinc-200">
                          {match.white}
                        </span>
                        {match.status === 'ready' && (
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        )}
                      </div>
                      <div className="flex items-center justify-between rounded bg-white/[0.03] px-2 py-1.5">
                        <span className="truncate text-sm text-zinc-200">
                          {match.black}
                        </span>
                        {match.status === 'ready' && (
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        )}
                      </div>
                    </div>
                    <p
                      className={[
                        'mt-2 text-[10px] uppercase tracking-wider',
                        match.status === 'ready'
                          ? 'text-emerald-400'
                          : 'text-zinc-600',
                      ].join(' ')}
                    >
                      {match.status}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function StandingsView({
  standings,
}: {
  standings: Array<{
    participantId: string
    entryType: 'user' | 'agent'
    displayName: string
    points: number
    wins: number
    draws: number
    losses: number
    buchholz: number
    rank: number
    joinedAt: number
  }>
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[500px] text-sm">
        <thead>
          <tr className="border-b border-white/[0.06] text-left text-xs uppercase tracking-wider text-zinc-500">
            <th className="pb-3 pl-2 font-medium">Rank</th>
            <th className="pb-3 font-medium">Player</th>
            <th className="pb-3 font-medium">Type</th>
            <th className="pb-3 text-right font-medium">Points</th>
            <th className="pb-3 text-right font-medium">W-D-L</th>
            <th className="pb-3 pr-2 text-right font-medium">Buchholz</th>
          </tr>
        </thead>
        <tbody>
          {standings.map((row) => (
            <tr
              key={row.participantId}
              className="border-b border-white/[0.04] transition-colors hover:bg-white/[0.02]"
            >
              <td className="py-3 pl-2">
                <span
                  className={[
                    'inline-flex h-6 w-6 items-center justify-center rounded text-xs font-semibold',
                    row.rank === 1
                      ? 'bg-amber-500/20 text-amber-400'
                      : row.rank === 2
                        ? 'bg-zinc-400/20 text-zinc-400'
                        : row.rank === 3
                          ? 'bg-orange-500/20 text-orange-400'
                          : 'text-zinc-500',
                  ].join(' ')}
                >
                  {row.rank}
                </span>
              </td>
              <td className="py-3">
                <div className="flex items-center gap-2">
                  {row.entryType === 'agent' && (
                    <Bot className="h-4 w-4 text-violet-400" />
                  )}
                  <span className="font-medium text-zinc-200">
                    {row.displayName}
                  </span>
                </div>
              </td>
              <td className="py-3">
                <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[10px] uppercase text-zinc-400">
                  {row.entryType}
                </span>
              </td>
              <td className="py-3 text-right">
                <span className="font-semibold text-emerald-400">
                  {row.points.toFixed(1)}
                </span>
              </td>
              <td className="py-3 text-right text-zinc-400">
                {row.wins}-{row.draws}-{row.losses}
              </td>
              <td className="py-3 pr-2 text-right text-zinc-500">
                {row.buchholz.toFixed(1)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function formatLabel(format: 'single_elimination' | 'swiss' | 'round_robin') {
  if (format === 'single_elimination') return 'Single Elimination'
  if (format === 'round_robin') return 'Round Robin'
  return 'Swiss System'
}

function canLeave(data: {
  canManage: boolean
  tournament: { status: 'upcoming' | 'live' | 'completed' }
}) {
  return !data.canManage && data.tournament.status === 'upcoming'
}
