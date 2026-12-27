import * as Type from 'typebox'
import { assert, assertExists } from '@tabletop/common'
import { Terrain } from '../components/terrain.js'
import {
    SIDES,
    acrossSide,
    edgeId,
    edgeSides,
    oppositeSide,
    type EdgeId,
    type Side,
    type Tile,
    type TileId
} from './tiles.js'

// "tile/0", "tile/1" for the banks of a tile, "tile/r0" for a river or a city's moat. A tile
// without a river, a sea tile too, is all "tile/0".
export type PlaceId = Type.Static<typeof PlaceId>
export const PlaceId = Type.String()

// A way over an edge from one place to another: "edge", or "edge.0" and "edge.1" for the two banks
// of a river that crosses it.
export type LaneId = Type.Static<typeof LaneId>
export const LaneId = Type.String()

// "tile/0-1" joins two banks. "tile/m3" crosses a city's moat at side 3.
export type BridgeId = Type.Static<typeof BridgeId>
export const BridgeId = Type.String()

export type Lane = {
    readonly id: LaneId
    readonly edge: EdgeId
    readonly side: Side
    readonly from: PlaceId
    readonly to: PlaceId
    readonly bridges: readonly BridgeId[]
}

export type Water = {
    readonly id: PlaceId
    readonly sides: readonly Side[]
    readonly banks: readonly PlaceId[]
}

export type BridgeSite = {
    readonly id: BridgeId
    readonly tile: TileId
    readonly banks: readonly PlaceId[]
    readonly water: PlaceId
    readonly side?: Side
}

type TileShape = {
    readonly tile: Tile
    // For each half side, clockwise from the start of side 0, the bank it belongs to.
    readonly halves: readonly PlaceId[]
    readonly banks: readonly PlaceId[]
    readonly waters: readonly Water[]
}

export type RailId = Type.Static<typeof RailId>
export const RailId = Type.String()

export type Condition = { readonly irrigated: boolean; readonly flooded: boolean }

export type Irrigation = {
    readonly into: Partial<Record<Terrain, Terrain>>
    readonly except?: readonly TileId[]
}

const DESERTS_TURN_GREEN: Irrigation = { into: { [Terrain.Desert]: Terrain.Pasture } }

export function tileOf(place: PlaceId): TileId {
    return place.slice(0, place.indexOf('/'))
}

function isRiverPlace(place: PlaceId): boolean {
    return place.includes('/r')
}

function shapeOf(tile: Tile): TileShape {
    const rivers: readonly (readonly Side[])[] = tile.rivers ?? []
    const gapOf = (river: readonly Side[], half: number): number => {
        const cuts = river.map((side) => side * 2 + 1).toSorted((a, b) => a - b)
        return cuts.filter((cut) => half >= cut).length % cuts.length
    }
    const signatures = Array.from({ length: 12 }, (_, half) =>
        rivers.map((river) => gapOf(river, half)).join('.')
    )
    const order = [...new Set(signatures)]
    const halves = signatures.map((signature) => `${tile.id}/${order.indexOf(signature)}`)
    const banks = order.map((_, index) => `${tile.id}/${index}`)
    const waters: Water[] = rivers.map((sides, index) => ({
        id: `${tile.id}/r${index}`,
        sides,
        banks: [...new Set(sides.flatMap((side) => [halves[side * 2], halves[side * 2 + 1]]))]
    }))
    if (tile.terrain === Terrain.City) {
        waters.push({ id: `${tile.id}/r0`, sides: SIDES, banks })
    }
    return { tile, halves, banks, waters }
}

export class Land {
    private readonly shapes = new Map<TileId, TileShape>()
    private readonly laneIndex = new Map<LaneId, Lane>()
    private readonly lanesByTile = new Map<TileId, Lane[]>()

    constructor(
        readonly tiles: readonly Tile[],
        readonly condition: Condition,
        private readonly irrigation: Irrigation = DESERTS_TURN_GREEN
    ) {
        for (const tile of tiles) this.shapes.set(tile.id, shapeOf(this.drowned(tile)))
        for (const tile of tiles) {
            const lanes = SIDES.flatMap((side) => this.lanesAcross(tile.id, side))
            this.lanesByTile.set(tile.id, lanes)
            for (const lane of lanes) if (lane.side < 3) this.laneIndex.set(lane.id, lane)
        }
    }

    has(id: TileId): boolean {
        return this.shapes.has(id)
    }

    tile(id: TileId): Tile {
        return this.shape(id).tile
    }

    terrain(id: TileId): Terrain {
        return this.terrainOf(this.tile(id))
    }

    isSea(id: TileId): boolean {
        const terrain = this.terrain(id)
        return terrain === Terrain.Sea || (terrain === Terrain.Polder && this.condition.flooded)
    }

    isDry(id: TileId): boolean {
        return !this.isSea(id)
    }

    neighbor(id: TileId, side: Side): TileId | undefined {
        const across = acrossSide(id, side)
        return this.shapes.has(across) ? across : undefined
    }

    neighbors(id: TileId): TileId[] {
        return SIDES.flatMap((side) => this.neighbor(id, side) ?? [])
    }

    banks(id: TileId): readonly PlaceId[] {
        return this.shape(id).banks
    }

