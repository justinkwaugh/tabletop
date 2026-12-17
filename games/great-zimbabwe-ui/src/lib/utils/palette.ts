import { Color } from '@tabletop/common'
import { ZimbabweSeatPalette } from '../definitions/seatPalette.js'

const Bone = '#f0e4cd'

const SIDES: Partial<Record<Color, string>> = {
    [Color.Red]: '#7f2019',
    [Color.Yellow]: '#a17c0c',
    [Color.Green]: '#1a5c30',
    [Color.White]: '#a99f8a',
    [Color.Black]: '#0b0908'
}

const OUTLINES: Partial<Record<Color, string>> = {
    [Color.Black]: '#8a7a6a'
}

export type PieceColors = { fill: string; side: string; ink: string; outline: string }

export function pieceColors(color: Color): PieceColors {
    const seat = ZimbabweSeatPalette[color]
    return {
        fill: seat?.fill ?? '#8a7a6a',
        side: SIDES[color] ?? '#4a4038',
        ink: seat?.text ?? Bone,
        outline: OUTLINES[color] ?? '#17110e'
    }
}

// The shift that centres a line of Skranji on its alphabetic baseline, as a part of its size.
export const SKRANJI_SHIFT = 0.36
