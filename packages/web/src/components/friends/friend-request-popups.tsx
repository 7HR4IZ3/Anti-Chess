'use client'

import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { UserRoundPlus } from 'lucide-react'

import { useAuth } from '@/components/auth/auth-provider'
import { api } from '@chess/convex'

export function FriendRequestPopups() {
  const { authToken } = useAuth()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const requests = useQuery(
    api.friends.getIncomingRequests,
    authToken ? { authToken } : 'skip'
  )
  const respond = useMutation(api.friends.respondToFriendRequest)

  const request = requests?.[0]
  if (!request) {
    return null
  }

  return (
    <div className="fixed bottom-4 left-4 z-50 w-[min(360px,calc(100vw-2rem))] rounded-xl border border-white/[0.1] bg-zinc-950/95 p-4 shadow-2xl backdrop-blur">
      <p className="text-xs uppercase tracking-[0.18em] text-emerald-400/80">
        Friend Request
      </p>
      <h3 className="mt-2 text-base font-semibold text-zinc-100">
        {request.fromDisplayName} wants to connect
      </h3>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={busyId === request.requestId}
          className="flex-1 rounded-lg border border-white/[0.1] bg-white/[0.02] px-3 py-2 text-sm text-zinc-300 transition-colors hover:bg-white/[0.05]"
          onClick={async () => {
            if (!authToken) return
            setBusyId(request.requestId)
            setError('')
            try {
              await respond({
                authToken,
                requestId: request.requestId,
                accept: false,
              })
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Failed to reject')
            } finally {
              setBusyId(null)
            }
          }}
        >
          Reject
        </button>
        <button
          type="button"
          disabled={busyId === request.requestId}
          className="flex-1 rounded-lg bg-emerald-500 px-3 py-2 text-sm font-medium text-emerald-950 transition-colors hover:bg-emerald-400"
          onClick={async () => {
            if (!authToken) return
            setBusyId(request.requestId)
            setError('')
            try {
              await respond({
                authToken,
                requestId: request.requestId,
                accept: true,
              })
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Failed to accept')
            } finally {
              setBusyId(null)
            }
          }}
        >
          <span className="inline-flex items-center gap-1">
            <UserRoundPlus className="h-3.5 w-3.5" />
            Accept
          </span>
        </button>
      </div>

      {error ? (
        <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </p>
      ) : null}
    </div>
  )
}
