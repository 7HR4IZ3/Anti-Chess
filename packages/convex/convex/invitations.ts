import { transitionGameState } from '@chess/engine'
import type { Doc, Id } from './_generated/dataModel'
import { mutation, query } from './_generated/server'
import { v } from 'convex/values'

const invitedSideSchema = v.union(v.literal('white'), v.literal('black'))

export const createInvite = mutation({
  args: {
    authToken: v.string(),
    matchId: v.string(),
    side: invitedSideSchema,
    targetDisplayName: v.optional(v.string()),
    targetUserId: v.optional(v.id('users')),
  },
  handler: async (ctx, args) => {
    const fromUser = await requireUser(ctx, args.authToken)
    const match = await requireMatchByPublicId(ctx, args.matchId)

    if (match.createdBy !== fromUser._id) {
      throw new Error('Only match creator can invite players')
    }

    let toUser: Doc<'users'> | null = null

    if (args.targetUserId) {
      toUser = await ctx.db.get(args.targetUserId)
    } else {
      const targetDisplayName = (args.targetDisplayName ?? '').trim()
      if (!targetDisplayName) {
        throw new Error('Invite target is required')
      }

      toUser = await ctx.db
        .query('users')
        .withIndex('by_displayNameLower', (q: any) =>
          q.eq('displayNameLower', targetDisplayName.toLowerCase())
        )
        .first()
    }

    if (!toUser) {
      throw new Error('Player not found')
    }

    if (toUser._id === fromUser._id) {
      throw new Error('You cannot invite yourself')
    }

    if (
      args.side === 'white' &&
      match.whiteUserId &&
      match.whiteUserId !== toUser._id
    ) {
      throw new Error('White seat is already occupied')
    }

    if (
      args.side === 'black' &&
      match.blackUserId &&
      match.blackUserId !== toUser._id
    ) {
      throw new Error('Black seat is already occupied')
    }

    const existing = await ctx.db
      .query('invitations')
      .withIndex('by_matchId', (q: any) => q.eq('matchId', match._id))
      .collect()

    const duplicatePending = existing.find(
      (invite) =>
        invite.toUserId === toUser._id &&
        invite.side === args.side &&
        invite.status === 'pending'
    )

    if (duplicatePending) {
      return {
        invitationId: duplicatePending._id,
      }
    }

    const now = Date.now()
    const invitationId = await ctx.db.insert('invitations', {
      matchId: match._id,
      fromUserId: fromUser._id,
      toUserId: toUser._id,
      side: args.side,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    })

    return { invitationId }
  },
})

export const getPendingInvites = query({
  args: { authToken: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)

    const invites = await ctx.db
      .query('invitations')
      .withIndex('by_toUserId_status', (q: any) =>
        q.eq('toUserId', user._id).eq('status', 'pending')
      )
      .collect()

    const hydrated = await Promise.all(
      invites.map(async (invite) => {
        const [match, fromUser] = await Promise.all([
          ctx.db.get(invite.matchId),
          ctx.db.get(invite.fromUserId),
        ])

        if (!match) {
          return null
        }

        return {
          invitationId: invite._id,
          matchId: match.publicId,
          side: invite.side,
          fromDisplayName: fromUser?.displayName ?? 'Unknown',
          createdAt: invite.createdAt,
        }
      })
    )

    return hydrated.filter(Boolean)
  },
})

export const getOutgoingInvitesForMatch = query({
  args: {
    authToken: v.string(),
    matchId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const match = await requireMatchByPublicId(ctx, args.matchId)

    if (match.createdBy !== user._id) {
      throw new Error('Not allowed')
    }

    const invites = await ctx.db
      .query('invitations')
      .withIndex('by_matchId', (q: any) => q.eq('matchId', match._id))
      .collect()

    const withNames = await Promise.all(
      invites.map(async (invite) => {
        const target = await ctx.db.get(invite.toUserId)
        return {
          invitationId: invite._id,
          side: invite.side,
          status: invite.status,
          toDisplayName: target?.displayName ?? 'Unknown',
          updatedAt: invite.updatedAt,
        }
      })
    )

    return withNames
  },
})

export const respondToInvite = mutation({
  args: {
    authToken: v.string(),
    invitationId: v.id('invitations'),
    accept: v.boolean(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const invite = await ctx.db.get(args.invitationId)

    if (!invite) {
      throw new Error('Invite not found')
    }

    if (invite.toUserId !== user._id) {
      throw new Error('Invite does not belong to you')
    }

    if (invite.status !== 'pending') {
      return {
        status: invite.status,
        matchId: null,
      }
    }

    const now = Date.now()

    if (!args.accept) {
      await ctx.db.patch(invite._id, {
        status: 'denied',
        updatedAt: now,
        respondedAt: now,
      })

      return {
        status: 'denied',
        matchId: null,
      }
    }

    const match = await ctx.db.get(invite.matchId)
    if (!match) {
      throw new Error('Match not found')
    }

    if (
      invite.side === 'white' &&
      match.whiteUserId &&
      match.whiteUserId !== user._id
    ) {
      throw new Error('White seat is no longer available')
    }

    if (
      invite.side === 'black' &&
      match.blackUserId &&
      match.blackUserId !== user._id
    ) {
      throw new Error('Black seat is no longer available')
    }

    const whiteUserId = invite.side === 'white' ? user._id : match.whiteUserId
    const blackUserId = invite.side === 'black' ? user._id : match.blackUserId

    let nextState = match.state
    let clockStartedAt = match.clockStartedAt

    if (match.state.gameStatus === 'pending' && whiteUserId && blackUserId) {
      const started = transitionGameState(match.state, {
        type: 'match.start',
        timestamp: now,
      })
      if (started.ok) {
        nextState = started.state
        clockStartedAt = now
      }
    }

    await ctx.db.patch(match._id, {
      whiteUserId,
      blackUserId,
      state: nextState,
      clockStartedAt,
      updatedAt: now,
    })

    await ctx.db.patch(invite._id, {
      status: 'accepted',
      updatedAt: now,
      respondedAt: now,
    })

    return {
      status: 'accepted',
      matchId: match.publicId,
    }
  },
})

async function requireUser(ctx: any, authToken: string): Promise<Doc<'users'>> {
  const user = await ctx.db
    .query('users')
    .withIndex('by_authToken', (q: any) => q.eq('authToken', authToken))
    .first()

  if (!user) {
    throw new Error('Session not found')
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
