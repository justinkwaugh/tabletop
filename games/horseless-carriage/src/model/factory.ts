import * as Type from 'typebox'
import { Dimension, specsOf, type Specs } from '../components/dimensions.js'
import {
    STATIONS,
    StationKind,
    StationType,
    Zone,
    kindOf,
    type MainlineStation,
    type Station
} from '../components/stations.js'
import {
    Placement,
    SIDES,
    Side,
    cellKey,
    cellsBeside,
    cellsOf,
    footprint,
    opposite,
    placedPart,
    placedSide,
    type Cell,
    type Rect
} from './geometry.js'

export enum FloorKind {
    Main = 'main',
    Expansion = 'expansion'
}

export type Floor = Type.Static<typeof Floor>
export const Floor = Type.Evaluate(
    Type.Intersect([Placement, Type.Object({ kind: Type.Enum(FloorKind) })])
)

export type PlacedStation = Type.Static<typeof PlacedStation>
export const PlacedStation = Type.Evaluate(
    Type.Intersect([Placement, Type.Object({ id: Type.String(), type: Type.Enum(StationType) })])
)

// An indicator points at the station of its id, which lies on one of its four sides.
export type SpecIndicator = Type.Static<typeof SpecIndicator>
export const SpecIndicator = Type.Object({
    x: Type.Integer(),
    y: Type.Integer(),
    dimension: Type.Enum(Dimension),
    stationId: Type.String()
})

export type Factory = Type.Static<typeof Factory>
export const Factory = Type.Object({
    floors: Type.Array(Floor),
    stations: Type.Array(PlacedStation),
    indicators: Type.Array(SpecIndicator)
})

type FloorPlan = { width: number; height: number; bay: Rect; opening: Side }

export const FLOOR_PLANS: Record<FloorKind, FloorPlan> = {
    [FloorKind.Main]: {
        width: 12,
        height: 12,
        bay: { x: 0, y: 7, width: 5, height: 5 },
        opening: Side.Left
    },
    [FloorKind.Expansion]: {
        width: 8,
        height: 6,
        bay: { x: 6, y: 0, width: 2, height: 2 },
        opening: Side.Right
    }
}

const MAINLINE_SIDES: Record<Side, Zone> = {
    [Side.Bottom]: Zone.A,
    [Side.Right]: Zone.B,
    [Side.Left]: Zone.C,
    [Side.Top]: Zone.D
}

export function mainFloor(): Floor {
    return { kind: FloorKind.Main, x: 0, y: 0, rotation: 0, mirrored: false }
}

export function floorRect(floor: Pick<Floor, 'kind'> & Placement): Rect {
    return footprint(FLOOR_PLANS[floor.kind], floor)
}

export function bayOf(floor: Pick<Floor, 'kind'> & Placement): Rect {
    const plan = FLOOR_PLANS[floor.kind]
    return placedPart(plan.bay, plan, floor)
}

/** The cells in front of a loading bay, which have to stay clear of factory floor. */
export function clearCells(floor: Pick<Floor, 'kind'> & Placement): Cell[] {
    const { opening } = FLOOR_PLANS[floor.kind]
    return cellsBeside(bayOf(floor), placedSide(opening, floor))
}

export function stationRect(station: Pick<PlacedStation, 'type'> & Placement): Rect {
    return footprint(STATIONS[station.type], station)
}

export function indicatorId(indicator: Cell): string {
    return `spec:${cellKey(indicator)}`
}

export function indicatorRect({ x, y }: Cell): Rect {
    return { x, y, width: 1, height: 1 }
}

export function mainlineZones(placement: Placement): Record<Side, Zone> {
    const zones = { ...MAINLINE_SIDES }
    for (const side of SIDES) zones[placedSide(side, placement)] = MAINLINE_SIDES[side]
    return zones
}

export type ManufacturingZone = {
    zone: Zone
    stations: PlacedStation[]
    indicators: SpecIndicator[]
    mainlineIds: string[]
}

type Piece =
    | { id: string; rect: Rect; station: PlacedStation }
    | { id: string; rect: Rect; indicator: SpecIndicator }

type ZoneNode = { id: string; zone: Zone; mainlineId?: string }

class Links {
    private readonly parents = new Map<string, string>()

    root(id: string): string {
        let current = id
        for (;;) {
            const parent = this.parents.get(current)
            if (parent === undefined) return current
            current = parent
        }
    }

    join(id: string, other: string) {
        const [root, otherRoot] = [this.root(id), this.root(other)]
        if (root !== otherRoot) this.parents.set(root, otherRoot)
    }
}

/** What follows from where the pieces of one factory lie. It changes nothing. */
export class FactoryLayout {
    readonly floor = new Set<string>()
    readonly bays = new Set<string>()
    readonly clear = new Set<string>()
    readonly pieces: Piece[]
    readonly zones: ManufacturingZone[]

    private readonly occupants = new Map<string, Piece[]>()
    private readonly stationsById = new Map<string, PlacedStation>()
    private readonly touching = new Map<string, Set<string>>()

