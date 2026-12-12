import { DefaultTerrainIcons, type TerrainIconName } from './terrainIcons.js'
import { bonusArrowBounds, drawBonusArrow, type DrawnBonusArrow } from './bonusArrows.js'
import type {
    MapViewDefinition,
    OffboardNameStyle,
    StationAppearance,
    SymbolPosition
} from './stationPresentation.js'
import {
    assert,
    assertExists,
    calculateHexGeometry,
    ClockwiseFlatHexDirections,
    ClockwisePointyHexDirections,
    HexOrientation,
    type AxialCoordinates,
    type BoundingBox,
    type Point
} from '@tabletop/common'
import {
    TileEdges,
    tileEdgeDirection,
    rotateTileEdge,
    rotateTileFace,
    RailwayMapState,
    type RevenueCenter,
    type RoutePath,
    type StationPosition,
    type StationReservation,
    type RailwayMap,
    type MapLocation,
    type TileEdge,
    type TileFace,
    type TileRotation,
    type TileSet,
    type TileInventory,
    type LocationMarker,
    type Station
} from '@tabletop/18xx'
import {
    createTileDrawing,
    type TileLayout,
    DefaultCitySlotRadius,
    TileRadius,
    type TileDrawing,
    type TileDrawnPath
} from '../tiles/tileDrawing.js'
import { placedTileLayout } from '../tiles/standardTileLayouts.js'
import type { TileSymbolName } from '../tiles/tileSymbols.js'
import { tilePathPoint } from '../tiles/tileTrackGeometry.js'

export type MapSelection =
    | { kind: 'hex'; locationId: string }
    | { kind: 'path'; locationId: string; pathId: string }
    | { kind: 'node'; locationId: string; nodeId: string }
    | { kind: 'slot'; locationId: string; nodeId: string; slot: number }

export type MapToken = StationPosition &
    StationAppearance & {
        id: string
        /** A neutral station a company's station may take the place of, as 1839's government's. */
        replaceable?: true
    }
export type MapRoute = {
    id: string
    color: string
    segments: readonly RoutePath[]
    /** Track the route runs on past its counted stops for an interconnection, drawn dashed. */
    extension?: readonly RoutePath[]
    /** The printed bonus arrows paying the route, outlined in its colour. */
    bonusArrowIds?: readonly string[]
    /** The route being drawn: shown over the others, which fade. */
    chosen?: true
    /** Where a route that has no track yet starts, marked in its colour. */
    start?: RevenueCenter
}

/** Every piece of track a route draws: its own and its extension's. */
export function mapRouteTrack(route: MapRoute): readonly RoutePath[] {
    return [...route.segments, ...(route.extension ?? [])]
}
export function routeLocationIds(
    routes: readonly MapRoute[],
    {
        map,
        joinedEdges = {},
        splitHexes = {}
    }: Pick<MapViewDefinition, 'map' | 'joinedEdges' | 'splitHexes'>
): string[] {
    const sideOf = (locationId: string, edges: readonly TileEdge[]): readonly TileEdge[] => {
        const side = splitHexes[locationId]
        if (!side) return TileEdges
        return TileEdges.filter((edge) =>
            edges.some((reached) => side.includes(reached) === side.includes(edge))
        )
    }
    const pending = routes.flatMap((route) => [
        ...(route.start ? [{ locationId: route.start.locationId, edges: TileEdges }] : []),
        ...mapRouteTrack(route).map(({ locationId, pathId }) => {
            if (!splitHexes[locationId]) return { locationId, edges: TileEdges }
            const path = map
                .location(locationId)
                .preprintedTile.paths.find((candidate) => candidate.id === pathId)
            assertExists(path, `A split hex's route runs on its printed track: ${pathId}`)
            const edges = path.endpoints.flatMap((endpoint) =>
                endpoint.kind === 'edge' ? [endpoint.edge] : []
            )
            return { locationId, edges: sideOf(locationId, edges) }
        })
    ])
    const reached = new Map<string, Set<TileEdge>>()
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
        const { locationId, edges } = next
        const known = reached.get(locationId) ?? new Set<TileEdge>()
        reached.set(locationId, known)
        const fresh = edges.filter((edge) => !known.has(edge))
        fresh.forEach((edge) => known.add(edge))
        for (const edge of fresh.filter((edge) => joinedEdges[locationId]?.includes(edge))) {
            const neighborId = map.neighbor(locationId, edge)?.id
            if (neighborId)
                pending.push({
                    locationId: neighborId,
                    edges: sideOf(neighborId, [rotateTileEdge(edge, 3)])
                })
        }
    }
    return [...reached.keys()]
}
/**
 * A presentation-only relocation of an untiled hex, for boards whose print rearranges cells.
 * ``at`` moves the hex to another grid cell; ``edges`` remaps the preprinted track's edges to the
 * printed ones (same path ids, so routes still resolve); ``hidden`` draws nothing for the hex.
 */
export type MapPlacement = {
    at?: AxialCoordinates
    edges?: Readonly<Record<number, number>>
    hidden?: boolean
}

/** A line the board prints on a hex, in the hex's own coordinates. */
export type PrintedLine = {
    d: string
    color: string
    width: number
    /** Points along the line, which marks placed in its hex keep clear of. */
    points?: readonly Point[]
}

export type MapMarkerArt =
    | { imageUrl: string }
    /** A symbol on a disc, low in the hex or ``at`` a point from its centre, on any tile laid there. */
    | { tileSymbol: TileSymbolName; at?: Point }
    /** Not drawn, where the location's name or artwork already says it. */
    | { hidden: true }
    /**
     * Two linked circles after the marker's label, low in the hex or ``above`` its stops and name,
     * and on any tile laid there when ``onTile``, for a marker that outlasts the print.
     */
    | { localLine: true; above?: true; onTile?: true }
    /** The same, ``at`` a point from the hex's centre where the print is too busy for either. */
    | { localLine: true; at: Point }
    /** The marker's label, large in the centre of an unbuilt hex. */
    | { centeredLabel: true }
    /** The marker's label under an unbuilt hex's terrain cost, such as a lower cost it prints. */
    | { terrainNote: true }
    /** The marker's label as a printed note across an unbuilt hex's lower half, such as a reservation. */
    | { notice: true }
    /**
     * The marker's label, or its own ``lines``, at a point from the hex's centre, clear of its
     * track; ``offHex`` when that point is on the table beside the hex, not on the hex's colour.
     */
    | { note: { at: Point; fontSize: number; lines?: readonly string[]; offHex?: true } }
    /** A ring around the hex's towns, drawn as dots, as a medium city is printed. */
    | { townRing: true }
    /**
     * The marker's label as a badge beneath the hex's revenue, such as a route bonus; arrows
     * point the badge both ways, as for an east–west bonus.
     */
    | { revenueBadge: true; arrows?: true }
    /**
     * The marker's label boxed where the hex's revenue stands, for a value no number states; its
     * own ``lines`` for a longer one, and ``at`` a point from the hex's centre, as where an
     * off-board spans two hexes.
     */
    | { revenueBox: true; lines?: readonly string[]; at?: Point }
    /**
     * The marker's symbol, once per count, at revenue size in the clear corner farthest from the
     * hex's revenue, unless the tile prints it.
     */
    | { revenueSymbol: TileSymbolName }
    /**
     * A value in front of the hex's staged values, boxed as if printed there, with a caption
     * above it, such as a value that holds only until an event.
     */
    | { revenueLead: { amount: number; caption: string } }
    /**
     * A token placed during play, drawn whole: in the clear corner farthest from the hex's
     * revenue, in its centre, or over a symbol the hex shows, in place of every copy of it (in a
     * corner where it shows none). A company's own token names the company, so it draws as the
     * company's token does everywhere else, logo or initials as the player chose.
     */
    | { token: MarkerToken }
    | { stationOutline: { stationId: string; color: string } }

/**
 * Where a token goes: a clear corner, the centre, over a symbol, at a point, or at the clear spot
 * nearest a point, such as the side of the hex the board prints it on, which a laid tile's track
 * may push it from.
 */
export type TokenPlacement =
    'corner' | 'centre' | { covers: TileSymbolName } | { at: Point } | { near: Point }
/** A placed token's art: its own image, or the token of the company it names. */
export type MarkerToken = { place: TokenPlacement; tab?: TokenTab; outline?: string } & (
    { imageUrl: string } | { companyId: string }
)
/** A tab tucked behind a token's right side, such as a bonus marker that moves between tokens. */
export type TokenTab = { label: string; caption: string; fill?: string; left?: true }

export type RevenueAnnotation = { markerId: string; label: string; x: number; y: number } & (
    | { kind: 'badge'; width: number; height: number; arrows: boolean }
    | { kind: 'box'; width: number; height: number; lines: readonly string[] }
    | { kind: 'symbol'; symbol: TileSymbolName; radius: number }
    | {
          kind: 'token'
          appearance: StationAppearance
          radius: number
          tab?: TokenTab
          outline?: string
      }
    | { kind: 'caption'; caption: string }
)
type RevenueBadge = Extract<RevenueAnnotation, { kind: 'badge' }>
type RevenueCaption = Extract<RevenueAnnotation, { kind: 'caption' }>
const RevenueRadius = 8.7
/** The height of each line of a revenue box, whose text is 8 units. */
const BoxLineHeight = 10
const TokenRadius = 10.5
const DefaultBorderWidths: Readonly<Record<string, number>> = { impassable: 5 }
const DefaultPrintedUpgradeLabels: readonly string[] = ['X', 'T']
/** Where a printed upgrade label stands, left of the hex's stops, wherever that is clear. */
const UpgradeLabelHome: Point = { x: -30, y: 0 }
const PrintedUpgradeLabelColors: readonly string[] = ['yellow', 'green']

/**
 * The upgrade labels a hex prints beside its stops while untiled or yellow, other than any its
 * face prints already.
 */
function printedUpgradeLabelsOf(
    location: MapLocation,
    face: TileFace,
    placed: boolean,
    shown: readonly string[]
): string[] {
    if (placed && face.color !== 'yellow') return []
    return (location.upgradeLabels ?? []).flatMap(({ color, label }) =>
        label &&
        PrintedUpgradeLabelColors.includes(color) &&
        shown.includes(label) &&
        !face.labels.includes(label)
            ? [label]
            : []
    )
}
export const TokenTabReach = 18
// Between a station circle and the baseline of the name curved over it.
const NameArcGap = 2.2
const NameArcCapHeight = 4.6
const TrackHalfWidth = 4.6
// A revenue with a badge beneath it rises to leave a gap between them.
const BadgeLift = 3
const LocalLineHalfHeight = 3.5
const LocalLineClearance = 3

