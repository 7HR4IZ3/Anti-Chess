import { parseBestMoveLine, parseInfoLine } from './stockfish'

describe('stockfish adapter parsing', () => {
  it('parses info lines with cp score and pv', () => {
    const parsed = parseInfoLine(
      'info depth 12 seldepth 16 score cp 38 nodes 12345 nps 200000 time 60 pv e2e4 e7e5'
    )

    expect(parsed).not.toBeNull()

    if (parsed) {
      expect(parsed.depth).toBe(12)
      expect(parsed.seldepth).toBe(16)
      expect(parsed.scoreCp).toBe(38)
      expect(parsed.nodes).toBe(12345)
      expect(parsed.pv).toEqual(['e2e4', 'e7e5'])
    }
  })

  it('parses bestmove lines', () => {
    const parsed = parseBestMoveLine('bestmove g1f3 ponder d7d5')

    expect(parsed).not.toBeNull()

    if (parsed) {
      expect(parsed.bestMove).toBe('g1f3')
      expect(parsed.ponder).toBe('d7d5')
    }
  })
})
