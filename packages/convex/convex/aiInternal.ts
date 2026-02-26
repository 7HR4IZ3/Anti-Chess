import type { Doc, Id } from './_generated/dataModel'
import { internalMutation, internalQuery } from './_generated/server'
import { v } from 'convex/values'

const providerSchema = v.union(
  v.literal('openai'),
  v.literal('openai_oauth'),
  v.literal('anthropic'),
  v.literal('google'),
  v.literal('openrouter')
)

export const prepareBattleRun = internalMutation({
  args: {
    authToken: v.string(),
    battleId: v.id('aiBattles'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const battle = await ctx.db.get(args.battleId)

    if (!battle || battle.createdBy !== user._id) {
      throw new Error('Battle not found')
    }

    if (battle.status === 'completed' || battle.status === 'failed') {
      return {
        status: battle.status as 'completed' | 'failed',
        result: battle.result,
      }
    }

    if (battle.status === 'running') {
      return { status: 'running' as const }
    }

    const profile = await ctx.db
      .query('aiProfiles')
      .withIndex('by_userId', (q: any) => q.eq('userId', user._id))
      .first()

    const [whiteKey, blackKey] = await Promise.all([
      readProviderKey(
        ctx,
        user._id,
        battle.whiteProvider as
          | 'openai'
          | 'openai_oauth'
          | 'anthropic'
          | 'google'
          | 'openrouter'
      ),
      readProviderKey(
        ctx,
        user._id,
        battle.blackProvider as
          | 'openai'
          | 'openai_oauth'
          | 'anthropic'
          | 'google'
          | 'openrouter'
      ),
    ])

    const events = await ctx.db
      .query('aiBattleEvents')
      .withIndex('by_battleId_sequence', (q: any) =>
        q.eq('battleId', battle._id)
      )
      .collect()

    if (events.length > 0) {
      for (const event of events) {
        await ctx.db.delete(event._id)
      }
    }

    await ctx.db.patch(args.battleId, {
      status: 'running',
      result: undefined,
      updatedAt: Date.now(),
    })

    return {
      status: 'ready' as const,
      userId: user._id,
      battleId: battle._id,
      variant: battle.variant,
      whiteProvider: battle.whiteProvider,
      whiteModel: battle.whiteModel,
      blackProvider: battle.blackProvider,
      blackModel: battle.blackModel,
      whiteApiKey: whiteKey,
      blackApiKey: blackKey,
      maxTurns: profile?.maxTurns ?? 120,
      temperature: profile?.temperature ?? 0.7,
      systemPrompt: profile?.systemPrompt ?? '',
    }
  },
})

export const appendBattleTurn = internalMutation({
  args: {
    battleId: v.id('aiBattles'),
    actorColor: v.union(v.literal('white'), v.literal('black')),
    provider: providerSchema,
    model: v.string(),
    prompt: v.string(),
    responseText: v.string(),
    legalMovesUci: v.array(v.string()),
    selectedMoveUci: v.optional(v.string()),
    accepted: v.boolean(),
    rejectionReason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const latest = await ctx.db
      .query('aiBattleEvents')
      .withIndex('by_battleId_sequence', (q: any) =>
        q.eq('battleId', args.battleId)
      )
      .order('desc')
      .first()

    const sequence = (latest?.sequence ?? -1) + 1

    await ctx.db.insert('aiBattleEvents', {
      battleId: args.battleId,
      sequence,
      actorColor: args.actorColor,
      provider: args.provider,
      model: args.model,
      prompt: args.prompt,
      responseText: args.responseText,
      legalMovesUci: args.legalMovesUci,
      selectedMoveUci: args.selectedMoveUci,
      accepted: args.accepted,
      rejectionReason: args.rejectionReason,
      createdAt: Date.now(),
    })
  },
})

export const finishBattleRun = internalMutation({
  args: {
    battleId: v.id('aiBattles'),
    status: v.union(v.literal('completed'), v.literal('failed')),
    result: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.battleId, {
      status: args.status,
      result: args.result,
      updatedAt: Date.now(),
    })
  },
})

export const getBattleRuntimeStatus = internalQuery({
  args: {
    battleId: v.id('aiBattles'),
  },
  handler: async (ctx, args) => {
    const battle = await ctx.db.get(args.battleId)
    return battle?.status ?? null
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

async function readProviderKey(
  ctx: any,
  userId: Id<'users'>,
  provider: 'openai' | 'openai_oauth' | 'anthropic' | 'google' | 'openrouter'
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

  if (provider === 'openai_oauth') {
    if (!key.oauthAccessToken || !key.oauthAccountId) {
      throw new Error(`Missing OAuth credentials for ${provider}`)
    }
    return {
      kind: 'openai_oauth' as const,
      accessToken: key.oauthAccessToken,
      accountId: key.oauthAccountId,
      refreshToken: key.oauthRefreshToken,
    }
  }

  if (!key.apiKey) {
    throw new Error(`Missing API key for ${provider}`)
  }

  return {
    kind: 'api_key' as const,
    apiKey: key.apiKey,
  }
}
