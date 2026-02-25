import {
  createInitialGameState,
  getLegalMoves as computeLegalMoves,
  transitionGameState,
} from '@chess/engine'
import type {
  ChessColor,
  GameState,
  GameVariant,
  MoveInput,
  PieceType,
} from '@chess/shared'
import type { Doc, Id } from './_generated/dataModel'
import { mutation, query } from './_generated/server'
import { v } from 'convex/values'

const sideSchema = v.union(
  v.literal('white'),
  v.literal('black'),
  v.literal('spectator')
)

const promotionSchema = v.union(
  v.literal('pawn'),
  v.literal('rook'),
  v.literal('knight'),
  v.literal('bishop'),
  v.literal('queen'),
  v.literal('king')
)

const moveSchema = v.object({
  from: v.object({ file: v.number(), rank: v.number() }),
  to: v.object({ file: v.number(), rank: v.number() }),
  promotion: v.optional(promotionSchema),
})

const clockSchema = v.object({
  whiteMs: v.number(),
  blackMs: v.number(),
  incrementMs: v.number(),
})

const ACTIVE_GAME_STATUSES = new Set(['playing', 'check'])

export const createMatch = mutation({
  args: {
    authToken: v.string(),
    variant: v.string(),
    clocks: v.optional(clockSchema),
    creatorSide: v.optional(v.union(v.literal('white'), v.literal('black'))),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const now = Date.now()
    const publicId = crypto.randomUUID()

    const initialState = createInitialGameState({
      id: publicId,
      variant: args.variant as GameVariant,
    })

    const creatorSide = args.creatorSide ?? 'white'
    const nextState: GameState = {
      ...initialState,
      clocks: args.clocks,
    }

    const matchDocId = await ctx.db.insert('matches', {
      publicId,
      state: nextState,
      variant: args.variant,
      createdBy: user._id,
      whiteUserId: creatorSide === 'white' ? user._id : undefined,
      blackUserId: creatorSide === 'black' ? user._id : undefined,
      clockStartedAt: undefined,
      createdAt: now,
      updatedAt: now,
    })

    await insertEvent(ctx, {
      matchId: matchDocId,
      type: 'match.created',
      payload: { by: user._id, variant: args.variant, creatorSide },
      createdAt: now,
    })

    return {
      matchId: publicId,
      state: nextState,
    }
  },
})

export const joinMatch = mutation({
  args: {
    authToken: v.string(),
    matchId: v.string(),
    side: sideSchema,
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const match = await requireMatchByPublicId(ctx, args.matchId)
    const now = Date.now()

    const result = await assignSeatAndStartIfNeeded(
      ctx,
      match,
      user._id,
      args.side,
      now
    )

    await insertEvent(ctx, {
      matchId: match._id,
      type: 'match.joined',
      payload: { userId: user._id, side: args.side },
      createdAt: now,
    })

    return {
      state: result.state,
      role: getRoleForUser(result.match, user._id),
    }
  },
})

export const getMatch = query({
  args: {
    authToken: v.string(),
    matchId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const match = await requireMatchByPublicId(ctx, args.matchId)

    const [whiteUser, blackUser] = await Promise.all([
      match.whiteUserId ? ctx.db.get(match.whiteUserId) : null,
      match.blackUserId ? ctx.db.get(match.blackUserId) : null,
    ])

    const state = projectStateWithLiveClock(match.state, match.clockStartedAt)

    return {
      matchId: match.publicId,
      role: getRoleForUser(match, user._id),
      state,
      players: {
        white: whiteUser?.displayName ?? null,
        black: blackUser?.displayName ?? null,
      },
      seatAvailability: {
        whiteOpen: !match.whiteUserId,
        blackOpen: !match.blackUserId,
      },
      drawOfferedBy: match.drawOfferedBy,
      canAbort:
        match.state.gameStatus === 'pending' &&
        match.state.moveHistory.length === 0,
      updatedAt: match.updatedAt,
    }
  },
})

export const getLegalMoves = query({
  args: {
    authToken: v.string(),
    matchId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const match = await requireMatchByPublicId(ctx, args.matchId)

    const actorColor = getActorColor(match, user._id)
    if (!actorColor) {
      return { legalMoves: [] }
    }

    if (!isMatchActive(match.state.gameStatus)) {
      return { legalMoves: [] }
    }

    const liveState = projectStateWithLiveClock(
      match.state,
      match.clockStartedAt
    )
    return {
      legalMoves: computeLegalMoves(liveState, actorColor),
    }
  },
})

