import { Color } from '@tabletop/common'
import type { PlayerColorPalette } from '@tabletop/frontend-components/definition/gameUiDefinition'

// Yellow and purple are only in games begun with the first edition's pieces.
export const BridgesPalette: PlayerColorPalette = {
    [Color.Red]: { fill: '#e62f3d', text: '#ffffff', contrast: '#ffffff' },
    [Color.Blue]: { fill: '#26a5e6', text: '#0d1a2b', contrast: '#0d1a2b' },
    [Color.Black]: { fill: '#3d3a3b', text: '#f4eee4', contrast: '#f4eee4' },
    [Color.White]: { fill: '#fbf9f5', text: '#1b1712', contrast: '#1b1712' },
    [Color.Yellow]: { fill: '#f5cf3a', text: '#1b1712', contrast: '#1b1712' },
    [Color.Purple]: { fill: '#8a4bc4', text: '#ffffff', contrast: '#ffffff' }
}
