import {
    FLOOR_PLANS,
    FloorKind,
    STATIONS,
    SIDES,
    Side,
    cellKey,
    cellsBeside,
    cellsOf,
    floorRect,
    stationRect,
    type Cell,
    type Floor,
    type Placement,
    type Rect,
    type StationType
} from '@tabletop/horseless-carriage'

/** Board units to a cell. */
export const CELL = 40

export type Box = { x: number; y: number; width: number; height: number }

export function scaled({ x, y, width, height }: Rect): Box {
    return { x: x * CELL, y: y * CELL, width: width * CELL, height: height * CELL }
}

/** The area that two boxes share. */
export function overlap(a: Box, b: Box): number {
    const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
    const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
    return width > 0 && height > 0 ? width * height : 0
}

export function boundsOf(rects: readonly Rect[], margin: number): Box {
    const left = Math.min(...rects.map(({ x }) => x)) - margin
    const top = Math.min(...rects.map(({ y }) => y)) - margin
    const right = Math.max(...rects.map(({ x, width }) => x + width)) + margin
    const bottom = Math.max(...rects.map(({ y, height }) => y + height)) + margin
    return scaled({ x: left, y: top, width: right - left, height: bottom - top })
}

type Drawn = { transform: string; width: number; height: number }

function drawn(
    rect: Rect,
    size: { width: number; height: number },
    rotation: number,
    mirrored: boolean
): Drawn {
    const width = size.width * CELL
    const height = size.height * CELL
    const box = scaled(rect)
    const middle = `translate(${box.x + box.width / 2} ${box.y + box.height / 2})`
    const mirror = mirrored ? ' scale(-1 1)' : ''
    return {
        transform: `${middle} rotate(${(rotation % 4) * 90})${mirror} translate(${-width / 2} ${-height / 2})`,
        width,
        height
    }
}

/** How the upright picture of a station is laid onto the board. */
export function stationPose(station: Placement & { type: StationType }, quarters = 0): Drawn {
    return drawn(stationRect(station), STATIONS[station.type], station.rotation + quarters, false)
}

export function floorPose(floor: Pick<Floor, 'kind'> & Placement): Drawn {
    return drawn(floorRect(floor), FLOOR_PLANS[floor.kind], floor.rotation, floor.mirrored)
}

export function expansionRect(placement: Placement): Rect {
    return floorRect({ kind: FloorKind.Expansion, ...placement })
}

/** How far an arrow drawn to the right is turned to point at a side, in degrees. */
export const SIDE_TURNS: Record<Side, number> = {
    [Side.Right]: 0,
    [Side.Bottom]: 90,
    [Side.Left]: 180,
    [Side.Top]: 270
}

/** The side of a cell on which a station lies. */
export function sideTowards(cell: Cell, station: Placement & { type: StationType }): Side {
    const rect = stationRect(station)
    const side = SIDES.find((candidate) =>
        cellsBeside(rect, candidate).some(({ x, y }) => x === cell.x && y === cell.y)
    )
    switch (side) {
        case Side.Top:
            return Side.Bottom
        case Side.Bottom:
            return Side.Top
        case Side.Left:
            return Side.Right
        default:
            return Side.Left
    }
}

/** The outline round a set of cells, one stroke for each stretch of edge. */
export function outlineOf(rects: readonly Rect[]): string {
    const cells = new Map(rects.flatMap(cellsOf).map((cell) => [cellKey(cell), cell]))
    const has = (x: number, y: number) => cells.has(cellKey({ x, y }))
    return [...cells.values()]
        .flatMap(({ x, y }) => [
            has(x, y - 1) ? '' : `M${x * CELL} ${y * CELL}h${CELL}`,
            has(x, y + 1) ? '' : `M${x * CELL} ${(y + 1) * CELL}h${CELL}`,
            has(x - 1, y) ? '' : `M${x * CELL} ${y * CELL}v${CELL}`,
            has(x + 1, y) ? '' : `M${(x + 1) * CELL} ${y * CELL}v${CELL}`
        ])
        .join('')
}
