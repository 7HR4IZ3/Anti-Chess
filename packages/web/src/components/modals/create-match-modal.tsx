'use client'

import { useMutation, useQuery } from 'convex/react'
import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, CircleDot, Send, UserPlus, XCircle } from 'lucide-react'

import { useAuth } from '@/components/auth/auth-provider'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { api } from '@chess/convex'
import type { GameVariant } from '@chess/shared'

const variants: { id: GameVariant; name: string }[] = [
  { id: 'classic', name: 'Classic' },
  { id: 'antiChess', name: 'Antichess' },
  { id: 'aiChess', name: 'AI Chess' },
  { id: 'inbalanceChess', name: 'Inbalance' },
  { id: 'blindChess', name: 'Blind Chess' },
]

type OutgoingInvite = {
  invitationId: string
  side: 'white' | 'black'
  status: 'pending' | 'accepted' | 'denied' | 'cancelled'
  toDisplayName: string
  updatedAt: number
}

export function CreateMatchModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (matchId: string) => void
}) {
  const { authToken, user } = useAuth()
  const createMatch = useMutation(api.matches.createMatch)
  const createInvite = useMutation(api.invitations.createInvite)

  const [variant, setVariant] = useState<GameVariant>('classic')
  const [creatorSide, setCreatorSide] = useState<'white' | 'black'>('white')
  const [invitePlayer, setInvitePlayer] = useState('')
  const [waitingMatchId, setWaitingMatchId] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState('')

  const waitingMatch = useQuery(
    api.matches.getMatch,
    authToken && waitingMatchId
      ? { authToken, matchId: waitingMatchId }
      : 'skip'
  )

  const outgoingInvitesRaw = useQuery(
    api.invitations.getOutgoingInvitesForMatch,
    authToken && waitingMatchId
      ? { authToken, matchId: waitingMatchId }
      : 'skip'
  ) as OutgoingInvite[] | undefined

  const outgoingInvites = useMemo(
    () => outgoingInvitesRaw ?? [],
    [outgoingInvitesRaw]
  )

  const opponentSide: 'white' | 'black' =
    creatorSide === 'white' ? 'black' : 'white'

  const latestInviteForOpenSeat = useMemo(() => {
    const side = waitingMatch?.seatAvailability.whiteOpen ? 'white' : 'black'
    if (!outgoingInvites.length || !side) {
      return null
    }

    return outgoingInvites
      .filter((invite) => invite.side === side)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0]
  }, [outgoingInvites, waitingMatch])

  useEffect(() => {
    if (!open) {
      setError('')
      setIsBusy(false)
      setWaitingMatchId(null)
    }
  }, [open])

  useEffect(() => {
    if (!waitingMatchId || !waitingMatch) {
      return
    }

    if (
      !waitingMatch.seatAvailability.whiteOpen &&
      !waitingMatch.seatAvailability.blackOpen
    ) {
      onCreated(waitingMatchId)
      setWaitingMatchId(null)
      onClose()
    }
  }, [waitingMatch, waitingMatchId, onClose, onCreated])

  const sendInvite = async (matchId: string, side: 'white' | 'black') => {
    if (!authToken) {
      return
    }

    const targetDisplayName = invitePlayer.trim()
    if (!targetDisplayName) {
      return
    }

    await createInvite({
      authToken,
      matchId,
      side,
      targetDisplayName,
    })
    setInvitePlayer('')
  }

  const onCreate = async () => {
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

      if (invitePlayer.trim()) {
        await sendInvite(created.matchId, opponentSide)
        setWaitingMatchId(created.matchId)
      } else {
        onCreated(created.matchId)
        onClose()
      }
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : 'Failed to create match'
      )
    } finally {
      setIsBusy(false)
    }
  }

  const onSendWaitingInvite = async () => {
    if (!waitingMatchId || !waitingMatch) {
      return
    }

    const openSeat = waitingMatch.seatAvailability.whiteOpen ? 'white' : 'black'

    setIsBusy(true)
    setError('')
    try {
      await sendInvite(waitingMatchId, openSeat)
    } catch (inviteError) {
      setError(
        inviteError instanceof Error ? inviteError.message : 'Invite failed'
      )
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        setWaitingMatchId(null)
        onClose()
      }}
      title={waitingMatchId ? 'Waiting For Opponent' : 'Create Match'}
      description={
        waitingMatchId
          ? 'The match will open automatically when your opponent joins.'
          : 'Pick your side, optionally invite one opponent, and start playing.'
      }
    >
      {waitingMatchId ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">
            Match code:{' '}
            <span className="font-mono">{waitingMatchId.slice(0, 8)}</span>
          </div>

          <div className="space-y-2 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
            <SeatRow
              side="white"
              occupied={!waitingMatch?.seatAvailability.whiteOpen}
              invite={
                (outgoingInvites ?? [])
                  .filter((invite) => invite.side === 'white')
                  .sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null
              }
            />
            <SeatRow
              side="black"
              occupied={!waitingMatch?.seatAvailability.blackOpen}
              invite={
                (outgoingInvites ?? [])
                  .filter((invite) => invite.side === 'black')
                  .sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null
              }
            />
          </div>

          {(waitingMatch?.seatAvailability.whiteOpen ||
            waitingMatch?.seatAvailability.blackOpen) && (
            <div className="space-y-1">
              <label className="block text-xs text-zinc-500">
                Invite opponent
              </label>
              <div className="flex gap-2">
                <input
                  className="flex-1 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
                  value={invitePlayer}
                  onChange={(event) => setInvitePlayer(event.target.value)}
                  placeholder="Display name"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={isBusy || !invitePlayer.trim()}
                  onClick={() => void onSendWaitingInvite()}
                  aria-label="Send invite"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {latestInviteForOpenSeat?.status === 'denied' ? (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
              {latestInviteForOpenSeat.toDisplayName} declined. Invite another
              player.
            </p>
          ) : null}

          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                onCreated(waitingMatchId)
                setWaitingMatchId(null)
                onClose()
              }}
            >
              Open Match
            </Button>
            <Button
              className="flex-1 bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
              onClick={() => {
                setWaitingMatchId(null)
                onClose()
              }}
            >
              Close
            </Button>
          </div>
        </div>
      ) : (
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
              <UserPlus className="h-3.5 w-3.5" />
              Invite Opponent (optional)
            </div>
            <input
              className="w-full rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
              placeholder={`Display name for ${opponentSide}`}
              value={invitePlayer}
              onChange={(event) => setInvitePlayer(event.target.value)}
            />
            <p className="text-[11px] text-zinc-600">
              Invites use display name lookup (case-insensitive).
              {user?.displayName ? ` Signed in as ${user.displayName}.` : ''}
            </p>
          </div>

          <Button
            disabled={isBusy || !authToken}
            className="w-full bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
            onClick={() => void onCreate()}
          >
            {isBusy ? 'Creating...' : 'Create Match'}
          </Button>
        </div>
      )}

      {error ? (
        <p className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
          {error}
        </p>
      ) : null}
    </Modal>
  )
}

function SeatRow({
  side,
  occupied,
  invite,
}: {
  side: 'white' | 'black'
  occupied: boolean
  invite: OutgoingInvite | null
}) {
  const status = occupied
    ? {
        label: 'Joined',
        icon: CheckCircle2,
        tone: 'text-emerald-300 bg-emerald-500/15',
      }
    : invite?.status === 'pending'
      ? {
          label: `Pending • ${invite.toDisplayName}`,
          icon: CircleDot,
          tone: 'text-amber-300 bg-amber-500/15',
        }
      : invite?.status === 'denied'
        ? {
            label: `Declined • ${invite.toDisplayName}`,
            icon: XCircle,
            tone: 'text-rose-300 bg-rose-500/15',
          }
        : {
            label: 'Open',
            icon: CircleDot,
            tone: 'text-zinc-400 bg-white/[0.06]',
          }

  const Icon = status.icon

  return (
    <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-sm">
      <span className="text-zinc-200">
        {side === 'white' ? 'White seat' : 'Black seat'}
      </span>
      <span
        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs ${status.tone}`}
      >
        <Icon className="h-3.5 w-3.5" />
        {status.label}
      </span>
    </div>
  )
}
