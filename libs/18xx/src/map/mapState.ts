import type { LocationMarkerState } from './locationMarkers.js'
import { assert, assertExists } from '@tabletop/common'
import type { MapLocation, RailwayMap } from './map.js'
import type { StationReservation, StationState } from './station.js'
import {
    TileInventory,
    type BoardTile,
    type TilePlacement,
    type TileSet,
    type TileSetVariant
} from '../tiles/inventory.js'
import type { TileEdge, TileFace, TileRevenue, TileRotation } from '../tiles/tile.js'
import { rotateTileEdge, rotateTileFace, tilePathsAtEndpoint } from '../tiles/topology.js'
import { withTrackStops } from '../tiles/trackStops.js'

export const MapFields = { tileInventory: TileInventory }
export type MapStateData = StationState & LocationMarkerState & { tileInventory: TileInventory }
export type MapTile = {
    face: TileFace
    rotation: TileRotation
    placement?: TilePlacement
}
export type MapTrackConnection = {
    edge: TileEdge
    neighborLocationId: string
    neighborEdge: TileEdge
}

/**
 * The map as a game plays it: its tiles from the inventory, on the board the inventory's tile set
 * variant prints (``TileSetVariant``). Rules read the board's hexes, terrain, borders and
 * neighbors here rather than from the ``RailwayMap``, which prints the full board.
 */
export class RailwayMapState {
    private readonly tiles = new Map<string, MapTile>()
    private readonly variant: TileSetVariant
    private readonly boardTiles: ReadonlyMap<string, BoardTile>
    private readonly inPlayIds?: ReadonlySet<string>
    private readonly printed = new Map<string, MapLocation>()
    constructor(
        readonly map: RailwayMap,
        tileSet: TileSet,
        inventory: TileInventory
    ) {
        const parsed = tileSet.parseInventory(inventory)
        const definitions = new Map(
            tileSet.definitions.map((definition) => [definition.id, definition])
        )
        for (const locationId of Object.keys(parsed.placements)) map.location(locationId)
        this.variant = tileSet.variant(parsed)
        if (this.variant.locationIds)
            this.inPlayIds = new Set(this.variant.locationIds.map((id) => map.location(id).id))
        this.boardTiles = new Map(
            tileSet.boardTiles(parsed).map((tile) => [map.location(tile.locationId).id, tile])
        )
        const board = new Map(
            [...this.boardTiles.values()].map((tile): [string, TilePlacement] => [
                tile.locationId,
                {
                    pieceId: `${tileSet.manifest.id}/board/${tile.locationId}`,
                    definitionId: tile.definitionId,
                    rotation: tile.rotation
                }
            ])
        )
        for (const location of map.definition.locations) {
            const placement = parsed.placements[location.id] ?? board.get(location.id)
            if (placement) {
                const definition = definitions.get(placement.definitionId)
                assertExists(definition, 'Placed map tile requires a definition')
                this.tiles.set(location.id, {
                    face: withTrackStops(
                        definition.face,
                        placement.trackStops,
                        tileSet.trackStopRevenue,
                        placement.rotation
                    ),
                    rotation: placement.rotation,
                    placement
                })
            } else {
                const dealt = parsed.dealtRevenues?.[location.id]
                const face = dealt
                    ? withDealtRevenue(location.preprintedTile, dealt)
                    : location.preprintedTile
                this.tiles.set(location.id, { face, rotation: 0 })
            }
        }
    }
    tile(locationId: string): MapTile {
        const tile = this.tiles.get(locationId)
        assertExists(tile, `Unknown map location: ${locationId}`)
        return tile
    }
    /**
     * Whether the hex is on the board the game plays on: every hex of the map, unless the
     * variant's board prints only some (``TileSetVariant.locationIds``). Track never runs to a
     * hex off the board.
     */
    inPlay(locationId: string): boolean {
        return !this.inPlayIds || this.inPlayIds.has(locationId)
    }
    /**
     * The hex as the game's board prints it: the variant's terrain, without the border kinds it
     * omits, and under a board tile fixed, with the tile's stop group, no terrain of its own, and
     * only the homes printed on the tile's cities.
     */
    location(locationId: string): MapLocation {
        const known = this.printed.get(locationId)
        if (known) return known
        const boardTile = this.boardTiles.get(locationId)
        const location = boardPrinted(
            this.map.location(locationId),
            this.variant,
            boardTile && { ...boardTile, face: this.tile(locationId).face }
        )
        this.printed.set(locationId, location)
        return location
    }
    /** The homes the board prints, as ``RailwayMap.stationReservations`` on the game's board. */
    stationReservations(): StationReservation[] {
        return this.map.definition.locations.flatMap(({ id }) =>
            this.inPlay(id)
                ? (this.location(id).reservations ?? []).map((reservation) => ({
                      ...reservation,
                      locationId: id
                  }))
                : []
        )
    }
    /** The hex on the board beside this side, as the board prints it; none off the board. */
    neighbor(locationId: string, edge: TileEdge): MapLocation | undefined {
        const neighbor = this.map.neighbor(locationId, edge)
        return neighbor && this.inPlay(neighbor.id) ? this.location(neighbor.id) : undefined
    }
    /**
     * The hex on the board beside this side and its matching edge, when track may cross the side:
     * ``RailwayMap.across`` on the game's board.
     */
    across(
        locationId: string,
        edge: TileEdge
    ): { location: MapLocation; edge: TileEdge } | undefined {
        const neighbor = this.neighbor(locationId, edge)
        if (!neighbor) return undefined
        const opposite = rotateTileEdge(edge, 3)
        const impassable = (location: MapLocation, side: TileEdge) =>
            !!location.borders?.some(
                (border) => border.edge === side && border.kind === 'impassable'
            )
        if (impassable(this.location(locationId), edge) || impassable(neighbor, opposite))
            return undefined
        return { location: neighbor, edge: opposite }
    }
    connections(locationId: string): MapTrackConnection[] {
        const tile = this.tile(locationId)
        const face = rotateTileFace(tile.face, tile.rotation)
        const edges = new Set(
            face.paths.flatMap((path) =>
                path.endpoints.flatMap((endpoint) =>
                    endpoint.kind === 'edge' ? [endpoint.edge] : []
                )
            )
        )
        const connections: MapTrackConnection[] = []
        for (const edge of edges) {
            const crossing = this.across(locationId, edge)
            if (!crossing) continue
            const { location: neighbor, edge: neighborEdge } = crossing
            const adjacent = this.tile(neighbor.id)
            if (
                tilePathsAtEndpoint(rotateTileFace(adjacent.face, adjacent.rotation), {
                    kind: 'edge',
                    edge: neighborEdge
                }).length
            )
                connections.push({ edge, neighborLocationId: neighbor.id, neighborEdge })
        }
        return connections
    }
    validateStations(state: StationState, sharesFullCities = false): void {
        for (const station of state.stations) {
            if (station.status !== 'placed') continue
            const { locationId, nodeId, slot } = station.position
            const node = this.tile(locationId).face.nodes.find((node) => node.id === nodeId)
            assert(
                node?.kind === 'city' && slot < node.stationSlots + (sharesFullCities ? 1 : 0),
                'Station requires an existing city slot'
            )
        }
        for (const reservation of state.stationReservations) {
            const node = this.tile(reservation.locationId).face.nodes.find(
                (node) => node.id === reservation.nodeId
            )
            assert(node?.kind === 'city', 'Station reservation requires an existing city')
        }
    }
}

