import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Clone } from 'typebox/value'
import {
    assert,
    assertExists,
    AxialCoordinates,
    createCoordinatedNode,
    deepFreeze,
    HexGrid,
    HexOrientation,
    type HexGridNode
} from '@tabletop/common'
import { TileEdge, TileFace, type ImmutableTileData } from '../tiles/tile.js'
import { CityReservation, type NeutralStation, type StationReservation } from './station.js'
import { assertTileTopology } from '../tiles/validation.js'
import { rotateTileEdge, tileEdgeDirection } from '../tiles/topology.js'

const Identifier = Type.String({ minLength: 1 })

export const MapLocation = Type.Object(
    {
        id: Identifier,
        coordinates: AxialCoordinates,
        name: Type.Optional(Identifier),
        preprintedTile: TileFace,
        buildable: Type.Boolean(),
        terrain: Type.Optional(
            Type.Object(
                {
                    cost: Type.Integer({ minimum: 0 }),
                    kinds: Type.Array(Identifier, { uniqueItems: true })
                },
                { additionalProperties: false }
            )
        ),
        borders: Type.Optional(
            Type.Array(
                Type.Object(
                    {
                        edge: TileEdge,
                        kind: Type.Union([
                            Type.Literal('impassable'),
                            Type.Literal('water'),
                            Type.Literal('mountain'),
                            /** A passable political border, such as a country's, drawn only. */
                            Type.Literal('province'),
                            /**
                             * A political border new track may not run to unless the title's
                             * ``TrackRules.crossesPoliticalBorder`` allows it, as 1880 Romania's
                             * pre-1919 border in phase A (§VII.3.1). Track across it, once laid,
                             * carries routes like any other.
                             */
                            Type.Literal('political'),
                            /**
                             * A side no track connects across while it stands, as 1839's red
                             * barriers until light red (§12), though track may run to it on
                             * either side alone.
                             */
                            Type.Literal('barrier')
                        ]),
                        cost: Type.Optional(Type.Integer({ minimum: 0 }))
                    },
                    { additionalProperties: false }
                )
            )
        ),
        reservations: Type.Optional(Type.Array(CityReservation)),
        /**
         * Stops sharing a stop group count as one stop; a route may visit only one. A group is
         * several locations, or the separate stops of one location.
         */
        stopGroup: Type.Optional(Identifier),
        upgradeLabels: Type.Optional(
            Type.Array(
                Type.Object(
                    {
                        color: Identifier,
                        /** Absent when the hex's tiles carry no label from this colour on. */
                        label: Type.Optional(Identifier)
                    },
                    { additionalProperties: false }
                )
            )
        ),
        markers: Type.Optional(
            Type.Array(
                Type.Object(
                    {
                        id: Identifier,
                        label: Identifier,
                        description: Identifier,
                        /** How many times the marker's symbol is printed, such as two ports. */
                        count: Type.Optional(Type.Integer({ minimum: 1 })),
                        privateCompanyId: Type.Optional(Identifier)
                    },
                    { additionalProperties: false }
                )
            )
        )
    },
    { additionalProperties: false }
)
export type MapLocation = ImmutableTileData<Type.Static<typeof MapLocation>>
/** A hex's printed terrain: what a first tile there costs, and the kinds of terrain it shows. */
export type MapTerrain = NonNullable<MapLocation['terrain']>
/** A border printed along one side of a hex. */
export type MapBorder = NonNullable<MapLocation['borders']>[number]
export type MapBorderKind = MapBorder['kind']

/** Whether no track connects across a side with a border of this kind. */
export function closesSide(kind: MapBorderKind): boolean {
    return kind === 'impassable' || kind === 'barrier'
}

export const RailwayMapDefinition = Type.Object(
    {
        id: Identifier,
        name: Identifier,
        orientation: Type.Enum(HexOrientation),
        locations: Type.Array(MapLocation, { minItems: 1 })
    },
    { additionalProperties: false }
)
export type RailwayMapDefinition = ImmutableTileData<Type.Static<typeof RailwayMapDefinition>>
const MapValidator = Compile(RailwayMapDefinition)

