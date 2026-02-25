export default async function TournamentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                Live
              </span>
              <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-zinc-500">
                Arena
              </span>
            </div>
            <h1 className="mt-2 text-xl font-semibold text-zinc-100">
              Tournament {id}
            </h1>
            <p className="mt-1 text-sm text-zinc-500">64/128 players</p>
          </div>
          <button
            type="button"
            className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-400 transition-colors hover:bg-emerald-500/20"
          >
            Join
          </button>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
          <h2 className="mb-4 text-sm font-medium text-zinc-400">Standings</h2>
          <div className="space-y-1">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((rank) => (
              <div
                key={rank}
                className="flex items-center justify-between rounded-lg p-2 transition-colors hover:bg-white/[0.03]"
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 text-center text-xs font-medium text-zinc-500">
                    {rank}
                  </span>
                  <span className="text-sm text-zinc-200">Player {rank}</span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-zinc-500">12 games</span>
                  <span className="font-medium text-emerald-400">8.5 pts</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <h3 className="mb-3 text-sm font-medium text-zinc-400">Info</h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Format</span>
                <span className="text-zinc-300">Arena</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Time Control</span>
                <span className="text-zinc-300">3+2</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Duration</span>
                <span className="text-zinc-300">2 hours</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <h3 className="mb-3 text-sm font-medium text-zinc-400">
              Your Stats
            </h3>
            <p className="text-sm text-zinc-500">
              Join to see your tournament stats.
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}
