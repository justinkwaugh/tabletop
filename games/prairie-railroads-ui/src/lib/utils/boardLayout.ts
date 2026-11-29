import type { BoundingBox, Point } from '@tabletop/common'
import { CityKind, type CityDefinition, type PrairieMap } from '@tabletop/prairie-railroads'

// The map is drawn on the board's grid: a city sits in its square, at the centre or where its
// offset puts it.
export const CELL_WIDTH = 150
export const CELL_HEIGHT = 120
// The band of grid numbers along the top, and of letters down the right.
export const GRID_BAND = 26
// The band down the west edge that holds the Western Build boxes.
export const WEST_BAND = 84
// The band along the bottom that holds the symbol key.
export const KEY_BAND = 34

export const TOWN_RADIUS = 11
export const CITY_RADIUS = 13
export const GROWN_RING_GAP = 4.5
export const START_HALF_SIZE = 11
// A hub's hexagon, from its centre to a corner.
export const HUB_RADIUS = 16
export const CUBE_RADIUS = 7.5
export const WESTERN_BOX_WIDTH = 36
export const WESTERN_BOX_HEIGHT = 28
// The row letter printed over a Western Build box.
export const WESTERN_LETTER_HEIGHT = 12
// The "+$n" chip beside a lit segment's cube circle, and the "$n" chip over a lit box.
export const CHIP_WIDTH = 30
export const CHIP_HEIGHT = 14
const CHIP_GAP = 3
// A map target takes a press over more than it draws, so a finger finds it on a phone: everything
// this near a lit segment's line or cube circle, or a growth city, and a box this size around a
// Western Build box. None of it is drawn.
export const TARGET_REACH = 24
export const WESTERN_TARGET_WIDTH = 56
export const WESTERN_TARGET_HEIGHT = 48

export type WesternBoxLayout = BoundingBox & {
    id: string
    linkId: string
    // The grid row the box sits in.
    row: string
    // Where its dotted leader meets the segment's cube circle.
    leaderTo: Point
    // The box, centred on this one, that takes its press.
    target: BoundingBox
}

// `reach` is the stretch of the segment whose surroundings, out to TARGET_REACH, take its press
// along with its cube circle's. It stops short of each end city by as much as keeps it clear of
// the other segments that meet there.
export type LinkLayout = { from: Point; to: Point; cube: Point; reach: { from: Point; to: Point } }

// The radius a city's icon may reach once grown, so names keep clear of it at every income.
export function cityReach(city: CityDefinition): number {
    switch (city.kind) {
        case CityKind.Start:
            return START_HALF_SIZE + 1
        case CityKind.Hub:
            return HUB_RADIUS + 1.5
        default:
            return cityRadius(city) + GROWN_RING_GAP + 1.5
    }
}

export function cityRadius(city: CityDefinition): number {
    switch (city.kind) {
        case CityKind.Hub:
            return HUB_RADIUS
        case CityKind.City:
            return CITY_RADIUS
        default:
            return TOWN_RADIUS
    }
}

// Every position on the board, worked out once from the map's static data.
export class BoardLayout {
    readonly rows: readonly string[]
    readonly columns: readonly number[]
    // The columns the board numbers: those holding a town or city, not the start cities' alone.
    readonly numberedColumns: readonly number[]
    readonly width: number
    readonly height: number
    readonly cities: Readonly<Record<string, Point>>
    readonly links: Readonly<Record<string, LinkLayout>>
    readonly westernBoxes: readonly WesternBoxLayout[]
    // Where each segment's income chip and each box's cost chip go when they are lit.
    readonly incomeChips: Readonly<Record<string, BoundingBox>>
    readonly costChips: Readonly<Record<string, BoundingBox>>

    constructor(readonly map: PrairieMap) {
        const positions = map.cities.map((city) => city.position)
        this.rows = [...new Set(positions.map((position) => position.row))].toSorted()
        const columnNumbers = positions.map((position) => position.column)
        const first = Math.min(...columnNumbers)
        const last = Math.max(...columnNumbers)
        this.columns = Array.from({ length: last - first + 1 }, (_, index) => first + index)
        const growing = map.cities.filter((city) => city.kind !== CityKind.Start)
        this.numberedColumns = this.columns.filter((column) =>
            growing.some((city) => city.position.column === column)
        )
        this.width = WEST_BAND + this.columns.length * CELL_WIDTH + GRID_BAND
        this.height = GRID_BAND + this.rows.length * CELL_HEIGHT + KEY_BAND
        this.cities = Object.fromEntries(
            map.cities.map((city) => [
                city.id,
                {
                    x:
                        this.columnX(city.position.column) +
                        (city.position.offset?.x ?? 0) * CELL_WIDTH,
                    y: this.rowY(city.position.row) + (city.position.offset?.y ?? 0) * CELL_HEIGHT
                }
            ])
        )
        const clearances = this.cityClearances()
        this.links = Object.fromEntries(
            map.links.map((trackLink) => {
                const [fromId, toId] = trackLink.ends
                const from = this.cities[fromId]
                const to = this.cities[toId]
                return [
                    trackLink.id,
                    {
                        from,
                        to,
                        cube: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
                        reach: reachAlong(from, to, clearances[fromId], clearances[toId])
                    }
                ]
            })
        )
        this.westernBoxes = this.placeWesternBoxes()
        this.incomeChips = Object.fromEntries(
            map.links.map((trackLink) => [trackLink.id, this.placeIncomeChip(trackLink.id)])
        )
        this.costChips = Object.fromEntries(
            this.westernBoxes.map((box) => [
                box.id,
                {
                    x: box.x + box.width / 2 + 8,
                    y: box.y - WESTERN_LETTER_HEIGHT - 2,
                    width: CHIP_WIDTH,
                    height: CHIP_HEIGHT
                }
            ])
        )
    }

