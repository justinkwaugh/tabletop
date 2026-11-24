import { Color } from '@tabletop/common'
import type { PlayerColorPalette } from '@tabletop/frontend-components/definition/gameUiDefinition'

const DarkInk = '#1f2a36'

// The seat colours, drawn apart from every railroad, from gold (which marks selectable things)
// and from the table's greys, so no seat reads as a railroad or as nobody's. The railroads keep
// the platform's purple and brown, so its Purple seat is drawn lilac and its Brown seat orange;
// its Gray seat is drawn teal and its White seat lime, which read on the white tickets where
// grey and white would not.
export const PrairieSeatPalette: PlayerColorPalette = {
    [Color.Pink]: { fill: '#d1457f', text: '#ffffff', contrast: '#ffffff' },
    [Color.Purple]: { fill: '#e1a3f0', text: DarkInk, contrast: DarkInk },
    [Color.Brown]: { fill: '#ec7a2c', text: DarkInk, contrast: DarkInk },
    [Color.Gray]: { fill: '#00a6b8', text: DarkInk, contrast: DarkInk },
    [Color.White]: { fill: '#94b83a', text: DarkInk, contrast: DarkInk }
}