    constructor(readonly factory: Factory) {
        for (const floor of factory.floors) {
            cellsOf(floorRect(floor)).forEach((cell) => this.floor.add(cellKey(cell)))
            cellsOf(bayOf(floor)).forEach((cell) => this.bays.add(cellKey(cell)))
            clearCells(floor).forEach((cell) => this.clear.add(cellKey(cell)))
        }
        this.pieces = [
            ...factory.stations.map((station) => ({
                id: station.id,
                rect: stationRect(station),
                station
            })),
            ...factory.indicators.map((indicator) => ({
                id: indicatorId(indicator),
                rect: indicatorRect(indicator),
                indicator
            }))
        ]
        for (const station of factory.stations) this.stationsById.set(station.id, station)
        for (const piece of this.pieces) this.occupy(piece)
        this.zones = this.traceZones()
    }

    station(id: string): PlacedStation | undefined {
        return this.stationsById.get(id)
    }

    stationsOf(kind: StationKind): PlacedStation[] {
        return this.factory.stations.filter(({ type }) => kindOf(type) === kind)
    }

    countOf(type: StationType): number {
        return this.factory.stations.filter((station) => station.type === type).length
    }

    piecesAt(cell: Cell): readonly Piece[] {
        return this.occupants.get(cellKey(cell)) ?? []
    }

    isOpen(cell: Cell): boolean {
        const key = cellKey(cell)
        return this.floor.has(key) && !this.bays.has(key)
    }

    isFree(cell: Cell): boolean {
        return this.isOpen(cell) && !this.occupants.has(cellKey(cell))
    }

    neighbors(pieceId: string): ReadonlySet<string> {
        return this.touching.get(pieceId) ?? new Set()
    }

    stationsBeside(stationId: string, kind: StationKind): PlacedStation[] {
        return [...this.neighbors(stationId)].flatMap((id) => {
            const station = this.station(id)
            return station && kindOf(station.type) === kind ? [station] : []
        })
    }

    /** The pieces from which no path over other pieces leads to a loading bay. */
    unreachable(): string[] {
        const reached = new Set(
            this.pieces.filter(({ rect }) => this.touchesBay(rect)).map(({ id }) => id)
        )
        const queue = [...reached]
        for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
            for (const next of this.neighbors(id)) {
                if (reached.has(next)) continue
                reached.add(next)
                queue.push(next)
            }
        }
        return this.pieces.filter(({ id }) => !reached.has(id)).map(({ id }) => id)
    }

    mainlineSpecs(mainlineId: string): Specs {
        const indicators = this.zones
            .filter(({ mainlineIds }) => mainlineIds.includes(mainlineId))
            .flatMap((zone) => zone.indicators)
        return specsOf(
            (dimension) =>
                indicators.filter((indicator) => indicator.dimension === dimension).length
        )
    }

    private touchesBay(rect: Rect): boolean {
        return SIDES.some((side) =>
            cellsBeside(rect, side).some((cell) => this.bays.has(cellKey(cell)))
        )
    }

    private occupy(piece: Piece) {
        for (const cell of cellsOf(piece.rect)) {
            const key = cellKey(cell)
            this.occupants.set(key, [...(this.occupants.get(key) ?? []), piece])
        }
    }

    private traceZones(): ManufacturingZone[] {
        const links = new Links()
        const nodes = this.pieces.flatMap((piece) => this.nodesOf(piece))
        for (const piece of this.pieces) {
            const touching = new Set<string>()
            this.touching.set(piece.id, touching)
            for (const side of SIDES) {
                const own = this.nodeAt(piece, side)
                for (const cell of cellsBeside(piece.rect, side)) {
                    for (const other of this.piecesAt(cell)) {
                        if (other === piece) continue
                        touching.add(other.id)
                        const facing = this.nodeAt(other, opposite(side))
                        if (own && facing && own.zone === facing.zone) links.join(own.id, facing.id)
                    }
                }
            }
        }
        const zones = new Map<string, ManufacturingZone>()
        for (const node of nodes) {
            const root = links.root(node.id)
            const zone = zones.get(root) ?? {
                zone: node.zone,
                stations: [],
                indicators: [],
                mainlineIds: []
            }
            zones.set(root, zone)
            if (node.mainlineId) zone.mainlineIds.push(node.mainlineId)
            const station = this.station(node.id)
            if (station) zone.stations.push(station)
            const indicator = this.factory.indicators.find(
                (candidate) => indicatorId(candidate) === node.id
            )
            if (indicator) zone.indicators.push(indicator)
        }
        return [...zones.values()]
    }

    private nodesOf(piece: Piece): ZoneNode[] {
        const nodes = new Map<string, ZoneNode>()
        for (const side of SIDES) {
            const node = this.nodeAt(piece, side)
            if (node) nodes.set(node.id, node)
        }
        return [...nodes.values()]
    }

    private nodeAt(piece: Piece, side: Side): ZoneNode | undefined {
        if ('indicator' in piece) {
            const target = this.station(piece.indicator.stationId)
            const station = target && STATIONS[target.type]
            return station?.kind === StationKind.Technology
                ? { id: piece.id, zone: station.zone }
                : undefined
        }
        const station: Station = STATIONS[piece.station.type]
        if (station.kind === StationKind.Technology) return { id: piece.id, zone: station.zone }
        if (station.kind !== StationKind.Mainline) return undefined
        const zone = mainlineZones(piece.station)[side]
        return { id: `${piece.id}:${zone}`, zone, mainlineId: piece.id }
    }
}

export function mainlineOf(type: StationType): MainlineStation {
    const station = STATIONS[type]
    if (station.kind !== StationKind.Mainline) throw Error(`${type} is no mainline`)
    return station
}
