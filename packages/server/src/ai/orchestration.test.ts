import {
  buildGroundedPrompt,
  extractUciMoveFromText,
  moveInputToUci,
  uciToMoveInput,
} from './orchestration'
import { createInitialGameState } from '@chess/engine'

describe('AI orchestration helpers', () => {
  test('extracts uci move from plain and verbose text', () => {
    expect(extractUciMoveFromText('e2e4')).toBe('e2e4')
    expect(extractUciMoveFromText('I choose move e7e5 as best')).toBe('e7e5')
    expect(extractUciMoveFromText('no valid move')).toBeNull()
  })

  test('converts move input to and from uci', () => {
    const move = {
      from: { file: 4, rank: 1 },
      to: { file: 4, rank: 3 },
    }

    const uci = moveInputToUci(move)
    const parsed = uciToMoveInput(uci)

    expect(uci).toBe('e2e4')
    expect(parsed).toEqual(move)
  })

  test('builds grounded prompt with legal moves and board snapshot', () => {
    const state = createInitialGameState({ id: 'prompt-1' })
    const prompt = buildGroundedPrompt({
      state,
      actorColor: 'white',
      legalMovesUci: ['e2e4', 'd2d4'],
    })

    expect(prompt).toContain('Variant: classic')
    expect(prompt).toContain('LegalMoves: e2e4,d2d4')
    expect(prompt).toContain('BoardStateJSON:')
  })
})
