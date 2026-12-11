import { Color } from '@tabletop/common'
import { DefaultColorizer } from '@tabletop/frontend-components'
import { UrSeatPalette } from './seatPalette.js'

// Every marker card is pale, so dark ink reads on all of them.

// Written out whole so Tailwind finds them; each matches its seat palette fill.
const BG_CLASSES: Partial<Record<Color, string>> = {
    [Color.Yellow]: 'bg-[#d9a647]',
    [Color.Pink]: 'bg-[#f1c3d6]',
    [Color.Blue]: 'bg-[#b8dbe6]',
    [Color.Gray]: 'bg-[#b3ad74]',
    [Color.White]: 'bg-[#efdcb8]',
    [Color.Green]: 'bg-[#c9de62]'
}

const BORDER_CLASSES: Partial<Record<Color, string>> = {
    [Color.Yellow]: 'border-[#d9a647]',
    [Color.Pink]: 'border-[#f1c3d6]',
    [Color.Blue]: 'border-[#b8dbe6]',
    [Color.Gray]: 'border-[#b3ad74]',
    [Color.White]: 'border-[#efdcb8]',
    [Color.Green]: 'border-[#c9de62]'
}

const TEXT_CLASSES: Partial<Record<Color, string>> = {
    [Color.Yellow]: 'text-[#9c7224]',
    [Color.Pink]: 'text-[#b57f97]',
    [Color.Blue]: 'text-[#6f9fb0]',
    [Color.Gray]: 'text-[#7a7444]',
    [Color.White]: 'text-[#ad9568]',
    [Color.Green]: 'text-[#879c2c]'
}

export class UrColorizer extends DefaultColorizer {
    // The seals are chosen to stay apart from the states' colours on the board.
    override supportsColorblindPalette(): boolean {
        return false
    }

    override getUiColor(color?: Color): string {
        return (color && UrSeatPalette[color]?.fill) ?? super.getUiColor(color)
    }

    override getBgColor(color?: Color): string {
        return (color && BG_CLASSES[color]) ?? super.getBgColor(color)
    }

    override getBorderColor(color?: Color): string {
        return (color && BORDER_CLASSES[color]) ?? super.getBorderColor(color)
    }

    override getTextColor(color?: Color, asPlayerColor: boolean = false): string {
        if (asPlayerColor) {
            return (color && TEXT_CLASSES[color]) ?? super.getTextColor(color, asPlayerColor)
        }
        return 'text-[#2b2420]'
    }

    override getBorderContrastColor(_color?: Color): string {
        return 'border-[#2b2420]'
    }
}
