import { mutation, query } from './_generated/server'
import { v } from 'convex/values'

export const signIn = mutation({
  args: {
    displayName: v.string(),
  },
  handler: async (ctx, args) => {
    const displayName = args.displayName.trim()
    if (!displayName) {
      throw new Error('Display name is required')
    }

    if (displayName.length > 40) {
      throw new Error('Display name must be 40 characters or less')
    }

    const now = Date.now()
    const authToken = crypto.randomUUID()
    const displayNameLower = displayName.toLowerCase()

    const userId = await ctx.db.insert('users', {
      authToken,
      displayName,
      displayNameLower,
      createdAt: now,
      updatedAt: now,
    })

    const user = await ctx.db.get(userId)

    if (!user) {
      throw new Error('Failed to create user')
    }

    return {
      authToken,
      user,
    }
  },
})

export const getCurrentUser = query({
  args: {
    authToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!args.authToken) {
      return null
    }

    const authToken = args.authToken

    return ctx.db
      .query('users')
      .withIndex('by_authToken', (q) => q.eq('authToken', authToken))
      .first()
  },
})

export const updateDisplayName = mutation({
  args: {
    authToken: v.string(),
    displayName: v.string(),
  },
  handler: async (ctx, args) => {
    const displayName = args.displayName.trim()
    if (!displayName) {
      throw new Error('Display name is required')
    }

    if (displayName.length > 40) {
      throw new Error('Display name must be 40 characters or less')
    }

    const user = await ctx.db
      .query('users')
      .withIndex('by_authToken', (q) => q.eq('authToken', args.authToken))
      .first()

    if (!user) {
      throw new Error('Session not found')
    }

    await ctx.db.patch(user._id, {
      displayName,
      displayNameLower: displayName.toLowerCase(),
      updatedAt: Date.now(),
    })

    return {
      ...user,
      displayName,
    }
  },
})
