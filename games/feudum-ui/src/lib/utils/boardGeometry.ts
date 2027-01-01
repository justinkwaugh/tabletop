import { Color, type BoundingBox, type Point } from '@tabletop/common'
import {
    AlchemistCartSpaces,
    AlchemistVesselSpace,
    ChickenSpaces,
    EpicVoyageTrack,
    EpochTrack,
    FarmerBarn,
    FarmerPurse,
    Goods,
    GuildIds,
    GuildRanks,
    GuildTrackSpaces,
    Inventions,
    KnightMonsterIcons,
    KnightRowSections,
    MarketSpaces,
    MilitaryServiceTrack,
    RegionTileChart,
    RouteMedia,
    Routes,
    ScrollSpaces,
    Spaces,
    VesselTypes,
    type Good,
    type GuildId,
    type RegionId,
    type RouteId,
    type RouteMedium,
    type SpaceId,
    type VesselType
} from '@tabletop/feudum'
import { assetUrl, guildPanelAsset } from '$lib/art/assetMap.js'
import {
    PrintedBarnStackStep,
    PrintedGuildSlots,
    PrintedScrollBox,
    PrintedVesselSize,
    printedBarnColumn,
    printedBarnColumnBox,
    printedKnightCell,
    printedKnightRowBox,
    printedKnightRowLabel,
    printedMarketBinBox,
    printedMonsterIconMarker,
    printedRosaryBead,
    printedVesselForSale
} from './printedGuilds.js'
import { SpaceCentres } from './spaceCentres.js'

export { SpaceCentres }

export const BoardWidth = 2500
export const BoardHeight = 953

/** R-1.2.3 */
export const MapArea = { x: 452, y: 60, width: 1598, height: 833 } as const
export const TableArea = { x: 56, y: 56, width: 2388, height: 841 } as const
export const MapViewBox = `${MapArea.x} ${MapArea.y} ${MapArea.width} ${MapArea.height}`
export const SkyBottom = 150

export const DiscFrame = 72
export const SpaceRingFrame = DiscFrame + 10
export const RoundRing = { radius: 47, width: 7, dark: 13 } as const
export const RoundRingReach = RoundRing.radius + RoundRing.width / 2
export const RoundRingEdge = RoundRing.radius + RoundRing.dark / 2
export const PawnSize = 46
export const MarkerSize = 26
export const ImmunitySealSize = 18
/** R-3.14.2 To the right, so its crown shows beside the marker. */
export const ImmunitySealShift = 9
/** R-3.14.2 */
export const sealCentre = ({ x, y }: Point): Point => ({
    x: x + ImmunitySealShift,
    y: y + MarkerSize / 2
})
export const GoodSize = 22
export const LandscapeSize = 46
export const VesselSize = 36
/** R-4.2.2 The vessel's lower half shows. */
export const Rider = { rise: 12, vesselSize: 42, vesselTop: 1 } as const
/** R-4.2.2 */
export const drawnMiddleAt = ({ x, y }: Point, rides = false): Point => ({
    x,
    y: rides ? y - Rider.rise : y
})
export const RideDrop = Rider.vesselTop + Rider.vesselSize / 2
export const MonsterSize = 54
/** R-4.1 One token each up to this many of a kind, then one with a count. */
export const GoodsShownSingly = 4
export const PieceSlotCount = 4

const ContentOffsets = {
    pieceSlots: [
        { x: -56, y: -56 },
        { x: -19, y: -66 },
        { x: 19, y: -66 },
        { x: 56, y: -56 }
    ],
    countChip: { x: 0, y: -98 },
    ruler: { x: -46, y: 26 },
    subject: { x: -46, y: 54 },
    serf: { x: -20, y: 66 },
    landscape: { x: 56, y: 8 },
    plate: { x: 20, y: 36 },
    vessels: {
        ship: { x: -86, y: -8 },
        submersible: { x: -86, y: 28 },
        'flying-machine': { x: 98, y: -12 }
    },
    letters: { x: 0, y: 48 }
} as const

const EdgeFit: Partial<
    Record<
        SpaceId,
        {
            readonly mirror?: true
            readonly shift?: number
            readonly vessels?: Readonly<Record<VesselType, Point>>
        }
    >
> = {
    'space.sea.2': {
        shift: 8,
        vessels: {
            ship: { x: 100, y: -10 },
            submersible: { x: 100, y: 26 },
            'flying-machine': { x: 100, y: 62 }
        }
    },
    'space.mountain.1': { mirror: true },
    'space.mountain.2': {
        mirror: true,
        vessels: {
            ship: { x: -102, y: -44 },
            'flying-machine': { x: -102, y: -8 },
            submersible: { x: -102, y: 28 }
        }
    }
}

export interface GoodsPlate {
    readonly at: Point
    readonly toward: 1 | -1
}

export const PlateGood = { size: 24, step: 34, pad: 6, height: 34 } as const

export function plateSlot({ at, toward }: GoodsPlate, index: number): Point {
    const along = PlateGood.pad + PlateGood.step / 2 + index * PlateGood.step
    return { x: at.x + toward * along, y: at.y + PlateGood.height / 2 }
}