export const submitMove = mutation({
  args: {
    authToken: v.string(),
    matchId: v.string(),
    move: moveSchema,
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const match = await requireMatchByPublicId(ctx, args.matchId)
    const now = Date.now()

    const actorColor = getActorColor(match, user._id)
    if (!actorColor) {
      throw new Error('Only seated players can submit moves')
    }

    if (!isMatchActive(match.state.gameStatus)) {
      throw new Error('Moves can only be made in active matches')
    }

    const stateBeforeMove = projectStateWithLiveClock(
      match.state,
      match.clockStartedAt,
      now
    )

    if (stateBeforeMove.currentPlayer !== actorColor) {
      throw new Error('It is not your turn')
    }

    const move: MoveInput = {
      from: args.move.from,
      to: args.move.to,
      promotion: normalizePromotion(args.move.promotion),
    }

    const transitioned = transitionGameState(stateBeforeMove, {
      type: 'move.submit',
      actorColor,
      move,
      timestamp: now,
    })

    if (!transitioned.ok) {
      throw new Error(transitioned.error.message)
    }

    const stateAfterMove = applyIncrementForMover(
      transitioned.state,
      actorColor
    )

    await ctx.db.patch(match._id, {
      state: stateAfterMove,
      clockStartedAt: isMatchActive(stateAfterMove.gameStatus)
        ? now
        : undefined,
      updatedAt: now,
    })

    for (const event of transitioned.events) {
      await insertEvent(ctx, {
        matchId: match._id,
        type: event.type,
        payload: event.payload,
        createdAt: event.timestamp,
      })
    }

    return {
      state: stateAfterMove,
    }
  },
})

export const getLobbyOverview = query({
  args: {
    authToken: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const scanLimit = Math.max(20, Math.min(120, args.limit ?? 40))

    const recent = await ctx.db
      .query('matches')
      .withIndex('by_createdAt')
      .order('desc')
      .take(scanLimit)

    const mine = recent.filter(
      (match) =>
        match.createdBy === user._id ||
        match.whiteUserId === user._id ||
        match.blackUserId === user._id
    )

    const [whiteNames, blackNames] = await Promise.all([
      Promise.all(mine.map((match) => readDisplayName(ctx, match.whiteUserId))),
      Promise.all(mine.map((match) => readDisplayName(ctx, match.blackUserId))),
    ])

    let activeMatches = 0
    let completedMatches = 0
    let totalMoves = 0

    for (const match of mine) {
      totalMoves += match.state.moveHistory.length
      if (
        isMatchActive(match.state.gameStatus) ||
        match.state.gameStatus === 'pending'
      ) {
        activeMatches += 1
      } else {
        completedMatches += 1
      }
    }

    return {
      stats: {
        totalMatches: mine.length,
        activeMatches,
        completedMatches,
        totalMoves,
      },
      recentMatches: mine.slice(0, 12).map((match, index) => ({
        matchId: match.publicId,
        variant: match.variant,
        gameStatus: match.state.gameStatus,
        role: getRoleForUser(match, user._id),
        moveCount: match.state.moveHistory.length,
        currentPlayer: match.state.currentPlayer,
        updatedAt: match.updatedAt,
        opponent:
          match.whiteUserId === user._id
            ? blackNames[index]
            : whiteNames[index],
      })),
    }
  },
})

export const resign = mutation({
  args: {
    authToken: v.string(),
    matchId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const match = await requireMatchByPublicId(ctx, args.matchId)
    const now = Date.now()

    const actorColor = getActorColor(match, user._id)
    if (!actorColor) {
      throw new Error('Only seated players can resign')
    }

    if (!isMatchActive(match.state.gameStatus)) {
      throw new Error('Game is already over')
    }

    const winner: ChessColor = actorColor === 'white' ? 'black' : 'white'

    const transitioned = transitionGameState(match.state, {
      type: 'match.resign',
      actorColor,
      timestamp: now,
    })

    if (!transitioned.ok) {
      throw new Error(transitioned.error.message)
    }

    await ctx.db.patch(match._id, {
      state: transitioned.state,
      clockStartedAt: undefined,
      updatedAt: now,
    })

    await insertEvent(ctx, {
      matchId: match._id,
      type: 'game.ended',
      payload: { reason: 'resignation', winner, by: user._id },
      createdAt: now,
    })

    return { state: transitioned.state }
  },
})

export const offerDraw = mutation({
  args: {
    authToken: v.string(),
    matchId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const match = await requireMatchByPublicId(ctx, args.matchId)
    const now = Date.now()

    const actorColor = getActorColor(match, user._id)
    if (!actorColor) {
      throw new Error('Only seated players can offer a draw')
    }

    if (!isMatchActive(match.state.gameStatus)) {
      throw new Error('Game is already over')
    }

    await ctx.db.patch(match._id, {
      drawOfferedBy: actorColor,
      updatedAt: now,
    })

    await insertEvent(ctx, {
      matchId: match._id,
      type: 'draw.offered',
      payload: { by: actorColor },
      createdAt: now,
    })

    return { success: true }
  },
})