    waters(id: TileId): readonly Water[] {
        return this.shape(id).waters
    }

    water(place: PlaceId): Water {
        const water = this.waters(tileOf(place)).find(({ id }) => id === place)
        assertExists(water, `${place} is not water`)
        return water
    }

    isRiver(place: PlaceId): boolean {
        return isRiverPlace(place)
    }

    isPlace(place: PlaceId): boolean {
        const id = tileOf(place)
        if (!this.has(id)) return false
        return this.banks(id).includes(place) || this.waters(id).some((water) => water.id === place)
    }

    // The banks a tile has along a side, clockwise: one, or the two of a river that crosses it.
    banksAlong(id: TileId, side: Side): PlaceId[] {
        const { halves } = this.shape(id)
        return [...new Set([halves[side * 2], halves[side * 2 + 1]])]
    }

    riverAcross(id: TileId, side: Side): Water | undefined {
        return this.waters(id).find(({ sides }) => sides.includes(side))
    }

    isShore(id: TileId): boolean {
        const terrain = this.terrain(id)
        if (terrain === Terrain.Sea) return false
        if (terrain === Terrain.Polder || terrain === Terrain.City) return true
        if (this.waters(id).length > 0) return true
        // A sea that dried up keeps its coast (splotter.nl, Aral).
        return this.neighbors(id).some((neighbor) =>
            [this.terrain(neighbor), this.tile(neighbor).terrain].some(
                (wet) => wet === Terrain.Sea || wet === Terrain.Polder
            )
        )
    }

    lanes(id: TileId): readonly Lane[] {
        return this.lanesByTile.get(id) ?? []
    }

    lane(id: LaneId): Lane {
        const lane = this.laneIndex.get(id)
        assertExists(lane, `${id} is not a lane`)
        return lane
    }

    bridgeSites(id: TileId): BridgeSite[] {
        return this.waters(id).flatMap(({ id: water, banks, sides }): BridgeSite[] => {
            if (this.tile(id).terrain === Terrain.City) {
                return sides
                    .filter((side) => this.neighbor(id, side) !== undefined)
                    .map((side) => ({ id: `${id}/m${side}`, tile: id, banks, water, side }))
            }
            return banks.flatMap((bank, index) =>
                banks.slice(index + 1).map((other) => ({
                    id: `${bank}-${other.slice(other.indexOf('/') + 1)}`,
                    tile: id,
                    banks: [bank, other],
                    water
                }))
            )
        })
    }

    stretch(rail: RailId): PlaceId[] {
        if (this.laneIndex.has(rail)) {
            const { from, to } = this.lane(rail)
            return [from, to]
        }
        assert(this.isPlace(rail), `${rail} is no place for a track`)
        return [rail]
    }

    private terrainOf({ id, terrain }: Tile): Terrain {
        const { into, except = [] } = this.irrigation
        const changes = this.condition.irrigated && !except.includes(id)
        return (changes ? into[terrain] : undefined) ?? terrain
    }

    private drowned(tile: Tile): Tile {
        const { rivers: _rivers, ...drowned } = tile
        return this.terrainOf(tile) === Terrain.Sea ? drowned : tile
    }

    private shape(id: TileId): TileShape {
        const shape = this.shapes.get(id)
        assertExists(shape, `${id} is not on the map`)
        return shape
    }

    private crossesRiver(id: TileId, side: Side): boolean {
        return this.tile(id).terrain !== Terrain.City && this.riverAcross(id, side) !== undefined
    }

    private lanesAcross(id: TileId, side: Side): Lane[] {
        const across = this.neighbor(id, side)
        if (across === undefined) return []
        const back = oppositeSide(side)
        const split = this.crossesRiver(id, side) || this.crossesRiver(across, back)
        const edge = edgeId(id, side)
        const bridges = [
            ...(this.tile(id).terrain === Terrain.City ? [`${id}/m${side}`] : []),
            ...(this.tile(across).terrain === Terrain.City ? [`${across}/m${back}`] : [])
        ]
        return (split ? [0, 1] : [0]).map((half) => {
            // Seen from the other tile, the two halves of the side lie the other way round.
            const number = side < 3 ? half : 1 - half
            return {
                id: split ? `${edge}.${number}` : edge,
                edge,
                side,
                from: this.shape(id).halves[side * 2 + half],
                to: this.shape(across).halves[back * 2 + 1 - half],
                bridges
            }
        })
    }
}

export function edgeTiles(edge: EdgeId): [TileId, TileId] {
    const [a, b] = edgeSides(edge)
    return [a.tile, b.tile]
}

export function edgeOfLane(lane: LaneId): EdgeId {
    const dot = lane.indexOf('.')
    return dot < 0 ? lane : lane.slice(0, dot)
}

const surveyed = new WeakMap<readonly Tile[], Map<string, Land>>()

// A map always goes with the same irrigation.
export function landOf(
    tiles: readonly Tile[],
    condition: Condition,
    irrigation?: Irrigation
): Land {
    const known = surveyed.get(tiles) ?? new Map<string, Land>()
    surveyed.set(tiles, known)
    const key = `${condition.irrigated}/${condition.flooded}`
    const land = known.get(key) ?? new Land(tiles, condition, irrigation)
    known.set(key, land)
    return land
}