export function plateBox({ at, toward }: GoodsPlate, kinds: number): BoundingBox {
    const width = kinds * PlateGood.step + 2 * PlateGood.pad
    return { x: toward > 0 ? at.x : at.x - width, y: at.y, width, height: PlateGood.height }
}

export interface SpaceGeometry {
    readonly centre: Point
    readonly pieceSlots: readonly Point[]
    readonly countChip: Point
    /** R-4.1.2 */
    readonly ruler: Point
    readonly subject: Point
    readonly serf: Point
    readonly landscape: Point
    /** R-1.1 */
    readonly plate: GoodsPlate
    readonly vessels: Readonly<Record<VesselType, Point>>
    readonly letters: Point
}

function spaceGeometryOf(spaceId: SpaceId): SpaceGeometry {
    const centre = SpaceCentres[spaceId]
    const fit = EdgeFit[spaceId]
    const at = ({ x, y }: Point, shift = fit?.shift ?? 0): Point => ({
        x: centre.x + x + shift,
        y: centre.y + y
    })
    const place = ({ x, y }: Point, shift?: number): Point =>
        at({ x: fit?.mirror ? -x : x, y }, shift)
    const vessels = fit?.vessels
    const vessel = (type: VesselType): Point =>
        vessels ? at(vessels[type]) : place(ContentOffsets.vessels[type])
    return {
        centre,
        pieceSlots: ContentOffsets.pieceSlots.map((slot) => place(slot)),
        countChip: place(ContentOffsets.countChip),
        ruler: place(ContentOffsets.ruler, 0),
        subject: place(ContentOffsets.subject, 0),
        serf: place(ContentOffsets.serf, 0),
        landscape: place(ContentOffsets.landscape),
        plate: { at: place(ContentOffsets.plate), toward: fit?.mirror ? -1 : 1 },
        vessels: {
            ship: vessel('ship'),
            submersible: vessel('submersible'),
            'flying-machine': vessel('flying-machine')
        },
        letters: place(ContentOffsets.letters)
    }
}

export const SpaceGeometries: ReadonlyMap<SpaceId, SpaceGeometry> = new Map(
    Spaces.map(({ id }) => [id, spaceGeometryOf(id)])
)

export function spaceGeometry(spaceId: SpaceId): SpaceGeometry {
    const geometry = SpaceGeometries.get(spaceId)
    if (!geometry) {
        throw new Error(`No position for ${spaceId}`)
    }
    return geometry
}

