'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useQuery } from 'convex/react'
import {
  Activity,
  Calendar,
  Clock,
  Gamepad2,
  Play,
  Plus,
  Search,
  Swords,
  Timer,
  Trophy,
  Users,
  Zap,
} from 'lucide-react'

import { useAuth } from '@/components/auth/auth-provider'
import { CreateMatchModal } from '@/components/modals/create-match-modal'
import { JoinMatchModal } from '@/components/modals/join-match-modal'
import { Button } from '@/components/ui/button'
import { api } from '@chess/convex'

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
    <div className="space-y-8">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-emerald-500/[0.08] via-white/[0.04] to-transparent p-6 md:p-8">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-emerald-500/5 via-transparent to-transparent" />

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/15">
                <Swords className="h-6 w-6 text-emerald-400" />
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.2em] text-emerald-400/80">
                  Dashboard
                </p>
                <h2 className="text-2xl font-bold text-zinc-100">
                  Welcome Back
                </h2>
              </div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-zinc-400">
              Ready to play? Start a quick game, join a tournament, or configure
              a custom match. Your recent games are just a click away.
            </p>
          </div>

          {/* Quick Stats */}
          <div className="mt-6 grid grid-cols-3 gap-3 lg:mt-0">
            <StatPill
              icon={Gamepad2}
              label="Matches"
              value={overview?.stats.totalMatches ?? 0}
            />
            <StatPill
              icon={Activity}
              label="Active"
              value={overview?.stats.activeMatches ?? 0}
              highlight
            />
            <StatPill
              icon={Zap}
              label="Moves"
              value={overview?.stats.totalMoves ?? 0}
            />
          </div>
        </div>
      </section>

      {/* Quick Actions */}
      <section className="grid gap-3 sm:grid-cols-3">
        <QuickAction
          icon={Play}
          title="Quick Game"
          description="Start a live 5+3 match"
          accent
          onClick={() => setCreateOpen(true)}
        />
        <QuickAction
          icon={Search}
          title="Join Match"
          description="Enter a match code"
          onClick={() => setJoinOpen(true)}
        />
        <QuickAction
          icon={Swords}
          title="Custom Setup"
          description="Configure variant and clocks"
          onClick={() => router.push('/play')}
        />
      </section>

      {/* Tournaments Banner */}
      <section
        className="group relative overflow-hidden rounded-xl border border-violet-500/20 bg-gradient-to-r from-violet-500/[0.06] to-transparent p-5 cursor-pointer hover:border-violet-500/40 transition-all duration-200"
        onClick={() => router.push('/tournaments')}
      >
        <div className="absolute right-4 top-1/2 -translate-y-1/2 opacity-10 group-hover:opacity-20 transition-opacity">
          <Trophy className="h-24 w-24 text-violet-400" />
        </div>
        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-500/20">
              <Trophy className="h-5 w-5 text-violet-400" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-zinc-100">
                Tournaments
              </h3>
              <p className="text-sm text-zinc-400">
                Create bracket events, Swiss ladders, or round-robin leagues
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="border-violet-500/30 text-violet-300 hover:bg-violet-500/10"
          >
            Browse
          </Button>
        </div>
      </section>

      {/* Recent Matches */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-medium uppercase tracking-wider text-zinc-500">
            <Clock className="h-4 w-4" />
            Recent Matches
          </h2>
          {overview && overview.recentMatches.length > 0 && (
            <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-xs text-zinc-400">
              {overview.recentMatches.length}
            </span>
          )}
        </div>

        {overview === undefined ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.02] py-12 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/[0.04]">
              <Activity className="h-8 w-8 text-zinc-600" />
            </div>
            <p className="text-sm text-zinc-500">Loading your matches...</p>
          </div>
        ) : overview.recentMatches.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.02] py-12 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/[0.04]">
              <Swords className="h-8 w-8 text-zinc-600" />
            </div>
            <p className="text-sm text-zinc-500">No matches yet</p>
            <p className="mt-1 text-xs text-zinc-600">
              Start a quick game to get playing
            </p>
            <Button
              className="mt-4 bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
              onClick={() => setCreateOpen(true)}
            >
              <Play className="mr-2 h-4 w-4" />
              Start Playing
            </Button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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

