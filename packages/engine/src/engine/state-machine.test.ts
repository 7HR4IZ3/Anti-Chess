import { createInitialGameState } from './state-machine'

function flattenBoardPieceIds(
  board: ReturnType<typeof createInitialGameState>['board']
): string[] {
  return board.flat().map((piece) => piece?.id ?? 'empty')
}

function countKings(
  board: ReturnType<typeof createInitialGameState>['board'],
  color: 'white' | 'black'
): number {
  return board
    .flat()
    .filter((piece) => piece && piece.type === 'king' && piece.color === color)
    .length
}

describe('createInitialGameState', () => {
  test('inbalance chess setup is deterministic with the same seed', () => {
    const stateA = createInitialGameState({
      id: 'match-1',
      variant: 'inbalanceChess',
      setupSeed: 'seed-123',
    })

    const stateB = createInitialGameState({
      id: 'match-2',
      variant: 'inbalanceChess',
      setupSeed: 'seed-123',
    })

    expect(flattenBoardPieceIds(stateA.board)).toEqual(
      flattenBoardPieceIds(stateB.board)
    )
  })

  test('inbalance chess setup differs with different seeds', () => {
    const stateA = createInitialGameState({
      id: 'match-1',
      variant: 'inbalanceChess',
      setupSeed: 'seed-123',
    })

    const stateB = createInitialGameState({
      id: 'match-2',
      variant: 'inbalanceChess',
      setupSeed: 'seed-456',
    })

    expect(flattenBoardPieceIds(stateA.board)).not.toEqual(
      flattenBoardPieceIds(stateB.board)
    )
  })

  test('inbalance chess has exactly one king per side', () => {
    const state = createInitialGameState({
      id: 'match-kings',
      variant: 'inbalanceChess',
      setupSeed: 'king-seed',
    })

    expect(countKings(state.board, 'white')).toBe(1)
    expect(countKings(state.board, 'black')).toBe(1)
    expect(state.setupSeed).toBe('king-seed')
  })

  test('blind chess initializes visibility state', () => {
    const state = createInitialGameState({
      id: 'blind-init',
      variant: 'blindChess',
    })

    expect(state.visibility).toBeDefined()
    expect((state.visibility?.visibleToWhite.length ?? 0) > 0).toBe(true)
    expect((state.visibility?.visibleToBlack.length ?? 0) > 0).toBe(true)
  })
})
