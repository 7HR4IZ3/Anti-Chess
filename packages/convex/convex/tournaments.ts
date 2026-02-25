import type { Doc, Id } from './_generated/dataModel'
import { mutation, query } from './_generated/server'
import { v } from 'convex/values'

const tournamentFormatSchema = v.union(
  v.literal('single_elimination'),
  v.literal('swiss'),
  v.literal('round_robin')
)

const tournamentStatusSchema = v.union(
  v.literal('upcoming'),
  v.literal('live'),
  v.literal('completed')
)

type StandingEntry = {
  participantId: string
  entryType: 'user' | 'agent'
  displayName: string
  points: number
  wins: number
  draws: number
  losses: number
  buchholz: number
  rank: number
  joinedAt: number
}

export const createTournament = mutation({
  args: {
    authToken: v.string(),
    name: v.string(),
    format: tournamentFormatSchema,
    maxParticipants: v.number(),
    description: v.optional(v.string()),
    timeControl: v.optional(v.string()),
    allowAgents: v.optional(v.boolean()),
    startAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const name = args.name.trim()
    if (!name) {
      throw new Error('Tournament name is required')
    }

    if (name.length > 80) {
      throw new Error('Tournament name must be 80 characters or less')
    }

    const maxParticipants = Math.max(4, Math.min(512, args.maxParticipants))
    const now = Date.now()
    const publicId = crypto.randomUUID()

    const tournamentId = await ctx.db.insert('tournaments', {
      publicId,
      name,
      nameLower: name.toLowerCase(),
      description: args.description?.trim() || undefined,
      format: args.format,
      status: 'upcoming',
      maxParticipants,
      allowAgents: args.allowAgents ?? true,
      timeControl: args.timeControl?.trim() || undefined,
      scoring: {
        win: 3,
        draw: 1,
        loss: 0,
      },
      startAt: args.startAt,
      createdBy: user._id,
      createdAt: now,
      updatedAt: now,
    })

    await ctx.db.insert('tournamentParticipants', {
      tournamentId,
      entryType: 'user',
      userId: user._id,
      joinedBy: user._id,
      joinedAt: now,
      updatedAt: now,
      points: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      buchholz: 0,
    })

    return { tournamentId: publicId }
  },
})

export const listTournaments = query({
  args: {
    authToken: v.string(),
    limit: v.optional(v.number()),
    status: v.optional(tournamentStatusSchema),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const limit = Math.max(12, Math.min(80, args.limit ?? 30))

    const all = await ctx.db
      .query('tournaments')
      .withIndex('by_createdAt')
      .order('desc')
      .take(limit)

    const rows = args.status
      ? all.filter((row) => row.status === args.status)
      : all

    const output = []
    for (const tournament of rows) {
      const participants = await ctx.db
        .query('tournamentParticipants')
        .withIndex('by_tournamentId', (q: any) =>
          q.eq('tournamentId', tournament._id)
        )
        .collect()

      const joined = participants.some((p) => p.userId === user._id)
      output.push({
        tournamentId: tournament.publicId,
        name: tournament.name,
        format: tournament.format,
        status: tournament.status,
        maxParticipants: tournament.maxParticipants,
        participantCount: participants.length,
        joined,
        allowAgents: tournament.allowAgents,
        startAt: tournament.startAt,
        timeControl: tournament.timeControl,
        createdAt: tournament.createdAt,
      })
    }

    return output
  },
})

