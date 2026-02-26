'use node'

import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import { createChatGPTOAuth } from 'ai-sdk-provider-chatgpt-oauth'
import {
  createInitialGameState,
  getLegalMoves,
  transitionGameState,
} from '@chess/engine'
import type {
  ChessBoard,
  ChessColor,
  ChessPiece,
  GameState,
  GameVariant,
  Move,
  MoveInput,
} from '@chess/shared'
import { Agent, createThread } from '@convex-dev/agent'
import { v } from 'convex/values'

import { components } from './_generated/api'
import { action } from './_generated/server'

export const processBattle = action({
  args: {
    authToken: v.string(),
    battleId: v.id('aiBattles'),
  },
  handler: async (ctx, args) => {
    const prepared = await ctx.runMutation(
      'aiInternal:prepareBattleRun' as any,
      args
    )

    if (prepared.status === 'completed' || prepared.status === 'failed') {
      return { status: prepared.status, result: prepared.result }
    }

    if (prepared.status === 'running') {
      return { status: 'running', message: 'Battle in progress' }
    }

    const whiteAgent = new Agent(components.agent, {
      name: 'Arena White Agent',
      languageModel: resolveModel(
        prepared.whiteProvider,
        prepared.whiteApiKey,
        prepared.whiteModel
      ),
      instructions:
        'Provide short reasoning and include exactly one legal move in UCI format. Keep reasoning brief (under 12 words).',
      maxSteps: 1,
    })

    const blackAgent = new Agent(components.agent, {
      name: 'Arena Black Agent',
      languageModel: resolveModel(
        prepared.blackProvider,
        prepared.blackApiKey,
        prepared.blackModel
      ),
      instructions:
        'Provide short reasoning and include exactly one legal move in UCI format. Keep reasoning brief (under 12 words).',
      maxSteps: 1,
    })

    const [whiteThreadId, blackThreadId] = await Promise.all([
      createThread(ctx, components.agent, {
        userId: prepared.userId,
        title: `Battle ${prepared.battleId} White`,
      }),
      createThread(ctx, components.agent, {
        userId: prepared.userId,
        title: `Battle ${prepared.battleId} Black`,
      }),
    ])

    const maxTurns = Math.max(20, Math.min(400, Math.floor(prepared.maxTurns)))
    let state = createInitialGameState({
      id: String(prepared.battleId),
      variant: prepared.variant as GameVariant,
    })

    const startResult = transitionGameState(state, {
      type: 'match.start',
      timestamp: Date.now(),
    })

    if (!startResult.ok) {
      await ctx.runMutation('aiInternal:finishBattleRun' as any, {
        battleId: args.battleId,
        status: 'failed',
        result: startResult.error.message,
      })
      return { status: 'failed', error: startResult.error.message }
    }

    state = startResult.state
    let turnCount = 0

    try {
      while (
        (turnCount < maxTurns && state.gameStatus === 'playing') ||
        state.gameStatus === 'check'
      ) {
        const runtimeStatus = await ctx.runQuery(
          'aiInternal:getBattleRuntimeStatus' as any,
          { battleId: args.battleId }
        )

        if (runtimeStatus === 'aborted') {
          return {
            status: 'aborted',
            result: 'aborted_by_creator',
            turnCount,
          }
        }

        const actorColor = state.currentPlayer
        const actorAgent = actorColor === 'white' ? whiteAgent : blackAgent
        const actorThreadId =
          actorColor === 'white' ? whiteThreadId : blackThreadId
        const actorProvider =
          actorColor === 'white'
            ? prepared.whiteProvider
            : prepared.blackProvider
        const actorModel =
          actorColor === 'white' ? prepared.whiteModel : prepared.blackModel

        const legalMoves = getLegalMoves(state, actorColor)
        const legalMovesUci = legalMoves.map(moveInputToUci)

        if (legalMovesUci.length === 0) {
          break
        }

        let prompt = buildGroundedPrompt({
          state,
          actorColor,
          legalMovesUci,
        })

        if (prepared.systemPrompt.trim()) {
          prompt = `${prepared.systemPrompt.trim()}\n\n${prompt}`
        }

        const generated = await actorAgent.generateText(
          ctx,
          { threadId: actorThreadId },
          { prompt, temperature: prepared.temperature }
        )

        const responseText = generated.text ?? ''
        const selectedMoveUci = extractUciMoveFromText(responseText)

        if (!selectedMoveUci || legalMovesUci.indexOf(selectedMoveUci) === -1) {
          await ctx.runMutation('aiInternal:appendBattleTurn' as any, {
            battleId: args.battleId,
            actorColor,
            provider: actorProvider,
            model: actorModel,
            prompt,
            responseText,
            legalMovesUci,
            selectedMoveUci: selectedMoveUci ?? undefined,
            accepted: false,
            rejectionReason: selectedMoveUci ? 'illegal_move' : 'no_uci',
          })
          break
        }

        const moveInput = uciToMoveInput(selectedMoveUci)

        if (!moveInput) {
          await ctx.runMutation('aiInternal:appendBattleTurn' as any, {
            battleId: args.battleId,
            actorColor,
            provider: actorProvider,
            model: actorModel,
            prompt,
            responseText,
            legalMovesUci,
            selectedMoveUci,
            accepted: false,
            rejectionReason: 'invalid_uci',
          })
          break
        }

        const moveResult = transitionGameState(state, {
          type: 'move.submit',
          actorColor,
          move: moveInput,
          timestamp: Date.now(),
        })

        if (!moveResult.ok) {
          await ctx.runMutation('aiInternal:appendBattleTurn' as any, {
            battleId: args.battleId,
            actorColor,
            provider: actorProvider,
            model: actorModel,
            prompt,
            responseText,
            legalMovesUci,
            selectedMoveUci,
            accepted: false,
            rejectionReason: moveResult.error.code,
          })
          break
        }

        state = moveResult.state
        turnCount += 1

        await ctx.runMutation('aiInternal:appendBattleTurn' as any, {
          battleId: args.battleId,
          actorColor,
          provider: actorProvider,
          model: actorModel,
          prompt,
          responseText,
          legalMovesUci,
          selectedMoveUci,
          accepted: true,
        })

        if (
          state.gameStatus === 'checkmate' ||
          state.gameStatus === 'stalemate' ||
          state.gameStatus === 'draw'
        ) {
          break
        }
      }

      const finalRuntimeStatus = await ctx.runQuery(
        'aiInternal:getBattleRuntimeStatus' as any,
        { battleId: args.battleId }
      )

      if (finalRuntimeStatus === 'aborted') {
        return {
          status: 'aborted',
          result: 'aborted_by_creator',
          turnCount,
        }
      }

      const result = computeBattleResult(state, turnCount, maxTurns)
      await ctx.runMutation('aiInternal:finishBattleRun' as any, {
        battleId: args.battleId,
        status: 'completed',
        result,
      })

      return {
        status: 'completed',
        result,
        turnCount,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown_error'
      await ctx.runMutation('aiInternal:finishBattleRun' as any, {
        battleId: args.battleId,
        status: 'failed',
        result: message,
      })

      return {
        status: 'failed',
        error: message,
      }
    }
  },
})

function resolveModel(
  provider: 'openai' | 'openai_oauth' | 'anthropic' | 'google' | 'openrouter',
  auth:
    | { kind: 'api_key'; apiKey: string }
    | {
        kind: 'openai_oauth'
        accessToken: string
        accountId: string
        refreshToken?: string
      },
  model: string
) {
  switch (provider) {
    case 'openai': {
      if (auth.kind !== 'api_key') {
        throw new Error('Invalid credentials for openai provider')
      }
      const openai = createOpenAI({ apiKey: auth.apiKey })
      return openai(model)
    }
    case 'openai_oauth': {
      if (auth.kind !== 'openai_oauth') {
        throw new Error('Invalid credentials for openai_oauth provider')
      }
      const oauth = createChatGPTOAuth({
        credentials: {
          accessToken: auth.accessToken,
          accountId: auth.accountId,
          refreshToken: auth.refreshToken,
        },
        autoRefresh: true,
      })
      return oauth(model)
    }
    case 'anthropic': {
      if (auth.kind !== 'api_key') {
        throw new Error('Invalid credentials for anthropic provider')
      }
      const anthropic = createAnthropic({ apiKey: auth.apiKey })
      return anthropic(model)
    }
    case 'google': {
      if (auth.kind !== 'api_key') {
        throw new Error('Invalid credentials for google provider')
      }
      const google = createGoogleGenerativeAI({ apiKey: auth.apiKey })
      return google(model)
    }
    case 'openrouter': {
      if (auth.kind !== 'api_key') {
        throw new Error('Invalid credentials for openrouter provider')
      }
      const openrouter = createOpenAI({
        apiKey: auth.apiKey,
        baseURL: 'https://openrouter.ai/api/v1',
      })
      return openrouter(model)
    }
    default: {
      if (auth.kind !== 'api_key') {
        throw new Error('Invalid credentials for default provider')
      }
      const openai = createOpenAI({ apiKey: auth.apiKey })
      return openai(model)
    }
  }
}

function buildGroundedPrompt(input: {
  state: GameState
  actorColor: ChessColor
  legalMovesUci: string[]
}): string {
  const boardRepresentation = renderBoardVisual(input.state.board)
  const simplifiedBoard = renderSimplifiedBoard(input.state.board)
  const piecePositions = getPiecePositions(input.state.board, input.actorColor)
  const recentMoves = getRecentMoves(input.state.moveHistory, 5)
  const checkStatus = getCheckStatus(input.state)
  const capturesAvailable = getCaptureMoves(input.legalMovesUci)

  return [
    '# ANTI-CHESS GAME',
    `You are playing as **${input.actorColor.toUpperCase()}**`,
    '',
    '## RULES (CRITICAL)',
    '- MUST capture if a capture is available',
    '- Avoid stalemate - you want to LOSE pieces!',
    '- Goal: be the first to lose all pieces or get checkmated',
    '',
    '## GAME STATE',
    `Turn: ${input.state.turnNumber}`,
    `Current player: ${input.state.currentPlayer}`,
    `Status: ${input.state.gameStatus}`,
    checkStatus ? `⚠️ ${checkStatus}` : '',
    '',
    '## BOARD (White at bottom, Black at top)',
    boardRepresentation,
    '',
    '## SQUARE MAP',
    '(Use UCI: a1-h8 where a1 is bottom-left, h8 is top-right)',
    simplifiedBoard,
    '',
    '## YOUR PIECES',
    piecePositions,
    '',
    capturesAvailable
      ? `## AVAILABLE CAPTURES\n${capturesAvailable}\n(You MUST capture if available!)`
      : '## AVAILABLE CAPTURES\nNone - choose any legal move',
    '',
    recentMoves ? `## RECENT MOVES\n${recentMoves}` : '',
    '',
    `## ALL LEGAL MOVES (${input.legalMovesUci.length})`,
    input.legalMovesUci.join(' '),
    '',
    '## RESPONSE FORMAT',
    'Think silently, then output EXACTLY:',
    'Move: <uci>',
    '(e.g., Move: e2e4 or Move: g7g8q)',
  ]
    .filter(Boolean)
    .join('\n')
}

function renderBoardVisual(board: ChessBoard): string {
  const pieceSymbols: Record<ChessColor, Record<ChessPiece['type'], string>> = {
    white: {
      king: '♔K',
      queen: '♕Q',
      rook: '♖R',
      bishop: '♗B',
      knight: '♘N',
      pawn: '♙P',
    },
    black: {
      king: '♚k',
      queen: '♛q',
      rook: '♜r',
      bishop: '♝b',
      knight: '♞n',
      pawn: '♟p',
    },
  }

  let output = ''
  for (let rank = 7; rank >= 0; rank--) {
    output += `${rank + 1} `
    for (let file = 0; file < 8; file++) {
      const piece = board[rank][file]
      if (piece) {
        const symbol = (pieceSymbols[piece.color]?.[piece.type] || '??').padEnd(
          2,
          ' '
        )
        output += symbol + ' '
      } else {
        const isDark = (rank + file) % 2 === 1
        const empty = isDark ? '·' : ' '
        output += (empty + ' ').slice(0, 2) + ' '
      }
    }
    output = output.replace(/\s+$/, '') + '\n'
  }
  output += '   a   b   c   d   e   f   g   h'

  return output
}

function renderSimplifiedBoard(board: ChessBoard): string {
  const pieceChars: Record<ChessColor, Record<ChessPiece['type'], string>> = {
    white: {
      king: 'K',
      queen: 'Q',
      rook: 'R',
      bishop: 'B',
      knight: 'N',
      pawn: 'P',
    },
    black: {
      king: 'k',
      queen: 'q',
      rook: 'r',
      bishop: 'b',
      knight: 'n',
      pawn: 'p',
    },
  }

  let output = ''
  for (let rank = 7; rank >= 0; rank--) {
    for (let file = 0; file < 8; file++) {
      const piece = board[rank][file]
      if (piece) {
        output += pieceChars[piece.color]?.[piece.type] || '.'
      } else {
        const emptyCount = countEmptySquares(board, rank, file)
        if (emptyCount > 0) {
          output += String(emptyCount)
          file += emptyCount - 1
        } else {
          output += '1'
        }
      }
    }
    if (rank > 0) output += '/'
  }

  const isWhiteTurn = board.some((rank) =>
    rank.some((p) => p && p.color === 'white')
  )
  return output + (isWhiteTurn ? ' w' : ' b')
}

function countEmptySquares(
  board: ChessBoard,
  rank: number,
  file: number
): number {
  let count = 0
  while (file < 8 && !board[rank][file]) {
    count++
    file++
  }
  return count
}

function getPiecePositions(board: ChessBoard, myColor: ChessColor): string {
  const positions: string[] = []
  const enemyColor = myColor === 'white' ? 'black' : 'white'
  const pieceNames: Record<ChessPiece['type'], string> = {
    king: 'King',
    queen: 'Queen',
    rook: 'Rook',
    bishop: 'Bishop',
    knight: 'Knight',
    pawn: 'Pawn',
  }

  const myPieces: string[] = []
  const enemyPieces: string[] = []

  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const piece = board[rank][file]
      if (!piece) continue
      const square = String.fromCharCode(97 + file) + (rank + 1)
      const pieceName = pieceNames[piece.type]
      if (piece.color === myColor) {
        myPieces.push(`${pieceName} at ${square}`)
      } else {
        enemyPieces.push(`${pieceName} at ${square}`)
      }
    }
  }

  return `YOUR pieces (${myPieces.length}): ${myPieces.join(', ') || 'none'}\nENEMY pieces (${enemyPieces.length}): ${enemyPieces.join(', ') || 'none'}`
}

