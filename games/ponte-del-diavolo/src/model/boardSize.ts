// The board a game is played on, a square of water so many squares to a side. Martin Ebel
// permits the game here on his published 10 × 10 board only, so every new game is played on Ten.
// Eight and Twelve remain only so that games begun on them, before the choice of board was
// withdrawn, still load and play to their end.
export enum BoardSize {
    Eight = 'Eight',
    Ten = 'Ten',
    Twelve = 'Twelve'
}

const SQUARES_PER_SIDE: Readonly<Record<BoardSize, number>> = {
    [BoardSize.Eight]: 8,
    [BoardSize.Ten]: 10,
    [BoardSize.Twelve]: 12
}

export function squaresPerSide(size: BoardSize): number {
    return SQUARES_PER_SIDE[size]
}