export type MapDrawnLocation = {
    location: MapLocation
    center: Point
    face: TileFace
    rotation: TileRotation
    placed: boolean
    /** The ground the board prints the untiled hex in, in place of its tile colour. */
    tint?: string
    /** Upgrade labels printed beside the hex's stops until its green tile, such as X. */
    upgradeLabels: readonly string[]
    /** Where they print: left of the stops, or the nearest spot clear of the track laid there. */
    upgradeLabelPosition: Point
    /** True for a presentation placement that hides the hex entirely. */
    hidden: boolean
    /**
     * The hex takes no part in this game: off the board a tile set variant prints, or marked by
     * a board tile. It draws nothing, and the map's bounds leave it out.
     */
    outOfPlay: boolean
    markerArt: Readonly<Record<string, MapMarkerArt>>
    /** Whether the hex's towns are ringed, as a medium city is printed. */
    townRing: boolean
    /** Lines printed on the hex until a tile covers it, such as a river. */
    printedLines: readonly PrintedLine[]
    drawing: TileDrawing
    borders: readonly {
        start: Point
        end: Point
        border: NonNullable<MapLocation['borders']>[number]
    }[]
    outline: readonly HexSegment[]
    /** Edges shared with hexes printed as the same area. */
    joints: readonly HexSegment[]
    /** Edges between two different offboard areas. */
    divisions: readonly HexSegment[]
    revenueAnnotations: readonly RevenueAnnotation[]
    nameShown: boolean
    /** Baseline of the name's first line. */
    nameBaseline: Point
    /** The name's lines where it prints straight. */
    nameRows: readonly string[]
    /** An offboard's own type for its name, where the view sets one. */
    nameStyle?: OffboardNameStyle
    /**
     * True where the title places a city or town's name itself rather than across the top. An
     * offboard's name is never curved, so it keeps the plain style wherever it is placed.
     */
    namePlaced: boolean
    /**
     * The circles curved names follow, where the style curves them: a lone city's name, or each
     * city's own name. Each is centred over the top of its city, or under the foot when
     * ``below``, turned ``rotation`` degrees clockwise off any track and spanning ``span``
     * radians. ``radius`` is the text's baseline.
     */
    nameArcs: readonly NameArc[]
    /** Centre of the printed terrain cost row: below the hex's stops, or mid-hex. */
    terrainPosition: Point
    /** Whether the terrain cost stands under its symbols rather than after them. */
    terrainCostBelow?: true
    /** Whether the terrain symbols stand under the cost, the position being the cost's. */
    terrainSymbolsBelow?: true
    /** Whether the location's terrain cost is drawn: on the printed hex, or kept on a laid tile. */
    terrainShown: boolean
    /** Height of a local line drawn ``above``: over the hex's stops and any name curved on them. */
    localLineAboveY?: number
    /** Where an ``onTile`` local line stands once a tile is laid, clear of that tile. */
    localLineOnTile?: Point
}
export type NameArc = {
    text: string
    center: Point
    radius: number
    rotation: number
    span: number
    below: boolean
}
export type HexSegment = { start: Point; end: Point }
export type BoardArtwork = {
    backgroundColor?: string
    imageUrl: string
    width: number
    height: number
    origin: Point
    scale: number
}

export function mapViewport(
    scene: MapDrawing,
    hexDiameter: number,
    artwork?: BoardArtwork,
    extents: readonly BoundingBox[] = []
) {
    const scale = artwork?.scale ?? hexDiameter / 100
    const bounds = artwork
        ? {
              x: -artwork.origin.x / scale,
              y: -artwork.origin.y / scale,
              width: artwork.width / scale,
              height: artwork.height / scale
          }
        : extents.reduce(enclosingBounds, scene.bounds)
    return { bounds, scale, width: bounds.width * scale, height: bounds.height * scale }
}

export type MapViewport = ReturnType<typeof mapViewport>

export function viewportRect(viewport: MapViewport, rect: BoundingBox): BoundingBox {
    return {
        x: (rect.x - viewport.bounds.x) * viewport.scale,
        y: (rect.y - viewport.bounds.y) * viewport.scale,
        width: rect.width * viewport.scale,
        height: rect.height * viewport.scale
    }
}

/** Share of the viewport's area the hexes span; above 1 where artwork crops the map. */
export function mapShareOfViewport(scene: MapDrawing, viewport: MapViewport) {
    const { bounds } = scene
    return (bounds.width * bounds.height) / (viewport.bounds.width * viewport.bounds.height)
}

function enclosingBounds(first: BoundingBox, second: BoundingBox): BoundingBox {
    const x = Math.min(first.x, second.x)
    const y = Math.min(first.y, second.y)
    return {
        x,
        y,
        width: Math.max(first.x + first.width, second.x + second.width) - x,
        height: Math.max(first.y + first.height, second.y + second.height) - y
    }
}

/**
 * The laid tiles beside a location, which cover what it prints past its sides onto the board
 * there, as the spikes from 1822's London.
 */
export function laidNeighbors(
    scene: Pick<MapDrawing, 'map' | 'locations'>,
    entry: MapDrawnLocation
): MapDrawnLocation[] {
    const neighborIds = TileEdges.flatMap(
        (edge) => scene.map.neighbor(entry.location.id, edge)?.id ?? []
    )
    return scene.locations.filter(
        (other) => other.placed && neighborIds.includes(other.location.id)
    )
}

export type MapDrawing = {
    map: RailwayMap
    locations: readonly MapDrawnLocation[]
    bonusArrows: readonly DrawnBonusArrow[]
    bounds: BoundingBox
    /** Printed before terrain costs, such as ¥. */
    terrainCostPrefix: string
    /** The icon each terrain kind draws. */
    terrainIcons: Readonly<Record<string, TerrainIconName>>
    /** Hexside border widths by kind, where the view sets one. */
    borderWidths: Readonly<Record<string, number>>
    printedReservations: NonNullable<MapViewDefinition['printedReservations']>
    greyNonHomeReservations?: true
    sharedStations: NonNullable<MapViewDefinition['sharedStations']>
    watermark?: MapViewDefinition['watermark']
}

function remapFaceEdges(face: TileFace, edges: Readonly<Record<number, number>>): TileFace {
    return {
        ...face,
        paths: face.paths.map((path) => {
            const remap = (endpoint: (typeof path.endpoints)[number]) =>
                endpoint.kind === 'edge' && edges[endpoint.edge] !== undefined
                    ? { ...endpoint, edge: edges[endpoint.edge] as typeof endpoint.edge }
                    : endpoint
            return {
                ...path,
                endpoints: [remap(path.endpoints[0]), remap(path.endpoints[1])] as const
            }
        })
    }
}

export function locationMarkerName(
    view: Pick<MapViewDefinition, 'locationMarkerNames'>,
    kind: string
): string {
    const name = view.locationMarkerNames?.[kind]
    assertExists(name, `The map view names ${kind} markers`)
    return name
}

/** The cities holding more stations than they have spaces, as `locationId nodeId`. */
export function overfullCityKeys(
    stations: readonly Station[],
    mapState: Pick<RailwayMapState, 'tile'>
): string[] {
    return stations.flatMap((station) => {
        if (station.status !== 'placed' || !station.position.slot) return []
        const { locationId, nodeId, slot } = station.position
        const node = mapState.tile(locationId).face.nodes.find((entry) => entry.id === nodeId)
        return node?.kind === 'city' && slot >= node.stationSlots ? [`${locationId} ${nodeId}`] : []
    })
}

type DrawnLocationEntry = { key: string; entry: MapDrawnLocation }
/** The locations of each drawing, with what each was drawn from, for a later drawing to reuse. */
const drawnLocations = new WeakMap<
    MapDrawing,
    {
        map: RailwayMap
        view: object
        tileSet: TileSet | undefined
        variantId: string | undefined
        entries: ReadonlyMap<string, DrawnLocationEntry>
    }
>()

/**
 * The map as drawn from its tiles and markers; given an earlier drawing of the same map and view,
 * it redraws only the locations whose tiles, markers or cities changed.
 */
