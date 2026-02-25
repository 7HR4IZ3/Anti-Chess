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
})
