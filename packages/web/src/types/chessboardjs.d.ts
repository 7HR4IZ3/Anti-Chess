declare module 'chessboardjs/www/js/chessboard.js' {
  type BoardConfig = {
    draggable?: boolean
    showNotation?: boolean
    moveSpeed?: number
    snapSpeed?: number
    snapbackSpeed?: number
    orientation?: 'white' | 'black'
    position?: Record<string, string>
    pieceTheme?: (piece: string) => string
    onDrop?: (source: string, target: string) => 'snapback' | 'trash' | void
  }

  type BoardInstance = {
    position: (position: Record<string, string>, useAnimation?: boolean) => void
    orientation: (color: 'white' | 'black') => void
    destroy: () => void
    resize: () => void
  }

  export default function Chessboard(
    element: HTMLElement,
    config: BoardConfig
  ): BoardInstance
}
