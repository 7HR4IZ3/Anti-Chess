export type TournamentFormat = 'round-robin' | 'swiss' | 'arena'
export type TieBreakPolicy = 'head-to-head' | 'buchholz' | 'sonneborn-berger'

export type TimeControl = {
  initialMs: number
  incrementMs: number
}

export type TournamentPlayer = {
  id: string
  displayName?: string
}

export type TournamentMatchResult = {
  round: number
  whitePlayerId: string
  blackPlayerId: string
  scoreWhite: number
  scoreBlack: number
}

export type TournamentConfig = {
  id: string
  format: TournamentFormat
  tieBreakPolicies: TieBreakPolicy[]
  players: TournamentPlayer[]
  rounds?: number
  timeControl: TimeControl
}

export type Tournament = TournamentConfig & {
  results: TournamentMatchResult[]
}

export type TournamentStanding = {
  playerId: string
  points: number
  headToHead: number
  buchholz: number
  sonnebornBerger: number
  rank: number
}

export type Pairing = {
  round: number
  whitePlayerId: string
  blackPlayerId: string
}

type StandingRow = {
  points: number
  headToHead: number
  buchholz: number
  sonnebornBerger: number
}

type StandingMap = Map<string, StandingRow>

export function createTournament(config: TournamentConfig): Tournament {
  return {
    ...config,
    results: [],
  }
}

export function addTournamentResult(
  tournament: Tournament,
  result: TournamentMatchResult
): Tournament {
  return {
    ...tournament,
    results: [...tournament.results, result],
  }
}

export function computeStandings(tournament: Tournament): TournamentStanding[] {
  const standings = buildBaseStandings(tournament)

  for (const result of tournament.results) {
    const white = standings.get(result.whitePlayerId)
    const black = standings.get(result.blackPlayerId)

    if (!white || !black) {
      continue
    }

    white.points += result.scoreWhite
    black.points += result.scoreBlack
  }

  applyHeadToHead(standings, tournament.results)
  applyBuchholz(standings, tournament.results)
  applySonnebornBerger(standings, tournament.results)

  const sorted = Array.from(standings.entries())
    .sort((a, b) =>
      compareStandingRows(a[1], b[1], tournament.tieBreakPolicies)
    )
    .map(([playerId, row], index) => ({
      playerId,
      ...row,
      rank: index + 1,
    }))

  return sorted
}

export function generatePairings(
  tournament: Tournament,
  round: number
): Pairing[] {
  switch (tournament.format) {
    case 'round-robin':
      return generateRoundRobinPairings(tournament.players, round)
    case 'swiss':
      return generateSwissPairings(tournament, round)
    case 'arena':
      return generateArenaPairings(tournament, round)
    default:
      return []
  }
}

export function applyTimeControlOnMove(input: {
  whiteMs: number
  blackMs: number
  incrementMs: number
  actor: 'white' | 'black'
  elapsedMs: number
}): {
  whiteMs: number
  blackMs: number
  actorFlagged: boolean
} {
  if (input.actor === 'white') {
    const remaining = input.whiteMs - input.elapsedMs + input.incrementMs

    return {
      whiteMs: Math.max(remaining, 0),
      blackMs: input.blackMs,
      actorFlagged: remaining <= 0,
    }
  }

  const remaining = input.blackMs - input.elapsedMs + input.incrementMs

  return {
    whiteMs: input.whiteMs,
    blackMs: Math.max(remaining, 0),
    actorFlagged: remaining <= 0,
  }
}

function buildBaseStandings(tournament: Tournament): StandingMap {
  const map: StandingMap = new Map()

  for (const player of tournament.players) {
    map.set(player.id, {
      points: 0,
      headToHead: 0,
      buchholz: 0,
      sonnebornBerger: 0,
    })
  }

  return map
}

function applyHeadToHead(
  standings: StandingMap,
  results: TournamentMatchResult[]
): void {
  for (const result of results) {
    const white = standings.get(result.whitePlayerId)
    const black = standings.get(result.blackPlayerId)

    if (!white || !black) {
      continue
    }

    white.headToHead += result.scoreWhite
    black.headToHead += result.scoreBlack
  }
}

function applyBuchholz(
  standings: StandingMap,
  results: TournamentMatchResult[]
): void {
  for (const result of results) {
    const white = standings.get(result.whitePlayerId)
    const black = standings.get(result.blackPlayerId)

    if (!white || !black) {
      continue
    }

    white.buchholz += black.points
    black.buchholz += white.points
  }
}

function applySonnebornBerger(
  standings: StandingMap,
  results: TournamentMatchResult[]
): void {
  for (const result of results) {
    const white = standings.get(result.whitePlayerId)
    const black = standings.get(result.blackPlayerId)

    if (!white || !black) {
      continue
    }

    white.sonnebornBerger += result.scoreWhite * black.points
    black.sonnebornBerger += result.scoreBlack * white.points
  }
}

function compareStandingRows(
  a: StandingRow,
  b: StandingRow,
  policies: TieBreakPolicy[]
): number {
  if (a.points !== b.points) {
    return b.points - a.points
  }

  for (const policy of policies) {
    if (policy === 'head-to-head' && a.headToHead !== b.headToHead) {
      return b.headToHead - a.headToHead
    }

    if (policy === 'buchholz' && a.buchholz !== b.buchholz) {
      return b.buchholz - a.buchholz
    }

    if (
      policy === 'sonneborn-berger' &&
      a.sonnebornBerger !== b.sonnebornBerger
    ) {
      return b.sonnebornBerger - a.sonnebornBerger
    }
  }

  return 0
}

function generateRoundRobinPairings(
  players: TournamentPlayer[],
  round: number
): Pairing[] {
  const pairings: Pairing[] = []

  for (let index = 0; index < players.length; index += 2) {
    const white = players[index]
    const black = players[index + 1]

    if (!white || !black) {
      continue
    }

    pairings.push({
      round,
      whitePlayerId: white.id,
      blackPlayerId: black.id,
    })
  }

  return pairings
}

function generateSwissPairings(
  tournament: Tournament,
  round: number
): Pairing[] {
  const standings = computeStandings(tournament)
  const sorted = standings.map((standing) => standing.playerId)
  const pairings: Pairing[] = []

  for (let index = 0; index < sorted.length; index += 2) {
    const white = sorted[index]
    const black = sorted[index + 1]

    if (!white || !black) {
      continue
    }

    pairings.push({
      round,
      whitePlayerId: white,
      blackPlayerId: black,
    })
  }

  return pairings
}

function generateArenaPairings(
  tournament: Tournament,
  round: number
): Pairing[] {
  const players = tournament.players.map((player) => player.id)
  const pairings: Pairing[] = []

  for (let index = 0; index + 1 < players.length; index += 2) {
    pairings.push({
      round,
      whitePlayerId: players[index],
      blackPlayerId: players[index + 1],
    })
  }

  return pairings
}
