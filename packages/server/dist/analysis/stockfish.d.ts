export type EvaluationUpdate = {
    depth?: number;
    seldepth?: number;
    scoreCp?: number;
    scoreMate?: number;
    nodes?: number;
    nps?: number;
    timeMs?: number;
    pv: string[];
    raw: string;
};
export type EvaluationResult = {
    bestMove: string | null;
    ponder?: string;
    updates: EvaluationUpdate[];
    reason?: string;
};
type EngineLike = {
    send?: (command: string) => void;
    postMessage?: (command: string) => void;
    stream?: ((line: string) => void) | null;
    onmessage?: ((line: string | {
        data?: string;
    }) => void) | null;
    terminate?: () => void;
    quit?: () => void;
};
type EngineFactory = () => EngineLike | Promise<EngineLike>;
type EvaluatePositionInput = {
    fen: string;
    depth?: number;
    timeoutMs?: number;
    retries?: number;
    onUpdate?: (update: EvaluationUpdate) => void;
};
export declare class StockfishAdapter {
    private readonly createEngine;
    constructor(createEngine?: EngineFactory);
    evaluatePosition(input: EvaluatePositionInput): Promise<EvaluationResult>;
    private runSearch;
}
export declare function parseInfoLine(line: string): EvaluationUpdate | null;
export declare function parseBestMoveLine(line: string): {
    bestMove: string;
    ponder?: string;
} | null;
export {};
//# sourceMappingURL=stockfish.d.ts.map