import { Color } from '@tabletop/common'
import { DefaultColorizer } from '@tabletop/frontend-components'
import { PrairieSeatPalette } from './seatPalette.js'

// The seats whose colour takes dark ink; the others take cream.
const DARK_INK_COLORS = new Set([Color.White, Color.Blue])

// Written out whole so Tailwind finds them; each matches its seat palette fill.
const BG_CLASSES: Partial<Record<Color, string>> = {
    [Color.Pink]: 'bg-[#d9609c]',
    [Color.Gray]: 'bg-[#6c7884]',
    [Color.White]: 'bg-[#ffffff]',
    [Color.Green]: 'bg-[#1f9e94]',
    [Color.Blue]: 'bg-[#8cc8ef]'
}

const BORDER_CLASSES: Partial<Record<Color, string>> = {
    [Color.Pink]: 'border-[#d9609c]',
    [Color.Gray]: 'border-[#6c7884]',
    [Color.White]: 'border-[#ffffff]',
    [Color.Green]: 'border-[#1f9e94]',
    [Color.Blue]: 'border-[#8cc8ef]'
}

const TEXT_CLASSES: Partial<Record<Color, string>> = {
    [Color.Pink]: 'text-[#d9609c]',
    [Color.Gray]: 'text-[#6c7884]',
    [Color.White]: 'text-[#ffffff]',
    [Color.Green]: 'text-[#1f9e94]',
    [Color.Blue]: 'text-[#8cc8ef]'
}

export class PrairieGameColorizer extends DefaultColorizer {
    // The seat palette is chosen to stay apart from the railroads and the map's own colours; the
    // site's colour-blind palette has a brown and a dark grey that would not.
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
        return color && DARK_INK_COLORS.has(color) ? 'text-[#2b2418]' : 'text-[#f4efe0]'
    }
}
