import { Color } from '@tabletop/common'
import type { PlayerColorPalette } from '@tabletop/frontend-components/definition/gameUiDefinition'

const Cream = '#f4efe0'
const Navy = '#1b2b44'
const Ink = '#2b2418'

// Preussische Ostbahn's seat colours: pink, grey, white, teal (Green) and light blue (Blue). Each
// is drawn apart from every railroad, from the lit navy and the grown wheat, and from the other
// seats; the white seat sits on the parchment as it does in Preussische Ostbahn.
export const PrairieSeatPalette: PlayerColorPalette = {
    [Color.Pink]: { fill: '#d9609c', text: Cream, contrast: Cream },
    [Color.Gray]: { fill: '#6c7884', text: Cream, contrast: Cream },
    [Color.White]: { fill: '#ffffff', text: Ink, contrast: Ink },
    [Color.Green]: { fill: '#1f9e94', text: Cream, contrast: Cream },
    [Color.Blue]: { fill: '#8cc8ef', text: Navy, contrast: Navy }
}