/** R-1.2-H1 Fitted to the printed trail, one cubic each, so a river's bends round off. */
export const RouteControls: Record<RouteId, readonly [Point, Point]> = {
    'route.road.forest-1--forest-2': [
        { x: 925, y: 214 },
        { x: 1008, y: 289 }
    ],
    'route.road.forest-2--forest-3': [
        { x: 1219, y: 264 },
        { x: 1206, y: 388 }
    ],
    'route.road.forest-2--badlands-1': [
        { x: 1239, y: 222 },
        { x: 1281, y: 272 }
    ],
    'route.road.forest-3--badlands-1': [
        { x: 1417, y: 396 },
        { x: 1463, y: 272 }
    ],
    'route.road.forest-3--desert-4': [
        { x: 1397, y: 421 },
        { x: 1322, y: 508 }
    ],
    'route.road.badlands-1--badlands-2': [
        { x: 1529, y: 189 },
        { x: 1562, y: 289 }
    ],
    'route.road.badlands-2--badlands-4': [
        { x: 1562, y: 330 },
        { x: 1769, y: 330 }
    ],
    'route.road.desert-3--desert-4': [
        { x: 1289, y: 698 },
        { x: 1289, y: 590 }
    ],
    'route.road.desert-1--desert-3': [
        { x: 1008, y: 661 },
        { x: 1099, y: 619 }
    ],
    'route.road.desert-2--desert-5': [
        { x: 1115, y: 830 },
        { x: 1343, y: 661 }
    ],
    'route.road.island-1--island-2': [
        { x: 702, y: 466 },
        { x: 847, y: 433 }
    ],
    'route.road.island-3--island-4': [
        { x: 603, y: 603 },
        { x: 578, y: 723 }
    ],
    'route.road.mountain-1--mountain-2': [
        { x: 2066, y: 247 },
        { x: 2025, y: 371 }
    ],
    'route.ship.sea-1--forest-1': [
        { x: 640, y: 206 },
        { x: 743, y: 214 }
    ],
    'route.ship.sea-1--sea-2': [
        { x: 537, y: 309 },
        { x: 545, y: 363 }
    ],
    'route.ship.sea-2--island-3': [
        { x: 470, y: 475 },
        { x: 475, y: 557 }
    ],
    'route.ship.island-3--desert-2': [
        { x: 425, y: 710 },
        { x: 702, y: 867 }
    ],
    'route.ship.desert-1--desert-2': [
        { x: 929, y: 537 },
        { x: 834, y: 685 }
    ],
    'route.ship.desert-1--badlands-3': [
        { x: 1177, y: 425 },
        { x: 1384, y: 491 }
    ],
    'route.ship.badlands-2--badlands-3': [
        { x: 1674, y: 355 },
        { x: 1570, y: 330 }
    ],
    'route.ship.badlands-2--mountain-2': [
        { x: 1860, y: 388 },
        { x: 1926, y: 165 }
    ],
    'route.submersible.sea-1--forest-1': [
        { x: 640, y: 206 },
        { x: 743, y: 214 }
    ],
    'route.submersible.island-1--forest-1': [
        { x: 764, y: 330 },
        { x: 785, y: 289 }
    ],
    'route.submersible.sea-1--sea-2': [
        { x: 537, y: 309 },
        { x: 545, y: 363 }
    ],
    'route.submersible.sea-2--island-3': [
        { x: 470, y: 475 },
        { x: 475, y: 557 }
    ],
    'route.submersible.sea-2--island-2': [
        { x: 578, y: 516 },
        { x: 743, y: 586 }
    ],
    'route.submersible.sea-3--island-1': [
        { x: 909, y: 396 },
        { x: 847, y: 371 }
    ],
    'route.submersible.sea-3--desert-1': [
        { x: 1000, y: 454 },
        { x: 1049, y: 495 }
    ],
    'route.submersible.desert-1--desert-2': [
        { x: 929, y: 537 },
        { x: 834, y: 685 }
    ],
    'route.submersible.island-3--desert-2': [
        { x: 425, y: 710 },
        { x: 702, y: 867 }
    ],
    'route.flying-machine.island-2--desert-1': [
        { x: 971, y: 425 },
        { x: 1095, y: 433 }
    ],
    'route.flying-machine.island-2--island-4': [
        { x: 785, y: 454 },
        { x: 710, y: 537 }
    ],
    'route.flying-machine.island-4--desert-2': [
        { x: 785, y: 619 },
        { x: 888, y: 628 }
    ],
    'route.flying-machine.desert-2--desert-5': [
        { x: 1074, y: 603 },
        { x: 1363, y: 603 }
    ],
    'route.flying-machine.desert-5--badlands-5': [
        { x: 1624, y: 603 },
        { x: 1727, y: 590 }
    ],
    'route.flying-machine.badlands-5--mountain-2': [
        { x: 1843, y: 537 },
        { x: 1880, y: 487 }
    ],
    'route.flying-machine.mountain-1--mountain-2': [
        { x: 1984, y: 247 },
        { x: 2000, y: 351 }
    ],
    'route.flying-machine.badlands-2--mountain-1': [
        { x: 1694, y: 181 },
        { x: 1818, y: 165 }
    ],
    'route.ferry.island-1--forest-2': [
        { x: 847, y: 322 },
        { x: 991, y: 330 }
    ],
    'route.ferry.desert-4--desert-5': [
        { x: 1397, y: 636 },
        { x: 1488, y: 628 }
    ],
    'route.ferry.badlands-4--mountain-2': [
        { x: 1818, y: 537 },
        { x: 1901, y: 421 }
    ]
}

export const SideBySideSpacing = 12

export interface RoutePath {
    readonly from: Point
    readonly control1: Point
    readonly control2: Point
    readonly to: Point
}

function mediaOfPair(a: SpaceId, b: SpaceId): readonly RouteMedium[] {
    return RouteMedia.filter((medium) =>
        Routes.some((route) => route.medium === medium && route.a === a && route.b === b)
    )
}

function routePathOf(routeId: RouteId): RoutePath {
    const route = Routes.find(({ id }) => id === routeId)
    if (!route) {
        throw new Error(`No route ${routeId}`)
    }
    const from = SpaceCentres[route.a]
    const to = SpaceCentres[route.b]
    const [control1, control2] = RouteControls[routeId]
    const media = mediaOfPair(route.a, route.b)
    const slot = media.indexOf(route.medium) - (media.length - 1) / 2
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    const dx = (-(to.y - from.y) / length) * slot * SideBySideSpacing
    const dy = ((to.x - from.x) / length) * slot * SideBySideSpacing
    const shifted = ({ x, y }: Point): Point => ({ x: x + dx, y: y + dy })
    return {
        from: shifted(from),
        control1: shifted(control1),
        control2: shifted(control2),
        to: shifted(to)
    }
}

/** R-1.2.2 */
export const RoutePaths: ReadonlyMap<RouteId, RoutePath> = new Map(
    Routes.map(({ id }) => [id, routePathOf(id)])
)

/** R-1.2.2, R-3.7.1 */
export function routeOfStep(step: {
    readonly medium: RouteMedium
    readonly from: SpaceId
    readonly to: SpaceId
}): RouteId | undefined {
    return Routes.find(
        ({ medium, a, b }) =>
            medium === step.medium &&
            ((a === step.from && b === step.to) || (a === step.to && b === step.from))
    )?.id
}