export function createMapDrawing(
    map: RailwayMap,
    supply?: {
        tileSet: TileSet
        inventory: TileInventory
        markers?: readonly Pick<LocationMarker, 'kind' | 'locationId'>[]
        liftedPrivateBlocks?: readonly string[]
        overfullCities?: readonly string[]
    },
    view: Pick<
        MapViewDefinition,
        | 'layouts'
        | 'markerArt'
        | 'locationMarkerArt'
        | 'printedLines'
        | 'placements'
        | 'joinedEdges'
        | 'splitHexes'
        | 'joinedTileEdges'
        | 'drawnLast'
        | 'locationMarkerNames'
        | 'hideLocationNames'
        | 'boardTiles'
        | 'labelsReplaceNames'
        | 'drawingStyle'
        | 'revenueStageLabels'
        | 'revenueStageCaptions'
        | 'revenueStageCaptionColors'
        | 'revenueStack'
        | 'terrainCostPrefix'
        | 'terrainIcons'
        | 'borderWidths'
        | 'printedReservations'
        | 'greyNonHomeReservations'
        | 'sharedStations'
        | 'watermark'
        | 'namePositions'
        | 'nameOffsets'
        | 'cityNames'
        | 'namesBelow'
        | 'nameTurns'
        | 'nameClearances'
        | 'symbolPositions'
        | 'nameLines'
        | 'offboardNames'
        | 'nameStyles'
        | 'sharedCityLayouts'
        | 'terrainPositions'
        | 'terrainCostsBelow'
        | 'terrainSymbolsBelow'
        | 'terrainKeptOnTiles'
        | 'bonusArrows'
        | 'locationTints'
        | 'printedUpgradeLabels'
    > &
        Partial<Pick<MapViewDefinition, 'stations'>> = {},
    previous?: MapDrawing
): MapDrawing {
    const {
        layouts = {},
        markerArt: sharedMarkerArt = {},
        locationMarkerArt = {},
        stations = {},
        printedLines = {},
        placements = {},
        joinedEdges = {},
        joinedTileEdges = {},
        drawnLast = [],
        splitHexes = {},
        locationMarkerNames = {},
        hideLocationNames,
        boardTiles = {},
        labelsReplaceNames,
        drawingStyle,
        revenueStageLabels,
        revenueStageCaptions,
        revenueStageCaptionColors,
        revenueStack,
        terrainCostPrefix = '',
        terrainIcons = DefaultTerrainIcons,
        borderWidths: viewBorderWidths = {},
        printedReservations = [],
        greyNonHomeReservations,
        sharedStations = {},
        watermark,
        namePositions = {},
        nameOffsets = {},
        cityNames = {},
        namesBelow = [],
        nameTurns = {},
        nameClearances = {},
        symbolPositions = {},
        nameLines = {},
        offboardNames,
        nameStyles = {},
        sharedCityLayouts = {},
        terrainPositions = {},
        terrainCostsBelow = [],
        terrainSymbolsBelow = [],
        terrainKeptOnTiles = false,
        bonusArrows = [],
        locationTints = {},
        printedUpgradeLabels = DefaultPrintedUpgradeLabels
    } = view
    const mapState = supply ? new RailwayMapState(map, supply.tileSet, supply.inventory) : undefined
    const placedMarkers = (locationId: string) =>
        (supply?.markers ?? [])
            .filter((marker) => marker.locationId === locationId)
            .map((marker) => {
                const name = locationMarkerName({ locationMarkerNames }, marker.kind)
                return { id: marker.kind, label: name, description: name }
            })
    const liftedPrivateBlocks = supply?.liftedPrivateBlocks ?? []
    const blockLifted = (marker: NonNullable<MapLocation['markers']>[number]) =>
        !!marker.privateCompanyId && liftedPrivateBlocks.includes(marker.privateCompanyId)
    // Each hex as the game's board prints it, which a tile set variant may reprint.
    const boardLocations = mapState
        ? map.definition.locations.map((location) => mapState.location(location.id))
        : map.definition.locations
    const drawingOrder = [
        ...boardLocations.filter((location) => !drawnLast.includes(location.id)),
        ...boardLocations.filter((location) => drawnLast.includes(location.id))
    ]
    const drawLocation = (printed: MapLocation): MapDrawnLocation => {
        const markerArt = { ...sharedMarkerArt, ...locationMarkerArt[printed.id] }
        const placed = placedMarkers(printed.id)
        const marked =
            placed.length || printed.markers?.some(blockLifted)
                ? {
                      ...printed,
                      markers: [
                          ...(printed.markers ?? []).filter((marker) => !blockLifted(marker)),
                          ...placed
                      ]
                  }
                : printed
        const tile = mapState?.tile(marked.id)
        const placement = tile?.placement
        const boardTile = placement ? boardTiles[placement.definitionId] : undefined
        const tileName = boardTile?.name
        const location = tileName ? { ...marked, name: tileName } : marked
        const namePosition = boardTile?.namePosition ?? namePositions[location.id]
        const outOfPlay = !!boardTile?.outOfPlay || !(mapState?.inPlay(location.id) ?? true)
        const relocation = placement ? undefined : placements[location.id]
        const leads = revenueLeads(location.markers ?? [], markerArt)
        const printedFace = withRevenueLeads(
            relocation?.edges
                ? remapFaceEdges(tile?.face ?? location.preprintedTile, relocation.edges)
                : (tile?.face ?? location.preprintedTile),
            leads
        )
        const sharedCityIds = printedFace.nodes
            .map((node) => node.id)
            .filter((id) => supply?.overfullCities?.includes(`${location.id} ${id}`))
        const face = withSharedCities(printedFace, sharedCityIds)
        const rotation = tile?.rotation ?? 0
        const layout = withSharedCityLayouts(
            placement ? placedTileLayout(layouts, placement.definitionId) : layouts[location.id],
            sharedCityIds.map(
                (id) => sharedCityLayouts[placement ? placement.definitionId : location.id]?.[id]
            )
        )
        const separatedTowns =
            face.nodes.length > 1 &&
            face.paths.length === 0 &&
            face.nodes.every((node) => node.kind === 'town')
        const tileLayout =
            layout ??
            (separatedTowns
                ? {
                      nodePositions: Object.fromEntries(
                          face.nodes.map((node, index) => [
                              node.id,
                              { x: (index - (face.nodes.length - 1) / 2) * 30, y: 0 }
                          ])
                      )
                  }
                : {})
        const nameShown =
            !outOfPlay &&
            hideLocationNames !== true &&
            !hideLocationNames?.includes(location.id) &&
            !(labelsReplaceNames && face.labels.length) &&
            (!placement || !!tileName) &&
            !!location.name
        const nameStyle =
            nameStyles[location.id] ??
            (face.nodes.length &&
            (face.color === 'red' || face.nodes.every((node) => node.kind === 'offboard'))
                ? offboardNames
                : undefined)
        const nameScale = (nameStyle?.fontSize ?? NameFontSize) / NameFontSize
        const nameOffset = nameOffsets[location.id]
        const nameBaseline = namePosition ?? {
            x: nameOffset?.x ?? 0,
            y: -35 + (nameOffset?.y ?? 0)
        }
        const nameRows = nameLines[location.id] ?? splitName(location.name ?? '', 18 / nameScale)
        const townRing = (location.markers ?? []).some((marker) => {
            const art = markerArt[marker.id]
            return !!art && 'townRing' in art
        })
        // A ringed town stays the printed dot on the tiles laid over it.
        const locationStyle = townRing ? { ...drawingStyle, townDots: true } : drawingStyle
        let unannotatedDrawing: TileDrawing | undefined
        const stopDrawing = () =>
            (unannotatedDrawing ??= createTileDrawing(
                face,
                map.definition.orientation,
                rotation,
                tileLayout,
                locationStyle
            ))
        const terrainRowOf = (tileDrawing: TileDrawing): Point =>
            terrainPositions[location.id] ?? {
                x: 0,
                y: terrainY(tileDrawing, face, map.definition.orientation)
            }
        const [loneNode, ...otherNodes] = face.nodes
        const ownCityNames = cityNames[location.id]
        const arcAround = (text: string, center: Point, obstacles: readonly Point[] = []) =>
            arcAroundCity({
                name: text,
                clearance:
                    nameClearances[location.id] ??
                    (drawingStyle?.citySlotRadius ?? DefaultCitySlotRadius) + NameArcGap,
                below: namesBelow.includes(location.id),
                fixedTurn: nameTurns[location.id],
                paths: stopDrawing().paths,
                symbols: symbolPoints(symbolPositions[location.id]),
                center,
                obstacles
            })
        const nameArcs =
            !nameShown || !location.name || !drawingStyle?.cityNameArcs || namePosition
                ? []
                : ownCityNames
                  ? cityNameArcs(stopDrawing(), ownCityNames, arcAround)
                  : loneNode?.kind === 'city' && loneNode.stationSlots === 1 && !otherNodes.length
                    ? [arcAround(location.name, stopDrawing().nodes[0].center)]
                    : []
        const curvedName = nameArcs.length > 0
        const nameArcPoints = nameArcs.flatMap((arc) =>
            [-0.5, -0.25, 0, 0.25, 0.5].map((share) =>
                pointOnArc(arc, share, arc.radius + (arc.below ? -2 : 3))
            )
        )
        const localLineAboveY = (location.markers ?? []).some((marker) => {
            const art = markerArt[marker.id]
            return !!art && 'localLine' in art && 'above' in art
        })
            ? aboveStops(
                  stopDrawing(),
                  !placement && location.terrain ? terrainRowOf(stopDrawing()).y : undefined,
                  nameArcs,
                  nameShown && !curvedName ? { baseline: nameBaseline, rows: nameRows } : undefined
              )
            : undefined
        const printedDrawing = createTileDrawing(
            face,
            map.definition.orientation,
            rotation,
            {
                ...tileLayout,
                annotationExclusions: [
                    ...(tileLayout.annotationExclusions ?? []),
                    ...nameArcPoints,
                    ...(nameShown && !curvedName
                        ? nameRows.flatMap((_, row) =>
                              [-18, 0, 18].map((x) => ({
                                  x: nameBaseline.x + x * nameScale,
                                  y: nameBaseline.y + (row * NameLineHeight - 3) * nameScale
                              }))
                          )
                        : []),
                    ...(!placement && location.terrain
                        ? face.nodes.length
                            ? [
                                  { x: 0, y: 23 },
                                  { x: 0, y: 30 }
                              ]
                            : [{ x: 0, y: face.paths.length ? 23 : 4 }]
                        : []),
                    ...((location.markers ?? []).some((marker) => !markerArt[marker.id])
                        ? [{ x: 0, y: 36 }]
                        : []),
                    ...(!placement && noticeShown(location.markers ?? [], markerArt)
                        ? [-18, 0, 18].map((x) => ({ x, y: NoticeY }))
                        : [])
                ]
            },
            {
                ...locationStyle,
                revenueStageLabels,
                revenueStageCaptions,
                revenueStageCaptionColors,
                revenueStack
            }
        )
        const markers = location.markers ?? []
        const lifted = markers.some((marker) => {
            const art = markerArt[marker.id]
            return art && 'revenueBadge' in art
        })
            ? liftRevenue(printedDrawing, BadgeLift)
            : printedDrawing
        const geometry = calculateHexGeometry(
            { orientation: map.definition.orientation, dimensions: { radius: TileRadius } },
            relocation?.at ?? location.coordinates
        )
        const segment = (edge: TileEdge): HexSegment => {
            const direction = tileEdgeDirection(edge, map.definition.orientation)
            const index =
                map.definition.orientation === HexOrientation.Flat
                    ? ClockwiseFlatHexDirections.findIndex((candidate) => candidate === direction)
                    : ClockwisePointyHexDirections.findIndex((candidate) => candidate === direction)
            const a = geometry.vertices[index],
                b = geometry.vertices[(index + 1) % 6]
            return {
                start: { x: a.x - geometry.center.x, y: a.y - geometry.center.y },
                end: { x: b.x - geometry.center.x, y: b.y - geometry.center.y }
            }
        }
        const borders = (location.borders ?? []).map((border) => ({
            border,
            ...segment(border.edge)
        }))
        const joined = [
            ...(joinedEdges[location.id] ?? []),
            ...(placement ? (joinedTileEdges[placement.definitionId] ?? []) : [])
        ]
        const { drawing, badges } = centreRevenue(
            lifted,
            revenueBadges(lifted, markers, markerArt),
            !placement && tileLayout.revenueAlign === 'middle'
        )
        const captions = revenueCaptions(drawing, leads)
        const hexVertices = geometry.vertices.map((point) => ({
            x: point.x - geometry.center.x,
            y: point.y - geometry.center.y
        }))
        const terrainShown = !!location.terrain && (!placement || terrainKeptOnTiles)
        // Marks keep clear of a smaller disc, but a cost or printed label must clear the tokens
        // that fill each space as drawn, the tile's captions and its own label.
        const laidMarks: Obstacle[] = [
            ...drawing.nodes.flatMap(({ node, center, slots, slotRadius }) =>
                node.kind !== 'city'
                    ? []
                    : slots.length
                      ? slots.map((slot) => disc(slot, slotRadius))
                      : [disc(center, slotRadius)]
            ),
            ...captions.map((caption) =>
                box(
                    caption,
                    (caption.caption.length * CaptionCharacterWidth) / 2,
                    CaptionFontSize / 2
                )
            ),
            ...(face.labels.length
                ? [box(drawing.labelPosition, face.labels.join(' ').length * 4.5, 7)]
                : [])
        ]
        // A laid tile keeps the cost in its own clear space, clear of its stops, values and label.
        const laidTerrain =
            placement && terrainShown && location.terrain
                ? clearTerrainSpot(
                      hexSpace(drawing, hexVertices, laidMarks),
                      location.terrain,
                      terrainCostPrefix
                  )
                : undefined
        const terrainRow = laidTerrain?.row ?? terrainRowOf(drawing)
        const upgradeLabels = printedUpgradeLabelsOf(
            location,
            face,
            !!placement,
            printedUpgradeLabels
        )
        const terrainCostBelow =
            (laidTerrain ? laidTerrain.costBelow : terrainCostsBelow.includes(location.id)) ||
            undefined
        const terrainSymbolBelow =
            (!laidTerrain && terrainSymbolsBelow.includes(location.id)) || undefined
        const divides = (edge: TileEdge) =>
            isOffboard(location) && isOffboard(map.neighbor(location.id, edge))
        const tint = placement ? undefined : locationTints[location.id]
        return {
            location,
            center: geometry.center,
            face,
            rotation,
            placed: !!placement,
            ...(tint ? { tint } : {}),
            upgradeLabels,
            upgradeLabelPosition: upgradeLabels.length
                ? clearUpgradeLabelSpot(
                      hexSpace(drawing, hexVertices, [
                          ...laidMarks,
                          ...(laidTerrain && location.terrain
                              ? [
                                    terrainBox(
                                        location.terrain,
                                        terrainCostPrefix,
                                        laidTerrain.row,
                                        laidTerrain.costBelow
                                    )
                                ]
                              : [])
                      ]),
                      upgradeLabels.join(' ')
                  )
                : UpgradeLabelHome,
            hidden: !!relocation?.hidden || outOfPlay,
            outOfPlay,
            drawing,
            markerArt,
            townRing,
            printedLines: printedLines[location.id] ?? [],
            borders: outOfPlay ? [] : borders,
            outline: outOfPlay
                ? []
                : TileEdges.filter((edge) => !joined.includes(edge) && !divides(edge)).map(segment),
            joints: joined.map(segment),
            nameShown,
            nameBaseline,
            nameRows,
            ...(nameStyle ? { nameStyle } : {}),
            namePlaced: !!namePosition && !face.nodes.some((node) => node.kind === 'offboard'),
            nameArcs,
            terrainPosition: terrainRow,
            ...(terrainCostBelow ? { terrainCostBelow } : {}),
            ...(terrainSymbolBelow ? { terrainSymbolsBelow: terrainSymbolBelow } : {}),
            terrainShown,
            localLineAboveY,
            ...(placement && markers.some((marker) => hasOnTileLine(markerArt[marker.id]))
                ? { localLineOnTile: clearLocalLinePoint(hexSpace(drawing, hexVertices, [])) }
                : {}),
            revenueAnnotations: [
                ...badges,
                ...revenueBoxes(drawing, markers, markerArt),
                ...captions,
                ...clearSpaceMarks(
                    drawing,
                    markers,
                    markerArt,
                    stations,
                    hexVertices,
                    symbolPositions[location.id],
                    !!placement,
                    face.symbols ?? [],
                    [
                        ...(placement ? [] : (printedLines[location.id] ?? [])).flatMap((line) =>
                            (line.points ?? []).map((point) => disc(point, line.width / 2))
                        ),
                        ...badges.map((badge) =>
                            box(
                                badge,
                                (badge.width + (badge.arrows ? badge.height : 0)) / 2,
                                badge.height / 2
                            )
                        ),
                        ...captions.map((caption) =>
                            box(
                                caption,
                                (caption.caption.length * CaptionCharacterWidth) / 2,
                                CaptionFontSize / 2
                            )
                        ),
                        ...(face.labels.length
                            ? [box(drawing.labelPosition, face.labels.join(' ').length * 4.5, 7)]
                            : []),
                        ...(curvedName
                            ? nameArcPoints.map((point) => disc(point, 3))
                            : nameShown && location.name
                              ? [nameBox(nameRows, nameBaseline, nameScale)]
                              : []),
                        ...(terrainShown && location.terrain
                            ? [
                                  terrainBox(
                                      location.terrain,
                                      terrainCostPrefix,
                                      terrainRow,
                                      terrainCostBelow || terrainSymbolBelow
                                  )
                              ]
                            : []),
                        ...(!placement &&
                        location.terrain &&
                        markers.some((marker) => {
                            const art = markerArt[marker.id]
                            return !!art && 'terrainNote' in art
                        })
                            ? [box({ x: terrainRow.x, y: terrainRow.y + TerrainNoteDrop }, 16, 4)]
                            : []),
                        ...(markers.some((marker) => !markerArt[marker.id])
                            ? [box({ x: 0, y: 36 }, 24, 4)]
                            : []),
                        ...(!placement && noticeShown(markers, markerArt)
                            ? [box({ x: 0, y: NoticeY }, 26, NoticeFontSize / 2 + 1)]
                            : []),
                        ...(!placement &&
                        markers.some((marker) => {
                            const art = markerArt[marker.id]
                            return art && ('centeredLabel' in art || 'imageUrl' in art)
                        })
                            ? [box({ x: 0, y: 0 }, 22, 10)]
                            : [])
                    ]
                )
            ],
            divisions: [
                ...TileEdges.filter((edge) => !joined.includes(edge) && divides(edge)).map(segment),
                ...splitLine(splitHexes[location.id], segment)
            ]
        }
    }
    // A location's drawing turns on its own tile, markers and cities alone, so one drawn before
    // from the same map and view is reused while those stay the same.
    const locationKey = (printed: MapLocation) =>
        JSON.stringify([
            mapState?.tile(printed.id).placement ?? null,
            supply?.inventory.dealtRevenues?.[printed.id] ?? null,
            placedMarkers(printed.id).map((marker) => marker.id),
            (printed.markers ?? []).filter(blockLifted).map((marker) => marker.privateCompanyId),
            (supply?.overfullCities ?? []).filter((city) => city.startsWith(`${printed.id} `))
        ])
    const earlier = previous ? drawnLocations.get(previous) : undefined
    const reusable =
        earlier?.map === map &&
        earlier.view === view &&
        earlier.tileSet === supply?.tileSet &&
        earlier.variantId === supply?.inventory.variantId
            ? earlier.entries
            : undefined
    const entries = new Map<string, DrawnLocationEntry>()
    const locations = drawingOrder.map((printed) => {
        const key = locationKey(printed)
        const prior = reusable?.get(printed.id)
        const entry = prior?.key === key ? prior.entry : drawLocation(printed)
        entries.set(printed.id, { key, entry })
        return entry
    })
    const vertices = locations
        .filter((entry) => !entry.outOfPlay)
        .flatMap(
            ({ location }) =>
                calculateHexGeometry(
                    { orientation: map.definition.orientation, dimensions: { radius: TileRadius } },
                    location.coordinates
                ).vertices
        )
    const x = Math.min(...vertices.map((point) => point.x)) - 26
    const y = Math.min(...vertices.map((point) => point.y)) - 26
    const drawnArrows = bonusArrows.map(drawBonusArrow)
    const drawing: MapDrawing = {
        map,
        locations,
        bonusArrows: drawnArrows,
        terrainCostPrefix,
        terrainIcons,
        borderWidths: { ...DefaultBorderWidths, ...viewBorderWidths },
        printedReservations,
        ...(greyNonHomeReservations ? { greyNonHomeReservations } : {}),
        sharedStations,
        ...(watermark ? { watermark } : {}),
        bounds: drawnArrows.map(bonusArrowBounds).reduce(enclosingBounds, {
            x,
            y,
            width: Math.max(...vertices.map((point) => point.x)) - x + 26,
            height: Math.max(...vertices.map((point) => point.y)) - y + 26
        })
    }
    drawnLocations.set(drawing, {
        map,
        view,
        tileSet: supply?.tileSet,
        variantId: supply?.inventory.variantId,
        entries
    })
    return drawing
}

