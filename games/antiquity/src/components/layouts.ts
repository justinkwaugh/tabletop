import { assertExists, type AxialCoordinates } from '@tabletop/common'

export type MapSlot = { center: AxialCoordinates; start: boolean }

const slot = (q: number, r: number, start = false): MapSlot => ({ center: { q, r }, start })

// Rulebook figure 9: two tiles for each player, the lettered corner tiles to start on.
const LAYOUTS: Record<number, readonly MapSlot[]> = {
    2: [slot(0, 0, true), slot(4, 5), slot(-5, 9), slot(-1, 14, true)],
    3: [
        slot(0, 0, true),
        slot(4, 5),
        slot(-5, 9),
        slot(-10, 18, true),
        slot(-1, 14),
        slot(8, 10, true)
    ],
    4: [
        slot(-9, 4, true),
        slot(0, 0),
        slot(9, -4, true),
        slot(4, 5),
        slot(-5, 9),
        slot(-10, 18, true),
        slot(-1, 14),
        slot(8, 10, true)
    ]
}

export function mapSlots(playerCount: number): readonly MapSlot[] {
    const layout = LAYOUTS[playerCount]
    assertExists(layout, `Antiquity has no map for ${playerCount} players`)
    return layout
}