export class RailwayMap {
    readonly definition: RailwayMapDefinition
    readonly preprintedTiles: Readonly<Record<string, TileFace>>
    readonly markedPrivateIds: readonly string[]
    /** The stations that fill a city space without closing it, such as 1882's (§11.1). */
    readonly neutralStations: readonly NeutralStation[]
    readonly replaceableCompanyIds: readonly string[]
    private readonly locationsById: Map<string, MapLocation>
    private readonly grid: HexGrid<HexGridNode & { locationId: string }>

    constructor(
        value: RailwayMapDefinition,
        {
            neutralStations = [],
            replaceableCompanyIds = []
        }: {
            neutralStations?: readonly NeutralStation[]
            replaceableCompanyIds?: readonly string[]
        } = {}
    ) {
        assert(MapValidator.Check(value), 'Invalid railway map schema')
        this.neutralStations = Object.freeze([...neutralStations])
        this.replaceableCompanyIds = Object.freeze([...replaceableCompanyIds])
        this.definition = Clone(value)
        deepFreeze(this.definition)
        this.locationsById = new Map()
        this.grid = new HexGrid({ hexDefinition: { orientation: value.orientation } })
        const groups = this.definition.locations.flatMap((location) =>
            location.stopGroup ? [location] : []
        )
        for (const location of groups)
            assert(
                groups.filter((other) => other.stopGroup === location.stopGroup).length > 1 ||
                    location.preprintedTile.nodes.filter((node) => node.kind !== 'junction')
                        .length > 1,
                `Stop group ${location.stopGroup} needs more than one stop`
            )
        for (const location of this.definition.locations) {
            assert(!this.locationsById.has(location.id), `Duplicate map location: ${location.id}`)
            assert(
                Number.isInteger(location.coordinates.q) &&
                    Number.isInteger(location.coordinates.r),
                'Map coordinates must be integral'
            )
            assert(
                !this.grid.nodeAt(location.coordinates),
                `Duplicate map coordinates: ${location.id}`
            )
            assertTileTopology(location.preprintedTile)
            for (const reservation of location.reservations ?? []) {
                assert(
                    location.preprintedTile.nodes.some(
                        (node) => node.id === reservation.nodeId && node.kind === 'city'
                    ),
                    'Reservation requires a city'
                )
            }
            const markerIds = (location.markers ?? []).map((marker) => marker.id)
            assert(new Set(markerIds).size === markerIds.length, 'Duplicate map marker')
            const edges = (location.borders ?? []).map((border) => border.edge)
            assert(new Set(edges).size === edges.length, 'Duplicate map border')
            this.locationsById.set(location.id, location)
            this.grid.setNode({
                ...createCoordinatedNode(location.coordinates),
                locationId: location.id
            })
        }
        this.preprintedTiles = Object.freeze(
            Object.fromEntries(
                this.definition.locations.map((location) => [location.id, location.preprintedTile])
            )
        )
        this.markedPrivateIds = Object.freeze([
            ...new Set(
                this.definition.locations.flatMap((location) =>
                    (location.markers ?? []).flatMap((marker) => marker.privateCompanyId ?? [])
                )
            )
        ])
    }

    reservedLocationIds(companyId: string): string[] {
        return this.definition.locations
            .filter((location) =>
                location.reservations?.some((reservation) => reservation.companyId === companyId)
            )
            .map((location) => location.id)
    }
    stationReservations(): StationReservation[] {
        return this.definition.locations.flatMap((location) =>
            (location.reservations ?? []).map((reservation) => ({
                ...reservation,
                locationId: location.id
            }))
        )
    }
    location(id: string): MapLocation {
        const location = this.locationsById.get(id)
        assertExists(location, `Unknown map location: ${id}`)
        return location
    }

    placeName(id: string): string {
        return this.location(id).name ?? id
    }

    neighbor(id: string, edge: TileEdge): MapLocation | undefined {
        const node = this.grid.neighborAt(
            this.location(id).coordinates,
            tileEdgeDirection(edge, this.definition.orientation)
        )
        return node ? this.locationsById.get(node.locationId) : undefined
    }

