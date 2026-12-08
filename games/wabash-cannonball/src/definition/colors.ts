import { Color } from '@tabletop/common'

export const SEAT_COLORS_UP_TO_FIVE: readonly Color[] = [
    Color.Orange,
    Color.Pink,
    Color.Brown,
    Color.Gray,
    Color.White
]

// No sixth colour is free of the five railroads' colours, so only a sixth seat gets purple,
// which the development cubes would otherwise show.
export const SIXTH_SEAT_COLOR = Color.Purple

export const WabashColors: Color[] = [...SEAT_COLORS_UP_TO_FIVE, SIXTH_SEAT_COLOR]
