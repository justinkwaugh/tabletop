import { Color } from '@tabletop/common'

// The players' ownership markers in the printed game: pale card squares in ochre, pink, pale blue,
// olive, sand and lime. The site's colours name them: yellow is the ochre, gray the olive, white
// the sand and green the lime. Lime is the sixth seat's.
export const SEAT_COLORS_UP_TO_FIVE: readonly Color[] = [
    Color.Yellow,
    Color.Pink,
    Color.Blue,
    Color.Gray,
    Color.White
]

export const SIXTH_SEAT_COLOR = Color.Green

export const UrColors: Color[] = [...SEAT_COLORS_UP_TO_FIVE, SIXTH_SEAT_COLOR]
