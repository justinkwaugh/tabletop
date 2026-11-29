import { Color } from '@tabletop/common'
import type { PlayerColorPalette } from '@tabletop/frontend-components/definition/gameUiDefinition'

const DarkInk = '#1f2a36'

// The title's six seat colours, each kept apart from every colour the table draws for no
// player: the railroads, the development cube, gold, the tan markers, the board's fills and
// figures, and the panels and greys. The purple seat is drawn lilac so it is never the
// development cube's purple; the grey seat is drawn teal and the white seat lime, which read on
// the white panels and against the board's greys where grey and white would not.
export const WabashSeatPalette: PlayerColorPalette = {
    [Color.Orange]: { fill: '#e8742a', text: DarkInk, contrast: DarkInk },
    [Color.Pink]: { fill: '#d63384', text: '#ffffff', contrast: '#ffffff' },
    [Color.Brown]: { fill: '#8a5a2b', text: '#ffffff', contrast: '#ffffff' },
    [Color.Gray]: { fill: '#00a6b8', text: DarkInk, contrast: DarkInk },
    [Color.White]: { fill: '#94b83a', text: DarkInk, contrast: DarkInk },
    [Color.Purple]: { fill: '#b98ae0', text: DarkInk, contrast: DarkInk }
}
