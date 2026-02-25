import type { ChessBoard, GameState } from '@chess/shared'

import { transitionGameState } from '../state-machine'

function emptyBoard(): ChessBoard {
  return Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null)
  ) as ChessBoard
}

describe('antiChessRulesModule', () => {
  test('requires capture when one is available', () => {
    const board = emptyBoard()

    board[0][0] = {
      id: 'white-rook',
      type: 'rook',
      color: 'white',
      hasMoved: false,
    }
    board[0][3] = {
      id: 'black-pawn',
      type: 'pawn',
      color: 'black',
      hasMoved: false,
    }

    const state: GameState = {
      id: 'anti-1',
      variant: 'antiChess',
      board,
      currentPlayer: 'white',
      moveHistory: [],
      gameStatus: 'playing',
      turnNumber: 1,
    }

    const result = transitionGameState(state, {
      type: 'move.submit',
      actorColor: 'white',
      move: {
        from: { file: 0, rank: 0 },
        to: { file: 0, rank: 1 },
      },
      timestamp: 1,
    })

    expect(result.ok).toBe(false)

    if (!result.ok) {
      expect(result.error.code).toBe('ANTICHESS_CAPTURE_REQUIRED')
    }
  })

  test('ends game when opponent has no pieces after move', () => {
    const board = emptyBoard()

    board[0][0] = {
      id: 'white-rook',
      type: 'rook',
      color: 'white',
      hasMoved: false,
    }
    board[0][3] = {
      id: 'black-pawn',
      type: 'pawn',
      color: 'black',
      hasMoved: false,
    }

    const state: GameState = {
      id: 'anti-2',
      variant: 'antiChess',
      board,
      currentPlayer: 'white',
      moveHistory: [],
      gameStatus: 'playing',
      turnNumber: 1,
    }

    const result = transitionGameState(state, {
      type: 'move.submit',
      actorColor: 'white',
      move: {
        from: { file: 0, rank: 0 },
        to: { file: 3, rank: 0 },
      },
      timestamp: 2,
    })

    expect(result.ok).toBe(true)

    if (result.ok) {
      expect(result.state.gameStatus).toBe('checkmate')
      const gameEndedEvent = result.events.find(
        (event) => event.type === 'game.ended'
      )
      expect(gameEndedEvent).toBeDefined()
      expect(gameEndedEvent?.payload).toMatchObject({
        reason: 'antiChess.no-pieces',
        winner: 'black',
      })
    }
  })
})