/** A map hex as a variant's board prints it; the map's own when the board prints it alike. */
function boardPrinted(
    location: MapLocation,
    { terrain, omittedBorderKinds = [] }: TileSetVariant,
    boardTile: (BoardTile & { face: TileFace }) | undefined
): MapLocation {
    const reprinted = !!terrain && Object.hasOwn(terrain, location.id)
    const omitted = !!location.borders?.some((border) => omittedBorderKinds.includes(border.kind))
    if (!boardTile && !reprinted && !omitted) return location
    const { terrain: printedTerrain, borders, stopGroup, reservations, ...rest } = location
    // A board tile covers the hex's own terrain, unless the board prints terrain for it.
    const boardTerrain = reprinted ? terrain[location.id] : boardTile ? undefined : printedTerrain
    const boardBorders = borders?.filter((border) => !omittedBorderKinds.includes(border.kind))
    const boardStopGroup = boardTile ? boardTile.stopGroup : stopGroup
    const boardReservations = boardTile
        ? reservations?.filter((reservation) =>
              boardTile.face.nodes.some(
                  (node) => node.id === reservation.nodeId && node.kind === 'city'
              )
          )
        : reservations
    return {
        ...rest,
        ...(boardTile ? { buildable: false } : {}),
        ...(boardTerrain ? { terrain: boardTerrain } : {}),
        ...(boardBorders?.length ? { borders: boardBorders } : {}),
        ...(boardStopGroup ? { stopGroup: boardStopGroup } : {}),
        ...(boardReservations?.length ? { reservations: boardReservations } : {})
    }
}

/** A printed face whose stops carry the revenue dealt onto them at setup. */
function withDealtRevenue(face: TileFace, revenue: TileRevenue): TileFace {
    return {
        ...face,
        nodes: face.nodes.map((node) => (node.kind === 'junction' ? node : { ...node, revenue }))
    }
}
