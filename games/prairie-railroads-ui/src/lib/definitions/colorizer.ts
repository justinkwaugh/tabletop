import { Color } from '@tabletop/common'
import { DefaultColorizer } from '@tabletop/frontend-components'
import { PrairieSeatPalette } from './seatPalette.js'

const DARK_INK_COLORS = new Set([Color.Purple, Color.Brown, Color.Gray, Color.White])

// Written out whole so Tailwind finds them; each matches its seat palette fill.
const BG_CLASSES: Partial<Record<Color, string>> = {
    [Color.Pink]: 'bg-[#d1457f]',
    [Color.Purple]: 'bg-[#e1a3f0]',
    [Color.Brown]: 'bg-[#ec7a2c]',
    [Color.Gray]: 'bg-[#00a6b8]',
    [Color.White]: 'bg-[#94b83a]'
}

const BORDER_CLASSES: Partial<Record<Color, string>> = {
    [Color.Pink]: 'border-[#d1457f]',
    [Color.Purple]: 'border-[#e1a3f0]',
    [Color.Brown]: 'border-[#ec7a2c]',
    [Color.Gray]: 'border-[#00a6b8]',
    [Color.White]: 'border-[#94b83a]'
}

const TEXT_CLASSES: Partial<Record<Color, string>> = {
    [Color.Pink]: 'text-[#d1457f]',
    [Color.Purple]: 'text-[#e1a3f0]',
    [Color.Brown]: 'text-[#ec7a2c]',
    [Color.Gray]: 'text-[#00a6b8]',
    [Color.White]: 'text-[#94b83a]'
}

export class PrairieGameColorizer extends DefaultColorizer {
    // The seat palette is chosen to stay apart from the railroads and the board's greys; the
    // site's colour-blind palette has a white, a grey and a dark brown that would not.
    override supportsColorblindPalette(): boolean {
        return false
    }

    override getUiColor(color?: Color): string {
        return (color && PrairieSeatPalette[color]?.fill) ?? super.getUiColor(color)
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
        return color && DARK_INK_COLORS.has(color) ? 'text-[#1f2a36]' : 'text-white'
    }
}
