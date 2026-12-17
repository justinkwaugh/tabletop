import { Color } from '@tabletop/common'
import { DefaultColorizer } from '@tabletop/frontend-components'
import { FoodChainSeatPalette } from './seatPalette.js'

// Written out whole so Tailwind finds them; each matches its seat palette fill.
const BG_CLASSES: Partial<Record<Color, string>> = {
    [Color.Green]: 'bg-[#86bf4b]',
    [Color.Red]: 'bg-[#c8372d]',
    [Color.Purple]: 'bg-[#d39ad0]',
    [Color.Blue]: 'bg-[#6fc3cf]',
    [Color.Orange]: 'bg-[#ef8f7c]',
    [Color.Black]: 'bg-[#1d1a1b]'
}

const BORDER_CLASSES: Partial<Record<Color, string>> = {
    [Color.Green]: 'border-[#86bf4b]',
    [Color.Red]: 'border-[#c8372d]',
    [Color.Purple]: 'border-[#d39ad0]',
    [Color.Blue]: 'border-[#6fc3cf]',
    [Color.Orange]: 'border-[#ef8f7c]',
    [Color.Black]: 'border-[#1d1a1b]'
}

// Names in a chain's color are read on cream paper, so the pale ones are deepened.
const TEXT_CLASSES: Partial<Record<Color, string>> = {
    [Color.Green]: 'text-[#3f7d22]',
    [Color.Red]: 'text-[#b02a22]',
    [Color.Purple]: 'text-[#8e4a8b]',
    [Color.Blue]: 'text-[#1c7c8a]',
    [Color.Orange]: 'text-[#b2492f]',
    [Color.Black]: 'text-[#1d1a1b]'
}

const INK_CLASSES: Partial<Record<Color, string>> = {
    [Color.Green]: 'text-[#1d1a1b]',
    [Color.Red]: 'text-[#f7edd6]',
    [Color.Purple]: 'text-[#1d1a1b]',
    [Color.Blue]: 'text-[#1d1a1b]',
    [Color.Orange]: 'text-[#1d1a1b]',
    [Color.Black]: 'text-[#f7edd6]'
}

export class FoodChainColorizer extends DefaultColorizer {
    // The colors are the chains' own, each printed on its sign.
    override supportsColorblindPalette(): boolean {
        return false
    }

    override getUiColor(color?: Color): string {
        return (color && FoodChainSeatPalette[color]?.fill) ?? super.getUiColor(color)
    }

    override getBgColor(color?: Color): string {
        return (color && BG_CLASSES[color]) ?? super.getBgColor(color)
    }

    override getBorderColor(color?: Color): string {
        return (color && BORDER_CLASSES[color]) ?? super.getBorderColor(color)
    }

    override getTextColor(color?: Color, asPlayerColor: boolean = false): string {
        const classes = asPlayerColor ? TEXT_CLASSES : INK_CLASSES
        return (color && classes[color]) ?? super.getTextColor(color, asPlayerColor)
    }
}
