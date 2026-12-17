import { Color } from '@tabletop/common'
import { facingInwards, parseSquare, type Square } from './squares.js'
import { AMAZONS_PER_SIDE, SIDES, type Amazon, type AmazonColor } from './board.js'

export enum Setup {
    Default = 'Default',
    Cross = 'Cross',
    Scrambled = 'Scrambled'
}

// Where each side's four amazons start, as AbstractPlay sets them up.
const STARTS: Record<Setup, Record<AmazonColor, readonly string[]>> = {
    [Setup.Default]: {
        [Color.White]: ['D1', 'G1', 'A4', 'J4'],
        [Color.Black]: ['A7', 'J7', 'D10', 'G10']
    },
    [Setup.Cross]: {
        [Color.White]: ['A4', 'J4', 'A7', 'J7'],
        [Color.Black]: ['D1', 'G1', 'D10', 'G10']
    },
    [Setup.Scrambled]: {
        [Color.White]: ['D1', 'J4', 'A7', 'G10'],
        [Color.Black]: ['G1', 'A4', 'J7', 'D10']
    }
}

export function startingSquares(setup: Setup, color: AmazonColor): Square[] {
    return STARTS[setup][color].map(parseSquare)
}

// Amazons 0–3 are White's and 4–7 Black's, in the order listed above, each facing into the board.
export function startingAmazons(setup: Setup): Amazon[] {
    return SIDES.flatMap((color, side) =>
        startingSquares(setup, color).map((square, index) => ({
            id: side * AMAZONS_PER_SIDE + index,
            square,
            facing: facingInwards(square)
        }))
    )
}
