'use client'

import { useMutation, useQuery } from 'convex/react'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Handshake, Swords } from 'lucide-react'

import { useAuth } from '@/components/auth/auth-provider'
import { api } from '@chess/convex'

export function InvitePopups() {
  const router = useRouter()
  const { authToken } = useAuth()
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState('')
  const [index, setIndex] = useState(0)

  const invites = useQuery(
    api.invitations.getPendingInvites,
    authToken ? { authToken } : 'skip'
  )
  const respond = useMutation(api.invitations.respondToInvite)

  const ordered = useMemo(
    () =>
      [...(invites ?? [])]
        .filter((invite) => invite)
        .sort((a, b) => (b?.createdAt ?? 0) - (a?.createdAt ?? 0)),
    [invites]
  )

  useEffect(() => {
    if (!ordered.length) {
      setIndex(0)
      return
    }

    if (index > ordered.length - 1) {
      setIndex(ordered.length - 1)
    }
  }, [index, ordered])

  const invite = ordered[index] ?? null
  if (!invite) {
    return null
  }

  const countLabel =
    ordered.length > 1 ? `${index + 1} / ${ordered.length}` : '1 invite'

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[min(390px,calc(100vw-2rem))] rounded-xl border border-white/[0.1] bg-zinc-950/95 p-4 shadow-2xl backdrop-blur">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-[0.18em] text-emerald-400/80">
          Match Invitation
        </p>
        <span className="text-xs text-zinc-500">{countLabel}</span>
      </div>

      <h3 className="mt-2 text-base font-semibold text-zinc-100">
        {invite.fromDisplayName} invited you
      </h3>

      <div className="mt-3 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
        <div className="flex items-center justify-between text-sm">
          <span className="text-zinc-400">Seat</span>
          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
            <Swords className="h-3.5 w-3.5" />
            {invite.side}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between text-sm">
          <span className="text-zinc-400">Match</span>
          <span className="font-mono text-zinc-200">
            {invite.matchId.slice(0, 8)}
          </span>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={isBusy}
          className="flex-1 rounded-lg border border-white/[0.1] bg-white/[0.02] px-3 py-2 text-sm text-zinc-300 transition-colors hover:bg-white/[0.05] disabled:opacity-50"
          onClick={async () => {
            if (!authToken) {
              return
            }

            setIsBusy(true)
            setError('')
            try {
              await respond({
                authToken,
                invitationId: invite.invitationId,
                accept: false,
              })
            } catch (respondError) {
              setError(
                respondError instanceof Error
                  ? respondError.message
                  : 'Failed to decline invite'
              )
            } finally {
              setIsBusy(false)
            }
          }}
        >
          Decline
        </button>
        <button
          type="button"
          disabled={isBusy}
          className="flex-1 rounded-lg bg-emerald-500 px-3 py-2 text-sm font-medium text-emerald-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
          onClick={async () => {
            if (!authToken) {
              return
            }

            setIsBusy(true)
            setError('')
            try {
              const result = await respond({
                authToken,
                invitationId: invite.invitationId,
                accept: true,
              })

              if (result.matchId) {
                router.push(`/match/${result.matchId}`)
              }
            } catch (respondError) {
              setError(
                respondError instanceof Error
                  ? respondError.message
                  : 'Failed to accept invite'
              )
            } finally {
              setIsBusy(false)
            }
          }}
        >
          <span className="inline-flex items-center gap-1">
            <Handshake className="h-3.5 w-3.5" />
            Accept
          </span>
        </button>
      </div>

      {ordered.length > 1 ? (
        <div className="mt-3 flex items-center justify-end gap-1">
          <button
            type="button"
            className="rounded border border-white/[0.08] bg-white/[0.02] p-1.5 text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-200"
            onClick={() => setIndex((current) => Math.max(0, current - 1))}
            disabled={index === 0}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            className="rounded border border-white/[0.08] bg-white/[0.02] p-1.5 text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-200"
            onClick={() =>
              setIndex((current) => Math.min(ordered.length - 1, current + 1))
            }
            disabled={index >= ordered.length - 1}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {error ? (
        <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </p>
      ) : null}
    </div>
  )
}