export const getTournament = query({
  args: {
    authToken: v.string(),
    tournamentId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const tournament = await requireTournamentByPublicId(ctx, args.tournamentId)

    const participants = await ctx.db
      .query('tournamentParticipants')
      .withIndex('by_tournamentId', (q: any) =>
        q.eq('tournamentId', tournament._id)
      )
      .collect()

    const hydrated = await Promise.all(
      participants.map(async (participant) => {
        const account = participant.userId
          ? await ctx.db.get(participant.userId)
          : null

        return {
          participantId: String(participant._id),
          entryType: participant.entryType,
          userId: participant.userId,
          displayName:
            participant.entryType === 'agent'
              ? (participant.agentName ?? 'Tournament Agent')
              : (account?.displayName ?? 'Unknown Player'),
          points: participant.points,
          wins: participant.wins,
          draws: participant.draws,
          losses: participant.losses,
          buchholz: participant.buchholz,
          joinedAt: participant.joinedAt,
        }
      })
    )

    const standings = buildStandings(hydrated)
    const bracket =
      tournament.format === 'single_elimination'
        ? buildSingleEliminationBracket(standings)
        : null

    const joined = participants.some(
      (participant) => participant.userId === user._id
    )

    return {
      tournament: {
        tournamentId: tournament.publicId,
        name: tournament.name,
        description: tournament.description,
        format: tournament.format,
        status: tournament.status,
        maxParticipants: tournament.maxParticipants,
        allowAgents: tournament.allowAgents,
        participantCount: participants.length,
        startAt: tournament.startAt,
        timeControl: tournament.timeControl,
        scoring: tournament.scoring,
        createdAt: tournament.createdAt,
      },
      canManage: tournament.createdBy === user._id,
      joined,
      standings,
      bracket,
    }
  },
})

export const joinTournament = mutation({
  args: {
    authToken: v.string(),
    tournamentId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const tournament = await requireTournamentByPublicId(ctx, args.tournamentId)

    if (tournament.status !== 'upcoming') {
      throw new Error('Tournament is no longer open for joining')
    }

    const existing = await ctx.db
      .query('tournamentParticipants')
      .withIndex('by_tournamentId_userId', (q: any) =>
        q.eq('tournamentId', tournament._id).eq('userId', user._id)
      )
      .first()

    if (existing) {
      return { success: true }
    }

    const participants = await ctx.db
      .query('tournamentParticipants')
      .withIndex('by_tournamentId', (q: any) =>
        q.eq('tournamentId', tournament._id)
      )
      .collect()

    if (participants.length >= tournament.maxParticipants) {
      throw new Error('Tournament is full')
    }

    const now = Date.now()
    await ctx.db.insert('tournamentParticipants', {
      tournamentId: tournament._id,
      entryType: 'user',
      userId: user._id,
      joinedBy: user._id,
      joinedAt: now,
      updatedAt: now,
      points: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      buchholz: 0,
    })

    await ctx.db.patch(tournament._id, {
      updatedAt: now,
    })

    return { success: true }
  },
})

export const leaveTournament = mutation({
  args: {
    authToken: v.string(),
    tournamentId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const tournament = await requireTournamentByPublicId(ctx, args.tournamentId)

    if (tournament.createdBy === user._id) {
      throw new Error(
        'Tournament creator cannot leave. Transfer ownership first.'
      )
    }

    const participant = await ctx.db
      .query('tournamentParticipants')
      .withIndex('by_tournamentId_userId', (q: any) =>
        q.eq('tournamentId', tournament._id).eq('userId', user._id)
      )
      .first()

    if (!participant) {
      return { success: true }
    }

    await ctx.db.delete(participant._id)
    await ctx.db.patch(tournament._id, {
      updatedAt: Date.now(),
    })

    return { success: true }
  },
})

export const addAgent = mutation({
  args: {
    authToken: v.string(),
    tournamentId: v.string(),
    agentName: v.string(),
    agentProvider: v.optional(v.string()),
    agentModel: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const tournament = await requireTournamentByPublicId(ctx, args.tournamentId)

    if (tournament.createdBy !== user._id) {
      throw new Error('Only tournament managers can add agents')
    }

    if (!tournament.allowAgents) {
      throw new Error('This tournament does not allow agents')
    }

    const agentName = args.agentName.trim()
    if (!agentName) {
      throw new Error('Agent name is required')
    }

    if (agentName.length > 40) {
      throw new Error('Agent name must be 40 characters or less')
    }

    const participants = await ctx.db
      .query('tournamentParticipants')
      .withIndex('by_tournamentId', (q: any) =>
        q.eq('tournamentId', tournament._id)
      )
      .collect()

    if (participants.length >= tournament.maxParticipants) {
      throw new Error('Tournament is full')
    }

    const now = Date.now()
    await ctx.db.insert('tournamentParticipants', {
      tournamentId: tournament._id,
      entryType: 'agent',
      userId: undefined,
      agentName,
      agentProvider: args.agentProvider?.trim() || undefined,
      agentModel: args.agentModel?.trim() || undefined,
      joinedBy: user._id,
      joinedAt: now,
      updatedAt: now,
      points: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      buchholz: 0,
    })

    await ctx.db.patch(tournament._id, {
      updatedAt: now,
    })

    return { success: true }
  },
})

