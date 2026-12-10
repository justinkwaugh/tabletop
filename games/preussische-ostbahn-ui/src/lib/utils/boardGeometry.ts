import type { AxialCoordinates, BoundingBox, Point } from '@tabletop/common'
import { MapId, type MapSpace, type OstbahnMap } from '@tabletop/preussische-ostbahn'

export const HEX_SIZE = 40
export const HEX_WIDTH = Math.sqrt(3) * HEX_SIZE
export const BOARD_PADDING = 24
export const LEGEND_WIDTH = 252

const CARD_GAP = 10
const CARD_SIZE = { width: 167.5, height: 178 }
const INCOME_HEIGHT = 74

export type BoardLayout = {
    width: number
    mapHeight: number
    // The center of the hex at printed row 0, doubled column 0.
    origin: Point
    // The title's first baseline starts at the point, or ends there when aligned to the end.
    title: Point & { align?: 'start' | 'end' }
    turnOrder: Point
    legend: Point
    cards: Point
    cardColumns: number
    cityNames: boolean
}

const LAYOUTS: Record<MapId, BoardLayout> = {
    [MapId.PreussischeOstbahn]: {
        width: 1530,
        mapHeight: 1200,
        origin: { x: 10 - HEX_WIDTH, y: HEX_SIZE + 10 },
        title: { x: 16, y: 6 },
        turnOrder: { x: 18, y: 104 },
        legend: { x: 1268, y: 384 },
        cards: { x: 820, y: 786 },
        cardColumns: 4,
        cityNames: false
    },
    [MapId.FranceRails]: {
        width: 1600,
        mapHeight: 1240,
        origin: { x: 10 + HEX_WIDTH / 2, y: HEX_SIZE + 10 },
        title: { x: 16, y: 6 },
        turnOrder: { x: 18, y: 104 },
        legend: { x: 16, y: 650 },
        cards: { x: 1240, y: 24 },
        cardColumns: 2,
        cityNames: true
    },
    [MapId.SpainRails]: {
        width: 1555,
        mapHeight: 1312,
        origin: { x: 10, y: HEX_SIZE + 10 },
        title: { x: 1535, y: 6, align: 'end' },
        turnOrder: { x: 1110, y: 22 },
        legend: { x: 1190, y: 400 },
        cards: { x: 845, y: 940 },
        cardColumns: 4,
        cityNames: true
    }
}

export function hexCorners(center: Point, size: number = HEX_SIZE): Point[] {
    return [0, 1, 2, 3, 4, 5].map((index) => {
        const angle = (Math.PI / 180) * (60 * index - 30)
        return { x: center.x + size * Math.cos(angle), y: center.y + size * Math.sin(angle) }
    })
}

export function hexPoints(center: Point, size: number = HEX_SIZE): string {
    return hexCorners(center, size)
        .map((corner) => `${corner.x.toFixed(1)},${corner.y.toFixed(1)}`)
        .join(' ')
}

export enum BoardFocus {
    Map = 'Map',
    Railroads = 'Railroads'
}

export class BoardGeometry {
    readonly width: number
    readonly height: number
    readonly income: BoundingBox
    readonly cards: BoundingBox
    readonly cardSize = CARD_SIZE
    readonly cardGap = CARD_GAP

    constructor(
        readonly map: OstbahnMap,
        readonly layout: BoardLayout
    ) {
        this.width = layout.width
        this.income = {
            x: 10,
            y: layout.mapHeight + 4,
            width: layout.width - 20,
            height: INCOME_HEIGHT
        }
        this.height = this.income.y + this.income.height + 6
        const rows = Math.ceil(map.railroads.length / layout.cardColumns)
        this.cards = {
            ...layout.cards,
            width: layout.cardColumns * CARD_SIZE.width + (layout.cardColumns - 1) * CARD_GAP,
            height: rows * CARD_SIZE.height + (rows - 1) * CARD_GAP
        }
    }

    get railroadsFocusRect(): BoundingBox {
        return {
            ...this.cards,
            x: this.cards.x + BOARD_PADDING,
            y: this.cards.y + BOARD_PADDING
        }
    }

    hexCenter(coords: AxialCoordinates): Point {
        const col = 2 * coords.q + coords.r
        return {
            x: this.layout.origin.x + (HEX_WIDTH * col) / 2,
            y: this.layout.origin.y + 1.5 * HEX_SIZE * coords.r
        }
    }

    spaceCenter(space: MapSpace): Point {
        const centers = space.hexes.map((coords) => this.hexCenter(coords))
        return {
            x: centers.reduce((sum, point) => sum + point.x, 0) / centers.length,
            y: centers.reduce((sum, point) => sum + point.y, 0) / centers.length
        }
    }

    spaceCenterById(spaceId: string): Point {
        return this.spaceCenter(this.map.space(spaceId))
    }

    // The hexside two single-hex spaces share.
    sharedEdge(firstId: string, secondId: string): [Point, Point] {
        const first = this.spaceCenterById(firstId)
        const second = this.spaceCenterById(secondId)
        const middle = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
        const along = { x: -(second.y - first.y), y: second.x - first.x }
        const length = Math.hypot(along.x, along.y)
        const half = HEX_SIZE / 2
        return [
            { x: middle.x + (along.x / length) * half, y: middle.y + (along.y / length) * half },
            { x: middle.x - (along.x / length) * half, y: middle.y - (along.y / length) * half }
        ]
    }
}

const GEOMETRIES = new Map<MapId, BoardGeometry>()

export function boardGeometry(map: OstbahnMap): BoardGeometry {
    let geometry = GEOMETRIES.get(map.id)
    if (!geometry) {
        geometry = new BoardGeometry(map, LAYOUTS[map.id])
        GEOMETRIES.set(map.id, geometry)
    }
    return geometry
}