    // The neighbor and its matching edge, when track may cross this side.
    across(id: string, edge: TileEdge): { location: MapLocation; edge: TileEdge } | undefined {
        const neighbor = this.neighbor(id, edge)
        if (!neighbor) return undefined
        const opposite = rotateTileEdge(edge, 3)
        if (
            this.location(id).borders?.some(
                (border) => border.edge === edge && closesSide(border.kind)
            ) ||
            neighbor.borders?.some((border) => border.edge === opposite && closesSide(border.kind))
        )
            return undefined
        return { location: neighbor, edge: opposite }
    }
}

/**
 * Which lines of hexes a map's letters name: a flat map's columns and a pointy map's rows unless
 * the board prints them the other way, as some flat maps letter their rows.
 */
export type HexLetterLines = 'columns' | 'rows'

/**
 * Numbers counting the hexes one after another along each lettered line, as 1848's board does,
 * rather than every other number. Alternate lines begin half a hex further in; the first line
 * does when it is indented.
 */
export type ConsecutiveHexNumbers = { firstLineIndented: boolean }

export function letterNumberHexCoordinates(
    id: string,
    orientation: HexOrientation,
    numberOffset: number,
    letters: HexLetterLines = orientation === HexOrientation.Flat ? 'columns' : 'rows',
    consecutive?: ConsecutiveHexNumbers
): AxialCoordinates {
    const match = /^([A-Z]+)(\d+)$/.exec(id)
    assertExists(match, `Invalid letter-number coordinate: ${id}`)
    const letter =
        [...match[1]].reduce((total, character) => total * 26 + character.charCodeAt(0) - 64, 0) - 1
    const printed = Number(match[2])
    const indented = consecutive && (letter % 2 === 0) === consecutive.firstLineIndented
    const number = (consecutive ? 2 * printed - (indented ? 0 : 1) : printed) - numberOffset
    const flat = orientation === HexOrientation.Flat
    // Straight lines of hexes (flat columns, pointy rows) are numbered by one axis; the zigzag
    // lines across them number every other hex.
    const [straight, zigzag] =
        flat === (letters === 'columns') ? [letter, number] : [number, letter]
    const other = (zigzag - straight) / 2
    assert(Number.isInteger(other), `Invalid coordinate parity: ${id}`)
    return flat ? { q: straight, r: other } : { q: other, r: straight }
}

export function createLetterNumberLocationFactory(options: {
    orientation: HexOrientation
    numberOffset: number
    letters?: HexLetterLines
    consecutive?: ConsecutiveHexNumbers
    fixedColors: readonly string[]
    names: Readonly<Record<string, string>>
    /**
     * A company id reserving every city of a location, or companies each reserving one city
     * node.
     */
    homes: Readonly<Record<string, string | CityReservation | readonly CityReservation[]>>
    markers: Readonly<Record<string, NonNullable<MapLocation['markers']>>>
}) {
    return (
        ids: string,
        preprintedTile: TileFace,
        details: Partial<
            Pick<MapLocation, 'terrain' | 'upgradeLabels' | 'borders' | 'stopGroup'>
        > = {}
    ): MapLocation[] =>
        ids.split(' ').map((id) => ({
            id,
            coordinates: letterNumberHexCoordinates(
                id,
                options.orientation,
                options.numberOffset,
                options.letters,
                options.consecutive
            ),
            preprintedTile,
            buildable: !options.fixedColors.includes(preprintedTile.color),
            ...details,
            ...(options.names[id] ? { name: options.names[id] } : {}),
            ...(options.homes[id]
                ? { reservations: homeReservations(options.homes[id], preprintedTile) }
                : {}),
            ...(options.markers[id] ? { markers: options.markers[id] } : {})
        }))
}

function homeReservations(
    home: string | CityReservation | readonly CityReservation[],
    tile: TileFace
): CityReservation[] {
    if (typeof home !== 'string')
        return 'companyId' in home ? [{ ...home }] : home.map((reservation) => ({ ...reservation }))
    const cities = tile.nodes.filter((node) => node.kind === 'city')
    assert(cities.length > 0, 'A home requires a city')
    return cities.map((node) => ({ companyId: home, nodeId: node.id }))
}
