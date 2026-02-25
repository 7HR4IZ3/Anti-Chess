declare module 'cm-chessboard/src/Chessboard.js' {
  export const COLOR: {
    white: string
    black: string
  }

  export const INPUT_EVENT_TYPE: {
    moveInputStarted: string
    validateMoveInput: string
    moveInputCanceled: string
    moveInputFinished: string
    movingOverSquare: string
  }

  export const BORDER_TYPE: {
    thin: string
    frame: string
    none: string
  }

  export class Chessboard {
    constructor(element: HTMLElement, props?: Record<string, unknown>)
    setPosition(fen: string, animated?: boolean): Promise<void>
    setOrientation(color: string, animated?: boolean): Promise<void>
    enableMoveInput(
      callback: (event: {
        type: string
        squareFrom?: string
        squareTo?: string
      }) => boolean,
      color?: string
    ): void
    disableMoveInput(): void
    destroy(): void
  }
}