    // Beside the cube circle, off the line on its upper side (its right side when the line is
    // upright).
    private placeIncomeChip(linkId: string): BoundingBox {
        const { from, to, cube } = this.links[linkId]
        const dx = to.x - from.x
        const dy = to.y - from.y
        const length = Math.hypot(dx, dy) || 1
        let normal = { x: -dy / length, y: dx / length }
        if (normal.y > 0 || (normal.y === 0 && normal.x < 0)) {
            normal = { x: -normal.x, y: -normal.y }
        }
        const reach =
            CUBE_RADIUS +
            CHIP_GAP +
            Math.abs(normal.x) * (CHIP_WIDTH / 2) +
            Math.abs(normal.y) * (CHIP_HEIGHT / 2)
        return {
            x: cube.x + normal.x * reach - CHIP_WIDTH / 2,
            y: cube.y + normal.y * reach - CHIP_HEIGHT / 2,
            width: CHIP_WIDTH,
            height: CHIP_HEIGHT
        }
    }

    columnX(column: number): number {
        return WEST_BAND + (column - this.columns[0]) * CELL_WIDTH + CELL_WIDTH / 2
    }

    rowY(row: string): number {
        return GRID_BAND + this.rows.indexOf(row) * CELL_HEIGHT + CELL_HEIGHT / 2
    }

    get keyY(): number {
        return this.height - KEY_BAND / 2
    }

    // One box per grid row on the west edge, in the row nearest its segment's cube circle; a
    // box whose row is taken moves to the nearest free row.
    private placeWesternBoxes(): WesternBoxLayout[] {
        const taken = new Set<string>()
        return this.map.westernBuildBoxes.map((box) => {
            const cube = this.links[box.linkId].cube
            const byDistance = this.rows.toSorted(
                (a, b) => Math.abs(this.rowY(a) - cube.y) - Math.abs(this.rowY(b) - cube.y)
            )
            const row = byDistance.find((candidate) => !taken.has(candidate)) ?? byDistance[0]
            taken.add(row)
            const centreY = this.rowY(row)
            const x = (WEST_BAND - WESTERN_BOX_WIDTH) / 2 - 6
            const y = centreY - WESTERN_BOX_HEIGHT / 2 + WESTERN_LETTER_HEIGHT / 2
            return {
                id: box.id,
                linkId: box.linkId,
                row,
                x,
                y,
                width: WESTERN_BOX_WIDTH,
                height: WESTERN_BOX_HEIGHT,
                leaderTo: cube,
                target: {
                    x: x + (WESTERN_BOX_WIDTH - WESTERN_TARGET_WIDTH) / 2,
                    y: y + (WESTERN_BOX_HEIGHT - WESTERN_TARGET_HEIGHT) / 2,
                    width: WESTERN_TARGET_WIDTH,
                    height: WESTERN_TARGET_HEIGHT
                }
            }
        })
    }

    // How far from each city a segment's target stops: far enough that the targets of the two
    // segments meeting there at the narrowest angle stay twice TARGET_REACH apart, with a map
    // unit to spare. A city with one segment needs none.
    private cityClearances(): Record<string, number> {
        return Object.fromEntries(
            this.map.cities.map((city) => {
                const at = this.cities[city.id]
                const bearings = this.map.links
                    .filter((trackLink) => trackLink.ends.includes(city.id))
                    .map((trackLink) => {
                        const other =
                            this.cities[trackLink.ends.find((id) => id !== city.id) ?? city.id]
                        return Math.atan2(other.y - at.y, other.x - at.x)
                    })
                const angles = bearings.flatMap((bearing, index) =>
                    bearings.slice(index + 1).map((other) => {
                        const apart = Math.abs(bearing - other) % (2 * Math.PI)
                        return Math.min(apart, 2 * Math.PI - apart)
                    })
                )
                const narrowest = Math.min(...angles)
                return [
                    city.id,
                    angles.length === 0 ? 0 : TARGET_REACH / Math.sin(narrowest / 2) + 1
                ]
            })
        )
    }
}

// The stretch of a segment between the two clearances, or its midpoint alone when they meet.
function reachAlong(
    from: Point,
    to: Point,
    fromClearance: number,
    toClearance: number
): { from: Point; to: Point } {
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    const along = (distance: number) => ({
        x: from.x + ((to.x - from.x) * distance) / length,
        y: from.y + ((to.y - from.y) * distance) / length
    })
    if (fromClearance + toClearance >= length) {
        const middle = along(length / 2)
        return { from: middle, to: middle }
    }
    return { from: along(fromClearance), to: along(length - toClearance) }
}

const cache = new Map<PrairieMap, BoardLayout>()

export function boardLayout(map: PrairieMap): BoardLayout {
    let layout = cache.get(map)
    if (!layout) {
        layout = new BoardLayout(map)
        cache.set(map, layout)
    }
    return layout
}
