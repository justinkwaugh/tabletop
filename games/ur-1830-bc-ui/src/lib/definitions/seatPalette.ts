import { Color } from '@tabletop/common'
import type { PlayerColorPalette } from '@tabletop/frontend-components/definition/gameUiDefinition'

const Bitumen = '#2b2420'

// The players' ownership markers as printed: pale card squares, all read in dark ink.
export const UrSeatPalette: PlayerColorPalette = {
    [Color.Yellow]: { fill: '#d9a647', text: Bitumen, contrast: Bitumen },
    [Color.Pink]: { fill: '#f1c3d6', text: Bitumen, contrast: Bitumen },
    [Color.Blue]: { fill: '#b8dbe6', text: Bitumen, contrast: Bitumen },
    [Color.Gray]: { fill: '#b3ad74', text: Bitumen, contrast: Bitumen },
    [Color.White]: { fill: '#efdcb8', text: Bitumen, contrast: Bitumen },
    [Color.Green]: { fill: '#c9de62', text: Bitumen, contrast: Bitumen }
}
