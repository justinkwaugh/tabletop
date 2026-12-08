import { Color } from '@tabletop/common'
import { ColorblindColor } from '@tabletop/frontend-components'
import type { PlayerColorPalette } from '@tabletop/frontend-components/definition/gameUiDefinition'

// Seats avoid the green, red, yellow and blue of the locomotive kinds.
export const LwPalette: PlayerColorPalette = {
    [Color.Purple]: { fill: '#6d4f9c', text: '#ffffff', contrast: '#ffffff' },
    [Color.Orange]: { fill: '#e38b2c', text: '#2a1608', contrast: '#2a1608' },
    [Color.Pink]: { fill: '#d7709f', text: '#2a1020', contrast: '#2a1020' },
    [Color.Brown]: { fill: '#7b5534', text: '#ffffff', contrast: '#ffffff' },
    [Color.Black]: { fill: '#2f2c28', text: '#e9eef2', contrast: '#e9eef2' }
}

// A seat as the game draws it: its fill, the ink on that fill, and an edge round the fill when
// the fill alone would fade into the paper.
export type SeatPaint = { fill: string; ink: string; edge?: string }

// The site's colour-blind palette paints the Pink seat Okabe–Ito sky blue, the very colour of the
// colour-blind Special kind. The game draws that seat white instead, edged in dark ink because
// white sits close to the board's paper and the cards' banknote ground.
export const ColorBlindPinkSeat: SeatPaint = { fill: '#ffffff', ink: '#232d36', edge: '#232d36' }

// The seat's paint from the colours the site gives it.
export function seatPaint(fill: string, ink: string): SeatPaint {
    return fill === ColorblindColor.SkyBlue ? ColorBlindPinkSeat : { fill, ink }
}
