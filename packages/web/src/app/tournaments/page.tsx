'use client'

import Link from 'next/link'

const tournaments = [
  {
    id: '1',
    name: 'Arena Night Cup',
    format: 'Arena',
    players: 128,
    maxPlayers: 256,
    startsIn: '2h 30m',
    status: 'upcoming',
  },
  {
    id: '2',
    name: 'Swiss Weekend',
    format: 'Swiss',
    players: 64,
    maxPlayers: 128,
    startsIn: 'Tomorrow',
    status: 'upcoming',
  },
  {
    id: '3',
    name: 'Invitational RR',
    format: 'Round-robin',
    players: 12,
    maxPlayers: 12,
    startsIn: 'In progress',
    status: 'live',
  },
]

export default function TournamentsPage() {
  return (
    <div className="space-y-6">
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-medium text-zinc-400">
            Active & Upcoming
          </h2>
          <button
            type="button"
            className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-200"
          >
            Create Tournament
          </button>
        </div>

        <div className="space-y-2">
          {tournaments.map((t) => (
            <Link
              key={t.id}
              href={`/tournaments/${t.id}`}
              className="group block rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 transition-all duration-200 hover:border-white/[0.12] hover:bg-white/[0.04]"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    {t.status === 'live' && (
                      <span className="flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-400">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                        Live
                      </span>
                    )}
                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-zinc-500">
                      {t.format}
                    </span>
                  </div>
                  <h3 className="mt-2 font-medium text-zinc-100 group-hover:text-emerald-400">
                    {t.name}
                  </h3>
                  <p className="mt-1 text-xs text-zinc-500">
                    {t.players}/{t.maxPlayers} players
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-zinc-500">{t.startsIn}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <h2 className="mb-4 text-sm font-medium text-zinc-400">
          Your Tournaments
        </h2>
        <p className="text-sm text-zinc-500">
          Join a tournament to see your standings and stats here.
        </p>
      </section>
    </div>
  )
}