function withSharedCities(face: TileFace, cityIds: readonly string[]): TileFace {
    if (!cityIds.length) return face
    return {
        ...face,
        nodes: face.nodes.map((node) =>
            node.kind === 'city' && cityIds.includes(node.id)
                ? { ...node, stationSlots: node.stationSlots + 1 }
                : node
        )
    }
}

function withSharedCityLayouts(
    layout: TileLayout | undefined,
    shared: readonly (TileLayout | undefined)[]
): TileLayout | undefined {
    return shared.reduce<TileLayout | undefined>(
        (merged, cityLayout) =>
            cityLayout
                ? {
                      ...merged,
                      ...cityLayout,
                      nodePositions: { ...merged?.nodePositions, ...cityLayout.nodePositions },
                      slotRowTurns: { ...merged?.slotRowTurns, ...cityLayout.slotRowTurns },
                      slotSpacing: { ...merged?.slotSpacing, ...cityLayout.slotSpacing }
                  }
                : merged,
        layout
    )
}

function liftRevenue(drawing: TileDrawing, lift: number): TileDrawing {
    const index = drawing.nodes.findIndex(
        ({ node, revenueHidden }) => node.kind !== 'junction' && !revenueHidden
    )
    if (index < 0) return drawing
    const nodes = [...drawing.nodes]
    const shown = nodes[index]
    nodes[index] = {
        ...shown,
        revenuePosition: { ...shown.revenuePosition, y: shown.revenuePosition.y - lift },
        revenueCells: shown.revenueCells.map((cell) => ({ ...cell, y: cell.y - lift }))
    }
    return { ...drawing, nodes }
}

