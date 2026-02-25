'use client'

import { useMutation, useQuery } from 'convex/react'
import { useMemo, useState } from 'react'
import { Search, Send, UserPlus, Users } from 'lucide-react'

import { useAuth } from '@/components/auth/auth-provider'
import { Button } from '@/components/ui/button'
import { api } from '@chess/convex'
import type { Id } from '@chess/convex'

export default function FriendsPage() {
  const { authToken } = useAuth()

  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<'name_asc' | 'newest'>('name_asc')
  const [findUser, setFindUser] = useState('')
  const [error, setError] = useState('')
  const [busyUserId, setBusyUserId] = useState<string | null>(null)

  const friends = useQuery(
    api.friends.getFriends,
    authToken ? { authToken, search, sort } : 'skip'
  )

  const incoming = useQuery(
    api.friends.getIncomingRequests,
    authToken ? { authToken } : 'skip'
  )
  const outgoing = useQuery(
    api.friends.getOutgoingRequests,
    authToken ? { authToken } : 'skip'
  )

  const candidates = useQuery(
    api.friends.searchUsers,
    authToken && findUser.trim().length >= 2
      ? { authToken, search: findUser }
      : 'skip'
  )

  const sendRequest = useMutation(api.friends.sendFriendRequest)
  const respondRequest = useMutation(api.friends.respondToFriendRequest)
  const cancelRequest = useMutation(api.friends.cancelFriendRequest)

  const friendCount = useMemo(() => (friends ?? []).length, [friends])

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-zinc-500">
              Friends
            </p>
            <h2 className="mt-1 text-lg font-semibold text-zinc-100">
              Your Network
            </h2>
          </div>
          <div className="inline-flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-1.5 text-sm text-emerald-300">
            <Users className="h-4 w-4" />
            {friendCount}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-zinc-600" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search friends"
              className="w-full rounded-lg border border-white/[0.06] bg-white/[0.02] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
            />
          </div>

          <select
            value={sort}
            onChange={(event) =>
              setSort(event.target.value as 'name_asc' | 'newest')
            }
            className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-sm text-zinc-200"
          >
            <option value="name_asc">Sort: Name</option>
            <option value="newest">Sort: Recently Added</option>
          </select>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(friends ?? []).length === 0 ? (
            <p className="text-sm text-zinc-500">No friends yet.</p>
          ) : (
            (friends ?? []).map((friend) => (
              <div
                key={friend.userId}
                className="rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2"
              >
                <p className="text-sm font-medium text-zinc-100">
                  {friend.displayName}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Added {formatRelative(friend.createdAt)}
                </p>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
          <div className="mb-3 flex items-center gap-2 text-zinc-200">
            <UserPlus className="h-4 w-4" />
            <h3 className="text-sm font-medium">Add Friend</h3>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-zinc-600" />
            <input
              value={findUser}
              onChange={(event) => setFindUser(event.target.value)}
              placeholder="Search users by name"
              className="w-full rounded-lg border border-white/[0.06] bg-white/[0.02] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
            />
          </div>

          <div className="mt-3 space-y-2">
            {findUser.trim().length < 2 ? (
              <p className="text-xs text-zinc-500">
                Type at least 2 characters to search.
              </p>
            ) : (candidates ?? []).length === 0 ? (
              <p className="text-xs text-zinc-500">
                No users available to request.
              </p>
            ) : (
              (candidates ?? []).map((candidate) => (
                <div
                  key={candidate.userId}
                  className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2"
                >
                  <span className="text-sm text-zinc-200">
                    {candidate.displayName}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyUserId === candidate.userId}
                    onClick={async () => {
                      if (!authToken) {
                        return
                      }

                      setBusyUserId(candidate.userId)
                      setError('')
                      try {
                        await sendRequest({
                          authToken,
                          toUserId: candidate.userId as Id<'users'>,
                        })
                        setFindUser('')
                      } catch (sendError) {
                        setError(
                          sendError instanceof Error
                            ? sendError.message
                            : 'Failed to send request'
                        )
                      } finally {
                        setBusyUserId(null)
                      }
                    }}
                  >
                    <Send className="mr-1 h-3.5 w-3.5" />
                    Request
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
          <h3 className="text-sm font-medium text-zinc-200">
            Incoming Requests
          </h3>
          <div className="mt-3 space-y-2">
            {(incoming ?? []).length === 0 ? (
              <p className="text-xs text-zinc-500">
                No pending incoming requests.
              </p>
            ) : (
              (incoming ?? []).map((request) => (
                <div
                  key={request.requestId}
                  className="rounded-lg border border-white/[0.06] bg-black/20 p-3"
                >
                  <p className="text-sm text-zinc-100">
                    {request.fromDisplayName}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {formatRelative(request.createdAt)}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Button
                      size="sm"
                      className="flex-1 bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
                      onClick={() =>
                        authToken &&
                        respondRequest({
                          authToken,
                          requestId: request.requestId,
                          accept: true,
                        })
                      }
                    >
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={() =>
                        authToken &&
                        respondRequest({
                          authToken,
                          requestId: request.requestId,
                          accept: false,
                        })
                      }
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          <h3 className="mt-5 text-sm font-medium text-zinc-200">
            Outgoing Requests
          </h3>
          <div className="mt-3 space-y-2">
            {(outgoing ?? []).length === 0 ? (
              <p className="text-xs text-zinc-500">No outgoing requests.</p>
            ) : (
              (outgoing ?? []).map((request) => (
                <div
                  key={request.requestId}
                  className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2"
                >
                  <div>
                    <p className="text-sm text-zinc-100">
                      {request.toDisplayName}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {formatRelative(request.createdAt)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      authToken &&
                      cancelRequest({ authToken, requestId: request.requestId })
                    }
                  >
                    Cancel
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {error ? (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
          {error}
        </p>
      ) : null}
    </div>
  )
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
