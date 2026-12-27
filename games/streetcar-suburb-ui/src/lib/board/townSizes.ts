// The town's pictures are drawn to these sizes, in space widths, and the board's animation builds
// a block and spreads a garden to them.

// Half a street's width: a lot's lawn reaches 0.5 - STREET_HALF from its middle to its flats.
export const STREET_HALF = 0.06
// The radius of a lot's rounded corners.
export const LOT_CORNER = 0.07

// Every piece is modelled for a lot reaching 0.415 from its middle, and drawn TOWN_SCALE times
// that, so it fills the lot the streets leave.
export const TOWN_SCALE = (0.5 - STREET_HALF) / 0.415

// As modelled: a block of flats' half width and half depth, how far in front of its lot's middle
// it stands, and the heights of its ground floor and of each storey over it. It is as low as still
// tells it from a house, so the street behind a tall one shows over its roof.
export const BLOCK = {
    halfWidth: 0.21,
    halfDepth: 0.168,
    forward: 0.045,
    ground: 0.285,
    storey: 0.24,
    // Seen straight down, how far behind the block's middle lies the middle of the roof that shows
    // past the false front.
    roofMiddle: 0.02
}

// How high a block's walls stand with that many storeys up, the last perhaps part way.
export function wallsAt(storeys: number): number {
    return BLOCK.ground * Math.min(storeys, 1) + BLOCK.storey * Math.max(storeys - 1, 0)
}

// As modelled: a settled house's hedge, from the middle of the lot to the hedge's flats, and its
// height.
export const HEDGE_AT = 0.36
export const HEDGE_HEIGHT = 0.045

// As drawn on the board.
export const DRAWN = {
    block: {
        halfWidth: BLOCK.halfWidth * TOWN_SCALE,
        halfDepth: BLOCK.halfDepth * TOWN_SCALE,
        forward: BLOCK.forward * TOWN_SCALE,
        roofMiddle: BLOCK.roofMiddle * TOWN_SCALE,
        wallsAt: (storeys: number) => wallsAt(storeys) * TOWN_SCALE
    },
    hedgeHeight: HEDGE_HEIGHT * TOWN_SCALE
}