export const removeAgent = mutation({
  args: {
    authToken: v.string(),
    tournamentId: v.string(),
    participantId: v.id('tournamentParticipants'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.authToken)
    const tournament = await requireTournamentByPublicId(ctx, args.tournamentId)

    if (tournament.createdBy !== user._id) {
      throw new Error('Only tournament managers can remove agents')
    }

    const participant = await ctx.db.get(args.participantId)
    if (!participant || participant.tournamentId !== tournament._id) {
      throw new Error('Participant not found')
    }

    if (participant.entryType !== 'agent') {
      throw new Error('Only agent entries can be removed')
    }

    await ctx.db.delete(participant._id)
    await ctx.db.patch(tournament._id, {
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

async function requireTournamentByPublicId(
  ctx: any,
  publicId: string
): Promise<Doc<'tournaments'>> {
  const tournament = await ctx.db
    .query('tournaments')
    .withIndex('by_publicId', (q: any) => q.eq('publicId', publicId))
    .first()

  if (!tournament) {
    throw new Error('Tournament not found')
  }

  return tournament
}

function buildStandings(
  participants: Array<
    Omit<StandingEntry, 'rank'> & {
      userId?: Id<'users'>
    }
  >
): StandingEntry[] {
  return participants
    .sort((a, b) => {
      if (a.points !== b.points) {
        return b.points - a.points
      }

      if (a.wins !== b.wins) {
        return b.wins - a.wins
      }

      if (a.buchholz !== b.buchholz) {
        return b.buchholz - a.buchholz
      }

      return a.joinedAt - b.joinedAt
    })
    .map((entry, index) => ({
      participantId: entry.participantId,
      entryType: entry.entryType,
      displayName: entry.displayName,
      points: entry.points,
      wins: entry.wins,
      draws: entry.draws,
      losses: entry.losses,
      buchholz: entry.buchholz,
      joinedAt: entry.joinedAt,
      rank: index + 1,
    }))
}

function buildSingleEliminationBracket(standings: StandingEntry[]) {
  const seeded = [...standings].sort((a, b) => a.rank - b.rank)
  const size = nextPowerOfTwo(Math.max(2, seeded.length))
  const slots = Array.from(
    { length: size },
    (_, index) => seeded[index] ?? null
  )
  const totalRounds = Math.log2(size)

  const rounds: Array<{
    round: number
    name: string
    matches: Array<{
      matchId: string
      white: string
      black: string
      status: 'ready' | 'pending'
    }>
  }> = []

  let previousMatchCount = 0
  for (let roundIndex = 0; roundIndex < totalRounds; roundIndex += 1) {
    const matchesInRound = size / 2 ** (roundIndex + 1)
    const matches: Array<{
      matchId: string
      white: string
      black: string
      status: 'ready' | 'pending'
    }> = []

    for (let matchIndex = 0; matchIndex < matchesInRound; matchIndex += 1) {
      if (roundIndex === 0) {
        const white = slots[matchIndex * 2]?.displayName ?? 'BYE'
        const black = slots[matchIndex * 2 + 1]?.displayName ?? 'BYE'
        const status: 'ready' | 'pending' =
          white !== 'BYE' && black !== 'BYE' ? 'ready' : 'pending'
        matches.push({
          matchId: `r${roundIndex + 1}m${matchIndex + 1}`,
          white,
          black,
          status,
        })
      } else {
        const fromA = `Winner M${previousMatchCount + matchIndex * 2 + 1}`
        const fromB = `Winner M${previousMatchCount + matchIndex * 2 + 2}`
        matches.push({
          matchId: `r${roundIndex + 1}m${matchIndex + 1}`,
          white: fromA,
          black: fromB,
          status: 'pending',
        })
      }
    }

    previousMatchCount += matchesInRound
    rounds.push({
      round: roundIndex + 1,
      name:
        roundIndex === totalRounds - 1 ? 'Final' : `Round ${roundIndex + 1}`,
      matches,
    })
  }

  return rounds
}

function nextPowerOfTwo(input: number) {
  let value = 1
  while (value < input) {
    value *= 2
  }
  return value
}
