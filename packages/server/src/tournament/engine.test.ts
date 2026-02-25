import {
  addTournamentResult,
  applyTimeControlOnMove,
  computeStandings,
  createTournament,
  generatePairings,
} from './engine'

describe('tournament engine', () => {
  test('computes standings with tie-break metrics', () => {
    const tournament = createTournament({
      id: 't-1',
      format: 'round-robin',
      tieBreakPolicies: ['head-to-head', 'buchholz', 'sonneborn-berger'],
      timeControl: { initialMs: 300000, incrementMs: 2000 },
      players: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
    })

    const withResults = addTournamentResult(
      addTournamentResult(
        addTournamentResult(tournament, {
          round: 1,
          whitePlayerId: 'a',
          blackPlayerId: 'b',
          scoreWhite: 1,
          scoreBlack: 0,
        }),
        {
          round: 1,
          whitePlayerId: 'c',
          blackPlayerId: 'd',
          scoreWhite: 0.5,
          scoreBlack: 0.5,
        }
      ),
      {
        round: 2,
        whitePlayerId: 'a',
        blackPlayerId: 'c',
        scoreWhite: 0,
        scoreBlack: 1,
      }
    )

    const standings = computeStandings(withResults)

    expect(standings.length).toBe(4)
    expect(standings[0].playerId).toBe('c')
    expect(standings[0].points).toBe(1.5)
  })

  test('generates pairings for swiss and round-robin formats', () => {
    const tournament = createTournament({
      id: 't-2',
      format: 'swiss',
      tieBreakPolicies: ['buchholz'],
      timeControl: { initialMs: 180000, incrementMs: 0 },
      players: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
    })

    const pairings = generatePairings(tournament, 1)

    expect(pairings.length).toBe(2)
    expect(pairings[0].round).toBe(1)
  })

  test('applies increment and flags on timeout', () => {
    const tick = applyTimeControlOnMove({
      whiteMs: 5000,
      blackMs: 5000,
      incrementMs: 1000,
      actor: 'white',
      elapsedMs: 7000,
    })

    expect(tick.whiteMs).toBe(0)
    expect(tick.actorFlagged).toBe(true)
  })
})