function getCaptureMoves(legalMoves: string[]): string {
  const captures = legalMoves.filter(
    (m) =>
      m.length === 5 &&
      (m[2] === 'x' ||
        legalMoves.some((o) => o !== m && o.slice(2, 4) === m.slice(2, 4)))
  )
  const uciCaptures = legalMoves.filter((m) => {
    const to = m.slice(2, 4)
    return (
      legalMoves.filter((o) => o !== m && o.slice(2, 4) === to).length > 0 ||
      m.includes('x')
    )
  })

  const simpleCaptures = legalMoves.filter((m) => {
    return (
      m.length >= 4 &&
      (m.includes('x') ||
        legalMoves.some(
          (o) =>
            o !== m &&
            o.slice(0, 2) !== m.slice(0, 2) &&
            o.slice(2, 4) === m.slice(2, 4)
        ))
    )
  })

  return uciCaptures.length > 0 ? uciCaptures.join(' ') : ''
}

function getCapturedPieces(board: ChessBoard, moveHistory: Move[]): string {
  const whitePieces: ChessPiece['type'][] = [
    'pawn',
    'rook',
    'knight',
    'bishop',
    'queen',
    'king',
  ]
  const blackPieces: ChessPiece['type'][] = [
    'pawn',
    'rook',
    'knight',
    'bishop',
    'queen',
    'king',
  ]

  for (const rank of board) {
    for (const piece of rank) {
      if (piece) {
        if (piece.color === 'white') {
          const idx = whitePieces.indexOf(piece.type)
          if (idx > -1) whitePieces.splice(idx, 1)
        } else {
          const idx = blackPieces.indexOf(piece.type)
          if (idx > -1) blackPieces.splice(idx, 1)
        }
      }
    }
  }

  const formatLost = (lost: ChessPiece['type'][]) =>
    lost.length > 0 ? lost.join(', ') : 'none'
  return `White lost: ${formatLost(whitePieces)} | Black lost: ${formatLost(blackPieces)}`
}

