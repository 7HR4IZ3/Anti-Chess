'use client'

import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'

const sides = [
  { id: 'white', name: 'White', symbol: '♔' },
  { id: 'black', name: 'Black', symbol: '♚' },
  { id: 'spectator', name: 'Spectator', symbol: '👁' },
] as const

export function JoinMatchModal({
  open,
  onClose,
  onJoin,
}: {
  open: boolean
  onClose: () => void
  onJoin: (matchId: string, side: 'white' | 'black' | 'spectator') => void
}) {
  const [matchId, setMatchId] = useState('')
  const [side, setSide] = useState<'white' | 'black' | 'spectator'>('spectator')

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Join Match"
      description="Enter a match code to join"
    >
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-500">
            Match Code
          </label>
          <input
            className="w-full rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
            value={matchId}
            onChange={(event) => setMatchId(event.target.value.trim())}
            placeholder="e.g. a1b2c3"
            autoFocus
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-500">
            Join as
          </label>
          <div className="grid grid-cols-3 gap-2">
            {sides.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSide(s.id)}
                className={[
                  'flex flex-col items-center gap-1 rounded-lg border p-2.5 transition-all duration-200',
                  side === s.id
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12]',
                ].join(' ')}
              >
                <span className="text-lg">{s.symbol}</span>
                <span
                  className={[
                    'text-xs',
                    side === s.id ? 'text-emerald-400' : 'text-zinc-400',
                  ].join(' ')}
                >
                  {s.name}
                </span>
              </button>
            ))}
          </div>
        </div>

        <Button
          disabled={!matchId}
          className="w-full bg-emerald-500 text-emerald-950 hover:bg-emerald-400"
          onClick={() => {
            onJoin(matchId, side)
            onClose()
          }}
        >
          Join Match
        </Button>
      </div>
    </Modal>
  )
}
