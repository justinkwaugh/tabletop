import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import {
    Axis,
    CampaignKind,
    Good,
    Side,
    TILE_SIZE,
    airplaneBerth,
    type Board,
    type CampaignTile,
    type Flight
} from '@tabletop/food-chain-magnate'

// The map is drawn in units of its own: a square is 40 across.
export const SQUARE = 40
export const MARGIN = 40
export const TILE = SQUARE * TILE_SIZE

// In squares: a giant billboard is a strip four times as long as it is high, made to lie along
// one side of the rural area tile.
export const GIANT_BILLBOARD_SIZE = { width: 4, height: 1 }

// What lies beside the map rather than on it, as pieces on the table.
export type OutOfTown = { rural: boolean; guides: boolean }
export type OutOfTownSide = 'right' | 'below'

const RURAL_TILE = SQUARE * 3
const BILLBOARD_DEPTH = (RURAL_TILE * GIANT_BILLBOARD_SIZE.height) / GIANT_BILLBOARD_SIZE.width
const GUIDE = SQUARE * 1.5
// The rural area keeps room on each side for the giant billboard that lies along it; the
// gourmet guides lie in two rows of two.
export const OUT_OF_TOWN = {
    tile: RURAL_TILE,
    billboard: BILLBOARD_DEPTH,
    guide: GUIDE,
    rural: RURAL_TILE + 2 * BILLBOARD_DEPTH,
    guides: GUIDE * 2,
    between: 24,
    lead: 4,
    pad: 10
}

// Where each group's corner lies, and the drawing grown to hold them.
export type OutOfTownLayout = { table: BoundingBox; rural?: Point; guides?: Point }

type Span = { from: number; to: number }

// How far out the pieces must lie to clear everything taken across the stretch they cover.
function clearOf(taken: readonly BoundingBox[], stretch: Span, right: boolean, nearest: number) {
    let edge = nearest
    for (const box of taken) {
        const [from, size, far] = right
            ? [box.y, box.height, box.x + box.width]
            : [box.x, box.width, box.y + box.height]
        if (from < stretch.to && from + size > stretch.from) edge = Math.max(edge, far)
    }
    return edge
}

// The pieces lie right of the map or below it, as near to it as what is taken lets them: in a
// corner the map leaves open where there is one, and out of the way again once a tile is put
// there. Of the places equally near, the one nearest the middle of the map wins.
export function outOfTownLayout(
    frame: BoundingBox,
    taken: readonly BoundingBox[],
    outOfTown: OutOfTown,
    side: OutOfTownSide
): OutOfTownLayout {
    const groups = [
        ...(outOfTown.rural ? [{ key: 'rural' as const, size: OUT_OF_TOWN.rural }] : []),
        ...(outOfTown.guides ? [{ key: 'guides' as const, size: OUT_OF_TOWN.guides }] : [])
    ]
    if (groups.length === 0) return { table: frame }
    const right = side === 'right'
    const across = Math.max(...groups.map((group) => group.size))
    const along =
        groups.reduce((total, group) => total + group.size, 0) +
        OUT_OF_TOWN.between * (groups.length - 1)
    const [start, length, nearest] = right
        ? [frame.y, frame.height, frame.x]
        : [frame.x, frame.width, frame.y]
    const middle = start + (length - along) / 2
    const runs = [middle]
    for (let run = start; run <= start + length - along; run += SQUARE / 2) runs.push(run)
    let best = { run: middle, edge: Number.POSITIVE_INFINITY }
    for (const run of runs) {
        const edge = clearOf(taken, { from: run, to: run + along }, right, nearest)
        const nearer = Math.abs(run - middle) < Math.abs(best.run - middle)
        if (edge < best.edge || (edge === best.edge && nearer)) best = { run, edge }
    }
    const edge = best.edge + OUT_OF_TOWN.lead
    const reach = edge + across + OUT_OF_TOWN.pad - nearest
    const layout: OutOfTownLayout = {
        table: right
            ? { ...frame, width: Math.max(frame.width, reach) }
            : { ...frame, height: Math.max(frame.height, reach) }
    }
    let run = best.run
    for (const group of groups) {
        const offset = edge + (across - group.size) / 2
        layout[group.key] = right ? { x: offset, y: run } : { x: run, y: offset }
        run += group.size + OUT_OF_TOWN.between
    }
    return layout
}

// The side that leaves the whole drawing largest in the room it is shown in, and of two as
// large the one that grows the drawing less.
export function outOfTownSide(
    frame: BoundingBox,
    taken: readonly BoundingBox[],
    outOfTown: OutOfTown,
    room: RectangleDimensions
): OutOfTownSide {
    if (room.width <= 0 || room.height <= 0) return 'below'
    const measure = (side: OutOfTownSide) => {
        const { table } = outOfTownLayout(frame, taken, outOfTown, side)
        return {
            fit: Math.min(room.width / table.width, room.height / table.height),
            area: table.width * table.height
        }
    }
    const right = measure('right')
    const below = measure('below')
    if (right.fit !== below.fit) return right.fit > below.fit ? 'right' : 'below'
    return right.area < below.area ? 'right' : 'below'
}

// The map with the row of squares around it where airplanes stand, grown to take in whatever
// lies further out.
export function mapFrame(board: Board, beyond: readonly Point[] = []): BoundingBox {
    let left = board.left - 1
    let top = board.top - 1
    let right = board.right + 1
    let bottom = board.bottom + 1
    for (const cell of beyond) {
        left = Math.min(left, cell.x)
        top = Math.min(top, cell.y)
        right = Math.max(right, cell.x + 1)
        bottom = Math.max(bottom, cell.y + 1)
    }
    return {
        x: left * SQUARE,
        y: top * SQUARE,
        width: (right - left) * SQUARE,
        height: (bottom - top) * SQUARE
    }
}

// The squares an airplane's tile is drawn on. One a single square wide has room for one good:
// carrying two, it lies two squares long, standing out from the map.
export function planeSquares(
    board: Board,
    flight: Flight,
    width: number,
    twoGoods: boolean
): Point[] {
    const berth = airplaneBerth(board, flight, width)
    const [inner] = berth
    if (width > 1 || !twoGoods || !inner) return berth
    const out = flight.fromEnd ? 1 : -1
    return [
        inner,
        flight.axis === Axis.Row
            ? { x: inner.x + out, y: inner.y }
            : { x: inner.x, y: inner.y + out }
    ]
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
    [Good.Beer]: '#0d5b39',
    [Good.Coffee]: '#662a17',
    [Good.Kimchi]: '#8fd121',
    [Good.Sushi]: '#f15b5b',
    [Good.Noodles]: '#5a2a93'
}

// The shift that centers a line of Barlow Condensed on its alphabetic baseline, as a part of
// its size.
export const CAPS_SHIFT = 0.35

export function sideIsUpright(side: Side): boolean {
    return side === Side.East || side === Side.West
}

// As large as a house allows: a house holds three tokens and its garden makes room for two more.
// The garden art lies along two squares; a garden beside its house stands, so the art is turned.
export function gardenTurn(box: BoundingBox): string {
    return box.height > box.width
        ? `translate(${box.x + box.width} ${box.y}) rotate(90)`
        : `translate(${box.x} ${box.y})`
}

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
    if (tile.kind === CampaignKind.GiantBillboard) return GIANT_BILLBOARD_SIZE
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