// A middle-aligned revenue and the badges beneath it centre on the hex's middle line.
function centreRevenue(
    drawing: TileDrawing,
    badges: RevenueBadge[],
    middle: boolean
): { drawing: TileDrawing; badges: RevenueBadge[] } {
    const shown = drawing.nodes.find(
        ({ node, revenueHidden }) => node.kind !== 'junction' && !revenueHidden
    )
    if (!middle || !shown) return { drawing, badges }
    const cells = shown.revenueCells
    const top = cells.length
        ? Math.min(...cells.map((cell) => cell.y - cell.height / 2))
        : shown.revenuePosition.y - RevenueRadius
    const bottom = Math.max(
        cells.length
            ? Math.max(...cells.map((cell) => cell.y + cell.height / 2))
            : shown.revenuePosition.y + RevenueRadius,
        ...badges.map((badge) => badge.y + badge.height / 2)
    )
    const shift = -(top + bottom) / 2
    return {
        drawing: liftRevenue(drawing, -shift),
        badges: badges.map((badge) => ({ ...badge, y: badge.y + shift }))
    }
}

type RevenueLead = { markerId: string; label: string; amount: number; caption: string }

function revenueLeads(
    markers: NonNullable<MapLocation['markers']>,
    markerArt: Readonly<Record<string, MapMarkerArt>>
): RevenueLead[] {
    return markers.flatMap((marker) => {
        const art = markerArt[marker.id]
        return art && 'revenueLead' in art
            ? [{ markerId: marker.id, label: marker.label, ...art.revenueLead }]
            : []
    })
}

// A lead is drawn as one more staged value, keyed by its marker, so it shares the printed
// values' layout.
function withRevenueLeads(face: TileFace, leads: readonly RevenueLead[]): TileFace {
    if (!leads.length) return face
    const values = leads.map(({ markerId, amount }) => ({ stage: markerId, amount }))
    return {
        ...face,
        nodes: face.nodes.map((node) =>
            node.kind !== 'junction' && node.revenue.kind === 'staged'
                ? {
                      ...node,
                      revenue: { ...node.revenue, values: [...values, ...node.revenue.values] }
                  }
                : node
        )
    }
}

export const CaptionFontSize = 5
export const TerrainNoteDrop = 12
/** How far the lower of a stacked terrain cost and its symbols drops below the upper. */
export const TerrainCostDrop = 11
export const NoticeFontSize = 9
export const NoticeY = 24

function noticeShown(
    markers: NonNullable<MapLocation['markers']>,
    markerArt: Readonly<Record<string, MapMarkerArt>>
): boolean {
    return markers.some((marker) => {
        const art = markerArt[marker.id]
        return !!art && 'notice' in art
    })
}
const CaptionCharacterWidth = 3.4
// From the top of a lead's box to the middle of its caption.
const CaptionRise = 3

function revenueCaptions(drawing: TileDrawing, leads: readonly RevenueLead[]): RevenueCaption[] {
    const cells = drawing.nodes.flatMap(({ revenueCells }) => revenueCells)
    return leads.flatMap(({ markerId, label, caption }) => {
        const cell = cells.find((candidate) => candidate.stage === markerId)
        return cell
            ? [
                  {
                      kind: 'caption' as const,
                      markerId,
                      label,
                      caption,
                      x: cell.x,
                      y: cell.y - cell.height / 2 - CaptionRise
                  }
              ]
            : []
    })
}

function revenueBoxes(
    drawing: TileDrawing,
    markers: NonNullable<MapLocation['markers']>,
    markerArt: Readonly<Record<string, MapMarkerArt>>
): RevenueAnnotation[] {
    const stop = drawing.nodes.find(({ node }) => node.kind !== 'junction')
    if (!stop) return []
    return markers.flatMap((marker) => {
        const art = markerArt[marker.id]
        if (!art || !('revenueBox' in art)) return []
        const lines = art.lines ?? [marker.label]
        return [
            {
                kind: 'box' as const,
                markerId: marker.id,
                label: marker.label,
                lines,
                ...(art.at ?? stop.revenuePosition),
                width: Math.max(...lines.map((line) => line.length)) * 4.6 + 6,
                height: lines.length * BoxLineHeight + 3
            }
        ]
    })
}

// Badges stack beneath the first shown revenue, centred on it.
function revenueBadges(
    drawing: TileDrawing,
    markers: NonNullable<MapLocation['markers']>,
    markerArt: Readonly<Record<string, MapMarkerArt>>
): RevenueBadge[] {
    const shown = drawing.nodes.find(
        ({ node, revenueHidden }) => node.kind !== 'junction' && !revenueHidden
    )
    if (!shown) return []
    const cells = shown.revenueCells
    const x = cells.length
        ? cells.reduce((sum, cell) => sum + cell.x, 0) / cells.length
        : shown.revenuePosition.x
    const width = cells.length
        ? Math.max(...cells.map((cell) => cell.x + cell.width / 2)) -
          Math.min(...cells.map((cell) => cell.x - cell.width / 2))
        : RevenueRadius * 2
    let y = cells.length
        ? Math.max(...cells.map((cell) => cell.y + cell.height / 2)) + BadgeLift + 1
        : shown.revenuePosition.y + RevenueRadius + BadgeLift + 1
    const badges: RevenueBadge[] = []
    for (const marker of markers) {
        const art = markerArt[marker.id]
        if (!art || !('revenueBadge' in art)) continue
        const height = 11
        badges.push({
            kind: 'badge',
            markerId: marker.id,
            label: marker.label,
            x,
            y: y + height / 2,
            width: Math.max(width, marker.label.length * 5 + 6),
            height,
            arrows: art.arrows === true
        })
        y += height + 2
    }
    return badges
}

type Obstacle = Point & { halfWidth: number; halfHeight: number; radius: number }
const box = (point: Point, halfWidth: number, halfHeight: number): Obstacle => ({
    ...point,
    halfWidth,
    halfHeight,
    radius: 0
})
const disc = (point: Point, radius: number): Obstacle => ({
    ...point,
    halfWidth: 0,
    halfHeight: 0,
    radius
})
/** How far a point, or a box of these half sizes about it, stands clear of the obstacle. */
function clearance(point: Point, obstacle: Obstacle, halfWidth = 0, halfHeight = 0): number {
    return (
        Math.hypot(
            Math.max(Math.abs(point.x - obstacle.x) - obstacle.halfWidth - halfWidth, 0),
            Math.max(Math.abs(point.y - obstacle.y) - obstacle.halfHeight - halfHeight, 0)
        ) - obstacle.radius
    )
}

/** The widths of a terrain row's icons and of the cost printed after them. */
export function terrainRowWidths(kindCount: number, cost: string) {
    return { icons: kindCount * 19, cost: cost.length * 6.5 }
}

// Measured at the undiscounted cost, the widest the row prints.
function terrainBox(
    terrain: NonNullable<MapLocation['terrain']>,
    costPrefix: string,
    row: Point,
    stacked = false
): Obstacle {
    const widths = terrainRowWidths(terrain.kinds.length, `${costPrefix}${terrain.cost}`)
    return stacked
        ? box(
              { x: row.x, y: row.y + TerrainCostDrop / 2 },
              Math.max(widths.icons, widths.cost) / 2,
              6 + TerrainCostDrop / 2
          )
        : box(row, (widths.icons + widths.cost) / 2, 6)
}

// Long names split at the space nearest their middle.
function splitName(name: string, longest: number): string[] {
    if (name.length <= longest) return [name]
    const breaks = [...name.matchAll(/\s+/g)].map((match) => match.index)
    if (!breaks.length) return [name]
    const split = breaks.reduce((best, index) =>
        Math.abs(index - name.length / 2) < Math.abs(best - name.length / 2) ? index : best
    )
    return [name.slice(0, split), name.slice(split).trimStart()]
}

// Names print in small type, a line beneath the baseline per row, with room for descenders.
const NameFontSize = 5
const NameLineHeight = 6
function nameBox(rows: readonly string[], baseline: Point, scale = 1): Obstacle {
    const lines = rows.length
    const longest = Math.max(...rows.map((row) => row.length))
    return box(
        { x: baseline.x, y: baseline.y + (-1.4 + (lines - 1) * 3) * scale },
        (longest * 1.6 + 2) * scale,
        (2.6 + (lines - 1) * 3) * scale
    )
}

// Symbols sit in a row in the clear corner farthest from the revenue, wholly inside the hex.
type LocationSymbolPositions = SymbolPosition | Readonly<Record<string, SymbolPosition>>
function isSymbolPosition(position: LocationSymbolPositions): position is SymbolPosition {
    return 'x' in position || Array.isArray(position)
}
function symbolPoints(position: LocationSymbolPositions | undefined): readonly Point[] {
    if (!position) return []
    if (!isSymbolPosition(position)) return Object.values(position).flatMap(symbolPoints)
    return 'x' in position ? [position] : position
}

/** The hex's free space: what marks must keep clear of, and how far a point is from its edge. */
type HexSpace = {
    obstacles: Obstacle[]
    track: readonly Obstacle[]
    vertices: readonly Point[]
    inset(point: Point): number
}

