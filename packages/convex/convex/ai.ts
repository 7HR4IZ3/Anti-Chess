import type { Doc } from './_generated/dataModel'
import { mutation, query } from './_generated/server'
import { v } from 'convex/values'

const providerSchema = v.union(
  v.literal('openai'),
  v.literal('anthropic'),
  v.literal('google'),
  v.literal('openrouter')
)

export const getArenaConfig = query({
  args: {
    authToken: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)

    const [keys, profile] = await Promise.all([
      ctx.db
        .query('aiProviderKeys')
        .withIndex('by_userId', (q: any) => q.eq('userId', user._id))
        .collect(),
      ctx.db
        .query('aiProfiles')
        .withIndex('by_userId', (q: any) => q.eq('userId', user._id))
        .first(),
    ])

    return {
      keys: keys.map((row) => ({
        provider: row.provider,
        hasKey: Boolean(row.apiKey),
        maskedKey: maskApiKey(row.apiKey),
        updatedAt: row.updatedAt,
      })),
      profile:
        profile ??
        ({
          defaultProvider: undefined,
          whiteProvider: undefined,
          blackProvider: undefined,
          whiteModel: undefined,
          blackModel: undefined,
          systemPrompt: '',
          temperature: 0.7,
          maxTurns: 120,
          thinkMode: 'balanced',
          allowSpeculativeMoves: true,
          autoStartOnReady: true,
        } as const),
    }
  },
})

export const setProviderKey = mutation({
  args: {
    authToken: v.string(),
    provider: providerSchema,
    apiKey: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const apiKey = args.apiKey.trim()

    if (!apiKey) {
      throw new Error('API key is required')
    }

    const now = Date.now()
    const existing = await ctx.db
      .query('aiProviderKeys')
      .withIndex('by_userId_provider', (q: any) =>
        q.eq('userId', user._id).eq('provider', args.provider)
      )
      .first()

    if (existing) {
      await ctx.db.patch(existing._id, {
        apiKey,
        updatedAt: now,
      })
    } else {
      await ctx.db.insert('aiProviderKeys', {
        userId: user._id,
        provider: args.provider,
        apiKey,
        createdAt: now,
        updatedAt: now,
      })
    }

    return { success: true }
  },
})

export const clearProviderKey = mutation({
  args: {
    authToken: v.string(),
    provider: providerSchema,
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const existing = await ctx.db
      .query('aiProviderKeys')
      .withIndex('by_userId_provider', (q: any) =>
        q.eq('userId', user._id).eq('provider', args.provider)
      )
      .first()

    if (existing) {
      await ctx.db.delete(existing._id)
    }

    return { success: true }
  },
})

export const saveArenaProfile = mutation({
  args: {
    authToken: v.string(),
    defaultProvider: v.optional(providerSchema),
    whiteProvider: v.optional(providerSchema),
    blackProvider: v.optional(providerSchema),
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
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const now = Date.now()

    const existing = await ctx.db
      .query('aiProfiles')
      .withIndex('by_userId', (q: any) => q.eq('userId', user._id))
      .first()

    const payload = {
      userId: user._id,
      defaultProvider: args.defaultProvider,
      whiteProvider: args.whiteProvider,
      blackProvider: args.blackProvider,
      whiteModel: args.whiteModel,
      blackModel: args.blackModel,
      systemPrompt: args.systemPrompt,
      temperature: args.temperature,
      maxTurns: Math.max(20, Math.min(400, Math.floor(args.maxTurns))),
      thinkMode: args.thinkMode,
      allowSpeculativeMoves: args.allowSpeculativeMoves,
      autoStartOnReady: args.autoStartOnReady,
      updatedAt: now,
    }

    if (existing) {
      await ctx.db.patch(existing._id, payload)
    } else {
      await ctx.db.insert('aiProfiles', {
        ...payload,
        createdAt: now,
      })
    }

    return { success: true }
  },
})

export const createArenaBattle = mutation({
  args: {
    authToken: v.string(),
    whiteProvider: providerSchema,
    whiteModel: v.string(),
    blackProvider: providerSchema,
    blackModel: v.string(),
    variant: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const now = Date.now()

    await assertProviderReady(ctx, user._id, args.whiteProvider)
    await assertProviderReady(ctx, user._id, args.blackProvider)

    const battleId = await ctx.db.insert('aiBattles', {
      createdBy: user._id,
      whiteProvider: args.whiteProvider,
      whiteModel: args.whiteModel,
      blackProvider: args.blackProvider,
      blackModel: args.blackModel,
      variant: args.variant,
      status: 'queued',
      result: undefined,
      createdAt: now,
      updatedAt: now,
    })

    return { battleId }
  },
})

export const getRecentBattles = query({
  args: {
    authToken: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const limit = Math.max(5, Math.min(40, args.limit ?? 12))

    return ctx.db
      .query('aiBattles')
      .withIndex('by_createdBy_createdAt', (q: any) =>
        q.eq('createdBy', user._id)
      )
      .order('desc')
      .take(limit)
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

async function assertProviderReady(
  ctx: any,
  userId: Doc<'users'>['_id'],
  provider: 'openai' | 'anthropic' | 'google' | 'openrouter'
) {
  const key = await ctx.db
    .query('aiProviderKeys')
    .withIndex('by_userId_provider', (q: any) =>
      q.eq('userId', userId).eq('provider', provider)
    )
    .first()

  if (!key) {
    throw new Error(`Missing API key for ${provider}`)
  }
}

function maskApiKey(raw: string) {
  if (raw.length < 10) {
    return '********'
  }

  return `${raw.slice(0, 4)}...${raw.slice(-4)}`
}