export const respondToDraw = mutation({
  args: {
    authToken: v.string(),
    matchId: v.string(),
    accept: v.boolean(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const match = await requireMatchByPublicId(ctx, args.matchId)
    const now = Date.now()

    const actorColor = getActorColor(match, user._id)
    if (!actorColor) {
      throw new Error('Only seated players can respond to draw offers')
    }

    if (!isMatchActive(match.state.gameStatus)) {
      throw new Error('Game is already over')
    }

    if (
      match.drawOfferedBy === undefined ||
      match.drawOfferedBy === actorColor
    ) {
      throw new Error('No pending draw offer from opponent')
    }

    if (!args.accept) {
      await ctx.db.patch(match._id, {
        drawOfferedBy: undefined,
        updatedAt: now,
      })

      await insertEvent(ctx, {
        matchId: match._id,
        type: 'draw.declined',
        payload: { by: actorColor },
        createdAt: now,
      })

      return { accepted: false, state: match.state }
    }

    const drawState: GameState = {
      ...match.state,
      gameStatus: 'draw',
    }

    await ctx.db.patch(match._id, {
      state: drawState,
      drawOfferedBy: undefined,
      clockStartedAt: undefined,
      updatedAt: now,
    })

    await insertEvent(ctx, {
      matchId: match._id,
      type: 'game.ended',
      payload: { reason: 'draw', by: actorColor },
      createdAt: now,
    })

    return { accepted: true, state: drawState }
  },
})

export const claimTimeout = mutation({
  args: {
    authToken: v.string(),
    matchId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const match = await requireMatchByPublicId(ctx, args.matchId)
    const now = Date.now()

    const actorColor = getActorColor(match, user._id)
    if (!actorColor) {
      throw new Error('Only seated players can claim timeout')
    }

    if (!isMatchActive(match.state.gameStatus)) {
      throw new Error('Game is not active')
    }

    const liveState = projectStateWithLiveClock(
      match.state,
      match.clockStartedAt,
      now
    )
    if (!liveState.clocks) {
      throw new Error('This game has no clock')
    }

    const timedOutColor =
      liveState.currentPlayer === 'white' && liveState.clocks.whiteMs <= 0
        ? 'white'
        : liveState.currentPlayer === 'black' && liveState.clocks.blackMs <= 0
          ? 'black'
          : null

    if (!timedOutColor) {
      throw new Error('No player has timed out')
    }

    if (timedOutColor === actorColor) {
      throw new Error('You cannot claim your own timeout')
    }

    const transitioned = transitionGameState(liveState, {
      type: 'match.resign',
      actorColor: timedOutColor,
      timestamp: now,
    })

    if (!transitioned.ok) {
      throw new Error(transitioned.error.message)
    }

    await ctx.db.patch(match._id, {
      state: transitioned.state,
      drawOfferedBy: undefined,
      clockStartedAt: undefined,
      updatedAt: now,
    })

    await insertEvent(ctx, {
      matchId: match._id,
      type: 'game.ended',
      payload: {
        reason: 'timeout',
        winner: actorColor,
        loser: timedOutColor,
      },
      createdAt: now,
    })

    return { state: transitioned.state }
  },
})

export const abortGame = mutation({
  args: {
    authToken: v.string(),
    matchId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const match = await requireMatchByPublicId(ctx, args.matchId)
    const now = Date.now()

    const actorColor = getActorColor(match, user._id)
    if (!actorColor) {
      throw new Error('Only seated players can abort')
    }

    if (match.state.moveHistory.length > 0) {
      throw new Error('Cannot abort after moves have been made')
    }

    if (match.state.gameStatus !== 'pending') {
      throw new Error('Game already started')
    }

    const transitioned = transitionGameState(match.state, {
      type: 'match.abort',
      timestamp: now,
    })

    if (!transitioned.ok) {
      throw new Error(transitioned.error.message)
    }

    await ctx.db.patch(match._id, {
      state: transitioned.state,
      clockStartedAt: undefined,
      updatedAt: now,
    })

    await insertEvent(ctx, {
      matchId: match._id,
      type: 'game.ended',
      payload: { reason: 'aborted', by: user._id },
      createdAt: now,
    })

    return { state: transitioned.state }
  },
})

async function assignSeatAndStartIfNeeded(
  ctx: any,
  match: Doc<'matches'>,
  userId: Id<'users'>,
  side: 'white' | 'black' | 'spectator',
  now: number
) {
  if (side === 'white' && match.whiteUserId && match.whiteUserId !== userId) {
    throw new Error('White seat is already taken')
  }

  if (side === 'black' && match.blackUserId && match.blackUserId !== userId) {
    throw new Error('Black seat is already taken')
  }

  let nextWhite = match.whiteUserId
  let nextBlack = match.blackUserId

  if (side === 'white') {
    nextWhite = userId
  }

  if (side === 'black') {
    nextBlack = userId
  }

  let nextState = match.state
  let clockStartedAt = match.clockStartedAt

  if (match.state.gameStatus === 'pending' && nextWhite && nextBlack) {
    const started = transitionGameState(match.state, {
      type: 'match.start',
      timestamp: now,
    })

    if (started.ok) {
      nextState = started.state
      clockStartedAt = isMatchActive(started.state.gameStatus) ? now : undefined
      await insertEvent(ctx, {
        matchId: match._id,
        type: 'match.started',
        payload: { whiteUserId: nextWhite, blackUserId: nextBlack },
        createdAt: now,
      })
    }
  }

  await ctx.db.patch(match._id, {
    whiteUserId: nextWhite,
    blackUserId: nextBlack,
    state: nextState,
    clockStartedAt,
    updatedAt: now,
  })

  const updated = await ctx.db.get(match._id)
  if (!updated) {
    throw new Error('Failed to load updated match')
  }

  return {
    match: updated,
    state: updated.state,
  }
}

async function requireUser(ctx: any, authToken: string): Promise<Doc<'users'>> {
  const user = await ctx.db
    .query('users')
    .withIndex('by_authToken', (q: any) => q.eq('authToken', authToken))
    .first()

  if (!user) {
    throw new Error('Session not found. Please sign in again.')
  }

  return user
}

async function requireMatchByPublicId(
  ctx: any,
  publicId: string
): Promise<Doc<'matches'>> {
  const match = await ctx.db
    .query('matches')
    .withIndex('by_publicId', (q: any) => q.eq('publicId', publicId))
    .first()

  if (!match) {
    throw new Error('Match not found')
  }

  return match
}

function getRoleForUser(match: Doc<'matches'>, userId: Id<'users'>) {
  if (match.whiteUserId === userId) {
    return 'white' as const
  }

  if (match.blackUserId === userId) {
    return 'black' as const
  }

  return 'spectator' as const
}

function getActorColor(
  match: Doc<'matches'>,
  userId: Id<'users'>
): ChessColor | null {
  if (match.whiteUserId === userId) {
    return 'white'
  }

  if (match.blackUserId === userId) {
    return 'black'
  }

  return null
}

function isMatchActive(status: string) {
  return ACTIVE_GAME_STATUSES.has(status)
}

function projectStateWithLiveClock(
  state: GameState,
  clockStartedAt: number | undefined,
  now = Date.now()
): GameState {
  if (!state.clocks || !clockStartedAt || !isMatchActive(state.gameStatus)) {
    return state
  }

  const elapsed = Math.max(0, now - clockStartedAt)
  if (elapsed === 0) {
    return state
  }

  if (state.currentPlayer === 'white') {
    return {
      ...state,
      clocks: {
        ...state.clocks,
        whiteMs: Math.max(0, state.clocks.whiteMs - elapsed),
      },
    }
  }

  return {
    ...state,
    clocks: {
      ...state.clocks,
      blackMs: Math.max(0, state.clocks.blackMs - elapsed),
    },
  }
}

function applyIncrementForMover(
  state: GameState,
  actorColor: ChessColor
): GameState {
  if (!state.clocks || state.clocks.incrementMs <= 0) {
    return state
  }

  if (actorColor === 'white') {
    return {
      ...state,
      clocks: {
        ...state.clocks,
        whiteMs: state.clocks.whiteMs + state.clocks.incrementMs,
      },
    }
  }

  return {
    ...state,
    clocks: {
      ...state.clocks,
      blackMs: state.clocks.blackMs + state.clocks.incrementMs,
    },
  }
}

async function insertEvent(
  ctx: any,
  input: {
    matchId: Id<'matches'>
    type: string
    payload: unknown
    createdAt: number
  }
) {
  const existing = await ctx.db
    .query('matchEvents')
    .withIndex('by_matchId_sequence', (q: any) =>
      q.eq('matchId', input.matchId)
    )
    .collect()

  await ctx.db.insert('matchEvents', {
    matchId: input.matchId,
    sequence: existing.length + 1,
    type: input.type,
    payload: input.payload,
    createdAt: input.createdAt,
  })
}

async function readDisplayName(ctx: any, userId: Id<'users'> | undefined) {
  if (!userId) {
    return null
  }

  const user = await ctx.db.get(userId)
  return user?.displayName ?? null
}

function normalizePromotion(promotion?: string): PieceType | undefined {
  if (
    promotion === 'pawn' ||
    promotion === 'rook' ||
    promotion === 'knight' ||
    promotion === 'bishop' ||
    promotion === 'queen' ||
    promotion === 'king'
  ) {
    return promotion
  }

  return undefined
}
