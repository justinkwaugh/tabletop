import { Color } from '@tabletop/common'
import { DefaultColorizer } from '@tabletop/frontend-components/definition/gameColorizer'
import { BridgesPalette } from './palette.js'

export class BridgesColorizer extends DefaultColorizer {
    override getUiColor(color?: Color): string {
        return (color && BridgesPalette[color]?.fill) ?? super.getUiColor(color)
    }

    override getBgColor(color?: Color): string {
        switch (color) {
            case Color.Red:
                return 'bg-[#e62f3d]'
            case Color.Blue:
                return 'bg-[#26a5e6]'
            case Color.Black:
                return 'bg-[#3d3a3b]'
            case Color.White:
                return 'bg-[#fbf9f5]'
            case Color.Yellow:
                return 'bg-[#f5cf3a]'
            case Color.Purple:
                return 'bg-[#8a4bc4]'
            default:
                return super.getBgColor(color)
        }
    }

    override getTextColor(color?: Color, asPlayerColor: boolean = false): string {
        if (asPlayerColor || !color) {
            return super.getTextColor(color, asPlayerColor)
        }
        return hasDarkText(color) ? 'text-black' : 'text-white'
    }

    override getBorderContrastColor(color?: Color): string {
        return color && hasDarkText(color) ? 'border-black' : 'border-white'
    }
}

function hasDarkText(color: Color): boolean {
    return color === Color.White || color === Color.Yellow || color === Color.Blue
}
