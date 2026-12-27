import { Color } from '@tabletop/common'
import { DefaultColorizer } from '@tabletop/frontend-components'
import { PaxSeatPalette } from './seatPalette.js'

// Written out whole so Tailwind finds them; each matches its seat palette fill.
const BG_CLASSES: Partial<Record<Color, string>> = {
    [Color.White]: 'bg-[#ebe4d6]',
    [Color.Black]: 'bg-[#2b2629]',
    [Color.Orange]: 'bg-[#d9742a]',
    [Color.Yellow]: 'bg-[#e3be3a]',
    [Color.Purple]: 'bg-[#7a4d9e]'
}

const BORDER_CLASSES: Partial<Record<Color, string>> = {
    [Color.White]: 'border-[#ebe4d6]',
    [Color.Black]: 'border-[#8b7b7f]',
    [Color.Orange]: 'border-[#d9742a]',
    [Color.Yellow]: 'border-[#e3be3a]',
    [Color.Purple]: 'border-[#7a4d9e]'
}

// Names in a player's color are read on the dark table, so black and purple are lifted.
const TEXT_CLASSES: Partial<Record<Color, string>> = {
    [Color.White]: 'text-[#ebe4d6]',
    [Color.Black]: 'text-[#a99a9d]',
    [Color.Orange]: 'text-[#e88b45]',
    [Color.Yellow]: 'text-[#e3be3a]',
    [Color.Purple]: 'text-[#b48ad3]'
}

const INK_CLASSES: Partial<Record<Color, string>> = {
    [Color.White]: 'text-[#1f171a]',
    [Color.Black]: 'text-[#f1e6d3]',
    [Color.Orange]: 'text-[#1f171a]',
    [Color.Yellow]: 'text-[#1f171a]',
    [Color.Purple]: 'text-[#f1e6d3]'
}

export class PaxColorizer extends DefaultColorizer {
    // The colors are those of the wooden cubes, told apart on the table by name as well.
    override supportsColorblindPalette(): boolean {
        return false
    }

    override getUiColor(color?: Color): string {
        return (color && PaxSeatPalette[color]?.fill) ?? super.getUiColor(color)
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
