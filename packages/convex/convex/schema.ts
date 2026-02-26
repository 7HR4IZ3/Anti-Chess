import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export default defineSchema({
  users: defineTable({
    authToken: v.string(),
    displayName: v.optional(v.string()),
    displayNameLower: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_authToken', ['authToken'])
    .index('by_displayNameLower', ['displayNameLower']),

  matches: defineTable({
    publicId: v.string(),
    state: v.any(),
    variant: v.string(),
    createdBy: v.id('users'),
    whiteUserId: v.optional(v.id('users')),
    blackUserId: v.optional(v.id('users')),
    clockStartedAt: v.optional(v.number()),
    drawOfferedBy: v.optional(v.union(v.literal('white'), v.literal('black'))),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_publicId', ['publicId'])
    .index('by_createdAt', ['createdAt'])
    .index('by_variant', ['variant']),

  matchEvents: defineTable({
    matchId: v.id('matches'),
    sequence: v.number(),
    type: v.string(),
    payload: v.any(),
    createdAt: v.number(),
  }).index('by_matchId_sequence', ['matchId', 'sequence']),

  invitations: defineTable({
    matchId: v.id('matches'),
    fromUserId: v.id('users'),
    toUserId: v.id('users'),
    side: v.union(v.literal('white'), v.literal('black')),
    status: v.union(
      v.literal('pending'),
      v.literal('accepted'),
      v.literal('denied'),
      v.literal('cancelled')
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
    respondedAt: v.optional(v.number()),
  })
    .index('by_toUserId_status', ['toUserId', 'status'])
    .index('by_matchId', ['matchId'])
    .index('by_fromUserId_status', ['fromUserId', 'status']),

  friendRequests: defineTable({
    fromUserId: v.id('users'),
    toUserId: v.id('users'),
    pairKey: v.string(),
    status: v.union(
      v.literal('pending'),
      v.literal('accepted'),
      v.literal('rejected'),
      v.literal('cancelled')
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
    respondedAt: v.optional(v.number()),
  })
    .index('by_toUserId_status', ['toUserId', 'status'])
    .index('by_fromUserId_status', ['fromUserId', 'status'])
    .index('by_pairKey', ['pairKey']),

  friendships: defineTable({
    userAId: v.id('users'),
    userBId: v.id('users'),
    pairKey: v.string(),
    createdAt: v.number(),
  })
    .index('by_userAId', ['userAId'])
    .index('by_userBId', ['userBId'])
    .index('by_pairKey', ['pairKey']),

  tournaments: defineTable({
    publicId: v.string(),
    name: v.string(),
    nameLower: v.string(),
    description: v.optional(v.string()),
    format: v.union(
      v.literal('single_elimination'),
      v.literal('swiss'),
      v.literal('round_robin')
    ),
    status: v.union(
      v.literal('upcoming'),
      v.literal('live'),
      v.literal('completed')
    ),
    maxParticipants: v.number(),
    allowAgents: v.boolean(),
    timeControl: v.optional(v.string()),
    scoring: v.object({
      win: v.number(),
      draw: v.number(),
      loss: v.number(),
    }),
    startAt: v.optional(v.number()),
    createdBy: v.id('users'),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_publicId', ['publicId'])
    .index('by_createdAt', ['createdAt'])
    .index('by_status_createdAt', ['status', 'createdAt'])
    .index('by_createdBy_createdAt', ['createdBy', 'createdAt'])
    .index('by_nameLower', ['nameLower']),

  tournamentParticipants: defineTable({
    tournamentId: v.id('tournaments'),
    entryType: v.union(v.literal('user'), v.literal('agent')),
    userId: v.optional(v.id('users')),
    agentName: v.optional(v.string()),
    agentProvider: v.optional(v.string()),
    agentModel: v.optional(v.string()),
    joinedBy: v.id('users'),
    joinedAt: v.number(),
    updatedAt: v.number(),
    points: v.number(),
    wins: v.number(),
    draws: v.number(),
    losses: v.number(),
    buchholz: v.number(),
  })
    .index('by_tournamentId', ['tournamentId'])
    .index('by_tournamentId_userId', ['tournamentId', 'userId'])
    .index('by_tournamentId_points', ['tournamentId', 'points'])
    .index('by_userId', ['userId']),

  aiProviderKeys: defineTable({
    userId: v.id('users'),
    provider: v.union(
      v.literal('openai'),
      v.literal('openai_oauth'),
      v.literal('anthropic'),
      v.literal('google'),
      v.literal('openrouter')
    ),
    apiKey: v.string(),
    oauthAccessToken: v.optional(v.string()),
    oauthAccountId: v.optional(v.string()),
    oauthRefreshToken: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_userId_provider', ['userId', 'provider'])
    .index('by_userId', ['userId']),

  aiProfiles: defineTable({
    userId: v.id('users'),
    defaultProvider: v.optional(
      v.union(
        v.literal('openai'),
        v.literal('openai_oauth'),
        v.literal('anthropic'),
        v.literal('google'),
        v.literal('openrouter')
      )
    ),
    whiteProvider: v.optional(
      v.union(
        v.literal('openai'),
        v.literal('openai_oauth'),
        v.literal('anthropic'),
        v.literal('google'),
        v.literal('openrouter')
      )
    ),
    blackProvider: v.optional(
      v.union(
        v.literal('openai'),
        v.literal('openai_oauth'),
        v.literal('anthropic'),
        v.literal('google'),
        v.literal('openrouter')
      )
    ),
    whiteModel: v.optional(v.string()),
    blackModel: v.optional(v.string()),
    systemPrompt: v.optional(v.string()),
    temperature: v.number(),
    maxTurns: v.number(),
    thinkMode: v.union(
      v.literal('fast'),
      v.literal('balanced'),
      v.literal('deep')
    ),
    allowSpeculativeMoves: v.boolean(),
    autoStartOnReady: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index('by_userId', ['userId']),

  aiBattles: defineTable({
    createdBy: v.id('users'),
    whiteProvider: v.string(),
    whiteModel: v.string(),
    blackProvider: v.string(),
    blackModel: v.string(),
    variant: v.string(),
    status: v.union(
      v.literal('queued'),
      v.literal('running'),
      v.literal('completed'),
      v.literal('failed'),
      v.literal('aborted')
    ),
    result: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_createdBy_createdAt', ['createdBy', 'createdAt'])
    .index('by_createdAt', ['createdAt']),

  aiBattleEvents: defineTable({
    battleId: v.id('aiBattles'),
    sequence: v.number(),
    actorColor: v.union(v.literal('white'), v.literal('black')),
    provider: v.string(),
    model: v.string(),
    prompt: v.string(),
    responseText: v.string(),
    legalMovesUci: v.array(v.string()),
    selectedMoveUci: v.optional(v.string()),
    accepted: v.boolean(),
    rejectionReason: v.optional(v.string()),
    createdAt: v.number(),
  }).index('by_battleId_sequence', ['battleId', 'sequence']),
})
