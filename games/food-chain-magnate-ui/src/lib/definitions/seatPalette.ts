import { Color } from '@tabletop/common'
import type { PlayerColorPalette } from '@tabletop/frontend-components/definition/gameUiDefinition'

const Ink = '#1d1a1b'
const Paper = '#f7edd6'

export const FoodChainSeatPalette: PlayerColorPalette = {
    [Color.Green]: { fill: '#86bf4b', text: Ink, contrast: Ink },
    [Color.Red]: { fill: '#c8372d', text: Paper, contrast: Paper },
    [Color.Purple]: { fill: '#d39ad0', text: Ink, contrast: Ink },
    [Color.Blue]: { fill: '#6fc3cf', text: Ink, contrast: Ink },
    [Color.Orange]: { fill: '#ef8f7c', text: Ink, contrast: Ink },
    [Color.Black]: { fill: '#1d1a1b', text: Paper, contrast: Paper }
}
