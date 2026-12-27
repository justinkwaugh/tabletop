import { assertExists } from '@tabletop/common'
import {
    Terrain,
    tileOf,
    type Building,
    type Land,
    type PlaceId,
    type Side,
    type TileId
} from '@tabletop/roads-and-boats'
import { add, atAngle, hexCorners, isInside, rotate, tileCenter, type Point } from './geometry.js'
import { artOf, layHalf, shapeOf, type RiverShape, type TileArt } from './tileArt.js'

export type Ground = {
    readonly place: PlaceId
    readonly outline: readonly Point[]
    readonly node: Point
    readonly sites: readonly Point[]
    readonly siteSize: number
}

export type Stream = {
    readonly place: PlaceId
    readonly outline: readonly Point[]
    readonly moorings: readonly Point[]
}

export type Anatomy = {
    readonly id: TileId
    readonly center: Point
    readonly art: TileArt
    readonly grounds: readonly Ground[]
    readonly streams: readonly Stream[]
}

export const BUILDING_SIZE = 126
const CITY_BUILDING_SIZE = 100

const CITY_MOORINGS: readonly Point[] = [30, 150, -30, -150, 90, -90].map((angle) =>
    atAngle(angle, 170)
)
const CITY_SITES: readonly Point[] = [
    { x: -52, y: 0 },
    { x: 52, y: 0 }
]
const WHOLE = hexCorners()

function readLoop(outline: string): Point[] {
    return outline.split(' ').map((pair) => {
        const [x, y] = pair.split(',').map(Number)
        return { x, y }
    })
}

function openGround(id: TileId, center: Point): Ground {
    return {
        place: `${id}/0`,
        outline: WHOLE.map((point) => add(center, point)),
        node: center,
        sites: [center],
        siteSize: BUILDING_SIZE
    }
}

function cityOf(id: TileId, center: Point): Pick<Anatomy, 'grounds' | 'streams'> {
    return {
        grounds: [
            {
                ...openGround(id, center),
                outline: hexCorners(46).map((point) => add(center, point)),
                sites: CITY_SITES.map((site) => add(center, site)),
                siteSize: CITY_BUILDING_SIZE
            }
        ],
        streams: [
            {
                place: `${id}/r0`,
                outline: WHOLE.map((point) => add(center, point)),
                moorings: CITY_MOORINGS.map((mooring) => add(center, mooring))
            }
        ]
    }
}

type Laying = (x: number, y: number) => Point

function layingOf(art: TileArt, center: Point): Laying {
    return (x, y) => add(center, rotate({ x: art.mirrored ? -x : x, y }, art.turn * 60))
}

function riverBanks(
    land: Land,
    id: TileId,
    { banks }: RiverShape,
    art: TileArt,
    lay: Laying
): Ground[] {
    const grounds = banks.map(({ halves, outline, site }): Ground => {
        const half = layHalf(halves[0], art)
        const along = land.banksAlong(id, Math.floor(half / 2))
        const [x, y, size] = site
        return {
            place: along[Math.min(half % 2, along.length - 1)],
            outline: readLoop(outline).map((point) => lay(point.x, point.y)),
            node: lay(x, y),
            sites: [lay(x, y)],
            siteSize: Math.min(BUILDING_SIZE, size * 1.8)
        }
    })
    return joinSamePlaces(grounds)
}

// The art may draw two patches of land where the rules see one bank. The larger comes first.
function joinSamePlaces(grounds: readonly Ground[]): Ground[] {
    const places = [...new Set(grounds.map(({ place }) => place))]
    return places.map((place) => {
        const patches = grounds
            .filter((ground) => ground.place === place)
            .toSorted((a, b) => b.outline.length - a.outline.length)
        return {
            ...patches[0],
            outline: patches.flatMap(({ outline }) => outline)
        }
    })
}

function riverTile(
    land: Land,
    id: TileId,
    shape: RiverShape,
    art: TileArt,
    center: Point
): Pick<Anatomy, 'grounds' | 'streams'> {
    const lay = layingOf(art, center)
    const places = land.waters(id)
    return {
        grounds: riverBanks(land, id, shape, art, lay),
        streams: shape.waters.map(({ sides, outline, moorings }) => {
            const [side] = sides.map((edge) => Math.floor(layHalf(edge * 2, art) / 2))
            const water = places.find((candidate) => candidate.sides.includes(side))
            return {
                place: water?.id ?? `${id}/r0`,
                outline: readLoop(outline).map((point) => lay(point.x, point.y)),
                moorings: moorings.map(([x, y]) => lay(x, y))
            }
        })
    }
}

function survey(land: Land, id: TileId): Anatomy {
    const center = tileCenter(id)
    const art = artOf(land, id)
    const shape = shapeOf(art)
    const parts = shape
        ? riverTile(land, id, shape, art, center)
        : land.tile(id).terrain === Terrain.City
          ? cityOf(id, center)
          : { grounds: [openGround(id, center)], streams: [] }
    return { id, center, art, ...parts }
}

const surveyed = new WeakMap<Land, Map<TileId, Anatomy>>()

export function anatomyOf(land: Land, id: TileId): Anatomy {
    const known = surveyed.get(land) ?? new Map<TileId, Anatomy>()
    surveyed.set(land, known)
    const anatomy = known.get(id) ?? survey(land, id)
    known.set(id, anatomy)
    return anatomy
}

export function groundAt(land: Land, place: PlaceId): Ground | undefined {
    const { grounds } = anatomyOf(land, tileOf(place))
    return grounds.find((ground) => ground.place === place)
}

export function middleOf(land: Land, place: PlaceId): Point {
    const { streams, center } = anatomyOf(land, tileOf(place))
    const stream = streams.find((candidate) => candidate.place === place)
    return stream?.moorings[0] ?? groundAt(land, place)?.node ?? center
}

// Two buildings share the land of a river city.
export function siteOf(
    land: Land,
    building: Building,
    buildings: readonly Building[]
): { at: Point; size: number } {
    const ground = groundAt(land, building.place)
    assertExists(ground, `No land for a building at ${building.place}`)
    const index = buildings.filter(({ place }) => place === building.place).indexOf(building)
    return { at: ground.sites[index], size: ground.siteSize }
}

// Which way along a side the bank lies, where a river splits it in two.
export function bankShift(land: Land, place: PlaceId, side: Side): -1 | 0 | 1 {
    const banks = land.banksAlong(tileOf(place), side)
    if (banks.length < 2) return 0
    return banks.indexOf(place) === 0 ? -1 : 1
}

export function placeAt({ grounds, streams }: Anatomy, point: Point): PlaceId | undefined {
    const bank = grounds.find(({ outline }) => isInside(point, outline))
    const water = streams.find(({ outline }) => isInside(point, outline))
    return bank?.place ?? water?.place
}
