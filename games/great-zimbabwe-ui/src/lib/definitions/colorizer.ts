import { Color } from '@tabletop/common'
import { DefaultColorizer } from '@tabletop/frontend-components'
import { ZimbabweSeatPalette } from './seatPalette.js'

// Written out whole so Tailwind finds them; each matches its seat palette fill.
const BG_CLASSES: Partial<Record<Color, string>> = {
    [Color.Red]: 'bg-[#c5392e]',
    [Color.Yellow]: 'bg-[#e4b61f]',
    [Color.Green]: 'bg-[#2f9550]',
    [Color.White]: 'bg-[#ede5d3]',
    [Color.Black]: 'bg-[#241e1b]'
}

const BORDER_CLASSES: Partial<Record<Color, string>> = {
    [Color.Red]: 'border-[#c5392e]',
    [Color.Yellow]: 'border-[#e4b61f]',
    [Color.Green]: 'border-[#2f9550]',
    [Color.White]: 'border-[#ede5d3]',
    [Color.Black]: 'border-[#8a7a6a]'
}

// Names in a player's colour are read on the dark page, so the black empire's is lifted.
const TEXT_CLASSES: Partial<Record<Color, string>> = {
    [Color.Red]: 'text-[#e8685c]',
    [Color.Yellow]: 'text-[#e4b61f]',
    [Color.Green]: 'text-[#58bd77]',
    [Color.White]: 'text-[#ede5d3]',
    [Color.Black]: 'text-[#a89a8b]'
}

const INK_CLASSES: Partial<Record<Color, string>> = {
    [Color.Red]: 'text-[#f0e4cd]',
    [Color.Yellow]: 'text-[#17110e]',
    [Color.Green]: 'text-[#f0e4cd]',
    [Color.White]: 'text-[#17110e]',
    [Color.Black]: 'text-[#f0e4cd]'
}

export class ZimbabweColorizer extends DefaultColorizer {
    // The colours are the empires' own, each printed on its plaque.
    override supportsColorblindPalette(): boolean {
        return false
    }

    override getUiColor(color?: Color): string {
        return (color && ZimbabweSeatPalette[color]?.fill) ?? super.getUiColor(color)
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