function StatPill({
  icon: Icon,
  label,
  value,
  highlight,
}: {
  icon: React.ElementType
  label: string
  value: number
  highlight?: boolean
}) {
  return (
    <div
      className={[
        'flex items-center gap-3 rounded-xl border px-4 py-3',
        highlight
          ? 'border-emerald-500/30 bg-emerald-500/5'
          : 'border-white/[0.06] bg-white/[0.02]',
      ].join(' ')}
    >
      <div
        className={[
          'flex h-8 w-8 items-center justify-center rounded-lg',
          highlight ? 'bg-emerald-500/20' : 'bg-white/[0.04]',
        ].join(' ')}
      >
        <Icon
          className={[
            'h-4 w-4',
            highlight ? 'text-emerald-400' : 'text-zinc-400',
          ].join(' ')}
        />
      </div>
      <div>
        <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
          {label}
        </p>
        <p
          className={[
            'text-lg font-bold',
            highlight ? 'text-emerald-400' : 'text-zinc-100',
          ].join(' ')}
        >
          {value}
        </p>
      </div>
    </div>
  )
}

function QuickAction({
  icon: Icon,
  title,
  description,
  accent,
  onClick,
}: {
  icon: React.ElementType
  title: string
  description: string
  accent?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'group flex flex-col rounded-xl border p-4 text-left transition-all duration-200',
        accent
          ? 'border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/50 hover:bg-emerald-500/10'
          : 'border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12] hover:bg-white/[0.04]',
      ].join(' ')}
    >
      <div
        className={[
          'mb-3 flex h-10 w-10 items-center justify-center rounded-lg',
          accent ? 'bg-emerald-500/20' : 'bg-white/[0.04]',
        ].join(' ')}
      >
        <Icon
          className={[
            'h-5 w-5',
            accent
              ? 'text-emerald-400'
              : 'text-zinc-400 group-hover:text-zinc-300',
          ].join(' ')}
        />
      </div>
      <h3
        className={[
          'font-semibold',
          accent ? 'text-emerald-400' : 'text-zinc-100',
        ].join(' ')}
      >
        {title}
      </h3>
      <p className="mt-1 text-sm text-zinc-500">{description}</p>
    </button>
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
  const isActive =
    match.gameStatus === 'playing' || match.gameStatus === 'pending'

  return (
    <div className="group relative overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 transition-all duration-200 hover:border-white/[0.12] hover:bg-white/[0.04]">
      {/* Status indicator */}
      {isActive && (
        <div className="absolute right-3 top-3 flex items-center gap-1.5">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {/* Badges */}
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={[
                'rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                isActive
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-white/[0.06] text-zinc-400',
              ].join(' ')}
            >
              {match.gameStatus}
            </span>
            <span className="rounded-md bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium uppercase text-zinc-500">
              {match.variant}
            </span>
          </div>

          {/* Opponent */}
          <p className="mt-3 truncate font-semibold text-zinc-100">
            vs {match.opponent ?? 'Waiting for opponent'}
          </p>

          {/* Meta */}
          <div className="mt-2 flex items-center gap-3 text-xs text-zinc-500">
            <span className="flex items-center gap-1">
              <Users className="h-3 w-3" />
              {match.role}
            </span>
            <span className="flex items-center gap-1">
              <Timer className="h-3 w-3" />
              {match.moveCount} moves
            </span>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
        <span className="flex items-center gap-1.5 text-xs text-zinc-600">
          <Clock className="h-3 w-3" />
          {formatRelativeTime(match.updatedAt)}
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
