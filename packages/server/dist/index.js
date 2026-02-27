import { createInitialGameState, getLegalMoves, getVisibleGameStateForColor, transitionGameState, } from '@chess/engine';
import { GameVariantSchema, MoveInputSchema, } from '@chess/shared';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { AiProviderAdapter } from './ai/providers';
import { buildGroundedPrompt, extractUciMoveFromText, moveInputToUci, uciToMoveInput, } from './ai/orchestration';
import { sequenceAndValidateEvents } from './events';
import { StockfishAdapter } from './analysis/stockfish';
import { addTournamentResult, applyTimeControlOnMove, computeStandings, createTournament, generatePairings, } from './tournament/engine';
const matches = new Map();
const matchEventLogs = new Map();
const matchSubscribers = new Map();
const aiTurnLogs = new Map();
const matchInitialConfigs = new Map();
const matchActionLogs = new Map();
const tournaments = new Map();
const CreateMatchSchema = z.object({
    variant: GameVariantSchema.optional(),
    setupSeed: z.string().min(1).optional(),
    clocks: z
        .object({
        whiteMs: z.number().int().positive().max(86400000),
        blackMs: z.number().int().positive().max(86400000),
        incrementMs: z.number().int().nonnegative().max(60000).default(0),
    })
        .optional(),
});
const JoinMatchSchema = z.object({
    side: z.enum(['white', 'black', 'spectator']).default('spectator'),
});
const MoveSubmitSchema = z.object({
    move: MoveInputSchema,
});
const AiGenerateSchema = z.object({
    provider: z.enum(['openrouter', 'chatgpt-oauth', 'chatgpt-api-key']),
    model: z.string().min(1),
    prompt: z.string().min(1),
    maxTokens: z.number().int().positive().max(8192).optional(),
    temperature: z.number().min(0).max(2).optional(),
});
const AiTurnSchema = z.object({
    provider: z.enum(['openrouter', 'chatgpt-oauth', 'chatgpt-api-key']),
    model: z.string().min(1),
    actorColor: z.enum(['white', 'black']).optional(),
    maxTokens: z.number().int().positive().max(8192).optional(),
    temperature: z.number().min(0).max(2).optional(),
});
const StockfishEvaluateSchema = z.object({
    fen: z.string().min(1),
    depth: z.number().int().positive().max(32).optional(),
    timeoutMs: z.number().int().positive().max(30000).optional(),
    retries: z.number().int().nonnegative().max(3).optional(),
});
const TournamentFormatSchema = z.enum(['round-robin', 'swiss', 'arena']);
const TieBreakPolicySchema = z.enum([
    'head-to-head',
    'buchholz',
    'sonneborn-berger',
]);
const TournamentCreateSchema = z.object({
    format: TournamentFormatSchema,
    tieBreakPolicies: z.array(TieBreakPolicySchema).min(1),
    rounds: z.number().int().positive().max(100).optional(),
    timeControl: z.object({
        initialMs: z.number().int().positive().max(86400000),
        incrementMs: z.number().int().nonnegative().max(60000),
    }),
    players: z
        .array(z.object({
        id: z.string().min(1),
        displayName: z.string().min(1).optional(),
    }))
        .min(2),
});
const TournamentResultSchema = z.object({
    round: z.number().int().positive(),
    whitePlayerId: z.string().min(1),
    blackPlayerId: z.string().min(1),
    scoreWhite: z.number().min(0).max(1),
    scoreBlack: z.number().min(0).max(1),
});
const MatchClockTickSchema = z.object({
    actor: z.enum(['white', 'black']),
    elapsedMs: z.number().int().nonnegative().max(3600000),
});
const app = new Hono();
const stockfishAdapter = new StockfishAdapter();
const aiProviderAdapter = new AiProviderAdapter();
const windowMs = 60000;
const maxRequestsPerWindow = 120;
const requestCounters = new Map();
app.use('*', cors());
app.use('*', async (context, next) => {
    const userId = context.req.header('x-user-id');
    if (!userId) {
        return errorResponse(context, 401, {
            code: 'UNAUTHORIZED',
            message: 'Missing x-user-id header',
        });
    }
    const now = Date.now();
    const counter = requestCounters.get(userId);
    if (!counter || now - counter.windowStart >= windowMs) {
        requestCounters.set(userId, { count: 1, windowStart: now });
    }
    else {
        counter.count += 1;
        if (counter.count > maxRequestsPerWindow) {
            return errorResponse(context, 429, {
                code: 'RATE_LIMITED',
                message: 'Too many requests for current window',
                details: {
                    maxRequestsPerWindow,
                    windowMs,
                },
            });
        }
    }
    context.set('userId', userId);
    await next();
});
app.get('/health', (context) => {
    return okResponse(context, {
        status: 'ok',
        timestamp: Date.now(),
    });
});
app.post('/v1/tournaments', async (context) => {
    const parseResult = TournamentCreateSchema.safeParse(await safeJson(context));
    if (!parseResult.success) {
        return errorResponse(context, 400, {
            code: 'INVALID_TOURNAMENT_CREATE_REQUEST',
            message: 'Invalid tournament create request payload',
            details: parseResult.error.issues,
        });
    }
    const tournamentId = crypto.randomUUID();
    const tournament = createTournament({
        id: tournamentId,
        format: parseResult.data.format,
        tieBreakPolicies: parseResult.data.tieBreakPolicies,
        rounds: parseResult.data.rounds,
        players: parseResult.data.players,
        timeControl: parseResult.data.timeControl,
    });
    tournaments.set(tournamentId, tournament);
    return okResponse(context, {
        tournamentId,
        tournament,
        pairings: generatePairings(tournament, 1),
        standings: computeStandings(tournament),
    });
});
app.get('/v1/tournaments/:id', (context) => {
    const tournament = tournaments.get(context.req.param('id'));
    if (!tournament) {
        return errorResponse(context, 404, {
            code: 'TOURNAMENT_NOT_FOUND',
            message: 'Tournament not found',
        });
    }
    return okResponse(context, {
        tournament,
    });
});
app.post('/v1/tournaments/:id/results', async (context) => {
    const tournament = tournaments.get(context.req.param('id'));
    if (!tournament) {
        return errorResponse(context, 404, {
            code: 'TOURNAMENT_NOT_FOUND',
            message: 'Tournament not found',
        });
    }
    const parseResult = TournamentResultSchema.safeParse(await safeJson(context));
    if (!parseResult.success) {
        return errorResponse(context, 400, {
            code: 'INVALID_TOURNAMENT_RESULT_REQUEST',
            message: 'Invalid tournament result payload',
            details: parseResult.error.issues,
        });
    }
    const result = parseResult.data;
    if (result.scoreWhite + result.scoreBlack > 1.01) {
        return errorResponse(context, 400, {
            code: 'INVALID_SCORE_SUM',
            message: 'Combined scores cannot exceed 1 for a single game',
        });
    }
    const playerIds = new Set(tournament.players.map((player) => player.id));
    if (!playerIds.has(result.whitePlayerId) ||
        !playerIds.has(result.blackPlayerId)) {
        return errorResponse(context, 400, {
            code: 'UNKNOWN_TOURNAMENT_PLAYER',
            message: 'Result references player not registered in tournament',
        });
    }
    const updated = addTournamentResult(tournament, result);
    tournaments.set(updated.id, updated);
    return okResponse(context, {
        tournamentId: updated.id,
        standings: computeStandings(updated),
        nextRoundPairings: generatePairings(updated, result.round + 1),
    });
});
app.get('/v1/tournaments/:id/standings', (context) => {
    const tournament = tournaments.get(context.req.param('id'));
    if (!tournament) {
        return errorResponse(context, 404, {
            code: 'TOURNAMENT_NOT_FOUND',
            message: 'Tournament not found',
        });
    }
    return okResponse(context, {
        tournamentId: tournament.id,
        format: tournament.format,
        tieBreakPolicies: tournament.tieBreakPolicies,
        standings: computeStandings(tournament),
    });
});
app.post('/v1/ai/battle', async (context) => {
    const parseResult = z
        .object({
        battleId: z.string(),
        variant: z.string(),
        whiteProvider: z.enum(['openrouter', 'chatgpt-oauth', 'chatgpt-api-key']),
        whiteModel: z.string(),
        blackProvider: z.enum(['openrouter', 'chatgpt-oauth', 'chatgpt-api-key']),
        blackModel: z.string(),
        maxTurns: z.number().int().positive().default(120),
        temperature: z.number().min(0).max(2).default(0.7),
        systemPrompt: z.string().optional(),
    })
        .safeParse(await safeJson(context));
    if (!parseResult.success) {
        return errorResponse(context, 400, {
            code: 'INVALID_BATTLE_REQUEST',
            message: 'Invalid battle request payload',
            details: parseResult.error.issues,
        });
    }
    const input = parseResult.data;
    const matchId = input.battleId;
    const maxTurns = input.maxTurns;
    const temperature = input.temperature;
    // Create match state
    const initialState = createInitialGameState({
        id: matchId,
        variant: input.variant,
    });
    const matchRecord = {
        id: matchId,
        state: initialState,
        players: { spectators: new Set([context.get('userId')]) },
        createdAt: Date.now(),
    };
    matches.set(matchId, matchRecord);
    matchInitialConfigs.set(matchId, {
        id: matchId,
        variant: input.variant,
    });
    matchActionLogs.set(matchId, []);
    const startAction = {
        type: 'match.start',
        timestamp: Date.now(),
    };
    const startResult = transitionGameState(matchRecord.state, startAction);
    if (startResult.ok) {
        matchRecord.state = startResult.state;
        recordAction(matchId, startAction);
    }
    let turnCount = 0;
    const results = [];
    while ((turnCount < maxTurns && matchRecord.state.gameStatus === 'playing') ||
        matchRecord.state.gameStatus === 'check') {
        const actorColor = matchRecord.state.currentPlayer;
        const provider = actorColor === 'white' ? input.whiteProvider : input.blackProvider;
        const model = actorColor === 'white' ? input.whiteModel : input.blackModel;
        const legalMoves = getLegalMoves(matchRecord.state, actorColor);
        const legalMovesUci = legalMoves.map(moveInputToUci);
        if (!legalMovesUci.length)
            break;
        let prompt = buildGroundedPrompt({
            state: matchRecord.state,
            actorColor,
            legalMovesUci,
        });
        if (input.systemPrompt) {
            prompt = input.systemPrompt + '\n\n' + prompt;
        }
        let generationText = '';
        let selectedMoveUci = '';
        try {
            const generated = await aiProviderAdapter.generate({
                provider: provider,
                model,
                prompt,
                temperature,
                maxTokens: 100,
            });
            generationText = generated.text;
        }
        catch (error) {
            appendAiTurnLog(matchId, {
                matchId,
                timestamp: Date.now(),
                actorColor,
                provider,
                model,
                prompt,
                responseText: '',
                legalMovesUci,
                accepted: false,
                rejectionReason: error instanceof Error ? error.message : 'provider_error',
            });
            break;
        }
        const extracted = extractUciMoveFromText(generationText);
        if (!extracted || !legalMovesUci.includes(extracted)) {
            appendAiTurnLog(matchId, {
                matchId,
                timestamp: Date.now(),
                actorColor,
                provider,
                model,
                prompt,
                responseText: generationText,
                legalMovesUci,
                selectedMoveUci: extracted || '',
                accepted: false,
                rejectionReason: !extracted ? 'no_uci' : 'illegal_move',
            });
            break;
        }
        selectedMoveUci = extracted;
        const moveInput = uciToMoveInput(selectedMoveUci);
        if (!moveInput)
            break;
        const moveAction = {
            type: 'move.submit',
            actorColor,
            move: moveInput,
            timestamp: Date.now(),
        };
        const moveResult = transitionGameState(matchRecord.state, moveAction);
        if (!moveResult.ok)
            break;
        matchRecord.state = moveResult.state;
        recordAction(matchId, moveAction);
        results.push({
            move: selectedMoveUci,
            actor: actorColor,
            provider,
            model,
        });
        appendAiTurnLog(matchId, {
            matchId,
            timestamp: Date.now(),
            actorColor,
            provider,
            model,
            prompt,
            responseText: generationText,
            legalMovesUci,
            selectedMoveUci,
            accepted: true,
        });
        turnCount++;
        // Check for game end
        if (matchRecord.state.gameStatus === 'checkmate' ||
            matchRecord.state.gameStatus === 'stalemate' ||
            matchRecord.state.gameStatus === 'draw') {
            break;
        }
    }
    let result = 'pending';
    if (matchRecord.state.gameStatus === 'checkmate') {
        result =
            matchRecord.state.currentPlayer === 'white' ? 'black_wins' : 'white_wins';
    }
    else if (matchRecord.state.gameStatus === 'stalemate' ||
        matchRecord.state.gameStatus === 'draw') {
        result = 'draw';
    }
    else if (turnCount >= maxTurns) {
        result = 'max_turns_reached';
    }
    else {
        result = 'interrupted';
    }
    return okResponse(context, {
        battleId: matchId,
        status: 'completed',
        result,
        turnCount,
        finalState: matchRecord.state,
        moves: results,
    });
});
app.post('/v1/ai/generate', async (context) => {
    const parseResult = AiGenerateSchema.safeParse(await safeJson(context));
    if (!parseResult.success) {
        return errorResponse(context, 400, {
            code: 'INVALID_AI_GENERATE_REQUEST',
            message: 'Invalid AI generation request payload',
            details: parseResult.error.issues,
        });
    }
    const input = parseResult.data;
    try {
        const generated = await aiProviderAdapter.generate({
            provider: input.provider,
            model: input.model,
            prompt: input.prompt,
            maxTokens: input.maxTokens,
            temperature: input.temperature,
        });
        return okResponse(context, generated);
    }
    catch (error) {
        return errorResponse(context, 500, {
            code: 'AI_PROVIDER_ERROR',
            message: error instanceof Error ? error.message : 'ai.provider.unexpected-error',
        });
    }
});
app.get('/v1/matches/:id/ai/logs', (context) => {
    const matchRecord = matches.get(context.req.param('id'));
    if (!matchRecord) {
        return errorResponse(context, 404, {
            code: 'MATCH_NOT_FOUND',
            message: 'Match not found',
        });
    }
    if (!canAccessMatch(matchRecord, context.get('userId'))) {
        return errorResponse(context, 403, {
            code: 'FORBIDDEN',
            message: 'User cannot access AI logs for this match',
        });
    }
    return okResponse(context, {
        matchId: matchRecord.id,
        logs: aiTurnLogs.get(matchRecord.id) ?? [],
    });
});
app.post('/v1/matches/:id/ai/turn', async (context) => {
    const matchRecord = matches.get(context.req.param('id'));
    if (!matchRecord) {
        return errorResponse(context, 404, {
            code: 'MATCH_NOT_FOUND',
            message: 'Match not found',
        });
    }
    if (!canAccessMatch(matchRecord, context.get('userId'))) {
        return errorResponse(context, 403, {
            code: 'FORBIDDEN',
            message: 'User cannot run AI turn for this match',
        });
    }
    const parseResult = AiTurnSchema.safeParse(await safeJson(context));
    if (!parseResult.success) {
        return errorResponse(context, 400, {
            code: 'INVALID_AI_TURN_REQUEST',
            message: 'Invalid AI turn request payload',
            details: parseResult.error.issues,
        });
    }
    const actorColor = parseResult.data.actorColor ?? matchRecord.state.currentPlayer;
    const legalMoves = getLegalMoves(matchRecord.state, actorColor);
    const legalMovesUci = legalMoves.map(moveInputToUci);
    if (!legalMovesUci.length) {
        return errorResponse(context, 400, {
            code: 'NO_LEGAL_MOVES',
            message: 'No legal moves available for selected actor',
        });
    }
    const prompt = buildGroundedPrompt({
        state: matchRecord.state,
        actorColor,
        legalMovesUci,
    });
    let generationText = '';
    try {
        const generated = await aiProviderAdapter.generate({
            provider: parseResult.data.provider,
            model: parseResult.data.model,
            prompt,
            maxTokens: parseResult.data.maxTokens,
            temperature: parseResult.data.temperature,
        });
        generationText = generated.text;
    }
    catch (error) {
        appendAiTurnLog(matchRecord.id, {
            matchId: matchRecord.id,
            timestamp: Date.now(),
            actorColor,
            provider: parseResult.data.provider,
            model: parseResult.data.model,
            prompt,
            responseText: '',
            legalMovesUci,
            accepted: false,
            rejectionReason: error instanceof Error ? error.message : 'ai.provider.unexpected-error',
        });
        return errorResponse(context, 500, {
            code: 'AI_PROVIDER_ERROR',
            message: error instanceof Error ? error.message : 'ai.provider.unexpected-error',
        });
    }
    const selectedMoveUci = extractUciMoveFromText(generationText);
    if (!selectedMoveUci) {
        appendAiTurnLog(matchRecord.id, {
            matchId: matchRecord.id,
            timestamp: Date.now(),
            actorColor,
            provider: parseResult.data.provider,
            model: parseResult.data.model,
            prompt,
            responseText: generationText,
            legalMovesUci,
            accepted: false,
            rejectionReason: 'ai.output.no-uci-move',
        });
        return errorResponse(context, 400, {
            code: 'AI_OUTPUT_INVALID',
            message: 'AI did not return a valid UCI move',
            details: {
                responseText: generationText,
            },
        });
    }
    if (!legalMovesUci.includes(selectedMoveUci)) {
        appendAiTurnLog(matchRecord.id, {
            matchId: matchRecord.id,
            timestamp: Date.now(),
            actorColor,
            provider: parseResult.data.provider,
            model: parseResult.data.model,
            prompt,
            responseText: generationText,
            legalMovesUci,
            selectedMoveUci,
            accepted: false,
            rejectionReason: 'ai.output.illegal-move',
        });
        return errorResponse(context, 400, {
            code: 'AI_OUTPUT_ILLEGAL_MOVE',
            message: 'AI move was not in legal moves list',
            details: {
                selectedMoveUci,
                legalMovesUci,
            },
        });
    }
    const moveInput = uciToMoveInput(selectedMoveUci);
    if (!moveInput) {
        return errorResponse(context, 400, {
            code: 'AI_OUTPUT_PARSE_ERROR',
            message: 'Selected UCI move could not be parsed',
        });
    }
    const moveTimestamp = Date.now();
    const action = {
        type: 'move.submit',
        actorColor,
        move: moveInput,
        timestamp: moveTimestamp,
    };
    const result = transitionGameState(matchRecord.state, action);
    if (!result.ok) {
        appendAiTurnLog(matchRecord.id, {
            matchId: matchRecord.id,
            timestamp: Date.now(),
            actorColor,
            provider: parseResult.data.provider,
            model: parseResult.data.model,
            prompt,
            responseText: generationText,
            legalMovesUci,
            selectedMoveUci,
            accepted: false,
            rejectionReason: `state.transition.rejected:${result.error.code}`,
        });
        return errorResponse(context, 400, result.error);
    }
    matchRecord.state = result.state;
    recordAction(matchRecord.id, action);
    const appended = appendAndPublishEvents(matchRecord.id, result.events);
    if (!appended.ok) {
        return errorResponse(context, 500, appended.error);
    }
    appendAiTurnLog(matchRecord.id, {
        matchId: matchRecord.id,
        timestamp: Date.now(),
        actorColor,
        provider: parseResult.data.provider,
        model: parseResult.data.model,
        prompt,
        responseText: generationText,
        legalMovesUci,
        selectedMoveUci,
        accepted: true,
    });
    const visibleState = getStateForUser(matchRecord, context.get('userId'));
    if (!visibleState.ok) {
        return errorResponse(context, 403, visibleState.error);
    }
    return okResponse(context, {
        matchId: matchRecord.id,
        actorColor,
        selectedMoveUci,
        state: visibleState.state,
        events: appended.events,
    });
});
app.post('/v1/analysis/stockfish', async (context) => {
    const parseResult = StockfishEvaluateSchema.safeParse(await safeJson(context));
    if (!parseResult.success) {
        return errorResponse(context, 400, {
            code: 'INVALID_STOCKFISH_REQUEST',
            message: 'Invalid stockfish request payload',
            details: parseResult.error.issues,
        });
    }
    const result = await stockfishAdapter.evaluatePosition(parseResult.data);
    if (!result.bestMove) {
        return errorResponse(context, 500, {
            code: 'STOCKFISH_UNAVAILABLE',
            message: result.reason ?? 'Stockfish failed to evaluate position',
        });
    }
    return okResponse(context, result);
});
app.get('/v1/analysis/stockfish/stream', async (context) => {
    const fen = context.req.query('fen');
    const depthRaw = context.req.query('depth');
    const depth = depthRaw ? Number(depthRaw) : undefined;
    const parseResult = StockfishEvaluateSchema.safeParse({
        fen,
        depth,
    });
    if (!parseResult.success) {
        return errorResponse(context, 400, {
            code: 'INVALID_STOCKFISH_STREAM_REQUEST',
            message: 'Invalid stockfish stream request payload',
            details: parseResult.error.issues,
        });
    }
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
        async start(controller) {
            const write = (eventName, payload) => {
                controller.enqueue(encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`));
            };
            try {
                const result = await stockfishAdapter.evaluatePosition({
                    ...parseResult.data,
                    onUpdate(update) {
                        write('evaluation.updated', update);
                    },
                });
                write('evaluation.done', result);
            }
            catch (error) {
                write('evaluation.error', {
                    message: error instanceof Error
                        ? error.message
                        : 'stockfish.stream.unexpected-error',
                });
            }
            finally {
                controller.close();
            }
        },
    });
    return new Response(stream, {
        headers: {
            'content-type': 'text/event-stream',
            'cache-control': 'no-cache',
            connection: 'keep-alive',
        },
    });
});
app.post('/v1/matches', async (context) => {
    const parseResult = CreateMatchSchema.safeParse(await safeJson(context));
    if (!parseResult.success) {
        return errorResponse(context, 400, {
            code: 'INVALID_CREATE_MATCH_REQUEST',
            message: 'Invalid create match request payload',
            details: parseResult.error.issues,
        });
    }
    const matchId = crypto.randomUUID();
    const initialState = createInitialGameState({
        id: matchId,
        variant: parseResult.data.variant,
        setupSeed: parseResult.data.setupSeed,
    });
    const state = parseResult.data.clocks
        ? {
            ...initialState,
            clocks: {
                whiteMs: parseResult.data.clocks.whiteMs,
                blackMs: parseResult.data.clocks.blackMs,
                incrementMs: parseResult.data.clocks.incrementMs,
            },
        }
        : initialState;
    const matchRecord = {
        id: matchId,
        state,
        players: {
            spectators: new Set([context.get('userId')]),
        },
        createdAt: Date.now(),
    };
    matches.set(matchId, matchRecord);
    matchInitialConfigs.set(matchId, {
        id: matchId,
        variant: parseResult.data.variant,
        setupSeed: parseResult.data.setupSeed,
        clocks: parseResult.data.clocks,
    });
    matchActionLogs.set(matchId, []);
    const createdEvent = appendAndPublishEvents(matchId, [
        {
            matchId,
            type: 'match.created',
            timestamp: Date.now(),
            payload: {
                variant: state.variant,
            },
        },
    ]);
    if (!createdEvent.ok) {
        return errorResponse(context, 500, createdEvent.error);
    }
    return okResponse(context, {
        matchId,
        state,
        events: createdEvent.events,
    });
});
app.post('/v1/matches/:id/join', async (context) => {
    const parseResult = JoinMatchSchema.safeParse(await safeJson(context));
    if (!parseResult.success) {
        return errorResponse(context, 400, {
            code: 'INVALID_JOIN_MATCH_REQUEST',
            message: 'Invalid join request payload',
            details: parseResult.error.issues,
        });
    }
    const matchRecord = matches.get(context.req.param('id'));
    if (!matchRecord) {
        return errorResponse(context, 404, {
            code: 'MATCH_NOT_FOUND',
            message: 'Match not found',
        });
    }
    const userId = context.get('userId');
    const sideResult = assignPlayerSide(matchRecord, userId, parseResult.data.side);
    if (!sideResult.ok) {
        return errorResponse(context, 409, sideResult.error);
    }
    if (matchRecord.players.white &&
        matchRecord.players.black &&
        matchRecord.state.gameStatus === 'pending') {
        const startTimestamp = Date.now();
        const action = {
            type: 'match.start',
            timestamp: startTimestamp,
        };
        const startResult = transitionGameState(matchRecord.state, action);
        if (startResult.ok) {
            matchRecord.state = startResult.state;
            recordAction(matchRecord.id, action);
            const appended = appendAndPublishEvents(matchRecord.id, startResult.events);
            if (!appended.ok) {
                return errorResponse(context, 500, appended.error);
            }
        }
    }
    const visibleState = getStateForUser(matchRecord, userId);
    if (!visibleState.ok) {
        return errorResponse(context, 403, visibleState.error);
    }
    return okResponse(context, {
        matchId: matchRecord.id,
        role: sideResult.role,
        state: visibleState.state,
    });
});
app.get('/v1/matches/:id', (context) => {
    const matchRecord = matches.get(context.req.param('id'));
    if (!matchRecord) {
        return errorResponse(context, 404, {
            code: 'MATCH_NOT_FOUND',
            message: 'Match not found',
        });
    }
    const visibleState = getStateForUser(matchRecord, context.get('userId'));
    if (!visibleState.ok) {
        return errorResponse(context, 403, visibleState.error);
    }
    return okResponse(context, {
        matchId: matchRecord.id,
        state: visibleState.state,
    });
});
app.get('/v1/matches/:id/legal-moves', (context) => {
    const matchRecord = matches.get(context.req.param('id'));
    if (!matchRecord) {
        return errorResponse(context, 404, {
            code: 'MATCH_NOT_FOUND',
            message: 'Match not found',
        });
    }
    const color = getPlayerColor(matchRecord, context.get('userId'));
    if (!color) {
        return errorResponse(context, 403, {
            code: 'FORBIDDEN',
            message: 'Only assigned players can request legal moves',
        });
    }
    return okResponse(context, {
        matchId: matchRecord.id,
        actorColor: color,
        legalMoves: getLegalMoves(matchRecord.state, color),
    });
});
app.post('/v1/matches/:id/clock', async (context) => {
    const matchRecord = matches.get(context.req.param('id'));
    if (!matchRecord) {
        return errorResponse(context, 404, {
            code: 'MATCH_NOT_FOUND',
            message: 'Match not found',
        });
    }
    const parseResult = MatchClockTickSchema.safeParse(await safeJson(context));
    if (!parseResult.success) {
        return errorResponse(context, 400, {
            code: 'INVALID_CLOCK_TICK_REQUEST',
            message: 'Invalid clock tick payload',
            details: parseResult.error.issues,
        });
    }
    const currentClocks = matchRecord.state.clocks;
    if (!currentClocks) {
        return errorResponse(context, 400, {
            code: 'CLOCK_NOT_ENABLED',
            message: 'Match does not have a configured clock',
        });
    }
    const next = applyTimeControlOnMove({
        whiteMs: currentClocks.whiteMs,
        blackMs: currentClocks.blackMs,
        incrementMs: currentClocks.incrementMs,
        actor: parseResult.data.actor,
        elapsedMs: parseResult.data.elapsedMs,
    });
    matchRecord.state = {
        ...matchRecord.state,
        clocks: {
            whiteMs: next.whiteMs,
            blackMs: next.blackMs,
            incrementMs: currentClocks.incrementMs,
        },
        gameStatus: next.actorFlagged ? 'checkmate' : matchRecord.state.gameStatus,
    };
    const events = [
        {
            matchId: matchRecord.id,
            type: 'clock.updated',
            timestamp: Date.now(),
            payload: {
                whiteMs: next.whiteMs,
                blackMs: next.blackMs,
                actor: parseResult.data.actor,
            },
        },
    ];
    if (next.actorFlagged) {
        events.push({
            matchId: matchRecord.id,
            type: 'game.ended',
            timestamp: Date.now(),
            payload: {
                reason: 'time-flag',
                loser: parseResult.data.actor,
                winner: parseResult.data.actor === 'white' ? 'black' : 'white',
            },
        });
    }
    const appended = appendAndPublishEvents(matchRecord.id, events);
    if (!appended.ok) {
        return errorResponse(context, 500, appended.error);
    }
    return okResponse(context, {
        matchId: matchRecord.id,
        clocks: matchRecord.state.clocks,
        actorFlagged: next.actorFlagged,
        events: appended.events,
    });
});
app.get('/v1/matches/:id/events', (context) => {
    const matchRecord = matches.get(context.req.param('id'));
    if (!matchRecord) {
        return errorResponse(context, 404, {
            code: 'MATCH_NOT_FOUND',
            message: 'Match not found',
        });
    }
    const userId = context.get('userId');
    if (!canAccessMatch(matchRecord, userId)) {
        return errorResponse(context, 403, {
            code: 'FORBIDDEN',
            message: 'User cannot access this match event stream',
        });
    }
    const sinceRaw = context.req.query('since');
    const since = sinceRaw ? Number(sinceRaw) : 0;
    const events = getEventsSince(matchRecord.id, Number.isFinite(since) ? since : 0);
    return okResponse(context, {
        matchId: matchRecord.id,
        events,
    });
});
app.get('/v1/matches/:id/replay/verify', (context) => {
    const matchRecord = matches.get(context.req.param('id'));
    if (!matchRecord) {
        return errorResponse(context, 404, {
            code: 'MATCH_NOT_FOUND',
            message: 'Match not found',
        });
    }
    if (!canAccessMatch(matchRecord, context.get('userId'))) {
        return errorResponse(context, 403, {
            code: 'FORBIDDEN',
            message: 'User cannot access match replay verification',
        });
    }
    const replayed = replayMatchState(matchRecord.id);
    if (!replayed.ok) {
        return errorResponse(context, 500, replayed.error);
    }
    const parity = JSON.stringify(replayed.state.board) ===
        JSON.stringify(matchRecord.state.board) &&
        replayed.state.currentPlayer === matchRecord.state.currentPlayer &&
        replayed.state.gameStatus === matchRecord.state.gameStatus &&
        replayed.state.turnNumber === matchRecord.state.turnNumber;
    return okResponse(context, {
        matchId: matchRecord.id,
        parity,
        actionCount: (matchActionLogs.get(matchRecord.id) ?? []).length,
    });
});
app.post('/v1/matches/:id/moves', async (context) => {
    const matchRecord = matches.get(context.req.param('id'));
    if (!matchRecord) {
        return errorResponse(context, 404, {
            code: 'MATCH_NOT_FOUND',
            message: 'Match not found',
        });
    }
    const parseResult = MoveSubmitSchema.safeParse(await safeJson(context));
    if (!parseResult.success) {
        return errorResponse(context, 400, {
            code: 'INVALID_MOVE_REQUEST',
            message: 'Invalid move request payload',
            details: parseResult.error.issues,
        });
    }
    const actorColor = getPlayerColor(matchRecord, context.get('userId'));
    if (!actorColor) {
        return errorResponse(context, 403, {
            code: 'FORBIDDEN',
            message: 'Only assigned players can submit moves',
        });
    }
    const moveTimestamp = Date.now();
    const action = {
        type: 'move.submit',
        actorColor,
        move: parseResult.data.move,
        timestamp: moveTimestamp,
    };
    const result = transitionGameState(matchRecord.state, action);
    if (!result.ok) {
        return errorResponse(context, 400, result.error);
    }
    matchRecord.state = result.state;
    recordAction(matchRecord.id, action);
    const appended = appendAndPublishEvents(matchRecord.id, result.events);
    if (!appended.ok) {
        return errorResponse(context, 500, appended.error);
    }
    const visibleState = getStateForUser(matchRecord, context.get('userId'));
    if (!visibleState.ok) {
        return errorResponse(context, 403, visibleState.error);
    }
    return okResponse(context, {
        matchId: matchRecord.id,
        state: visibleState.state,
        events: appended.events,
    });
});
app.post('/v1/matches/:id/resign', (context) => {
    const matchRecord = matches.get(context.req.param('id'));
    if (!matchRecord) {
        return errorResponse(context, 404, {
            code: 'MATCH_NOT_FOUND',
            message: 'Match not found',
        });
    }
    const actorColor = getPlayerColor(matchRecord, context.get('userId'));
    if (!actorColor) {
        return errorResponse(context, 403, {
            code: 'FORBIDDEN',
            message: 'Only assigned players can resign',
        });
    }
    const resignTimestamp = Date.now();
    const action = {
        type: 'match.resign',
        actorColor,
        timestamp: resignTimestamp,
    };
    const result = transitionGameState(matchRecord.state, action);
    if (!result.ok) {
        return errorResponse(context, 400, result.error);
    }
    matchRecord.state = result.state;
    recordAction(matchRecord.id, action);
    const appended = appendAndPublishEvents(matchRecord.id, result.events);
    if (!appended.ok) {
        return errorResponse(context, 500, appended.error);
    }
    const visibleState = getStateForUser(matchRecord, context.get('userId'));
    if (!visibleState.ok) {
        return errorResponse(context, 403, visibleState.error);
    }
    return okResponse(context, {
        matchId: matchRecord.id,
        state: visibleState.state,
        events: appended.events,
    });
});
function assignPlayerSide(matchRecord, userId, requestedSide) {
    if (requestedSide === 'spectator') {
        matchRecord.players.spectators.add(userId);
        return { ok: true, role: 'spectator' };
    }
    if (requestedSide === 'white') {
        if (matchRecord.players.white && matchRecord.players.white !== userId) {
            return {
                ok: false,
                error: {
                    code: 'SIDE_TAKEN',
                    message: 'White side is already taken',
                },
            };
        }
        matchRecord.players.white = userId;
        matchRecord.players.spectators.delete(userId);
        return { ok: true, role: 'white' };
    }
    if (matchRecord.players.black && matchRecord.players.black !== userId) {
        return {
            ok: false,
            error: {
                code: 'SIDE_TAKEN',
                message: 'Black side is already taken',
            },
        };
    }
    matchRecord.players.black = userId;
    matchRecord.players.spectators.delete(userId);
    return { ok: true, role: 'black' };
}
function getPlayerColor(matchRecord, userId) {
    if (matchRecord.players.white === userId) {
        return 'white';
    }
    if (matchRecord.players.black === userId) {
        return 'black';
    }
    return null;
}
function canAccessMatch(matchRecord, userId) {
    return (matchRecord.players.white === userId ||
        matchRecord.players.black === userId ||
        matchRecord.players.spectators.has(userId));
}
function getStateForUser(matchRecord, userId) {
    const playerColor = getPlayerColor(matchRecord, userId);
    if (matchRecord.state.variant !== 'blindChess') {
        return {
            ok: true,
            state: matchRecord.state,
        };
    }
    if (!playerColor) {
        return {
            ok: false,
            error: {
                code: 'FORBIDDEN',
                message: 'Spectators are not allowed to fetch blind chess state',
            },
        };
    }
    return {
        ok: true,
        state: getVisibleGameStateForColor(matchRecord.state, playerColor),
    };
}
function getEventsSince(matchId, since) {
    const events = matchEventLogs.get(matchId) ?? [];
    return events.filter((entry) => entry.sequence > since);
}
function appendAndPublishEvents(matchId, incomingEvents) {
    const existing = matchEventLogs.get(matchId) ?? [];
    const sequenced = sequenceAndValidateEvents(existing, incomingEvents);
    if (!sequenced.ok) {
        return sequenced;
    }
    matchEventLogs.set(matchId, [...existing, ...sequenced.events]);
    broadcastEvents(matchId, sequenced.events);
    for (const item of sequenced.events) {
        logStructured('match.event', {
            matchId,
            sequence: item.sequence,
            type: item.event.type,
            timestamp: item.event.timestamp,
        });
    }
    return sequenced;
}
function broadcastEvents(matchId, events) {
    const subscribers = matchSubscribers.get(matchId);
    if (!subscribers || subscribers.size === 0 || events.length === 0) {
        return;
    }
    for (const socket of subscribers) {
        for (const item of events) {
            socket.send(JSON.stringify({
                type: 'match.event',
                matchId,
                sequence: item.sequence,
                event: item.event,
            }));
        }
    }
}
function subscribeSocket(matchId, socket) {
    const subscribers = matchSubscribers.get(matchId) ?? new Set();
    subscribers.add(socket);
    matchSubscribers.set(matchId, subscribers);
}
function unsubscribeSocket(socket) {
    const subscribers = matchSubscribers.get(socket.data.matchId);
    if (!subscribers) {
        return;
    }
    subscribers.delete(socket);
    if (subscribers.size === 0) {
        matchSubscribers.delete(socket.data.matchId);
    }
}
function replayEvents(socket, matchId, since) {
    const replay = getEventsSince(matchId, since);
    for (const item of replay) {
        socket.send(JSON.stringify({
            type: 'match.event',
            matchId,
            sequence: item.sequence,
            event: item.event,
        }));
    }
}
function appendAiTurnLog(matchId, log) {
    const existing = aiTurnLogs.get(matchId) ?? [];
    aiTurnLogs.set(matchId, [...existing, log]);
    logStructured('ai.turn', {
        matchId,
        actorColor: log.actorColor,
        provider: log.provider,
        model: log.model,
        accepted: log.accepted,
        rejectionReason: log.rejectionReason,
    });
}
function recordAction(matchId, action) {
    const existing = matchActionLogs.get(matchId) ?? [];
    matchActionLogs.set(matchId, [...existing, action]);
}
function replayMatchState(matchId) {
    const initial = matchInitialConfigs.get(matchId);
    if (!initial) {
        return {
            ok: false,
            error: {
                code: 'MATCH_REPLAY_NOT_FOUND',
                message: 'Replay metadata not found for match',
            },
        };
    }
    const actions = matchActionLogs.get(matchId) ?? [];
    let state = createInitialGameState({
        id: initial.id,
        variant: initial.variant,
        setupSeed: initial.setupSeed,
    });
    if (initial.clocks) {
        state = {
            ...state,
            clocks: {
                whiteMs: initial.clocks.whiteMs,
                blackMs: initial.clocks.blackMs,
                incrementMs: initial.clocks.incrementMs,
            },
        };
    }
    for (const action of actions) {
        const result = transitionGameState(state, action);
        if (!result.ok) {
            return {
                ok: false,
                error: {
                    code: 'MATCH_REPLAY_FAILED',
                    message: `Replay transition failed: ${result.error.code}`,
                    details: result.error,
                },
            };
        }
        state = result.state;
    }
    return {
        ok: true,
        state,
    };
}
function logStructured(event, data) {
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({
        event,
        data,
        timestamp: Date.now(),
    }));
}
function okResponse(context, data) {
    return context.json({
        ok: true,
        data,
    });
}
function errorResponse(context, status, error) {
    return context.json({
        ok: false,
        error,
    }, status);
}
async function safeJson(context) {
    try {
        return await context.req.json();
    }
    catch {
        return null;
    }
}
if (import.meta.main) {
    const port = Number(Bun.env.PORT ?? 3001);
    Bun.serve({
        port,
        fetch(request, server) {
            const url = new URL(request.url);
            if (url.pathname === '/v1/ws') {
                const userId = request.headers.get('x-user-id') ?? url.searchParams.get('userId');
                const matchId = url.searchParams.get('matchId');
                const sinceRaw = url.searchParams.get('since');
                const since = sinceRaw ? Number(sinceRaw) : 0;
                if (!userId || !matchId) {
                    return new Response(JSON.stringify({
                        ok: false,
                        error: {
                            code: 'INVALID_WS_REQUEST',
                            message: 'x-user-id header and matchId query param are required',
                        },
                    }), { status: 400, headers: { 'content-type': 'application/json' } });
                }
                const matchRecord = matches.get(matchId);
                if (!matchRecord || !canAccessMatch(matchRecord, userId)) {
                    return new Response(JSON.stringify({
                        ok: false,
                        error: {
                            code: 'FORBIDDEN',
                            message: 'User cannot subscribe to this match',
                        },
                    }), { status: 403, headers: { 'content-type': 'application/json' } });
                }
                const upgraded = server.upgrade(request, {
                    data: {
                        userId,
                        matchId,
                        since: Number.isFinite(since) ? since : 0,
                    },
                });
                if (!upgraded) {
                    return new Response('Failed to upgrade websocket', { status: 500 });
                }
                return new Response(null, { status: 101 });
            }
            return app.fetch(request, Bun.env);
        },
        websocket: {
            open(socket) {
                subscribeSocket(socket.data.matchId, socket);
                replayEvents(socket, socket.data.matchId, socket.data.since);
            },
            message(_socket, _message) {
                // No-op: realtime stream is server-push only for now.
            },
            close(socket) {
                unsubscribeSocket(socket);
            },
        },
    });
    // eslint-disable-next-line no-console
    console.log(`Server listening on http://localhost:${port}`);
}
export { app };
//# sourceMappingURL=index.js.map