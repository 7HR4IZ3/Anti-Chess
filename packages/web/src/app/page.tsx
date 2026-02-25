'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useQuery } from 'convex/react'

import { useAuth } from '@/components/auth/auth-provider'
import { CreateMatchModal } from '@/components/modals/create-match-modal'
import { JoinMatchModal } from '@/components/modals/join-match-modal'
import { Button } from '@/components/ui/button'
import { api } from '@chess/convex'

const quickActions = [
  {
    title: 'Quick Game',
    description: 'Start a live 5+3 match',
    action: 'create',
  },
  {
    title: 'Join Match',
    description: 'Enter a match code',
    action: 'join',
  },
  {
    title: 'Custom Setup',
    description: 'Configure variant and clocks',
    action: 'setup',
  },
] as const

export default function LobbyPage() {
  const router = useRouter()
  const { authToken } = useAuth()
  const [createOpen, setCreateOpen] = useState(false)
  const [joinOpen, setJoinOpen] = useState(false)

  const overview = useQuery(
    api.matches.getLobbyOverview,
    authToken ? { authToken } : 'skip'
  )

  return (
    <div className="space-y-6">
      <QuickStats
        totalMatches={overview?.stats.totalMatches ?? 0}
        activeMatches={overview?.stats.activeMatches ?? 0}
        totalMoves={overview?.stats.totalMoves ?? 0}
      />

      <section className="grid gap-3 sm:grid-cols-3">
        {quickActions.map((action) => (
          <button
            key={action.title}
            type="button"
            onClick={() => {
              if (action.action === 'create') setCreateOpen(true)
              else if (action.action === 'join') setJoinOpen(true)
              else router.push('/play')
            }}
            className="group rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-left transition-all duration-200 hover:border-emerald-500/30 hover:bg-emerald-500/5"
          >
            <h3 className="font-medium text-zinc-100 group-hover:text-emerald-400">
              {action.title}
            </h3>
            <p className="mt-1 text-sm text-zinc-500">{action.description}</p>
          </button>
        ))}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-medium text-zinc-400">Recent Matches</h2>
        </div>

        {overview === undefined ? (
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-sm text-zinc-500">
            Loading your matches...
          </div>
        ) : overview.recentMatches.length === 0 ? (
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-sm text-zinc-500">
            You have no matches yet. Create one to get started.
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {overview.recentMatches.map((match) => (
              <MatchCard
                key={match.matchId}
                match={match}
                onOpen={() => router.push(`/match/${match.matchId}`)}
              />
            ))}
          </div>
        )}
      </section>

      <CreateMatchModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(matchId) => router.push(`/match/${matchId}`)}
      />
      <JoinMatchModal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        onJoin={(matchId, side) =>
          router.push(`/match/${matchId}?side=${side}`)
        }
      />
    </div>
  )
}

function QuickStats({
  totalMatches,
  activeMatches,
  totalMoves,
}: {
  totalMatches: number
  activeMatches: number
  totalMoves: number
}) {
  return (
    <div className="grid grid-cols-3 gap-3">
      <StatCard label="Matches" value={String(totalMatches)} trend="" />
      <StatCard label="Live" value={String(activeMatches)} trend="" />
      <StatCard label="Moves" value={String(totalMoves)} trend="" />
    </div>
  )
}

function StatCard({
  label,
  value,
  trend,
}: {
  label: string
  value: string
  trend: string
}) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <div className="mt-1 flex items-baseline gap-2">
        <p className="text-2xl font-semibold text-zinc-100">{value}</p>
        {trend ? (
          <span className="text-xs font-medium text-emerald-400">{trend}</span>
        ) : null}
      </div>
    </div>
  )
}

function MatchCard({
  match,
  onOpen,
}: {
  match: {
    matchId: string
    variant: string
    gameStatus: string
    role: 'white' | 'black' | 'spectator'
    moveCount: number
    currentPlayer: 'white' | 'black'
    updatedAt: number
    opponent: string | null
  }
  onOpen: () => void
}) {
  const statusColor =
    match.gameStatus === 'playing' || match.gameStatus === 'pending'
      ? 'text-emerald-400 bg-emerald-500/10'
      : 'text-zinc-300 bg-white/[0.06]'

  return (
    <div className="group rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 transition-all duration-200 hover:border-white/[0.12] hover:bg-white/[0.04]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${statusColor}`}
            >
              {match.gameStatus}
            </span>
            <span className="text-xs text-zinc-500">{match.variant}</span>
          </div>
          <p className="mt-2 truncate font-medium text-zinc-100">
            vs {match.opponent ?? 'Waiting for opponent'}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500">
            You are {match.role} • {match.moveCount} moves
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-zinc-500">
            {formatRelativeTime(match.updatedAt)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <span className="text-xs text-zinc-600">
          Turn: {match.currentPlayer}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs text-zinc-400 hover:text-zinc-100"
          onClick={onOpen}
        >
          Open
        </Button>
      </div>
    </div>
  )
}

function formatRelativeTime(timestamp: number) {
  const diffMs = Date.now() - timestamp
  const diffMinutes = Math.floor(diffMs / 60000)

  if (diffMinutes < 1) {
    return 'just now'
  }

  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`
  }

  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) {
    return `${diffHours}h ago`
  }

  const diffDays = Math.floor(diffHours / 24)
  return `${diffDays}d ago`
}
