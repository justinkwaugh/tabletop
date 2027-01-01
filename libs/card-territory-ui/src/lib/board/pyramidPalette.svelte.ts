import { Color } from '@tabletop/common'
import { pyramidPlayerColorPalette } from '../definitions/playerColors.js'
import type { PyramidColor } from './pyramid.js'

export type ShownColors = { getBgColorValue(color: Color): string }

// The plastic of each colour's pyramids where the player has the colorblind palette on.
const COLORBLIND_PLASTIC = {
    [Color.Red]: 'vermilion',
    [Color.Yellow]: 'lemon',
    [Color.Green]: 'teal',
    [Color.Blue]: 'azure',
    [Color.Purple]: 'rose',
    [Color.Black]: Color.Black
} as const satisfies Partial<Record<Color, PyramidColor>>

function hasPyramids(color: Color): color is keyof typeof COLORBLIND_PLASTIC {
    return color in COLORBLIND_PLASTIC
}

// The colours the table's session shows its players in (GameColors), which the pyramids follow.
class PyramidPalette {
    shown: ShownColors | undefined = $state.raw()

    plasticOf(color: Color): PyramidColor {
        if (!hasPyramids(color)) throw Error(`No pyramids come in ${color}`)
        const usual = pyramidPlayerColorPalette[color]?.fill
        const fill = this.shown?.getBgColorValue(color) ?? usual
        return fill === usual ? color : COLORBLIND_PLASTIC[color]
    }
}

export const pyramidPalette = new PyramidPalette()
