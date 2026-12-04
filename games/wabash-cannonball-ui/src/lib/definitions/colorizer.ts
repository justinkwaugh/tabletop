import { Color } from '@tabletop/common'
import { DefaultColorizer } from '@tabletop/frontend-components'
import { WabashSeatPalette } from './seatPalette.js'

const DARK_INK_COLORS = new Set([Color.Orange, Color.Gray, Color.White, Color.Purple])

// Written out whole so Tailwind finds them; each matches its seat palette fill.
const BG_CLASSES: Partial<Record<Color, string>> = {
    [Color.Orange]: 'bg-[#e8742a]',
    [Color.Pink]: 'bg-[#d63384]',
    [Color.Brown]: 'bg-[#8a5a2b]',
    [Color.Gray]: 'bg-[#00a6b8]',
    [Color.White]: 'bg-[#94b83a]',
    [Color.Purple]: 'bg-[#b98ae0]'
}

const BORDER_CLASSES: Partial<Record<Color, string>> = {
    [Color.Orange]: 'border-[#e8742a]',
    [Color.Pink]: 'border-[#d63384]',
    [Color.Brown]: 'border-[#8a5a2b]',
    [Color.Gray]: 'border-[#00a6b8]',
    [Color.White]: 'border-[#94b83a]',
    [Color.Purple]: 'border-[#b98ae0]'
}

const TEXT_CLASSES: Partial<Record<Color, string>> = {
    [Color.Orange]: 'text-[#e8742a]',
    [Color.Pink]: 'text-[#d63384]',
    [Color.Brown]: 'text-[#8a5a2b]',
    [Color.Gray]: 'text-[#00a6b8]',
    [Color.White]: 'text-[#94b83a]',
    [Color.Purple]: 'text-[#b98ae0]'
}

export class WabashColorizer extends DefaultColorizer {
    // The seat palette is chosen to stay apart from the railroads and the development cube; the
    // site's colour-blind palette has colours that would fall on them.
    override supportsColorblindPalette(): boolean {
        return false
    }

    override getUiColor(color?: Color): string {
        return (color && WabashSeatPalette[color]?.fill) ?? super.getUiColor(color)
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

    override getBorderContrastColor(color?: Color): string {
        return color && DARK_INK_COLORS.has(color) ? 'border-[#1f2a36]' : 'border-white'
    }
}