function hexSpace(
    drawing: TileDrawing,
    vertices: readonly Point[],
    printed: readonly Obstacle[]
): HexSpace {
    const edges = vertices.map((a, index) => [a, vertices[(index + 1) % vertices.length]] as const)
    return {
        obstacles: [
            ...printed,
            ...drawing.nodes.flatMap(({ node, center, slots }) =>
                node.kind === 'city'
                    ? slots.map((slot) => disc(slot, 10.5))
                    : node.kind === 'town'
                      ? [disc(center, 5)]
                      : []
            ),
            ...drawnRevenues(drawing).flatMap((shown) =>
                shown.revenueCells.length
                    ? shown.revenueCells.map((cell) => box(cell, cell.width / 2, cell.height / 2))
                    : [disc(shown.revenuePosition, RevenueRadius)]
            )
        ],
        track: drawing.paths.flatMap((path) =>
            Array.from({ length: 21 }, (_, index) => {
                const t = index / 20
                const point = path.spike
                    ? {
                          x: path.spike.base.x + (path.spike.tip.x - path.spike.base.x) * t,
                          y: path.spike.base.y + (path.spike.tip.y - path.spike.base.y) * t
                      }
                    : tilePathPoint(path, t)
                return disc(point, 3.5)
            })
        ),
        vertices,
        inset: (point) =>
            Math.min(
                ...edges.map(
                    ([a, b]) =>
                        Math.abs((b.x - a.x) * (a.y - point.y) - (a.x - point.x) * (b.y - a.y)) /
                        Math.hypot(b.x - a.x, b.y - a.y)
                )
            )
    }
}

// A city printed at zero shows no revenue.
function drawnRevenues(drawing: TileDrawing) {
    return drawing.nodes.filter(
        ({ node, revenueHidden }) =>
            node.kind !== 'junction' &&
            !revenueHidden &&
            !(node.revenue.kind === 'fixed' && node.revenue.amount === 0)
    )
}

function clearSpaceMarks(
    drawing: TileDrawing,
    markers: NonNullable<MapLocation['markers']>,
    markerArt: Readonly<Record<string, MapMarkerArt>>,
    stations: MapViewDefinition['stations'],
    vertices: readonly Point[],
    positions: LocationSymbolPositions | undefined,
    tileLaid: boolean,
    printedSymbols: readonly string[],
    printed: readonly Obstacle[]
): RevenueAnnotation[] {
    const space = hexSpace(drawing, vertices, printed)
    const anchor = drawing.nodes.find(
        ({ node, revenueHidden }) => node.kind !== 'junction' && !revenueHidden
    )?.revenuePosition ?? { x: 0, y: 0 }
    const drawn = drawnRevenues(drawing).map(({ revenuePosition }) => revenuePosition)
    const revenues = drawn.length ? drawn : [anchor]
    const symbols = revenueSymbols(
        space,
        markers,
        markerArt,
        positions,
        tileLaid,
        printedSymbols,
        revenues
    )
    const tokens = placedTokens(
        space,
        markers,
        markerArt,
        stations,
        [...printedSymbols.map((symbol) => ({ symbol, ...drawing.symbolPosition })), ...symbols],
        revenues
    )
    const covered = markers.flatMap((marker) => coveredSymbol(markerArt[marker.id]) ?? [])
    return [...symbols.filter((symbol) => !covered.includes(symbol.symbol)), ...tokens]
}

function coveredSymbol(art: MapMarkerArt | undefined): TileSymbolName | undefined {
    return art &&
        'token' in art &&
        typeof art.token.place === 'object' &&
        'covers' in art.token.place
        ? art.token.place.covers
        : undefined
}

function revenueSymbols(
    space: HexSpace,
    markers: NonNullable<MapLocation['markers']>,
    markerArt: Readonly<Record<string, MapMarkerArt>>,
    positions: LocationSymbolPositions | undefined,
    tileLaid: boolean,
    printedSymbols: readonly string[],
    revenues: readonly Point[]
): Extract<RevenueAnnotation, { kind: 'symbol' }>[] {
    const symbols: Extract<RevenueAnnotation, { kind: 'symbol' }>[] = []
    for (const marker of markers) {
        const art = markerArt[marker.id]
        // A tile that prints the symbol already shows it.
        if (!art || !('revenueSymbol' in art) || printedSymbols.includes(art.revenueSymbol))
            continue
        // Positions are for every symbol in the location, or by marker.
        const fixed = positions && !isSymbolPosition(positions) ? positions[marker.id] : positions
        const count = marker.count ?? 1
        // A symbol a token may cover keeps room for the token, so it does not move when one lands.
        const room = coveringTokenArt(markerArt, art.revenueSymbol) ? TokenRadius : RevenueRadius
        const row = (at: Point) =>
            Array.from({ length: count }, (_, index) => ({
                x: at.x + (index - (count - 1) / 2) * (room * 2 + 1),
                y: at.y
            }))
        const fixedPoints = fixed && ('x' in fixed ? row(fixed) : fixed.slice(0, count))
        // Positions are fitted to the printed hex; a laid tile's stops or revenues may cover them.
        const points =
            fixedPoints &&
            (!tileLaid || fixedPoints.every((point) => isClearPoint(space, point, room)))
                ? fixedPoints
                : cornerRowOrSplit(space, row, count, room, revenues)
        for (const point of points) {
            symbols.push({
                kind: 'symbol',
                markerId: marker.id,
                label: marker.label,
                symbol: art.revenueSymbol,
                ...point,
                radius: RevenueRadius
            })
            space.obstacles.push(disc(point, room))
        }
    }
    return symbols
}

function cornerRowOrSplit(
    space: HexSpace,
    row: (at: Point) => Point[],
    count: number,
    room: number,
    revenues: readonly Point[]
): Point[] {
    const together = cornerSpot(space, row, room, revenues)
    if (count === 1 || (together && isClearSpot(together))) return together?.points ?? []
    const apart: Point[] = []
    for (let index = 0; index < count; index++) {
        const spot = cornerSpot(space, (at) => [at], room, revenues)
        if (!spot) continue
        apart.push(spot.points[0])
        space.obstacles.push(disc(spot.points[0], room))
    }
    return apart
}

function coveringTokenArt(markerArt: Readonly<Record<string, MapMarkerArt>>, symbol: string) {
    return Object.values(markerArt).some((art) => coveredSymbol(art) === symbol)
}

function placedTokens(
    space: HexSpace,
    markers: NonNullable<MapLocation['markers']>,
    markerArt: Readonly<Record<string, MapMarkerArt>>,
    stations: MapViewDefinition['stations'],
    shownSymbols: readonly (Point & { symbol: string })[],
    revenues: readonly Point[]
): Extract<RevenueAnnotation, { kind: 'token' }>[] {
    const tokens: Extract<RevenueAnnotation, { kind: 'token' }>[] = []
    for (const marker of markers) {
        const art = markerArt[marker.id]
        if (!art || !('token' in art)) continue
        const { place, tab, outline } = art.token
        const appearance =
            'companyId' in art.token
                ? stations[art.token.companyId]
                : { label: marker.label, color: 'transparent', imageUrl: art.token.imageUrl }
        assertExists(appearance, `A token marker requires the token of ${marker.id}'s company`)
        // A tab's room is kept as a second token's beside the first, on its right where clear.
        const row =
            (side: 1 | -1) =>
            (at: Point): Point[] =>
                tab ? [at, { x: at.x + side * TokenTabReach, y: at.y }] : [at]
        const pinned = typeof place === 'object' && 'at' in place ? place.at : undefined
        const covered =
            typeof place === 'object' && 'covers' in place
                ? shownSymbols.find(({ symbol }) => symbol === place.covers)
                : undefined
        const preferred = typeof place === 'object' && 'near' in place ? place.near : undefined
        const near = preferred
            ? searchSpot(
                  space,
                  row(1),
                  TokenRadius,
                  (at) => distanceBetween(at, preferred),
                  TokenEdgeGap
              )?.points[0]
            : undefined
        const right = cornerSpot(space, row(1), TokenRadius, revenues, TokenEdgeGap)
        const left =
            tab && !(right && isClearSpot(right))
                ? cornerSpot(space, row(-1), TokenRadius, revenues, TokenEdgeGap)
                : undefined
        const side: 1 | -1 = !near && left && isClearSpot(left) ? -1 : 1
        const point =
            pinned ??
            near ??
            (place === 'centre'
                ? { x: 0, y: 0 }
                : covered
                  ? { x: covered.x, y: covered.y }
                  : (side === 1 ? right : left)?.points[0])
        if (!point) continue
        tokens.push({
            kind: 'token',
            markerId: marker.id,
            label: marker.label,
            appearance,
            ...point,
            radius: TokenRadius,
            ...(tab ? { tab: side === 1 ? tab : { ...tab, left: true as const } } : {}),
            ...(outline ? { outline } : {})
        })
        for (const at of row(side)(point)) space.obstacles.push(disc(at, TokenRadius))
    }
    return tokens
}

// The clear corner farthest from the revenues, so a mark there is not read as one of them.
function cornerSpot(
    space: HexSpace,
    row: (at: Point) => Point[],
    radius: number,
    revenues: readonly Point[],
    edgeGap = EdgeGap
): Spot | undefined {
    const farness = (corner: Point) =>
        Math.min(...revenues.map((revenue) => distanceBetween(corner, revenue)))
    const corners = [...space.vertices].sort((a, b) => farness(b) - farness(a))
    for (const corner of corners) {
        const spot = searchSpot(space, row, radius, (at) => distanceBetween(at, corner), edgeGap)
        if (spot && isClearSpot(spot) && spot.distance <= CornerReach) return spot
    }
    return searchSpot(
        space,
        row,
        radius,
        (at) => Math.min(...corners.map((corner) => distanceBetween(at, corner))),
        edgeGap
    )
}

type Spot = { points: Point[]; clearance: number; trackClearance: number; distance: number }
const SpotGap = 2.5
// How far a mark keeps inside the hex's edge; a whole token, outlined, keeps further.
const EdgeGap = 1.5
const TokenEdgeGap = 4
// Beyond this a mark reads as in the middle of the hex rather than in a corner.
const CornerReach = 20
const distanceBetween = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function searchSpot(
    space: HexSpace,
    row: (at: Point) => Point[],
    radius: number,
    distance: (at: Point) => number,
    edgeGap = EdgeGap
): Spot | undefined {
    let best: Spot | undefined
    for (let x = -40; x <= 40; x += 2)
        for (let y = -40; y <= 40; y += 2) {
            const points = row({ x, y })
            if (points.some((point) => space.inset(point) < radius + edgeGap)) continue
            const spare = (among: readonly Obstacle[]) =>
                Math.min(
                    ...points.flatMap((point) =>
                        among.map((obstacle) => clearance(point, obstacle) - radius)
                    )
                )
            const spot = {
                points,
                clearance: spare(space.obstacles),
                trackClearance: spare(space.track),
                distance: distance({ x, y })
            }
            if (!best || betterSpot(spot, best)) best = spot
        }
    return best
}

