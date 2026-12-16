import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import {
    CampaignKind,
    Good,
    Side,
    TILE_SIZE,
    type Board,
    type CampaignTile
} from '@tabletop/food-chain-magnate'

// The map is drawn in units of its own: a square is 40 across.
export const SQUARE = 40
export const MARGIN = 40
export const TILE = SQUARE * TILE_SIZE

export function boardSize(board: Board): RectangleDimensions {
    return {
        width: board.width * SQUARE + MARGIN * 2,
        height: board.height * SQUARE + MARGIN * 2
    }
}

export function corner(cell: Point): Point {
    return { x: cell.x * SQUARE, y: cell.y * SQUARE }
}

export function center(cell: Point): Point {
    return { x: (cell.x + 0.5) * SQUARE, y: (cell.y + 0.5) * SQUARE }
}

export function between(a: Point, b: Point): Point {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

export function boxOf(cells: readonly Point[]): BoundingBox {
    const xs = cells.map((cell) => cell.x)
    const ys = cells.map((cell) => cell.y)
    const x = Math.min(...xs)
    const y = Math.min(...ys)
    return {
        x: x * SQUARE,
        y: y * SQUARE,
        width: (Math.max(...xs) - x + 1) * SQUARE,
        height: (Math.max(...ys) - y + 1) * SQUARE
    }
}

export const GOOD_COLORS: Record<Good, string> = {
    [Good.Burger]: '#a6772d',
    [Good.Pizza]: '#ee7d00',
    [Good.Soda]: '#b0121e',
    [Good.Lemonade]: '#f4c300',
    [Good.Beer]: '#0d5b39'
}

// The shift that centers a line of Barlow Condensed on its alphabetic baseline, as a part of
// its size.
export const CAPS_SHIFT = 0.35

export function sideIsUpright(side: Side): boolean {
    return side === Side.East || side === Side.West
}

// As large as a house allows: a house holds three tokens and its garden makes room for two more.
export const DEMAND_RADIUS = 19.5

export function demandSpots(house: BoundingBox, garden?: BoundingBox): Point[] {
    const half = SQUARE / 2
    const spots = [
        { x: house.x + half, y: house.y + house.height - half },
        { x: house.x + house.width - half, y: house.y + house.height - half },
        { x: house.x + half, y: house.y + half + 2 }
    ]
    if (!garden) return spots
    const wide = garden.width > garden.height
    return [
        ...spots,
        { x: garden.x + half, y: garden.y + half },
        wide
            ? { x: garden.x + garden.width - half, y: garden.y + half }
            : { x: garden.x + half, y: garden.y + garden.height - half }
    ]
}

// An airplane lies beside the map, so its printed tile is longer than the rows it flies over are
// wide.
export function printedTileSize(tile: CampaignTile): RectangleDimensions {
    if (tile.kind !== CampaignKind.Airplane) return { width: tile.width, height: tile.height }
    return tile.width === 1 ? { width: 2, height: 1 } : { width: tile.width, height: 2 }
}

// docs/phone-rendering.md: browsers disagree on preserveAspectRatio="slice", so art that covers
// a frame is sized here, from the frame's top and centered across it, and clipped by its caller.
export function coverFromTop(frame: RectangleDimensions, art: RectangleDimensions): BoundingBox {
    const scale = Math.max(frame.width / art.width, frame.height / art.height)
    const width = art.width * scale
    return { x: (frame.width - width) / 2, y: 0, width, height: art.height * scale }
}
