import type { BoundingBox, Point } from '@tabletop/common'
import {
    CityKind,
    RAILROADS,
    type CityDefinition,
    type PrairieMap,
    type RailroadId
} from '@tabletop/prairie-railroads'

// The map is drawn on the board's grid: a city sits in its square, at the centre or where its
// offset puts it.
export const CELL_WIDTH = 150
export const CELL_HEIGHT = 120
// The margin of sea along the top, which the grid numbers stand under, and down the east edge of
// the land.
export const GRID_BAND = 26
// The band down the west edge that holds the Western Build boxes.
export const WEST_BAND = 84
// The band along the bottom that holds the symbol key.
export const KEY_BAND = 34
// The band of sea east of the land that holds the start chips.
export const EAST_BAND = 80
// The symbol key: a pill of items, each this wide, centred under the land in the bottom band.
export const KEY_ITEM_WIDTHS: readonly number[] = [100, 70, 64, 78, 90, 130]
const KEY_PILL_HEIGHT = 24
const KEY_PILL_PADDING = 16
// The land's outline stands this far inside the board's bands.
const LAND_INSET = 4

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
// A start chip: a railroad's short name in its colour, beside each start city it may leave.
export const START_CHIP_WIDTH = 40
export const START_CHIP_HEIGHT = 17
const START_CHIP_GAP = 2.5
// The least room between two start cities' groups of chips, and from the board's top.
const START_GROUP_GAP = 14
const START_GROUP_TOP = 12
// The chips' column, this far into the east band.
const START_CHIP_INSET = 12

// One railroad's chip at one of the start cities its free first segment may leave.
export type StartChipLayout = BoundingBox & { railroadId: RailroadId; cityId: string }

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
    // The land's width, from the west edge to the east margin; the east band lies beyond it.
    readonly landWidth: number
    readonly width: number
    readonly height: number
    readonly cities: Readonly<Record<string, Point>>
    readonly links: Readonly<Record<string, LinkLayout>>
    readonly westernBoxes: readonly WesternBoxLayout[]
    // Every start chip, each in the place it keeps whichever others go.
    readonly startChips: readonly StartChipLayout[]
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
        this.landWidth = WEST_BAND + this.columns.length * CELL_WIDTH + GRID_BAND
        this.width = this.landWidth + EAST_BAND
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
        this.startChips = this.placeStartChips()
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

    // The symbol key's pill.
    get keyBox(): BoundingBox {
        const width = KEY_ITEM_WIDTHS.reduce((sum, item) => sum + item, 0) + KEY_PILL_PADDING
        return {
            x: this.landWidth / 2 - width / 2,
            y: this.keyY - KEY_PILL_HEIGHT / 2,
            width,
            height: KEY_PILL_HEIGHT
        }
    }

    // The land: straight north, west and south edges, and the Missouri river along the north end
    // of the east edge. Drawn only; nothing is placed by it.
    get landOutline(): string {
        const left = WEST_BAND - LAND_INSET * 2
        const top = GRID_BAND + LAND_INSET
        const right = this.landWidth - LAND_INSET
        const bottom = this.height - KEY_BAND - LAND_INSET
        return [
            `M ${left} ${top}`,
            `L ${right - 10} ${top}`,
            `C ${right + 10} ${top + 40}, ${right} ${top + 90}, ${right + 12} ${top + 130}`,
            `C ${right + 22} ${top + 175}, ${right - 6} ${top + 220}, ${right} ${top + 270}`,
            `L ${right} ${bottom}`,
            `L ${left} ${bottom}`,
            'Z'
        ].join(' ')
    }

    // The grid's inner lines, between its squares.
    get gridLines(): { from: Point; to: Point }[] {
        const left = WEST_BAND
        const right = this.landWidth - LAND_INSET - 10
        const top = GRID_BAND + LAND_INSET
        const bottom = this.height - KEY_BAND - LAND_INSET
        return [
            ...this.rows.slice(1).map((_, index) => {
                const y = GRID_BAND + (index + 1) * CELL_HEIGHT
                return { from: { x: left, y }, to: { x: right, y } }
            }),
            ...this.columns.slice(1).map((_, index) => {
                const x = WEST_BAND + (index + 1) * CELL_WIDTH
                return { from: { x, y: top }, to: { x, y: bottom } }
            })
        ]
    }

    // Each start city's chips stand in one column in the east band, level with the city and in
    // the railroads' order; groups that would touch are pushed apart, evenly, until none do.
    private placeStartChips(): StartChipLayout[] {
        const byCity = new Map<string, RailroadId[]>()
        for (const railroad of RAILROADS) {
            for (const cityId of this.map.freeFirstBuild(railroad.id).originIds) {
                byCity.set(cityId, [...(byCity.get(cityId) ?? []), railroad.id])
            }
        }
        const groups = [...byCity]
            .map(([cityId, railroadIds]) => {
                const height =
                    railroadIds.length * START_CHIP_HEIGHT +
                    (railroadIds.length - 1) * START_CHIP_GAP
                return { cityId, railroadIds, height, top: this.cities[cityId].y - height / 2 }
            })
            .toSorted((a, b) => a.top - b.top)
        for (let pass = 0; pass < 20; pass++) {
            for (let index = 1; index < groups.length; index++) {
                const above = groups[index - 1]
                const below = groups[index]
                const over = above.top + above.height + START_GROUP_GAP - below.top
                if (over > 0) {
                    above.top -= over / 2
                    below.top += over / 2
                }
            }
            if (groups.length > 0 && groups[0].top < START_GROUP_TOP) {
                groups[0].top = START_GROUP_TOP
            }
        }
        const x = this.landWidth + START_CHIP_INSET
        return groups.flatMap((group) =>
            group.railroadIds.map((railroadId, index) => ({
                railroadId,
                cityId: group.cityId,
                x,
                y: group.top + index * (START_CHIP_HEIGHT + START_CHIP_GAP),
                width: START_CHIP_WIDTH,
                height: START_CHIP_HEIGHT
            }))
        )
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