function hasOnTileLine(art: MapMarkerArt | undefined): boolean {
    return !!art && 'localLine' in art && 'onTile' in art
}

const OnTileTag = { halfWidth: 17, halfHeight: 4.5 }
const OnTileTagHome = { x: 0, y: 34 }

function insideHex({ x, y }: Point, vertices: readonly Point[]): boolean {
    return vertices.every((a, index) => {
        const b = vertices[(index + 1) % vertices.length]
        return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0
    })
}

/** The open space nearest the bottom of the hex, or that spot itself on a tile with none. */
function clearLocalLinePoint(space: HexSpace): Point {
    const { halfWidth, halfHeight } = OnTileTag
    const fits = ({ x, y }: Point) =>
        [-halfWidth, -halfWidth / 2, 0, halfWidth / 2, halfWidth].every((across) =>
            [-halfHeight, 0, halfHeight].every((down) => {
                const point = { x: x + across, y: y + down }
                return (
                    insideHex(point, space.vertices) &&
                    space.inset(point) >= 1.5 &&
                    isClearPoint(space, point, 4.5) &&
                    space.track.every((disc) => clearance(point, disc) >= 2)
                )
            })
        )
    let best: Point | undefined
    for (let y = -38; y <= 38; y += 1)
        for (let x = -28; x <= 28; x += 1) {
            const point = { x, y }
            if (
                fits(point) &&
                (!best ||
                    distanceBetween(point, OnTileTagHome) < distanceBetween(best, OnTileTagHome))
            )
                best = point
        }
    return best ?? OnTileTagHome
}

// A laid tile's terrain cost stands nearest the foot of the hex, in a row where one fits, else
// with its cost under its symbols. Symbols reach 9 above the row's line and 5 below it; the cost
// prints to 4 below it, or a drop lower when under them.
const LaidTerrainHome = { x: 0, y: 30 }
// Clear by these gaps where the tile has room, else only not overlapping.
const LaidTerrainGaps = [2, 0]
const TerrainTop = 9
const TerrainFoot = 5
function clearTerrainSpot(
    space: HexSpace,
    terrain: NonNullable<MapLocation['terrain']>,
    costPrefix: string
): { row: Point; costBelow: boolean } {
    const widths = terrainRowWidths(terrain.kinds.length, `${costPrefix}${terrain.cost}`)
    // The row's line is where the symbols stand; each layout's box reaches unevenly about it.
    const shape = (halfWidth: number, foot: number, costBelow: boolean) => ({
        halfWidth,
        halfHeight: (TerrainTop + foot) / 2,
        drop: (foot - TerrainTop) / 2,
        costBelow
    })
    const shapes = [
        shape((widths.icons + widths.cost) / 2, TerrainFoot, false),
        shape(Math.max(widths.icons, widths.cost) / 2, 4 + TerrainCostDrop, true)
    ]
    const obstacles = [...space.obstacles, ...space.track]
    const fits = (
        line: Point,
        { halfWidth, halfHeight, drop }: (typeof shapes)[number],
        gap: number
    ) => {
        const centre = { x: line.x, y: line.y + drop }
        return (
            [-1, 1].every((sideX) =>
                [-1, 1].every((sideY) => {
                    const corner = {
                        x: centre.x + sideX * halfWidth,
                        y: centre.y + sideY * halfHeight
                    }
                    return insideHex(corner, space.vertices) && space.inset(corner) >= 1.5
                })
            ) &&
            obstacles.every((obstacle) => clearance(centre, obstacle, halfWidth, halfHeight) >= gap)
        )
    }
    // A crowded tile may have no clear spot at all, so a touching one beats covering a mark.
    for (const gap of LaidTerrainGaps)
        for (const line of laidTerrainLines())
            for (const candidate of shapes)
                if (fits(line, candidate, gap)) return { row: line, costBelow: candidate.costBelow }
    return { row: LaidTerrainHome, costBelow: false }
}

// The row's line every two units across the hex, nearest the foot first; made on first use.
let terrainLinesByNearness: readonly Point[] | undefined
function laidTerrainLines(): readonly Point[] {
    terrainLinesByNearness ??= Array.from({ length: 49 * 45 }, (_, index) => ({
        x: (index % 49) * 2 - 48,
        y: Math.floor(index / 49) * 2 - 44
    })).sort((a, b) => distanceBetween(a, LaidTerrainHome) - distanceBetween(b, LaidTerrainHome))
    return terrainLinesByNearness
}

/** A printed upgrade label at its home, or at the nearest spot clear of the hex's track and marks. */
function clearUpgradeLabelSpot(space: HexSpace, text: string): Point {
    const radius = Math.max(7, text.length * 4)
    const spot = searchSpot(
        space,
        (at) => [at],
        radius,
        (at) => distanceBetween(at, UpgradeLabelHome)
    )
    return spot && fit(spot) > 0 ? spot.points[0] : UpgradeLabelHome
}

function isClearPoint(space: HexSpace, point: Point, radius: number): boolean {
    return space.obstacles.every((obstacle) => clearance(point, obstacle) >= radius)
}

function isClearSpot(spot: Spot): boolean {
    return spot.clearance >= SpotGap && spot.trackClearance >= SpotGap
}
function fit(spot: Spot): number {
    if (isClearSpot(spot)) return 2
    return spot.clearance >= 0 && spot.trackClearance >= 0 ? 1 : 0
}
// The nearest clear spot wins, then the roomiest that only touches; in a crowded hex, a spot
// that covers only track beats one that covers a station, revenue or label.
function betterSpot(spot: Spot, best: Spot): boolean {
    if (fit(spot) !== fit(best)) return fit(spot) > fit(best)
    if (fit(spot) === 2) return spot.distance < best.distance
    if (fit(spot) === 1)
        return (
            Math.min(spot.clearance, spot.trackClearance) >
            Math.min(best.clearance, best.trackClearance)
        )
    const spared = Math.min(spot.clearance, SpotGap)
    const bestSpared = Math.min(best.clearance, SpotGap)
    if (spared !== bestSpared) return spared > bestSpared
    return spot.trackClearance > best.trackClearance
}

function stopNodes(drawing: TileDrawing) {
    return drawing.nodes.filter(({ node }) => node.kind === 'city' || node.kind === 'town')
}

function terrainY(drawing: TileDrawing, face: TileFace, orientation: HexOrientation): number {
    const stops = stopNodes(drawing)
    if (!stops.length) return face.paths.length ? 19 : 0
    const bottom = Math.max(
        ...stops.flatMap(({ node, center, slots, slotRadius, dotRadius }) =>
            node.kind === 'city'
                ? slots.length
                    ? slots.map((slot) => slot.y + slotRadius)
                    : [center.y + dotRadius]
                : [center.y + dotRadius]
        )
    )
    // Midway to the hex boundary under the row: a pointy hex narrows to its bottom vertex.
    const boundary = orientation === HexOrientation.Pointy ? 44 : 25 * Math.sqrt(3)
    return (bottom + boundary) / 2
}

function aboveStops(
    drawing: TileDrawing,
    terrainRow: number | undefined,
    nameArcs: readonly NameArc[],
    straightName: { baseline: Point; rows: readonly string[] } | undefined
): number {
    const stops = stopNodes(drawing)
    const tops = [
        ...stops.flatMap(({ node, center, slots, slotRadius, dotRadius }) =>
            node.kind === 'city' && slots.length
                ? slots.map((slot) => slot.y - slotRadius)
                : [center.y - dotRadius]
        ),
        ...(!stops.length && terrainRow !== undefined ? [terrainRow - 6] : []),
        ...nameArcs
            .filter((arc) => !arc.below)
            .map((arc) => arc.center.y - arc.radius - NameArcCapHeight)
    ]
    if (!tops.length) return 0
    const y = Math.min(...tops) - LocalLineClearance - LocalLineHalfHeight
    if (!straightName || straightName.baseline.y > y) return y
    const nameFoot = straightName.baseline.y + (straightName.rows.length - 1) * 6 + 1.5
    return Math.max(y, nameFoot + LocalLineClearance + LocalLineHalfHeight)
}

function cityNameArcs(
    drawing: TileDrawing,
    names: Readonly<Record<string, string>>,
    arcAround: (text: string, center: Point, obstacles: readonly Point[]) => NameArc
): NameArc[] {
    const stops = stopNodes(drawing)
    return stops
        .filter(({ node }) => names[node.id])
        .reduce<NameArc[]>((arcs, { node, center }) => {
            const otherStops = stops
                .filter((stop) => stop.node.id !== node.id)
                .flatMap(({ center, slots, slotRadius, dotRadius }) =>
                    slots.length
                        ? slots.flatMap((slot) => ring(slot, slotRadius))
                        : ring(center, dotRadius)
                )
            return [
                ...arcs,
                arcAround(names[node.id], center, [...otherStops, ...arcs.flatMap(nameArcBand)])
            ]
        }, [])
}

function ring(center: Point, radius: number): Point[] {
    return Array.from({ length: 16 }, (_, index) => {
        const angle = (index / 16) * Math.PI * 2
        return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius }
    })
}

function pointOnArc(arc: NameArc, share: number, reach: number): Point {
    const angle = (((arc.below ? 90 : -90) + arc.rotation) * Math.PI) / 180 + share * arc.span
    return { x: arc.center.x + Math.cos(angle) * reach, y: arc.center.y + Math.sin(angle) * reach }
}

function nameArcBand(arc: NameArc): Point[] {
    const inner = arc.below ? arc.radius - NameArcCapHeight : arc.radius
    return Array.from({ length: 11 }, (_, index) => index / 10 - 0.5).flatMap((share) =>
        [inner, inner + NameArcCapHeight].map((reach) => pointOnArc(arc, share, reach))
    )
}

