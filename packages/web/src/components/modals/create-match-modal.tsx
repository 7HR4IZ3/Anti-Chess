'use client'

import { useMutation, useQuery } from 'convex/react'
import { useMemo, useState } from 'react'
import { Check, Search, UserRoundPlus } from 'lucide-react'

import { useAuth } from '@/components/auth/auth-provider'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { api } from '@chess/convex'
import type { Id } from '@chess/convex'
import type { GameVariant } from '@chess/shared'

const variants: { id: GameVariant; name: string }[] = [
  { id: 'classic', name: 'Classic' },
  { id: 'antiChess', name: 'Antichess' },
  { id: 'aiChess', name: 'AI Chess' },
  { id: 'inbalanceChess', name: 'Inbalance' },
  { id: 'blindChess', name: 'Blind Chess' },
]

export function CreateMatchModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (matchId: string) => void
}) {
  const { authToken } = useAuth()
  const createMatch = useMutation(api.matches.createMatch)
  const createInvite = useMutation(api.invitations.createInvite)

  const [variant, setVariant] = useState<GameVariant>('classic')
  const [creatorSide, setCreatorSide] = useState<'white' | 'black'>('white')
  const [selectedFriendId, setSelectedFriendId] = useState<Id<'users'> | null>(
    null
  )
  const [friendSearch, setFriendSearch] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState('')

  const friends = useQuery(
    api.friends.getFriends,
    authToken
      ? {
          authToken,
          search: friendSearch,
          sort: 'name_asc',
        }
      : 'skip'
  )

  const selectedFriend = useMemo(
    () => friends?.find((friend) => friend.userId === selectedFriendId) ?? null,
    [friends, selectedFriendId]
  )

  const opponentSide = creatorSide === 'white' ? 'black' : 'white'

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Match"
      description="Pick your side and optionally invite a friend to the opposite seat."
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {variants.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setVariant(v.id)}
              className={[
                'rounded-lg border p-2.5 text-center text-sm transition-all duration-200',
                variant === v.id
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                  : 'border-white/[0.06] bg-white/[0.02] text-zinc-300 hover:border-white/[0.12]',
              ].join(' ')}
            >
              {v.name}
            </button>
          ))}
        </div>

        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
            You play as
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(['white', 'black'] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => setCreatorSide(side)}
                className={[
                  'rounded-lg border p-2 text-sm transition-all',
                  creatorSide === side
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                    : 'border-white/[0.06] bg-white/[0.02] text-zinc-300 hover:border-white/[0.12]',
                ].join(' ')}
              >
                {side === 'white' ? 'White' : 'Black'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
            <UserRoundPlus className="h-3.5 w-3.5" />
            Invite Friend (for {opponentSide})
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-zinc-600" />
            <input
              className="w-full rounded-lg border border-white/[0.06] bg-white/[0.02] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
              placeholder="Search friends"
              value={friendSearch}
              onChange={(event) => setFriendSearch(event.target.value)}
            />
          </div>

          <div className="max-h-40 overflow-auto rounded-lg border border-white/[0.06] bg-black/20">
            {(friends ?? []).length === 0 ? (
              <p className="px-3 py-2 text-sm text-zinc-500">
                No friends found. Add friends on the Friends page first.
              </p>
            ) : (
              (friends ?? []).map((friend) => {
                const active = selectedFriendId === friend.userId
                return (
                  <button
                    key={friend.userId}
                    type="button"
                    onClick={() => setSelectedFriendId(friend.userId)}
                    className={[
                      'flex w-full items-center justify-between px-3 py-2 text-left text-sm transition-colors',
                      active
                        ? 'bg-emerald-500/12 text-emerald-300'
                        : 'text-zinc-300 hover:bg-white/[0.04]',
                    ].join(' ')}
                  >
                    <span>{friend.displayName}</span>
                    {active ? <Check className="h-4 w-4" /> : null}
                  </button>
                )
              })
            )}
          </div>

          <button
            type="button"
            className="text-xs text-zinc-500 underline-offset-2 hover:text-zinc-300 hover:underline"
            onClick={() => setSelectedFriendId(null)}
          >
            Create without invite
          </button>

          {selectedFriend ? (
            <p className="text-xs text-zinc-500">
              Will invite{' '}
              <span className="text-zinc-300">
                {selectedFriend.displayName}
              </span>{' '}
              as <span className="text-zinc-300">{opponentSide}</span>.
            </p>
          ) : null}
        </div>

        <Button
          disabled={isBusy || !authToken}
          className="w-full bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
          onClick={async () => {
            if (!authToken) {
              setError('Sign in required')
              return
            }

            setIsBusy(true)
            setError('')

            try {
              const created = await createMatch({
                authToken,
                variant,
                creatorSide,
                clocks: {
                  whiteMs: 300000,
                  blackMs: 300000,
                  incrementMs: 3000,
                },
              })

              if (selectedFriendId) {
                await createInvite({
                  authToken,
                  matchId: created.matchId,
                  side: opponentSide,
                  targetUserId: selectedFriendId,
                })
              }

              onCreated(created.matchId)
              onClose()
            } catch (createError) {
              setError(
                createError instanceof Error
                  ? createError.message
                  : 'Failed to create match'
              )
            } finally {
              setIsBusy(false)
            }
          }}
        >
          {isBusy
            ? 'Creating...'
            : selectedFriend
              ? 'Create And Invite'
              : 'Create Match'}
        </Button>

        {error ? (
          <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}
