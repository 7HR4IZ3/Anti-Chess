import app from './index'

import { createChessApiClient } from '@chess/shared'

const baseUrl = 'http://test.local'

const localFetch: typeof fetch = async (input, init) => {
  if (typeof input === 'string') {
    return await app.fetch(new Request(input, init))
  }

  return await app.fetch(input)
}

describe('mobile/web parity', () => {
  test('two independent clients see consistent state transitions', async () => {
    const webClient = createChessApiClient({
      baseUrl,
      getUserId: () => 'web-user',
      fetchImpl: localFetch,
    })

    const mobileClient = createChessApiClient({
      baseUrl,
      getUserId: () => 'mobile-user',
      fetchImpl: localFetch,
    })

    const created = await webClient.createMatch({ variant: 'classic' })

    await webClient.joinMatch({
      matchId: created.matchId,
      side: 'white',
    })

    await mobileClient.joinMatch({
      matchId: created.matchId,
      side: 'black',
    })

    const webMoves = await webClient.getLegalMoves({
      matchId: created.matchId,
    })

    const selectedMove = webMoves.legalMoves[0]

    await webClient.submitMove({
      matchId: created.matchId,
      move: selectedMove,
    })

    const webState = await webClient.getMatch({
      matchId: created.matchId,
    })

    const mobileState = await mobileClient.getMatch({
      matchId: created.matchId,
    })

    expect(webState.state.turnNumber).toBe(mobileState.state.turnNumber)
    expect(webState.state.moveHistory.length).toBe(1)
    expect(mobileState.state.moveHistory.length).toBe(1)
    expect(webState.state.currentPlayer).toBe('black')
    expect(mobileState.state.currentPlayer).toBe('black')
  })
})
