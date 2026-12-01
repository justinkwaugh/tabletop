// The board a game is played on, a square of water so many squares to a side. Kept apart from
// the board's squares, as the game's config, which the site loads with every page, names it.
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
