import { Color } from '@tabletop/common'
import type { PlayerColorPalette } from '@tabletop/frontend-components/definition/gameUiDefinition'

const Ink = '#1f171a'
const Ivory = '#f1e6d3'

// The five colors of cubes in the box.
export const PaxSeatPalette: PlayerColorPalette = {
    [Color.White]: { fill: '#ebe4d6', text: Ink, contrast: Ink },
    [Color.Black]: { fill: '#2b2629', text: Ivory, contrast: Ivory },
    [Color.Orange]: { fill: '#d9742a', text: Ink, contrast: Ink },
    [Color.Yellow]: { fill: '#e3be3a', text: Ink, contrast: Ink },
    [Color.Purple]: { fill: '#7a4d9e', text: Ivory, contrast: Ivory }
}
