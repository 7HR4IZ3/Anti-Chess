import type { Doc, Id } from './_generated/dataModel'
import { mutation, query } from './_generated/server'
import { v } from 'convex/values'

type FriendSummary = {
  userId: Id<'users'>
  displayName: string
  createdAt: number
}

export const getFriends = query({
  args: {
    authToken: v.string(),
    search: v.optional(v.string()),
    sort: v.optional(v.union(v.literal('name_asc'), v.literal('newest'))),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const [asA, asB] = await Promise.all([
      ctx.db
        .query('friendships')
        .withIndex('by_userAId', (q: any) => q.eq('userAId', user._id))
        .collect(),
      ctx.db
        .query('friendships')
        .withIndex('by_userBId', (q: any) => q.eq('userBId', user._id))
        .collect(),
    ])

    const rows: FriendSummary[] = []
    for (const friendship of asA) {
      const friend = await ctx.db.get(friendship.userBId)
      if (friend) {
        rows.push({
          userId: friend._id,
          displayName: friend.displayName ?? 'Unknown',
          createdAt: friendship.createdAt,
        })
      }
    }

    for (const friendship of asB) {
      const friend = await ctx.db.get(friendship.userAId)
      if (friend) {
        rows.push({
          userId: friend._id,
          displayName: friend.displayName ?? 'Unknown',
          createdAt: friendship.createdAt,
        })
      }
    }

    const search = (args.search ?? '').trim().toLowerCase()
    let filtered = rows
    if (search) {
      filtered = rows.filter((row) =>
        row.displayName.toLowerCase().includes(search)
      )
    }

    if ((args.sort ?? 'newest') === 'name_asc') {
      filtered.sort((a, b) => a.displayName.localeCompare(b.displayName))
    } else {
      filtered.sort((a, b) => b.createdAt - a.createdAt)
    }

    return filtered
  },
})

export const getIncomingRequests = query({
  args: { authToken: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const requests = await ctx.db
      .query('friendRequests')
      .withIndex('by_toUserId_status', (q: any) =>
        q.eq('toUserId', user._id).eq('status', 'pending')
      )
      .collect()

    const hydrated = await Promise.all(
      requests.map(async (request) => {
        const fromUser = await ctx.db.get(request.fromUserId)
        return {
          requestId: request._id,
          fromUserId: request.fromUserId,
          fromDisplayName: fromUser?.displayName ?? 'Unknown',
          createdAt: request.createdAt,
        }
      })
    )

    return hydrated.sort((a, b) => b.createdAt - a.createdAt)
  },
})

export const getOutgoingRequests = query({
  args: { authToken: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const requests = await ctx.db
      .query('friendRequests')
      .withIndex('by_fromUserId_status', (q: any) =>
        q.eq('fromUserId', user._id).eq('status', 'pending')
      )
      .collect()

    const hydrated = await Promise.all(
      requests.map(async (request) => {
        const toUser = await ctx.db.get(request.toUserId)
        return {
          requestId: request._id,
          toUserId: request.toUserId,
          toDisplayName: toUser?.displayName ?? 'Unknown',
          createdAt: request.createdAt,
        }
      })
    )

    return hydrated.sort((a, b) => b.createdAt - a.createdAt)
  },
})

