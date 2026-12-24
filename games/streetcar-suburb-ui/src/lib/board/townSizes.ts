// The town's pictures are drawn to these sizes, in space widths, and the board's animation builds
// a block and spreads a garden to them.

// Half a street's width: a lot's lawn reaches 0.5 - STREET_HALF from its middle to its flats.
export const STREET_HALF = 0.06
// The radius of a lot's rounded corners.
export const LOT_CORNER = 0.07

// Every piece is modelled for a lot reaching 0.415 from its middle, and drawn TOWN_SCALE times
// that, so it fills the lot the streets leave.
export const TOWN_SCALE = (0.5 - STREET_HALF) / 0.415

// As modelled: a block of flats' half width and half depth, and each storey's height.
export const BLOCK = { halfWidth: 0.22, halfDepth: 0.17, storey: 0.29 }

// As modelled: a settled house's hedge, from the middle of the lot to the hedge's flats, and its
// height.
export const HEDGE_AT = 0.36
export const HEDGE_HEIGHT = 0.045

// As drawn on the board.
export const DRAWN = {
    block: {
        halfWidth: BLOCK.halfWidth * TOWN_SCALE,
        halfDepth: BLOCK.halfDepth * TOWN_SCALE,
        storey: BLOCK.storey * TOWN_SCALE
    },
    hedgeHeight: HEDGE_HEIGHT * TOWN_SCALE
}
