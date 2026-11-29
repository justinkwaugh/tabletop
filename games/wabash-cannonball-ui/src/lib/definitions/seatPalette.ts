import { Color } from '@tabletop/common'
import type { PlayerColorPalette } from '@tabletop/frontend-components/definition/gameUiDefinition'

const DarkInk = '#1f2a36'

// The title's six seat colours, each kept apart from the railroads, the development cube, gold
// and the tan markers. The purple seat is drawn lilac so it is never the development cube's
// purple; the white seat is always drawn with a dark outline.
export const WabashSeatPalette: PlayerColorPalette = {
    [Color.Orange]: { fill: '#e8742a', text: DarkInk, contrast: DarkInk },
    [Color.Pink]: { fill: '#d63384', text: '#ffffff', contrast: '#ffffff' },
    [Color.Brown]: { fill: '#8a5a2b', text: '#ffffff', contrast: '#ffffff' },
    [Color.Gray]: { fill: '#7a838c', text: '#ffffff', contrast: '#ffffff' },
    [Color.White]: { fill: '#ffffff', text: DarkInk, contrast: DarkInk },
    [Color.Purple]: { fill: '#b98ae0', text: DarkInk, contrast: DarkInk }
}