function getRecentMoves(moveHistory: Move[], count: number): string {
  if (moveHistory.length === 0) return ''
  const recent = moveHistory.slice(-count)
  return recent
    .map((m, i) => {
      const from = String.fromCharCode(97 + m.from.file) + (m.from.rank + 1)
      const to = String.fromCharCode(97 + m.to.file) + (m.to.rank + 1)
      const promo = m.promotion ? '=' + m.promotion[0].toUpperCase() : ''
      const isCapture = m.capturedPiece ? 'x' : ''
      return `${moveHistory.length - count + i + 1}. ${m.piece.color[0].toUpperCase()}:${from}-${to}${promo}${isCapture}`
    })
    .join('\n')
}

function getCheckStatus(state: GameState): string | null {
  if (state.gameStatus === 'check') {
    return `${state.currentPlayer.toUpperCase()} is in CHECK!`
  }
  if (state.gameStatus === 'checkmate') {
    return `CHECKMATE! Game over.`
  }
  return null
}

function extractUciMoveFromText(text: string): string | null {
  const normalized = text.trim().toLowerCase()
  const exact = normalized.match(/^[a-h][1-8][a-h][1-8][qrbn]?$/)

  if (exact) {
    return exact[0]
  }

  const embedded = normalized.match(/\b[a-h][1-8][a-h][1-8][qrbn]?\b/)
  return embedded ? embedded[0] : null
}

