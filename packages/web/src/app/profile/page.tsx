'use client'

import { useQuery } from 'convex/react'
import { Calendar, Gamepad2, Swords, Timer, Trophy, Users } from 'lucide-react'

import { useAuth } from '@/components/auth/auth-provider'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { api } from '@chess/convex'

export default function ProfilePage() {
  const { authToken, user } = useAuth()

  const overview = useQuery(
    api.matches.getLobbyOverview,
    authToken ? { authToken } : 'skip'
  )

  const stats = overview?.stats

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-emerald-500/[0.08] via-white/[0.04] to-transparent p-6 md:p-8">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-emerald-500/5 via-transparent to-transparent" />

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-3xl font-bold text-black">
              {user?.displayName?.charAt(0).toUpperCase() ?? 'U'}
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-emerald-400/80">
                Profile
              </p>
              <h2 className="mt-1 text-2xl font-bold text-zinc-100">
                {user?.displayName ?? 'Unknown Player'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-white/[0.08] bg-black/30 px-4 py-2">
              <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                User ID
              </p>
              <p className="mt-0.5 font-mono text-xs text-zinc-400">
                {user?._id?.slice(0, 12) ?? '-'}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Gamepad2}
          label="Total Matches"
          value={stats?.totalMatches ?? 0}
          description="Games played"
        />
        <StatCard
          icon={Swords}
          label="Active Games"
          value={stats?.activeMatches ?? 0}
          description="In progress"
          highlight
        />
        <StatCard
          icon={Timer}
          label="Total Moves"
          value={stats?.totalMoves ?? 0}
          description="All time"
        />
        <StatCard
          icon={Trophy}
          label="Completed"
          value={stats?.completedMatches ?? 0}
          description="Finished games"
        />
      </div>

      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <h3 className="mb-4 text-sm font-medium text-zinc-400">
          Quick Actions
        </h3>
        <div className="flex flex-wrap gap-3">
          <QuickAction
            href="/play"
            icon={Swords}
            label="New Game"
            description="Start a match"
          />
          <QuickAction
            href="/friends"
            icon={Users}
            label="Friends"
            description="Manage network"
          />
          <QuickAction
            href="/arena"
            icon={Gamepad2}
            label="AI Arena"
            description="Battle agents"
          />
          <QuickAction
            href="/tournaments"
            icon={Trophy}
            label="Tournaments"
            description="Compete events"
          />
        </div>
      </section>

      {overview && overview.recentMatches.length > 0 && (
        <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
          <h3 className="mb-4 text-sm font-medium text-zinc-400">
            Recent Matches
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {overview.recentMatches.slice(0, 6).map((match) => (
              <div
                key={match.matchId}
                className="group relative overflow-hidden rounded-lg border border-white/[0.06] bg-black/20 p-3 transition-all hover:border-white/[0.12] hover:bg-black/30"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-zinc-100">
                      vs {match.opponent ?? 'Open Seat'}
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                      {match.variant} · {match.moveCount} moves
                    </p>
                  </div>
                  <span
                    className={[
                      'rounded px-2 py-0.5 text-[10px] font-medium uppercase',
                      match.gameStatus === 'playing' ||
                      match.gameStatus === 'pending'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : match.gameStatus === 'checkmate'
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-white/[0.06] text-zinc-400',
                    ].join(' ')}
                  >
                    {match.gameStatus}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-zinc-600">
                    {match.role === 'white'
                      ? 'White'
                      : match.role === 'black'
                        ? 'Black'
                        : 'Spectator'}
                  </span>
                  <span className="text-xs text-zinc-600">
                    {formatRelative(match.updatedAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  description,
  highlight,
}: {
  icon: React.ElementType
  label: string
  value: string | number
  description?: string
  highlight?: boolean
}) {
  return (
    <Card
      className={[
        'border-none',
        highlight
          ? 'bg-gradient-to-br from-emerald-500/10 to-transparent'
          : 'bg-white/[0.02]',
      ].join(' ')}
    >
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-zinc-400">
          {label}
        </CardTitle>
        <Icon
          className={[
            'h-4 w-4',
            highlight ? 'text-emerald-400' : 'text-zinc-500',
          ].join(' ')}
        />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold text-zinc-100">{value}</div>
        {description && (
          <p className="text-xs text-zinc-500 mt-1">{description}</p>
        )}
      </CardContent>
    </Card>
  )
}

function QuickAction({
  href,
  icon: Icon,
  label,
  description,
}: {
  href: string
  icon: React.ElementType
  label: string
  description: string
}) {
  return (
    <a
      href={href}
      className="group flex items-center gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-4 py-3 transition-all hover:border-emerald-500/30 hover:bg-emerald-500/5"
    >
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.04] group-hover:bg-emerald-500/20 transition-colors">
        <Icon className="h-4 w-4 text-zinc-400 group-hover:text-emerald-400" />
      </div>
      <div>
        <p className="text-sm font-medium text-zinc-200 group-hover:text-emerald-300">
          {label}
        </p>
        <p className="text-xs text-zinc-500">{description}</p>
      </div>
    </a>
  )
}

function formatDate(timestamp: number) {
  const date = new Date(timestamp)
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function formatRelative(timestamp: number) {
  const diffMs = Date.now() - timestamp
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

function calculateWinRate(wins: number, losses: number, draws: number) {
  const total = wins + losses + draws
  if (total === 0) return '-'
  return `${Math.round((wins / total) * 100)}%`
}
