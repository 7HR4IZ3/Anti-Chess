export type TournamentFormat = 'round-robin' | 'swiss' | 'arena';
export type TieBreakPolicy = 'head-to-head' | 'buchholz' | 'sonneborn-berger';
export type TimeControl = {
    initialMs: number;
    incrementMs: number;
};
export type TournamentPlayer = {
    id: string;
    displayName?: string;
};
export type TournamentMatchResult = {
    round: number;
    whitePlayerId: string;
    blackPlayerId: string;
    scoreWhite: number;
    scoreBlack: number;
};
export type TournamentConfig = {
    id: string;
    format: TournamentFormat;
    tieBreakPolicies: TieBreakPolicy[];
    players: TournamentPlayer[];
    rounds?: number;
    timeControl: TimeControl;
};
export type Tournament = TournamentConfig & {
    results: TournamentMatchResult[];
};
export type TournamentStanding = {
    playerId: string;
    points: number;
    headToHead: number;
    buchholz: number;
    sonnebornBerger: number;
    rank: number;
};
export type Pairing = {
    round: number;
    whitePlayerId: string;
    blackPlayerId: string;
};
export declare function createTournament(config: TournamentConfig): Tournament;
export declare function addTournamentResult(tournament: Tournament, result: TournamentMatchResult): Tournament;
export declare function computeStandings(tournament: Tournament): TournamentStanding[];
export declare function generatePairings(tournament: Tournament, round: number): Pairing[];
export declare function applyTimeControlOnMove(input: {
    whiteMs: number;
    blackMs: number;
    incrementMs: number;
    actor: 'white' | 'black';
    elapsedMs: number;
}): {
    whiteMs: number;
    blackMs: number;
    actorFlagged: boolean;
};
//# sourceMappingURL=engine.d.ts.map