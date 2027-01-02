import { assertExists } from '@tabletop/common'

// Where another player's seat stands: across the table, a share of its width along; or on a side,
// from its upper place (0) to its lower one (1).
export type SeatSpot = {
    readonly side: 'left' | 'top' | 'right'
    readonly along: number
}

// Where a seat's card lies in the trick: its centre from the trick's, in card widths and heights,
// and its lean in degrees.
export type TrickPlace = { readonly x: number; readonly y: number; readonly tilt: number }

// For the seats clockwise from the viewer, the next in turn on the viewer's left. The viewer sits at
// the foot, so `others` starts with the second seat and `trick` with the viewer's.
export type TableLayout = {
    readonly others: readonly SeatSpot[]
    readonly trick: readonly TrickPlace[]
}

const left = (along = 0): SeatSpot => ({ side: 'left', along })
const top = (along = 0.5): SeatSpot => ({ side: 'top', along })
const right = (along = 0): SeatSpot => ({ side: 'right', along })
const place = (x: number, y: number, tilt = 0): TrickPlace => ({ x, y, tilt })

// Every card's index stays in view, whichever card was played first.
const Layouts: Readonly<Record<number, TableLayout>> = {
    2: { others: [top()], trick: [place(0, 0.28), place(0, -0.28)] },
    3: {
        others: [left(), right()],
        trick: [place(0, 0.3), place(-0.68, -0.24, -8), place(0.68, -0.24, 8)]
    },
    4: {
        others: [left(), top(), right()],
        trick: [place(0, 0.28), place(-0.62, 0, -8), place(0, -0.28), place(0.62, 0, 8)]
    },
    5: {
        others: [left(), top(0.3), top(0.7), right()],
        trick: [
            place(0, 0.5),
            place(-1.1, 0.2, -8),
            place(-0.56, -0.5, -4),
            place(0.56, -0.5, 4),
            place(1.1, 0.2, 8)
        ]
    },
    6: {
        others: [left(), top(0.22), top(), top(0.78), right()],
        trick: [
            place(0, 0.5),
            place(-1.1, 0.35, -8),
            place(-1.1, -0.5, -4),
            place(0, -0.56),
            place(1.1, -0.5, 4),
            place(1.1, 0.35, 8)
        ]
    },
    7: {
        others: [left(1), left(0), top(0.3), top(0.7), right(0), right(1)],
        trick: [
            place(0, 0.56),
            place(-1.1, 0.5, -8),
            place(-1.66, -0.3, -8),
            place(-0.56, -0.56, -4),
            place(0.56, -0.56, 4),
            place(1.66, -0.3, 8),
            place(1.1, 0.5, 8)
        ]
    }
}

// On a narrow table the seats across the top reach almost to the sides, so the viewer's neighbours
// move down to where seven players have theirs, clear of them.
const NarrowOthers: Readonly<Record<number, readonly SeatSpot[]>> = {
    5: [left(1), top(0.3), top(0.7), right(1)],
    6: [left(1), top(0.22), top(), top(0.78), right(1)]
}

export function tableLayout(seats: number, narrow = false): TableLayout {
    const layout = Layouts[seats]
    assertExists(layout, `No table is laid out for ${seats} seats`)
    const others = narrow ? NarrowOthers[seats] : undefined
    return others ? { ...layout, others } : layout
}
