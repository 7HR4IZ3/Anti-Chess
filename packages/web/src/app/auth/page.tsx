'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { useAuth } from '@/components/auth/auth-provider'

export default function AuthPage() {
  const router = useRouter()
  const { signIn, isLoadingSession } = useAuth()
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  return (
    <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-[1.1fr_0.9fr]">
      <section className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-6 sm:p-8">
        <p className="text-xs uppercase tracking-[0.24em] text-emerald-400/80">
          AntiChess Platform
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-zinc-50 sm:text-4xl">
          Sign in to play live matches
        </h1>
        <p className="mt-4 max-w-xl text-sm text-zinc-400 sm:text-base">
          Your profile lives in Convex and updates instantly across match rooms,
          lobby stats, and replays.
        </p>

        <div className="mt-8 rounded-xl border border-white/[0.08] bg-black/25 p-4">
          <p className="text-xs text-zinc-500">What gets synced</p>
          <ul className="mt-3 space-y-2 text-sm text-zinc-300">
            <li>Display name and session</li>
            <li>Matches you create and join</li>
            <li>Recent games and live status</li>
          </ul>
        </div>
      </section>

      <section className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-6 sm:p-8">
        <h2 className="text-lg font-medium text-zinc-100">Create a session</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Pick the name players will see at the table.
        </p>

        <div className="mt-6 space-y-4">
          <label className="block text-xs font-medium uppercase tracking-wide text-zinc-500">
            Display name
            <input
              className="mt-2 w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
              placeholder="KnightRider"
              value={displayName}
              maxLength={40}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </label>

          <button
            type="button"
            disabled={isBusy || isLoadingSession || !displayName.trim()}
            className="w-full rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-emerald-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
            onClick={async () => {
              setIsBusy(true)
              setError('')

              try {
                await signIn(displayName)
                router.replace('/')
              } catch (authError) {
                setError(
                  authError instanceof Error
                    ? authError.message
                    : 'Failed to create session'
                )
              } finally {
                setIsBusy(false)
              }
            }}
          >
            {isBusy ? 'Creating session...' : 'Enter lobby'}
          </button>

          {error ? (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              {error}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  )
}
