import type { ChessBoard, GameState } from '@chess/shared'

import { transitionGameState } from '../state-machine'

function emptyBoard(): ChessBoard {
  return Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null)
  ) as ChessBoard
}

function createPlayingState(
  board: ChessBoard,
  currentPlayer: 'white' | 'black'
): GameState {
  return {
    id: 'classic-test',
    variant: 'classic',
    board,
    currentPlayer,
    moveHistory: [],
    gameStatus: 'playing',
    turnNumber: 1,
  }
}

describe('classic rules state evaluation', () => {
  test('rejects moves that leave own king in check', () => {
    const board = emptyBoard()

    board[0][4] = {
      id: 'white-king',
      type: 'king',
      color: 'white',
      hasMoved: false,
    }
    board[1][4] = {
      id: 'white-rook',
      type: 'rook',
      color: 'white',
      hasMoved: false,
    }
    board[7][4] = {
      id: 'black-rook',
      type: 'rook',
      color: 'black',
      hasMoved: false,
    }
    board[7][0] = {
      id: 'black-king',
      type: 'king',
      color: 'black',
      hasMoved: false,
    }

    const result = transitionGameState(createPlayingState(board, 'white'), {
      type: 'move.submit',
      actorColor: 'white',
      move: {
        from: { file: 4, rank: 1 },
        to: { file: 5, rank: 1 },
      },
      timestamp: 1,
    })

    expect(result.ok).toBe(false)

    if (!result.ok) {
      expect(result.error.code).toBe('KING_LEFT_IN_CHECK')
    }
  })

  test('marks the game state as check when a king is attacked', () => {
    const board = emptyBoard()

    board[0][4] = {
      id: 'white-king',
      type: 'king',
      color: 'white',
      hasMoved: false,
    }
    board[7][0] = {
      id: 'black-king',
      type: 'king',
      color: 'black',
      hasMoved: false,
    }
    board[6][4] = {
      id: 'black-rook',
      type: 'rook',
      color: 'black',
      hasMoved: false,
    }

    const result = transitionGameState(createPlayingState(board, 'black'), {
      type: 'move.submit',
      actorColor: 'black',
      move: {
        from: { file: 4, rank: 6 },
        to: { file: 4, rank: 1 },
      },
      timestamp: 2,
    })

    expect(result.ok).toBe(true)

    if (result.ok) {
      expect(result.state.gameStatus).toBe('check')
      expect(result.state.currentPlayer).toBe('white')
      const lastMove =
        result.state.moveHistory[result.state.moveHistory.length - 1]
      expect(lastMove?.isCheck).toBe(true)
      expect(lastMove?.isCheckmate).toBe(false)
    }
  })

  test('detects checkmate after a forcing move', () => {
    const board = emptyBoard()

    board[5][2] = {
      id: 'white-king',
      type: 'king',
      color: 'white',
      hasMoved: false,
    }
    board[5][1] = {
      id: 'white-queen',
      type: 'queen',
      color: 'white',
      hasMoved: false,
    }
    board[7][0] = {
      id: 'black-king',
      type: 'king',
      color: 'black',
      hasMoved: false,
    }

    const result = transitionGameState(createPlayingState(board, 'white'), {
      type: 'move.submit',
      actorColor: 'white',
      move: {
        from: { file: 1, rank: 5 },
        to: { file: 1, rank: 6 },
      },
      timestamp: 3,
    })

    expect(result.ok).toBe(true)

    if (result.ok) {
      expect(result.state.gameStatus).toBe('checkmate')
      const gameEndedEvent = result.events.find(
        (event) => event.type === 'game.ended'
      )
      expect(gameEndedEvent?.payload).toMatchObject({
        reason: 'classic.checkmate',
        winner: 'white',
      })
      const lastMove =
        result.state.moveHistory[result.state.moveHistory.length - 1]
      expect(lastMove?.isCheckmate).toBe(true)
    }
  })

  test('detects stalemate when side to move has no legal moves', () => {
    const board = emptyBoard()

    board[5][2] = {
      id: 'white-king',
      type: 'king',
      color: 'white',
      hasMoved: false,
    }
    board[6][3] = {
      id: 'white-queen',
      type: 'queen',
      color: 'white',
      hasMoved: false,
    }
    board[7][0] = {
      id: 'black-king',
      type: 'king',
      color: 'black',
      hasMoved: false,
    }

    const result = transitionGameState(createPlayingState(board, 'white'), {
      type: 'move.submit',
      actorColor: 'white',
      move: {
        from: { file: 3, rank: 6 },
        to: { file: 2, rank: 6 },
      },
      timestamp: 4,
    })

    expect(result.ok).toBe(true)

    if (result.ok) {
      expect(result.state.gameStatus).toBe('stalemate')
      const gameEndedEvent = result.events.find(
        (event) => event.type === 'game.ended'
      )
      expect(gameEndedEvent?.payload).toMatchObject({
        reason: 'classic.stalemate',
      })
    }
  })
})
