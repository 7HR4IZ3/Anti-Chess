'use client'

import { useMutation, useQuery } from 'convex/react'
import { useMemo, useState } from 'react'
import {
  Check,
  Clock,
  Link2,
  Search,
  Send,
  UserPlus,
  Users,
  X,
} from 'lucide-react'

import { useAuth } from '@/components/auth/auth-provider'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { api } from '@chess/convex'
import type { Id } from '@chess/convex'

export default function FriendsPage() {
  const { authToken } = useAuth()

  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<'name_asc' | 'newest'>('name_asc')
  const [findUser, setFindUser] = useState('')
  const [error, setError] = useState('')
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const [successId, setSuccessId] = useState<string | null>(null)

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
  const pendingIncoming = useMemo(() => (incoming ?? []).length, [incoming])
  const pendingOutgoing = useMemo(() => (outgoing ?? []).length, [outgoing])

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-emerald-500/[0.08] via-white/[0.04] to-transparent p-6 md:p-8">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-emerald-500/5 via-transparent to-transparent" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-emerald-500/15">
              <Users className="h-7 w-7 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-emerald-400/80">
                Friends
              </p>
              <h2 className="mt-1 text-xl font-semibold text-zinc-100">
                Your Network
              </h2>
              <p className="mt-1 text-sm text-zinc-500">
                Connect with players and track your matches together
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <StatPill label="Friends" value={friendCount} />
            {pendingIncoming > 0 && (
              <StatPill label="Pending" value={pendingIncoming} highlight />
            )}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5">
        <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-sm font-medium text-zinc-400">Your Friends</h3>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-zinc-600" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search"
                className="w-full rounded-lg border border-white/[0.06] bg-white/[0.02] py-1.5 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
              />
            </div>
            <select
              value={sort}
              onChange={(event) =>
                setSort(event.target.value as 'name_asc' | 'newest')
              }
              className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-1.5 text-sm text-zinc-200"
            >
              <option value="name_asc">Name</option>
              <option value="newest">Recent</option>
            </select>
          </div>
        </div>

        {(friends ?? []).length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] py-12 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.04]">
              <Users className="h-6 w-6 text-zinc-600" />
            </div>
            <p className="text-sm text-zinc-500">
              {search ? 'No friends match your search' : 'No friends yet'}
            </p>
            <p className="mt-1 text-xs text-zinc-600">
              {search
                ? 'Try a different search term'
                : 'Add friends to track matches together'}
            </p>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {(friends ?? []).map((friend) => (
              <FriendCard
                key={friend.userId}
                displayName={friend.displayName}
                createdAt={friend.createdAt}
              />
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-white/[0.06] bg-white/[0.02]">
          <CardHeader className="flex flex-row items-center gap-2 pb-3">
            <UserPlus className="h-4 w-4 text-zinc-400" />
            <CardTitle className="text-sm font-medium text-zinc-200">
              Add Friend
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-600" />
              <input
                value={findUser}
                onChange={(event) => setFindUser(event.target.value)}
                placeholder="Search users by name..."
                className="w-full rounded-lg border border-white/[0.06] bg-white/[0.02] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
              />
            </div>

            <div className="max-h-48 overflow-auto rounded-lg border border-white/[0.06] bg-black/20">
              {findUser.trim().length < 2 ? (
                <p className="p-4 text-xs text-zinc-500 text-center">
                  Type at least 2 characters to search
                </p>
              ) : (candidates ?? []).length === 0 ? (
                <p className="p-4 text-xs text-zinc-500 text-center">
                  No users found
                </p>
              ) : (
                (candidates ?? []).map((candidate) => (
                  <div
                    key={candidate.userId}
                    className="flex items-center justify-between border-b border-white/[0.04] px-3 py-2.5 last:border-0"
                  >
                    <span className="text-sm text-zinc-200">
                      {candidate.displayName}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyUserId === candidate.userId}
                      onClick={async () => {
                        if (!authToken) return

                        setBusyUserId(candidate.userId)
                        setError('')
                        try {
                          await sendRequest({
                            authToken,
                            toUserId: candidate.userId as Id<'users'>,
                          })
                          setFindUser('')
                          setSuccessId(candidate.userId)
                          setTimeout(() => setSuccessId(null), 2000)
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
                      {successId === candidate.userId ? (
                        <>
                          <Check className="mr-1 h-3.5 w-3.5" />
                          Sent
                        </>
                      ) : (
                        <>
                          <Send className="mr-1 h-3.5 w-3.5" />
                          Request
                        </>
                      )}
                    </Button>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="border-white/[0.06] bg-white/[0.02]">
            <CardHeader className="flex flex-row items-center gap-2 pb-3">
              <Link2 className="h-4 w-4 text-zinc-400" />
              <CardTitle className="text-sm font-medium text-zinc-200">
                Incoming Requests
              </CardTitle>
              {pendingIncoming > 0 && (
                <span className="ml-auto rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-400">
                  {pendingIncoming}
                </span>
              )}
            </CardHeader>
            <CardContent>
              {(incoming ?? []).length === 0 ? (
                <p className="py-4 text-xs text-zinc-500 text-center">
                  No pending requests
                </p>
              ) : (
                <div className="space-y-2">
                  {(incoming ?? []).map((request) => (
                    <div
                      key={request.requestId}
                      className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-violet-500/20 to-violet-600/20 text-xs font-semibold text-violet-300">
                          {request.fromDisplayName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm text-zinc-200">
                            {request.fromDisplayName}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {formatRelative(request.createdAt)}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          className="bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
                          onClick={() =>
                            authToken &&
                            respondRequest({
                              authToken,
                              requestId: request.requestId,
                              accept: true,
                            })
                          }
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            authToken &&
                            respondRequest({
                              authToken,
                              requestId: request.requestId,
                              accept: false,
                            })
                          }
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-white/[0.06] bg-white/[0.02]">
            <CardHeader className="flex flex-row items-center gap-2 pb-3">
              <Clock className="h-4 w-4 text-zinc-400" />
              <CardTitle className="text-sm font-medium text-zinc-200">
                Outgoing Requests
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(outgoing ?? []).length === 0 ? (
                <p className="py-4 text-xs text-zinc-500 text-center">
                  No pending requests
                </p>
              ) : (
                <div className="space-y-2">
                  {(outgoing ?? []).map((request) => (
                    <div
                      key={request.requestId}
                      className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-xs font-semibold text-zinc-400">
                          {request.toDisplayName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm text-zinc-200">
                            {request.toDisplayName}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {formatRelative(request.createdAt)}
                          </p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          authToken &&
                          cancelRequest({
                            authToken,
                            requestId: request.requestId,
                          })
                        }
                      >
                        Cancel
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}
    </div>
  )
}

function FriendCard({
  displayName,
  createdAt,
}: {
  displayName: string
  createdAt: number
}) {
  return (
    <div className="group flex items-center gap-3 rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2.5 transition-all hover:border-white/[0.12] hover:bg-black/30">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500/20 to-emerald-600/20 text-sm font-semibold text-emerald-300">
        {displayName.charAt(0).toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-zinc-100">
          {displayName}
        </p>
        <p className="text-xs text-zinc-500">
          Added {formatRelative(createdAt)}
        </p>
      </div>
    </div>
  )
}

function StatPill({
  label,
  value,
  highlight,
}: {
  label: string
  value: number
  highlight?: boolean
}) {
  return (
    <div
      className={[
        'flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm',
        highlight
          ? 'bg-emerald-500/10 text-emerald-300'
          : 'bg-white/[0.06] text-zinc-400',
      ].join(' ')}
    >
      <span className="font-medium">{value}</span>
      <span>{label}</span>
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
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return `${Math.floor(days / 7)}w ago`
}
