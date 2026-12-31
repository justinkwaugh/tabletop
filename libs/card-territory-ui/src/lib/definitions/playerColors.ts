import type { PlayerColorPalette } from '@tabletop/frontend-components/definition/gameUiDefinition'
import { Color } from '@tabletop/common'
import { DefaultColorizer } from '@tabletop/frontend-components'

// The pyramids' plastic, a shade deeper so names in white read on it.
export const pyramidPlayerColorPalette: PlayerColorPalette = {
    [Color.White]: { fill: '#ece9e2', text: '#1b1c1f', contrast: '#1b1c1f' },
    [Color.Black]: { fill: '#2b2a31', text: '#f2efe8', contrast: '#f2efe8' },
    [Color.Red]: { fill: '#cf3326', text: '#ffffff', contrast: '#ffffff' },
    [Color.Orange]: { fill: '#f97316', text: '#ffffff', contrast: '#ffffff' },
    [Color.Yellow]: { fill: '#f0c22a', text: '#1b1b1b', contrast: '#1b1b1b' },
    [Color.Green]: { fill: '#26a352', text: '#ffffff', contrast: '#ffffff' },
    [Color.Blue]: { fill: '#3b46d0', text: '#ffffff', contrast: '#ffffff' },
    [Color.Purple]: { fill: '#8f35c4', text: '#ffffff', contrast: '#ffffff' },
    [Color.Pink]: { fill: '#e2589f', text: '#ffffff', contrast: '#ffffff' },
    [Color.Brown]: { fill: '#9a5a2e', text: '#ffffff', contrast: '#ffffff' },
    [Color.Gray]: { fill: '#9aa3a6', text: '#111111', contrast: '#111111' }
}

// A colour is the colour of a seat's pyramids on the board, so a preferred colour would set a
// name badge apart from its pieces.
export class PyramidColorizer extends DefaultColorizer {
    override allowPreferredPlayerColors(): boolean {
        return false
    }
}
