import type { ChessColor, GameState, MoveInput } from '@chess/shared';
export type AiTurnLog = {
    matchId: string;
    timestamp: number;
    actorColor: ChessColor;
    provider: string;
    model: string;
    prompt: string;
    responseText: string;
    legalMovesUci: string[];
    selectedMoveUci?: string;
    accepted: boolean;
    rejectionReason?: string;
};
export declare function buildGroundedPrompt(input: {
    state: GameState;
    actorColor: ChessColor;
    legalMovesUci: string[];
}): string;
export declare function extractUciMoveFromText(text: string): string | null;
export declare function moveInputToUci(move: MoveInput): string;
export declare function uciToMoveInput(uci: string): MoveInput | null;
//# sourceMappingURL=orchestration.d.ts.map