export function routeD({ from, control1, control2, to }: RoutePath): string {
    const point = ({ x, y }: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`
    return `M${point(from)} C${point(control1)} ${point(control2)} ${point(to)}`
}

export function routePointAt({ from, control1, control2, to }: RoutePath, t: number): Point {
    const u = 1 - t
    const along = (a: number, b: number, c: number, d: number) =>
        u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
    return {
        x: along(from.x, control1.x, control2.x, to.x),
        y: along(from.y, control1.y, control2.y, to.y)
    }
}

/** Schematic and our own, not the printed map; the sea is the ground under the rest. */
export const RegionOutlines: Record<RegionId, readonly (readonly Point[])[]> = {
    sea: [
        [
            { x: 452, y: SkyBottom },
            { x: 1000, y: SkyBottom },
            { x: 1040, y: 330 },
            { x: 1180, y: 430 },
            { x: 1010, y: 560 },
            { x: 880, y: 800 },
            { x: 680, y: 893 },
            { x: 452, y: 893 }
        ]
    ],
    island: [
        [
            { x: 650, y: 330 },
            { x: 780, y: 330 },
            { x: 880, y: 430 },
            { x: 960, y: 520 },
            { x: 900, y: 590 },
            { x: 800, y: 570 },
            { x: 690, y: 460 },
            { x: 640, y: 400 }
        ],
        [
            { x: 480, y: 570 },
            { x: 590, y: 545 },
            { x: 620, y: 640 },
            { x: 770, y: 670 },
            { x: 800, y: 750 },
            { x: 680, y: 780 },
            { x: 570, y: 720 },
            { x: 490, y: 650 }
        ]
    ],
    forest: [
        [
            { x: 740, y: SkyBottom },
            { x: 1400, y: SkyBottom },
            { x: 1400, y: 440 },
            { x: 1150, y: 480 },
            { x: 1020, y: 400 },
            { x: 1000, y: 320 },
            { x: 740, y: 300 }
        ]
    ],
    desert: [
        [
            { x: 1150, y: 480 },
            { x: 1400, y: 440 },
            { x: 1470, y: 470 },
            { x: 1620, y: 600 },
            { x: 1700, y: 760 },
            { x: 1880, y: 720 },
            { x: 2050, y: 720 },
            { x: 2050, y: 893 },
            { x: 680, y: 893 },
            { x: 880, y: 800 },
            { x: 1010, y: 560 }
        ]
    ],
    badlands: [
        [
            { x: 1400, y: SkyBottom },
            { x: 1800, y: SkyBottom },
            { x: 1840, y: 340 },
            { x: 1840, y: 500 },
            { x: 1880, y: 720 },
            { x: 1700, y: 760 },
            { x: 1620, y: 600 },
            { x: 1470, y: 470 },
            { x: 1400, y: 440 }
        ]
    ],
    mountain: [
        [
            { x: 1800, y: SkyBottom },
            { x: 2050, y: SkyBottom },
            { x: 2050, y: 720 },
            { x: 1880, y: 720 },
            { x: 1840, y: 500 },
            { x: 1840, y: 340 }
        ]
    ]
}

export const RegionLabels: Record<RegionId, Point> = {
    sea: { x: 640, y: 180 },
    island: { x: 590, y: 800 },
    forest: { x: 1000, y: 370 },
    desert: { x: 1330, y: 740 },
    badlands: { x: 1560, y: 190 },
    mountain: { x: 1930, y: 640 }
}

export const RiverPaths: readonly string[] = [
    'M1030 545 C1180 470 1380 500 1532 425 S1640 340 1760 340 S1960 320 2040 170',
    'M1950 300 C1930 360 1970 400 1985 440'
]

export function outlineD(points: readonly Point[]): string {
    const middle = (a: Point, b: Point) => `${(a.x + b.x) / 2} ${(a.y + b.y) / 2}`
    const start = middle(points[points.length - 1], points[0])
    const curves = points.map((point, index) => {
        const next = points[(index + 1) % points.length]
        return `Q${point.x} ${point.y} ${middle(point, next)}`
    })
    return `M${start} ${curves.join(' ')} Z`
}

export const GuildBox = { width: 500, height: 354 } as const
export const GuildViewBox = `0 0 ${GuildBox.width} ${GuildBox.height}`
export const GuildAreaWidth = 388
/**
 * `radius` is drawn, `press` across at the least and `most` at the most, short of the board's
 * middle.
 */
export const GuildLens = {
    radius: 30,
    press: 96,
    most: 128,
    inset: 48,
    edge: 6,
    ofFinger: 0.375,
    ofFingerUpright: 0.3
} as const
export const GuildAreaHeight = (GuildAreaWidth * GuildBox.height) / GuildBox.width

/** R-1.2.3 */
export const GuildAreas: Record<GuildId, Point> = {
    alchemist: { x: 62, y: 62 },
    merchant: { x: 62, y: 339 },
    farmer: { x: 62, y: 616 },
    knight: { x: 2051, y: 62 },
    noble: { x: 2051, y: 339 },
    monk: { x: 2051, y: 616 }
}

export function westGuild(guild: GuildId): boolean {
    return GuildAreas[guild].x < MapArea.x
}

/**
 * Where `finger` board units are taller than the board, that height, halfway to a neighbour of its
 * side at most.
 */
export function guildPressAt(guild: GuildId, finger: number | undefined): BoundingBox {
    const at = GuildAreas[guild]
    const side = GuildIds.filter((id) => GuildAreas[id].x === at.x).map((id) => GuildAreas[id].y)
    const more = Math.max(0, (finger ?? 0) - GuildAreaHeight)
    const between = (y: number) => (Math.abs(y - at.y) - GuildAreaHeight) / 2
    const near = Math.min(more / 2, ...side.filter((y) => y !== at.y).map(between))
    const over = at.y === Math.min(...side) ? more - near : near
    const under = at.y === Math.max(...side) ? more - near : near
    return {
        x: at.x,
        y: at.y - over,
        width: GuildAreaWidth,
        height: GuildAreaHeight + over + under
    }
}

export interface GuildLensPlace {
    readonly centre: Point
    readonly radius: number
    readonly press: BoundingBox
}

/** R-1.2.3 */
export function guildLensAt(
    guild: GuildId,
    finger: number,
    drawn: number = GuildLens.ofFinger
): GuildLensPlace {
    const at = GuildAreas[guild]
    const across = Math.min(GuildLens.most, Math.max(GuildLens.press, finger))
    const radius = Math.max(GuildLens.radius, Math.min(GuildLens.most, finger) * drawn)
    const inset = Math.max(GuildLens.inset, radius + GuildLens.edge)
    const from = (depth: number) =>
        westGuild(guild) ? at.x + depth : at.x + GuildAreaWidth - depth
    return {
        centre: { x: from(inset), y: at.y + inset },
        radius,
        press: {
            x: westGuild(guild) ? at.x : from(across),
            y: at.y,
            width: across,
            height: across
        }
    }
}

/**
 * Each of its points `size` times as far from the table's origin, then this far across and down.
 */
export interface GuildStand extends Point {
    readonly size: number
}

export const PrintedStand: GuildStand = { x: 0, y: 0, size: 1 }

export function standsAt({ x, y, size }: GuildStand, point: Point): Point {
    return { x: x + size * point.x, y: y + size * point.y }
}

export function guildBoardOn(table: BoundingBox, guild: GuildId, stand: GuildStand): BoundingBox {
    const scale = table.width / TableArea.width
    const at = standsAt(stand, GuildAreas[guild])
    return {
        x: table.x + (at.x - TableArea.x) * scale,
        y: table.y + (at.y - TableArea.y) * scale,
        width: GuildAreaWidth * stand.size * scale,
        height: GuildAreaHeight * stand.size * scale
    }
}

/** R-1.2.3 The print lies on its side, its top toward the board's nearer edge. */
export function uprightTurn(guild: GuildId): number {
    return westGuild(guild) ? 90 : -90
}

export function uprightTransform(guild: GuildId): string {
    return `translate(-50%, -50%) rotate(${uprightTurn(guild)}deg)`
}

export function guildAreaAt({ x, y }: Point): GuildId | undefined {
    return GuildIds.find((guild) => {
        const area = GuildAreas[guild]
        return (
            x >= area.x &&
            x <= area.x + GuildAreaWidth &&
            y >= area.y &&
            y <= area.y + GuildAreaHeight
        )
    })
}

export function uprightPoint(guild: GuildId, point: Point, box: BoundingBox): Point {
    const area = GuildAreas[guild]
    const scale = box.height / GuildAreaWidth
    const across = (point.x - area.x - GuildAreaWidth / 2) * scale
    const down = (point.y - area.y - GuildAreaHeight / 2) * scale
    const turn = (uprightTurn(guild) * Math.PI) / 180
    return {
        x: box.x + box.width / 2 + across * Math.cos(turn) - down * Math.sin(turn),
        y: box.y + box.height / 2 + across * Math.sin(turn) + down * Math.cos(turn)
    }
}

export function guildPrinted(guild: GuildId): boolean {
    return assetUrl(guildPanelAsset(guild)) !== undefined
}

export const GuildSizes = {
    marker: 36,
    rank: 40,
    /** R-4.7 */
    reeve: 20,
    good: 34,
    seal: 46,
    bead: 42,
    shilling: 42,
    vessel: 54,
    monster: 76
} as const

export const CrestCentre: Point = { x: 44, y: 38 }
export const RankRadius = 28
/** R-1.3 */
export const MarketCell = { width: 98, height: 46, tokenOffset: 28 } as const
export const CartCell = { width: 50, height: 46 } as const
export const KnightCell = 42
export const ScrollCell = { width: 130, height: 72 } as const
export const InventionCell = { width: 74, height: 76 } as const
export const VesselSpaceBox = { x: 254, y: 80, width: 236, height: 98 } as const
export const BarnBox = { x: 14, y: 80, width: 270, height: 264 } as const
export const DrawnBarnCount: Point = { x: 90, y: 100 }
export const CofferBox = { x: 370, y: 90, width: 120, height: 180 } as const
export const MonsterBox = { width: 140, height: 128 } as const
/** R-4.1 A barn column's first token stands highest. */
export const BarnStackStep = 40

const MarketSpacesPerBin = 4
const GoodRowY = (index: number) => 106 + index * 53
const MarketColumnX = (space: number) => 72 + (space - 1) * 104 + MarketCell.tokenOffset
const CartColumnX = (space: number) => 96 + (space - 1) * 56
const RankPlaces: Record<(typeof GuildRanks)[number], Point> = {
    apprentice: { x: 280, y: 32 },
    journeyman: { x: 360, y: 32 },
    master: { x: 440, y: 32 }
}

export const CartGoods: readonly Good[] = [...new Set(AlchemistCartSpaces.map(({ good }) => good))]

export function cartGoodRow(good: Good): Point {
    return { x: 34, y: GoodRowY(CartGoods.indexOf(good)) }
}

export function marketBinRow(good: Good): Point {
    return { x: 36, y: GoodRowY(Goods.indexOf(good)) }
}

export function marketBinBox(good: Good): BoundingBox {
    if (guildPrinted('merchant')) {
        return printedMarketBinBox(good)
    }
    const { x, y } = marketBinRow(good)
    const left = x - 22
    const right = MarketColumnX(MarketSpacesPerBin) - MarketCell.tokenOffset + MarketCell.width + 4
    return { x: left, y: y - 25, width: right - left, height: 50 }
}

/** R-1.3 */
export const PrintedColours: readonly Color[] = [
    ...new Set(KnightRowSections.map(({ colour }) => colour))
]

function drawnKnightCell(colour: Color, column: number): Point {
    return { x: 72 + (column - 1) * 48, y: 126 + PrintedColours.indexOf(colour) * 48 }
}

/** R-1.3 A row keeps its lane whoever plays. */
export function knightCell(colour: Color, column: number): Point {
    return guildPrinted('knight')
        ? printedKnightCell(colour, column)
        : drawnKnightCell(colour, column)
}

export function knightRowLabel(colour: Color): Point {
    return guildPrinted('knight')
        ? printedKnightRowLabel(colour)
        : { x: 28, y: drawnKnightCell(colour, 1).y }
}

const KnightRowHeight = 46
const KnightRowEndGap = 4

export function knightRowBox(colour: Color): BoundingBox {
    if (guildPrinted('knight')) {
        return printedKnightRowBox(colour)
    }
    const { x: left, y } = knightRowLabel(colour)
    const right = drawnKnightCell(colour, 6).x + KnightCell / 2 + KnightRowEndGap
    const start = left - 22
    return { x: start, y: y - KnightRowHeight / 2, width: right - start, height: KnightRowHeight }
}

/** R-1.3 */
export function knightSectionMiddle(firstColumn: number, lastColumn: number) {
    return drawnKnightCell(PrintedColours[0], (firstColumn + lastColumn) / 2).x
}
export const KnightSectionHeaderY = 88

/** R-5-H1 Rows of 3, 2, 1, left-aligned. */
const scrollPlace = (row: number, column: number): Point => ({
    x: 110 + (column - 1) * 150,
    y: 128 + (row - 1) * 88
})

const inventionPlace = (index: number): Point => ({
    x: 291 + (index % 3) * 80,
    y: 228 + Math.floor(index / 3) * 80
})

/** R-1.4-H3 Two chickens to a row. */
const chickenPlace = (space: number): Point => ({
    x: 340 + ((space - 1) % 2) * 100,
    y: 124 + Math.floor((space - 1) / 2) * 80
})

const BeadsPerRosaryRow = 6

/** R-1.4-H3 The rosary is unlimited for now, so a place for every seal in the box. */
export function rosaryBead(index: number): Point {
    if (guildPrinted('monk')) {
        return printedRosaryBead(index)
    }
    return {
        x: 44 + (index % BeadsPerRosaryRow) * 58,
        y: 130 + Math.floor(index / BeadsPerRosaryRow) * 62
    }
}

export const RosaryTotalAt: Point = { x: 190, y: 330 }

export const GuildSlots: ReadonlyMap<string, Point> = new Map<string, Point>([
    ...GuildTrackSpaces.map(({ id, rank }): [string, Point] => [id, RankPlaces[rank]]),
    ...MarketSpaces.map(({ id, good, space }): [string, Point] => [
        id,
        { x: MarketColumnX(space), y: marketBinRow(good).y }
    ]),
    ...AlchemistCartSpaces.map(({ id, good, space }): [string, Point] => [
        id,
        { x: CartColumnX(space), y: cartGoodRow(good).y }
    ]),
    [AlchemistVesselSpace.id, { x: 372, y: 129 }],
    ...Inventions.map(({ id }, index): [string, Point] => [id, inventionPlace(index)]),
    ...KnightRowSections.map(({ id, colour, firstColumn, lastColumn }): [string, Point] => [
        id,
        { x: knightSectionMiddle(firstColumn, lastColumn), y: drawnKnightCell(colour, 1).y }
    ]),
    ...KnightMonsterIcons.map(({ id }, index): [string, Point] => [
        id,
        { x: 420, y: 144 + index * 136 }
    ]),
    ...ScrollSpaces.map(({ id, row, column }): [string, Point] => [id, scrollPlace(row, column)]),
    [FarmerBarn.id, { x: BarnBox.x + BarnBox.width / 2, y: BarnBox.y + BarnBox.height / 2 }],
    [FarmerPurse.id, { x: 390, y: 300 }],
    ...ChickenSpaces.map(({ id, space }): [string, Point] => [id, chickenPlace(space)]),
    ['guild.monk.rosary', { x: 190, y: 192 }],
    ['guild.monk.coffer', { x: 430, y: 180 }]
])

const SlotGuilds: ReadonlyMap<string, GuildId> = new Map<string, GuildId>([
    ...GuildTrackSpaces.map(({ id, guild }): [string, GuildId] => [id, guild]),
    ...MarketSpaces.map(({ id }): [string, GuildId] => [id, 'merchant']),
    ...AlchemistCartSpaces.map(({ id }): [string, GuildId] => [id, 'alchemist']),
    [AlchemistVesselSpace.id, 'alchemist'],
    ...Inventions.map(({ id }): [string, GuildId] => [id, 'alchemist']),
    ...KnightRowSections.map(({ id }): [string, GuildId] => [id, 'knight']),
    ...KnightMonsterIcons.map(({ id }): [string, GuildId] => [id, 'knight']),
    ...ScrollSpaces.map(({ id }): [string, GuildId] => [id, 'noble']),
    [FarmerBarn.id, 'farmer'],
    [FarmerPurse.id, 'farmer'],
    ...ChickenSpaces.map(({ id }): [string, GuildId] => [id, 'farmer']),
    ['guild.monk.rosary', 'monk'],
    ['guild.monk.coffer', 'monk']
])

export function guildSlot(id: string): Point {
    const guild = SlotGuilds.get(id)
    const slot = (guild && guildPrinted(guild) ? PrintedGuildSlots : GuildSlots).get(id)
    if (!slot) {
        throw new Error(`No position for ${id}`)
    }
    return slot
}

const DrawnScrollBox = { width: ScrollCell.width + 6, height: ScrollCell.height + 6 } as const

export function scrollBox(id: string): BoundingBox {
    const { width, height } = guildPrinted('noble') ? PrintedScrollBox : DrawnScrollBox
    const { x, y } = guildSlot(id)
    return { x: x - width / 2, y: y - height / 2, width, height }
}

/** R-4.2.4 */
export function monsterIconMarker(id: string): Point {
    const slot = guildSlot(id)
    return guildPrinted('knight')
        ? printedMonsterIconMarker(slot)
        : { x: slot.x + 46, y: slot.y - 40 }
}

export function vesselForSaleSize(): number {
    return guildPrinted('alchemist') ? PrintedVesselSize : GuildSizes.vessel
}

/**
 * R-4.2.2 A token is a square as wide as its vessel, which is drawn at the square's top, two thirds
 * as tall as it is wide.
 */
export function vesselTokenAt(spaceId: SpaceId, vessel: VesselType): Point {
    const { x, y } = spaceGeometry(spaceId).vessels[vessel]
    return { x, y: y + VesselSize / 6 }
}

/** R-4.5.3 Covering the ferry symbol. */
export function vesselForSale(vessel: VesselType): Point {
    if (guildPrinted('alchemist')) {
        return printedVesselForSale(vessel)
    }
    const { x, y } = guildSlot(AlchemistVesselSpace.id)
    return { x: x + (VesselTypes.indexOf(vessel) - 1) * 76, y }
}

const DrawnVesselBox = 72

export function vesselForSaleBox(vessel: VesselType): BoundingBox {
    const size = guildPrinted('alchemist') ? PrintedVesselSize : DrawnVesselBox
    const { x, y } = vesselForSale(vessel)
    return { x: x - size / 2, y: y - size / 2, width: size, height: size }
}

/** R-4.1 */
export function barnTokenAt(good: Good, index: number): Point {
    const { x, y } = barnColumn(good)
    const step = guildPrinted('farmer') ? PrintedBarnStackStep : BarnStackStep
    return { x, y: y + index * step }
}

const BarnBottomGap = 6
const BarnColumnPress = 48

/** R-4.6.1 */
export function barnColumnBox(good: Good): BoundingBox {
    if (guildPrinted('farmer')) {
        return printedBarnColumnBox(good)
    }
    const { x, y } = barnColumn(good)
    const top = y - GuildSizes.good / 2 - 4
    return {
        x: x - BarnColumnPress / 2,
        y: top,
        width: BarnColumnPress,
        height: BarnBox.y + BarnBox.height - BarnBottomGap - top
    }
}

export function barnColumn(good: Good): Point {
    if (guildPrinted('farmer')) {
        return printedBarnColumn(good)
    }
    return { x: BarnBox.x + 36 + Goods.indexOf(good) * 50, y: BarnBox.y + 66 }
}

export function fanOffset(index: number, count: number, step: number): number {
    return (index - (count - 1) / 2) * step
}

export const TrackDiscSize = 22
export const VoyageFanStep = 16
export const ServiceFanStep = 14

/** R-3.7.5 Fitted to the print. */
const VoyageCentres: readonly Point[] = [
    { x: 1604, y: 143 },
    { x: 1653, y: 123 },
    { x: 1760, y: 125 },
    { x: 1810, y: 115 },
    { x: 1915, y: 125 },
    { x: 1965, y: 109 },
    { x: 2013, y: 80 }
]

/** R-4.9.2 Fitted to the print. */
const ServiceCentres: readonly Point[] = [
    { x: 690, y: 871 },
    { x: 788, y: 859 },
    { x: 878, y: 839 }
]

/** R-4.11 Over each sunray's numeral. */
const RayCentres: readonly Point[] = [
    { x: 863, y: 167 },
    { x: 893, y: 147 },
    { x: 943, y: 137 },
    { x: 997, y: 147 },
    { x: 1027, y: 173 }
]

/** R-4.12 */
const RayMarks: readonly Point[] = [
    { x: 778, y: 123 },
    { x: 855, y: 93 },
    { x: 945, y: 80 },
    { x: 1031, y: 83 },
    { x: 1094, y: 137 }
]

export const SunCentre: Point = { x: 945, y: 186 }

const ChartRowY = [797, 816, 836, 854, 874]

/** R-4.3.2 */
export const TileChart = {
    x: 1600,
    y: 766,
    width: 90,
    height: 120,
    headerY: 778,
    columns: [1616, 1640, 1662, 1682]
} as const

function placedBy<T extends { readonly id: string }>(
    rows: readonly T[],
    place: (row: T, index: number) => Point
): ReadonlyMap<string, Point> {
    return new Map(rows.map((row, index) => [row.id, place(row, index)]))
}

export const VoyageSpaces = placedBy(EpicVoyageTrack, (_, index) => VoyageCentres[index])
export const ServiceSpaces = placedBy(MilitaryServiceTrack, (_, index) => ServiceCentres[index])
export const EpochRays = placedBy(EpochTrack, (_, index) => RayCentres[index])
export const EpochRayMarks = placedBy(EpochTrack, (_, index) => RayMarks[index])
export const TileChartRows = placedBy(RegionTileChart, (_, index) => ({
    x: TileChart.columns[0],
    y: ChartRowY[index]
}))

export function trackPlace(table: ReadonlyMap<string, Point>, id: string): Point {
    const place = table.get(id)
    if (!place) {
        throw new Error(`No position for ${id}`)
    }
    return place
}

/** R-4.3.1 */
export const StackCentres: Record<RegionId, Point> = {
    sea: { x: 1034, y: 856 },
    island: { x: 1116, y: 856 },
    forest: { x: 1198, y: 856 },
    desert: { x: 1304, y: 856 },
    badlands: { x: 1387, y: 856 },
    mountain: { x: 1470, y: 856 }
}
export const StackSize = 72
export const StackPitch = StackCentres.island.x - StackCentres.sea.x
export const StackCountOffset: Point = { x: 30, y: -32 }
export const LandscapeCountOffset: Point = { x: LandscapeSize / 2, y: LandscapeSize / 2 }
export const VesselCountOffset: Point = { x: VesselSize / 2, y: VesselSize / 3 }
/** R-1.3 */
export const GoodCountOffset: Point = { x: 12, y: -13 }
export const GoodCountRadius = 9.5
export const BarnCountOffset: Point = { x: 14, y: -14 }

export function vesselForSaleCountOffset(): Point {
    const size = vesselForSaleSize()
    return { x: size * 0.4, y: -size * 0.37 }
}

export const CountChipHeight = 20
export const CountChipRim = 2
export const countChipWidth = (count: string | number) => 10 + `${count}`.length * 9
/** In board units. */
export const StackCountSize = 24

export function stackBox({ x, y }: Point): BoundingBox {
    const left = x - StackSize / 2
    const top = y + StackCountOffset.y - StackCountSize / 2
    return {
        x: left,
        y: top,
        width: x + StackCountOffset.x + StackCountSize / 2 - left,
        height: y + StackSize / 2 - top
    }
}

/** R-4.11.1 */
export const DieCentre: Point = { x: 966, y: 866 }
export const DieSize = 44

/** R-4.10.2 One barrel per printed colour. */
export const BarrelCentres: Partial<Record<Color, Point>> = {
    [Color.Blue]: { x: 1784, y: 802 },
    [Color.Yellow]: { x: 1784, y: 862 },
    [Color.Red]: { x: 1957, y: 802 },
    [Color.Purple]: { x: 1917, y: 862 },
    [Color.Green]: { x: 1990, y: 862 }
}
export const BarrelSize = 54
export const BarrelSulfurSize = 16
export const BarrelDisc: Point = { x: 0, y: -12 }
export const BarrelSulfur: readonly Point[] = [
    { x: -16, y: 10 },
    { x: 0, y: 10 },
    { x: 16, y: 10 }
]

export function barrelCentre(colour: Color): Point {
    const centre = BarrelCentres[colour]
    if (!centre) {
        throw new Error(`No barrel for ${colour}`)
    }
    return centre
}

/** R-4.10.2 */
export function seatBarrelCentre(shown: Color, own: Color): Point {
    return BarrelCentres[shown] ?? barrelCentre(own)
}

export const SupplyCorner: Point = { x: 60, y: BoardHeight - 60 }
export const SupplyToken = 34

/** Px of the table for each unit of a guild's own board. */
export const GuildScale = GuildAreaWidth / GuildBox.width

export function guildPoint(guild: GuildId, { x, y }: Point): Point {
    const area = GuildAreas[guild]
    return { x: area.x + x * GuildScale, y: area.y + y * GuildScale }
}