// The name centres over the top of the city, turning the least it can to stay off the track.
function arcAroundCity({
    name,
    clearance,
    below,
    fixedTurn,
    paths,
    symbols,
    center,
    obstacles
}: {
    name: string
    clearance: number
    below: boolean
    fixedTurn: number | undefined
    paths: readonly TileDrawnPath[]
    symbols: readonly Point[]
    center: Point
    obstacles: readonly Point[]
}): NameArc {
    // Under the city the letters stand inside their baseline, so the baseline moves out by their height.
    const radius = below ? clearance + NameArcCapHeight : clearance
    const span = Math.min((Math.PI * 4) / 3, (name.length * 4) / radius)
    const track = paths.flatMap((path) =>
        Array.from({ length: 41 }, (_, index) => {
            const t = index / 40
            return path.spike
                ? {
                      x: path.spike.base.x + (path.spike.tip.x - path.spike.base.x) * t,
                      y: path.spike.base.y + (path.spike.tip.y - path.spike.base.y) * t
                  }
                : tilePathPoint(path, t)
        })
    )
    // Placed symbols count as many crossings as a track running through them.
    const covered = symbols.flatMap((symbol) =>
        Array.from({ length: 9 }, (_, index) => {
            const angle = (index / 9) * Math.PI * 2
            return {
                x: symbol.x + Math.cos(angle) * RevenueRadius * 0.6,
                y: symbol.y + Math.sin(angle) * RevenueRadius * 0.6
            }
        })
    )
    const crossings = (rotation: number) => {
        const middle = (((below ? 90 : -90) + rotation) * Math.PI) / 180
        return [...track, ...covered, ...obstacles].filter(({ x, y }) => {
            const point = { x: x - center.x, y: y - center.y }
            const reach = Math.hypot(point.x, point.y)
            const inner = below ? radius - NameArcCapHeight : radius
            if (reach < inner - 4.5 || reach > inner + 10) return false
            const offset = Math.atan2(point.y, point.x) - middle
            const turn = Math.atan2(Math.sin(offset), Math.cos(offset))
            // The track's casing reaches this far either side of its centre line.
            return Math.abs(turn) - TrackHalfWidth / reach <= span / 2 + 0.05
        }).length
    }
    const turns = Array.from({ length: 37 }, (_, index) =>
        index % 2 ? ((index + 1) / 2) * 5 : (-index / 2) * 5
    )
    const rotation =
        fixedTurn ?? turns.reduce((best, turn) => (crossings(turn) < crossings(best) ? turn : best))
    return { text: name, center, radius, rotation, span, below }
}

/** The line between a split hex's two sides, from corner to corner where the sides meet. */
function splitLine(
    side: readonly TileEdge[] | undefined,
    segment: (edge: TileEdge) => HexSegment
): HexSegment[] {
    if (!side) return []
    const corners = TileEdges.flatMap((edge) => {
        const next = rotateTileEdge(edge, 1)
        if (side.includes(edge) === side.includes(next)) return []
        const { start, end } = segment(edge)
        const shared = segment(next)
        return [
            [start, end].find((point) =>
                [shared.start, shared.end].some((other) => nearlySamePoint(point, other))
            )
        ]
    })
    const [start, end] = corners
    assert(corners.length === 2 && start && end, 'A split hex has two contiguous sides')
    return [{ start, end }]
}

/** Whether two drawn points coincide, allowing for rounding in their geometry. */
export function nearlySamePoint(first: Point, second: Point): boolean {
    return Math.hypot(first.x - second.x, first.y - second.y) < 0.01
}

function isOffboard(location: MapLocation | undefined): boolean {
    return location?.preprintedTile.nodes.some((node) => node.kind === 'offboard') ?? false
}

export type MapBorderCost = { key: string; x: number; y: number; amount: number; kind: string }

/** Where a hex's local line stands, from the hex's centre. */
const BorderDashesPerEdge = 3
const BorderDashShare = 0.46

/**
 * A dashed border's pattern along one hex side, centred so the hex on either side of it draws
 * the same dashes, whichever way round it draws the side.
 */
export function borderDash(start: Point, end: Point): { array: string; offset: number } {
    const period = Math.hypot(end.x - start.x, end.y - start.y) / BorderDashesPerEdge
    const dash = period * BorderDashShare
    return { array: `${dash} ${period - dash}`, offset: -(period - dash) / 2 }
}

export function localLinePosition(
    art: MapMarkerArt | undefined,
    aboveY: number | undefined
): Point {
    if (art && 'localLine' in art && 'at' in art) return art.at
    return { x: 4, y: art && 'above' in art && aboveY !== undefined ? aboveY : 32 }
}

/**
 * Each costed border's cost, once per shared edge, at the middle of that edge, until track meets
 * across it from both sides and no tile lay can be charged for it again.
 */
export function mapBorderCosts(scene: MapDrawing): MapBorderCost[] {
    const tracksTo = (entry: MapDrawnLocation | undefined, edge: TileEdge) =>
        !!entry &&
        rotateTileFace(entry.face, entry.rotation).paths.some((path) =>
            path.endpoints.some((end) => end.kind === 'edge' && end.edge === edge)
        )
    const costs = new Map<string, MapBorderCost>()
    for (const entry of scene.locations.filter((entry) => !entry.hidden))
        for (const { start, end, border } of entry.borders) {
            if (border.kind === 'impassable' || !border.cost) continue
            const neighbor = scene.map.neighbor(entry.location.id, border.edge)
            const across = scene.locations.find((other) => other.location.id === neighbor?.id)
            if (tracksTo(entry, border.edge) && tracksTo(across, rotateTileEdge(border.edge, 3)))
                continue
            const x = entry.center.x + (start.x + end.x) / 2
            const y = entry.center.y + (start.y + end.y) / 2
            const key = `${Math.round(x)},${Math.round(y)}`
            if (!costs.has(key))
                costs.set(key, { key, x, y, amount: border.cost, kind: border.kind })
        }
    return [...costs.values()]
}

/**
 * Where a station stands in its city: its space, or beside the last one when a title lets a
 * second station share it, as 1894's returned stations may. No other slot has a place.
 */
export function stationSlotPoint(
    node: { center: Point; slots: readonly Point[]; slotRadius: number },
    slot: number
): Point | undefined {
    const point = node.slots[slot]
    if (point || slot !== node.slots.length) return point
    const last = node.slots.at(-1) ?? node.center
    return { x: last.x + node.slotRadius * 1.5, y: last.y }
}

export function mapSelectionPoint(scene: MapDrawing, selection: MapSelection): Point {
    const entry = scene.locations.find((entry) => entry.location.id === selection.locationId)
    assertExists(entry, 'Selection requires a map location')
    if (selection.kind === 'hex') return entry.center
    if (selection.kind === 'path') {
        const path = entry.drawing.paths.find((path) => path.id === selection.pathId)
        assertExists(path, 'Selection requires a map path')
        const point = tilePathPoint(path, 0.5)
        return { x: entry.center.x + point.x, y: entry.center.y + point.y }
    }
    const node = entry.drawing.nodes.find((node) => node.node.id === selection.nodeId)
    assertExists(node, 'Selection requires a map node')
    const point = selection.kind === 'slot' ? stationSlotPoint(node, selection.slot) : node.center
    assertExists(point, 'Selection requires a station slot')
    return { x: entry.center.x + point.x, y: entry.center.y + point.y }
}

export function assertMapOverlays(
    scene: MapDrawing,
    tokens: readonly MapToken[],
    routes: readonly MapRoute[],
    reservations: readonly StationReservation[] = []
): void {
    const slots = new Set<string>()
    for (const token of tokens) {
        assert(Number.isInteger(token.slot) && token.slot >= 0, 'Invalid station slot')
        mapSelectionPoint(scene, { kind: 'slot', ...token })
        const key = JSON.stringify([token.locationId, token.nodeId, token.slot])
        assert(!slots.has(key), 'Multiple tokens occupy one station slot')
        slots.add(key)
    }
    for (const reservation of reservations) {
        const entry = scene.locations.find((entry) => entry.location.id === reservation.locationId)
        assert(
            entry?.face.nodes.some(
                (node) => node.id === reservation.nodeId && node.kind === 'city'
            ),
            'Map reservation requires a city'
        )
    }
    for (const route of routes)
        for (const segment of mapRouteTrack(route))
            mapSelectionPoint(scene, { kind: 'path', ...segment })
}

export function isMapRouteValid(scene: MapDrawing, route: MapRoute): boolean {
    return mapRouteTrack(route).every((segment) =>
        isMapSelectionValid(scene, { kind: 'path', ...segment })
    )
}

export function isMapSelectionValid(scene: MapDrawing, selection: MapSelection): boolean {
    const entry = scene.locations.find((entry) => entry.location.id === selection.locationId)
    if (!entry) return false
    if (selection.kind === 'hex') return true
    if (selection.kind === 'path')
        return entry.drawing.paths.some((path) => path.id === selection.pathId)
    const node = entry.drawing.nodes.find((node) => node.node.id === selection.nodeId)
    return !!node && (selection.kind === 'node' || !!node.slots[selection.slot])
}
/** The homes printed on the board drawn, none on hexes out of play. */
export function printedMapReservations(scene: MapDrawing): StationReservation[] {
    return scene.locations.flatMap(({ location, outOfPlay }) =>
        (outOfPlay ? [] : (location.reservations ?? [])).map((reservation) => ({
            ...reservation,
            locationId: location.id
        }))
    )
}

export function mapSelectionRect(
    scene: MapDrawing,
    selection: MapSelection,
    hexDiameter: number,
    radius = 60,
    artwork?: BoardArtwork,
    extents: readonly BoundingBox[] = []
) {
    const point = mapSelectionPoint(scene, selection)
    const { bounds, scale } = mapViewport(scene, hexDiameter, artwork, extents)
    return {
        x: (point.x - bounds.x - radius) * scale,
        y: (point.y - bounds.y - radius) * scale,
        width: radius * 2 * scale,
        height: radius * 2 * scale
    }
}

/** The drawing of a hex the map draws. */
export function drawnLocation(
    scene: Pick<MapDrawing, 'locations'>,
    locationId: string
): MapDrawnLocation {
    const entry = scene.locations.find((entry) => entry.location.id === locationId)
    assertExists(entry, `The map draws ${locationId}`)
    return entry
}
