import type { ChessBoard, GameState } from '@chess/shared'

import {
  computeVisibilityState,
  getVisibleBoardForColor,
  getVisibleGameStateForColor,
} from './visibility'

function emptyBoard(): ChessBoard {
  return Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null)
  ) as ChessBoard
}

describe('blind chess visibility', () => {
  test('computes one-square vision around each piece', () => {
    const board = emptyBoard()

    board[3][3] = {
      id: 'white-queen',
      type: 'queen',
      color: 'white',
      hasMoved: false,
    }

    const visibility = computeVisibilityState(board)
    const keys = new Set(
      visibility.visibleToWhite.map(
        (position) => `${position.file},${position.rank}`
      )
    )

    expect(keys.has('2,2')).toBe(true)
    expect(keys.has('3,3')).toBe(true)
    expect(keys.has('4,4')).toBe(true)
    expect(keys.has('5,5')).toBe(false)
  })

  test('hides opponent pieces outside visibility range', () => {
    const board = emptyBoard()

    board[0][0] = {
      id: 'white-rook',
      type: 'rook',
      color: 'white',
      hasMoved: false,
    }
    board[7][7] = {
      id: 'black-queen',
      type: 'queen',
      color: 'black',
      hasMoved: false,
    }

    const visibility = computeVisibilityState(board)
    const whiteBoard = getVisibleBoardForColor(board, visibility, 'white')

    expect(whiteBoard[0][0]?.id).toBe('white-rook')
    expect(whiteBoard[7][7]).toBeNull()
  })

  test('returns filtered state for blind chess only', () => {
    const board = emptyBoard()

    board[0][0] = {
      id: 'white-rook',
      type: 'rook',
      color: 'white',
      hasMoved: false,
    }
    board[7][7] = {
      id: 'black-queen',
      type: 'queen',
      color: 'black',
      hasMoved: false,
    }

    const state: GameState = {
      id: 'blind-1',
      variant: 'blindChess',
      board,
      currentPlayer: 'white',
      moveHistory: [],
      gameStatus: 'playing',
      turnNumber: 1,
      visibility: computeVisibilityState(board),
    }

    const visibleState = getVisibleGameStateForColor(state, 'white')

    expect(visibleState.board[0][0]?.id).toBe('white-rook')
    expect(visibleState.board[7][7]).toBeNull()
  })
})
