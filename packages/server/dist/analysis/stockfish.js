export class StockfishAdapter {
    constructor(createEngine = defaultEngineFactory) {
        this.createEngine = createEngine;
    }
    async evaluatePosition(input) {
        const retries = input.retries ?? 1;
        for (let attempt = 0; attempt <= retries; attempt += 1) {
            try {
                return await this.runSearch(input);
            }
            catch (error) {
                if (attempt === retries) {
                    return {
                        bestMove: null,
                        updates: [],
                        reason: error instanceof Error
                            ? error.message
                            : 'stockfish.evaluation.failed',
                    };
                }
            }
        }
        return {
            bestMove: null,
            updates: [],
            reason: 'stockfish.unreachable',
        };
    }
    async runSearch(input) {
        const depth = input.depth ?? 12;
        const timeoutMs = input.timeoutMs ?? 2000;
        const engine = await this.createEngine();
        return new Promise((resolve, reject) => {
            const updates = [];
            let settled = false;
            const cleanup = () => {
                if (engine.terminate) {
                    engine.terminate();
                }
                if (engine.quit) {
                    engine.quit();
                }
            };
            const timeout = setTimeout(() => {
                if (settled) {
                    return;
                }
                settled = true;
                sendToEngine(engine, 'stop');
                cleanup();
                reject(new Error('stockfish.timeout'));
            }, timeoutMs);
            const onLine = (rawLine) => {
                if (settled) {
                    return;
                }
                const line = rawLine.trim();
                if (!line) {
                    return;
                }
                const parsedInfo = parseInfoLine(line);
                if (parsedInfo) {
                    updates.push(parsedInfo);
                    input.onUpdate?.(parsedInfo);
                    return;
                }
                const parsedBestMove = parseBestMoveLine(line);
                if (parsedBestMove) {
                    settled = true;
                    clearTimeout(timeout);
                    cleanup();
                    resolve({
                        bestMove: parsedBestMove.bestMove,
                        ponder: parsedBestMove.ponder,
                        updates,
                    });
                }
            };
            bindEngineOutput(engine, onLine);
            sendToEngine(engine, 'uci');
            sendToEngine(engine, 'isready');
            sendToEngine(engine, 'ucinewgame');
            sendToEngine(engine, `position fen ${input.fen}`);
            sendToEngine(engine, `go depth ${depth}`);
        });
    }
}
export function parseInfoLine(line) {
    if (!line.startsWith('info ')) {
        return null;
    }
    const tokens = line.split(/\s+/);
    const update = {
        pv: [],
        raw: line,
    };
    for (let index = 1; index < tokens.length; index += 1) {
        const token = tokens[index];
        const next = tokens[index + 1];
        if (token === 'depth' && next) {
            update.depth = Number(next);
            index += 1;
            continue;
        }
        if (token === 'seldepth' && next) {
            update.seldepth = Number(next);
            index += 1;
            continue;
        }
        if (token === 'nodes' && next) {
            update.nodes = Number(next);
            index += 1;
            continue;
        }
        if (token === 'nps' && next) {
            update.nps = Number(next);
            index += 1;
            continue;
        }
        if (token === 'time' && next) {
            update.timeMs = Number(next);
            index += 1;
            continue;
        }
        if (token === 'score' && tokens[index + 1] === 'cp' && tokens[index + 2]) {
            update.scoreCp = Number(tokens[index + 2]);
            index += 2;
            continue;
        }
        if (token === 'score' &&
            tokens[index + 1] === 'mate' &&
            tokens[index + 2]) {
            update.scoreMate = Number(tokens[index + 2]);
            index += 2;
            continue;
        }
        if (token === 'pv') {
            update.pv = tokens.slice(index + 1);
            break;
        }
    }
    if (!update.pv.length &&
        update.depth === undefined &&
        update.scoreCp === undefined) {
        return null;
    }
    return update;
}
export function parseBestMoveLine(line) {
    if (!line.startsWith('bestmove ')) {
        return null;
    }
    const tokens = line.split(/\s+/);
    const bestMove = tokens[1];
    if (!bestMove || bestMove === '(none)') {
        return { bestMove: '0000' };
    }
    const ponderIndex = tokens.indexOf('ponder');
    const ponder = ponderIndex > -1 ? tokens[ponderIndex + 1] : undefined;
    return { bestMove, ponder };
}
async function defaultEngineFactory() {
    try {
        const dynamicImport = new Function('moduleName', 'return import(moduleName)');
        const loaded = await dynamicImport('stockfish');
        const candidate = loaded && typeof loaded === 'object' && 'default' in loaded
            ? loaded.default
            : loaded;
        if (typeof candidate === 'function') {
            return candidate();
        }
    }
    catch {
        throw new Error('stockfish.not-installed');
    }
    throw new Error('stockfish.factory.unavailable');
}
function sendToEngine(engine, command) {
    if (engine.send) {
        engine.send(command);
        return;
    }
    if (engine.postMessage) {
        engine.postMessage(command);
        return;
    }
    throw new Error('stockfish.command.transport.unavailable');
}
function bindEngineOutput(engine, onLine) {
    engine.stream = onLine;
    engine.onmessage = (payload) => {
        if (typeof payload === 'string') {
            onLine(payload);
            return;
        }
        if (payload &&
            typeof payload === 'object' &&
            typeof payload.data === 'string') {
            onLine(payload.data);
        }
    };
}
//# sourceMappingURL=stockfish.js.map