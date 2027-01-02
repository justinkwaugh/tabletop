import type { HouseColor } from './board.js'

// A player's score as the rules add it up: for each colour, the houses of it they took times the
// cubes of it their lines reach; less the penalty for each separate line.
export type ColorScore = { color: HouseColor; houses: number; cubes: number; points: number }

export type Score = {
    colors: ColorScore[]
    lines: number
    penalty: number
    total: number
    // The tiebreak: the most points in one colour.
    best: number
}
