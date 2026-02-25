import { z } from 'zod'

import {
  type ChessColor,
  type GameState,
  type GameVariant,
  MoveInputSchema,
  type MoveInput,
  createApiResponseSchema,
} from './schemas'

const JoinSideSchema = z.enum(['white', 'black', 'spectator'])

const GameStateResponseSchema = createApiResponseSchema(
  z.object({
    matchId: z.string().min(1),
    state: z.unknown(),
  })
)

const CreateMatchResponseSchema = createApiResponseSchema(
  z.object({
    matchId: z.string().min(1),
    state: z.unknown(),
  })
)

const JoinMatchResponseSchema = createApiResponseSchema(
  z.object({
    matchId: z.string().min(1),
    role: JoinSideSchema,
    state: z.unknown(),
  })
)

const LegalMovesResponseSchema = createApiResponseSchema(
  z.object({
    matchId: z.string().min(1),
    actorColor: z.enum(['white', 'black']),
    legalMoves: z.array(MoveInputSchema),
  })
)

const EventsResponseSchema = createApiResponseSchema(
  z.object({
    matchId: z.string().min(1),
    events: z.array(
      z.object({
        sequence: z.number().int().positive(),
        event: z.object({
          matchId: z.string().min(1),
          type: z.string().min(1),
          timestamp: z.number().int().nonnegative(),
          payload: z.unknown(),
        }),
      })
    ),
  })
)

type JoinSide = z.infer<typeof JoinSideSchema>

type ApiClientOptions = {
  baseUrl: string
  getUserId: () => string | Promise<string>
  fetchImpl?: typeof fetch
}

type ApiRequestOptions = {
  method?: 'GET' | 'POST'
  body?: unknown
}

type ApiFailure = {
  code: string
  message: string
  details?: unknown
}

export type SequencedMatchEvent = {
  sequence: number
  event: {
    matchId: string
    type: string
    timestamp: number
    payload: unknown
  }
}

type CreateMatchInput = {
  variant?: GameVariant
  clocks?: {
    whiteMs: number
    blackMs: number
    incrementMs: number
  }
}

type JoinMatchInput = {
  matchId: string
  side: JoinSide
}

type MatchLookupInput = {
  matchId: string
}

type SubmitMoveInput = {
  matchId: string
  move: MoveInput
}

export type ChessApiClient = ReturnType<typeof createChessApiClient>

export function createChessApiClient(options: ApiClientOptions) {
  const baseUrl = options.baseUrl.replace(/\/$/, '')
  const fetchImpl = options.fetchImpl ?? fetch

  async function request(
    path: string,
    init?: ApiRequestOptions
  ): Promise<unknown> {
    const userId = await options.getUserId()

    const response = await fetchImpl(`${baseUrl}${path}`, {
      method: init?.method ?? 'GET',
      headers: {
        'content-type': 'application/json',
        'x-user-id': userId,
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
    })

    return response.json()
  }

  async function createMatch(input: CreateMatchInput): Promise<{
    matchId: string
    state: GameState
  }> {
    const json = await request('/v1/matches', {
      method: 'POST',
      body: input,
    })

    const parsed = CreateMatchResponseSchema.parse(json)

    if (!parsed.ok) {
      throw toError(parsed.error)
    }

    return {
      matchId: parsed.data.matchId,
      state: parsed.data.state as GameState,
    }
  }

  async function joinMatch(input: JoinMatchInput): Promise<{
    matchId: string
    role: JoinSide
    state: GameState
  }> {
    const json = await request(`/v1/matches/${input.matchId}/join`, {
      method: 'POST',
      body: { side: input.side },
    })

    const parsed = JoinMatchResponseSchema.parse(json)

    if (!parsed.ok) {
      throw toError(parsed.error)
    }

    return {
      matchId: parsed.data.matchId,
      role: parsed.data.role,
      state: parsed.data.state as GameState,
    }
  }

  async function getMatch(input: MatchLookupInput): Promise<{
    matchId: string
    state: GameState
  }> {
    const json = await request(`/v1/matches/${input.matchId}`)
    const parsed = GameStateResponseSchema.parse(json)

    if (!parsed.ok) {
      throw toError(parsed.error)
    }

    return {
      matchId: parsed.data.matchId,
      state: parsed.data.state as GameState,
    }
  }

  async function getLegalMoves(input: MatchLookupInput): Promise<{
    matchId: string
    actorColor: ChessColor
    legalMoves: MoveInput[]
  }> {
    const json = await request(`/v1/matches/${input.matchId}/legal-moves`)
    const parsed = LegalMovesResponseSchema.parse(json)

    if (!parsed.ok) {
      throw toError(parsed.error)
    }

    return parsed.data
  }

  async function submitMove(input: SubmitMoveInput): Promise<{
    matchId: string
    state: GameState
  }> {
    const json = await request(`/v1/matches/${input.matchId}/moves`, {
      method: 'POST',
      body: {
        move: input.move,
      },
    })

    const parsed = GameStateResponseSchema.parse(json)

    if (!parsed.ok) {
      throw toError(parsed.error)
    }

    return {
      matchId: parsed.data.matchId,
      state: parsed.data.state as GameState,
    }
  }

  async function getEvents(input: {
    matchId: string
    since?: number
  }): Promise<{
    matchId: string
    events: SequencedMatchEvent[]
  }> {
    const since = input.since ?? 0
    const json = await request(
      `/v1/matches/${input.matchId}/events?since=${since}`
    )
    const parsed = EventsResponseSchema.parse(json)

    if (!parsed.ok) {
      throw toError(parsed.error)
    }

    return parsed.data
  }

  function buildMatchWebSocketUrl(input: {
    matchId: string
    since?: number
    userId?: string
  }): string {
    const url = new URL(baseUrl)
    const protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    const wsUrl = new URL(`${protocol}//${url.host}/v1/ws`)

    wsUrl.searchParams.set('matchId', input.matchId)
    wsUrl.searchParams.set('since', String(input.since ?? 0))

    if (input.userId) {
      wsUrl.searchParams.set('userId', input.userId)
    }

    return wsUrl.toString()
  }

  return {
    createMatch,
    joinMatch,
    getMatch,
    getLegalMoves,
    submitMove,
    getEvents,
    buildMatchWebSocketUrl,
  }
}

function toError(error: ApiFailure): Error {
  const details = error.details ? ` (${JSON.stringify(error.details)})` : ''
  return new Error(`${error.code}: ${error.message}${details}`)
}
