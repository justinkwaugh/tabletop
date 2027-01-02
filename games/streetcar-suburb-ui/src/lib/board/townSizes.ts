// The town's pictures are drawn to these sizes, in space widths, and the board's animation builds a
// tower to them.

// Where the sun stands over the town.
export const SUN = { x: -0.6, y: -0.36, z: 0.95 }
// And the light that casts its shadows on the ground, higher, so that they stay short.
export const CASTER = { ...SUN, z: 2 }

// Half a street's width: a lot's lawn reaches 0.5 - STREET_HALF from its middle to its flats.
export const STREET_HALF = 0.06
// The radius of a lot's rounded corners.
export const LOT_CORNER = 0.07
// Half a line of the printed board's grid.
export const GRID_HALF = 0.022

// Every piece is modelled for a lot reaching 0.415 from its middle, and drawn TOWN_SCALE times
// that, so it fills the lot the streets leave.
export const TOWN_SCALE = (0.5 - STREET_HALF) / 0.415

// As modelled: a building stands square to the street, its ground floor taller than the storeys over
// it, so that even one of a single storey stands over a house.
export const TOWER = {
    ground: 0.35,
    storey: 0.25,
    halfWidth: 0.24,
    halfDepth: 0.18,
    corner: 0.02
}

// How high a building's walls stand with that many storeys up, the last perhaps part way.
export function wallsAt(storeys: number): number {
    return TOWER.ground * Math.min(storeys, 1) + TOWER.storey * Math.max(storeys - 1, 0)
}

// The low crown on its roof, a step in from its walls, round the beds of the roof garden.
export const CROWN = { in: 0.02, rise: 0.05 }

// The beds lie side by side, filling the roof from the left.
export const BED = { pitch: 0.128, halfWidth: 0.059, halfDepth: 0.122 }

// A house, as modelled: its walls stand to the eaves.
export const HOUSE = { halfWidth: 0.182, halfDepth: 0.145, eaves: 0.15, ridge: 0.31 }

// As drawn on the board.
export const DRAWN_TOWER = {
    wallsAt: (storeys: number) => wallsAt(storeys) * TOWN_SCALE,
    halfWidth: TOWER.halfWidth * TOWN_SCALE,
    halfDepth: TOWER.halfDepth * TOWN_SCALE
}

// The streetcar that rides a new stretch of line.
export const STREETCAR = { halfLength: 0.19, halfWidth: 0.074 }