export const searchUsers = query({
  args: {
    authToken: v.string(),
    search: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const needle = args.search.trim().toLowerCase()

    if (needle.length < 2) {
      return []
    }

    const users = await ctx.db.query('users').collect()
    const myPairKeys = new Set<string>()

    const [asA, asB] = await Promise.all([
      ctx.db
        .query('friendships')
        .withIndex('by_userAId', (q: any) => q.eq('userAId', user._id))
        .collect(),
      ctx.db
        .query('friendships')
        .withIndex('by_userBId', (q: any) => q.eq('userBId', user._id))
        .collect(),
    ])

    for (const friendship of [...asA, ...asB]) {
      myPairKeys.add(friendship.pairKey)
    }

    const outgoing = await ctx.db
      .query('friendRequests')
      .withIndex('by_fromUserId_status', (q: any) =>
        q.eq('fromUserId', user._id).eq('status', 'pending')
      )
      .collect()

    const incoming = await ctx.db
      .query('friendRequests')
      .withIndex('by_toUserId_status', (q: any) =>
        q.eq('toUserId', user._id).eq('status', 'pending')
      )
      .collect()

    const pendingPairKeys = new Set<string>()
    for (const req of [...outgoing, ...incoming]) {
      pendingPairKeys.add(req.pairKey)
    }

    return users
      .filter((candidate) => {
        if (candidate._id === user._id) {
          return false
        }

        const displayName = candidate.displayName ?? ''
        if (!displayName.toLowerCase().includes(needle)) {
          return false
        }

        const pairKey = buildPairKey(user._id, candidate._id)
        if (myPairKeys.has(pairKey) || pendingPairKeys.has(pairKey)) {
          return false
        }

        return true
      })
      .slice(0, 12)
      .map((candidate) => ({
        userId: candidate._id,
        displayName: candidate.displayName ?? 'Unknown',
      }))
  },
})

export const sendFriendRequest = mutation({
  args: {
    authToken: v.string(),
    toUserId: v.id('users'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)

    if (user._id === args.toUserId) {
      throw new Error('Cannot send friend request to yourself')
    }

    const toUser = await ctx.db.get(args.toUserId)
    if (!toUser) {
      throw new Error('User not found')
    }

    const pairKey = buildPairKey(user._id, args.toUserId)
    const existingFriendship = await ctx.db
      .query('friendships')
      .withIndex('by_pairKey', (q: any) => q.eq('pairKey', pairKey))
      .first()

    if (existingFriendship) {
      throw new Error('You are already friends')
    }

    const existingRequest = await ctx.db
      .query('friendRequests')
      .withIndex('by_pairKey', (q: any) => q.eq('pairKey', pairKey))
      .collect()

    const pending = existingRequest.find((r) => r.status === 'pending')
    if (pending) {
      throw new Error('Friend request already pending')
    }

    const now = Date.now()
    await ctx.db.insert('friendRequests', {
      fromUserId: user._id,
      toUserId: args.toUserId,
      pairKey,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    })

    return { success: true }
  },
})

export const respondToFriendRequest = mutation({
  args: {
    authToken: v.string(),
    requestId: v.id('friendRequests'),
    accept: v.boolean(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const request = await ctx.db.get(args.requestId)

    if (!request) {
      throw new Error('Request not found')
    }

    if (request.toUserId !== user._id) {
      throw new Error('Request does not belong to you')
    }

    if (request.status !== 'pending') {
      return { success: true }
    }

    const now = Date.now()
    if (!args.accept) {
      await ctx.db.patch(request._id, {
        status: 'rejected',
        updatedAt: now,
        respondedAt: now,
      })
      return { success: true }
    }

    await ctx.db.patch(request._id, {
      status: 'accepted',
      updatedAt: now,
      respondedAt: now,
    })

    const [aId, bId] = sortPairIds(request.fromUserId, request.toUserId)
    const existingFriendship = await ctx.db
      .query('friendships')
      .withIndex('by_pairKey', (q: any) => q.eq('pairKey', request.pairKey))
      .first()

    if (!existingFriendship) {
      await ctx.db.insert('friendships', {
        userAId: aId,
        userBId: bId,
        pairKey: request.pairKey,
        createdAt: now,
      })
    }

    return { success: true }
  },
})

export const cancelFriendRequest = mutation({
  args: {
    authToken: v.string(),
    requestId: v.id('friendRequests'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const request = await ctx.db.get(args.requestId)

    if (!request) {
      throw new Error('Request not found')
    }

    if (request.fromUserId !== user._id) {
      throw new Error('Not allowed')
    }

    if (request.status !== 'pending') {
      return { success: true }
    }

    await ctx.db.patch(request._id, {
      status: 'cancelled',
      updatedAt: Date.now(),
    })

    return { success: true }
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

function sortPairIds(a: Id<'users'>, b: Id<'users'>) {
  return String(a) < String(b) ? [a, b] : [b, a]
}

function buildPairKey(a: Id<'users'>, b: Id<'users'>) {
  const [left, right] = sortPairIds(a, b)
  return `${left}:${right}`
}