function moveInputToUci(move: MoveInput): string {
  const from = `${fileIndexToChar(move.from.file)}${move.from.rank + 1}`
  const to = `${fileIndexToChar(move.to.file)}${move.to.rank + 1}`
  const promotion = move.promotion ? pieceToPromotionChar(move.promotion) : ''

  return `${from}${to}${promotion}`
}

function uciToMoveInput(uci: string): MoveInput | null {
  const normalized = uci.trim().toLowerCase()

  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(normalized)) {
    return null
  }

  const fromFile = charToFileIndex(normalized[0])
  const fromRank = Number(normalized[1]) - 1
  const toFile = charToFileIndex(normalized[2])
  const toRank = Number(normalized[3]) - 1
  const promotionChar = normalized[4]

  return {
    from: { file: fromFile, rank: fromRank },
    to: { file: toFile, rank: toRank },
    promotion: promotionChar ? promotionCharToPiece(promotionChar) : undefined,
  }
}

function fileIndexToChar(file: number): string {
  return 'abcdefgh'[file] ?? 'a'
}

function charToFileIndex(file: string): number {
  return 'abcdefgh'.indexOf(file)
}

function pieceToPromotionChar(piece: MoveInput['promotion']): string {
  switch (piece) {
    case 'queen':
      return 'q'
    case 'rook':
      return 'r'
    case 'bishop':
      return 'b'
    case 'knight':
      return 'n'
    default:
      return ''
  }
}

function promotionCharToPiece(char: string): MoveInput['promotion'] {
  switch (char) {
    case 'q':
      return 'queen'
    case 'r':
      return 'rook'
    case 'b':
      return 'bishop'
    case 'n':
      return 'knight'
    default:
      return undefined
  }
}

function computeBattleResult(
  state: GameState,
  turnCount: number,
  maxTurns: number
) {
  if (state.gameStatus === 'checkmate') {
    return state.currentPlayer === 'white' ? 'black_wins' : 'white_wins'
  }

  if (state.gameStatus === 'stalemate' || state.gameStatus === 'draw') {
    return 'draw'
  }

  if (turnCount >= maxTurns) {
    return 'max_turns_reached'
  }

  return 'interrupted'
}
