import app from './index'

const baseUrl = 'http://test.local'

async function request(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers)
  headers.set('x-user-id', headers.get('x-user-id') ?? 'replay-user')
  headers.set('content-type', 'application/json')

  const response = await app.fetch(
    new Request(`${baseUrl}${path}`, {
      ...init,
      headers,
    })
  )

  return (await response.json()) as {
    ok: boolean
    data?: unknown
    error?: unknown
  }
}

describe('replay parity', () => {
  test('replay verification stays true after deterministic actions', async () => {
    const created = await request('/v1/matches', {
      method: 'POST',
      body: JSON.stringify({ variant: 'classic' }),
      headers: { 'x-user-id': 'u1' },
    })

    if (!created.ok || !created.data) {
      throw new Error('Failed to create match in replay test')
    }

    const matchId = (created.data as { matchId: string }).matchId

    await request(`/v1/matches/${matchId}/join`, {
      method: 'POST',
      headers: { 'x-user-id': 'u1' },
      body: JSON.stringify({ side: 'white' }),
    })

    await request(`/v1/matches/${matchId}/join`, {
      method: 'POST',
      headers: { 'x-user-id': 'u2' },
      body: JSON.stringify({ side: 'black' }),
    })

    const legalMoves = await request(`/v1/matches/${matchId}/legal-moves`, {
      headers: { 'x-user-id': 'u1' },
    })

    if (!legalMoves.ok || !legalMoves.data) {
      throw new Error('Failed to fetch legal moves in replay test')
    }

    const firstMove = (
      legalMoves.data as { legalMoves: Array<{ from: unknown; to: unknown }> }
    ).legalMoves[0]

    await request(`/v1/matches/${matchId}/moves`, {
      method: 'POST',
      headers: { 'x-user-id': 'u1' },
      body: JSON.stringify({ move: firstMove }),
    })

    const replay = await request(`/v1/matches/${matchId}/replay/verify`, {
      headers: { 'x-user-id': 'u1' },
    })

    expect(replay.ok).toBe(true)
    expect((replay.data as { parity: boolean }).parity).toBe(true)
  })
})
