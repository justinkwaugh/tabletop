import { assertExists, type Point } from '@tabletop/common'
import {
    MAP_IDS,
    boardMap,
    railroadsIn,
    type CityId,
    type HexId,
    type HydratedRideTheRailsGameState,
    type MapId
} from '@tabletop/ride-the-rails'
import { hexCells } from './boardGeometry.js'
import { CITY_CENTRE_INSET } from './boardLook.js'
import { TRACK_Y } from './hexFrame.js'
import { insetCellCorners } from './pickMarks.js'

/**
 * Art plan, City names: a city's name in the board's serif, in ink over a halo of the plains'
 * cream, centred on its cube slots. In board units.
 */
export const CITY_NAME = {
    fontSize: 11,
    /** The halo, a stroke drawn under the letters: a quarter of their size. */
    haloWidth: 11 / 4,
    /**
     * How far the baseline stands below the slots' middle: the serif's box (its ascent 0.97 of its
     * size, its descent 0.27) is then centred there, as the bonus pill's amount is.
     */
    baselineShift: 11 * 0.35,
    /** Half the name's box from top to bottom: the serif's 0.62 of its size, and a little over. */
    halfHeight: 11 * 0.65,
    /** Kept between the ends of the halo and the cream centre's edge. */
    margin: 0.5
} as const

export type CityNameSpot = {
    cityId: CityId
    hexId: HexId
    /** The name as the board draws it (`drawnCityName`). */
    text: string
    /** The name's middle: the middle of its cube slots, in the city's own cell. */
    x: number
    y: number
    /** The widest the name may be drawn, its halo inside the city's cream centre. */
    room: number
}

/**
 * The name the board draws for a city: the map's name without the state it adds to tell two
 * cities apart ("Portland (Oregon)" draws "Portland"). The full name stays in every accessible
 * name, the log and the name tag.
 */
export function drawnCityName(name: string): string {
    return name.replace(/\s*\([^()]*\)$/, '')
}

/** How far a row of a convex outline reaches either side of `x`: the nearer of its two edges. */
function halfSpanAt(corners: readonly Point[], x: number, y: number): number {
    const crossings = corners.flatMap((corner, index) => {
        const next = corners[(index + 1) % corners.length] ?? corner
        if (corner.y === next.y || (corner.y - y) * (next.y - y) > 0) return []
        return [corner.x + ((y - corner.y) * (next.x - corner.x)) / (next.y - corner.y)]
    })
    return Math.min(x - Math.min(...crossings), Math.max(...crossings) - x)
}

/**
 * A city's name on its cube slots, in its own cell (R-8.5: Berlin's first, where its passenger
 * stands), and as wide as the cream centre lets the name's box and halo be at the box's top and
 * bottom, either way up the map's hexes stand.
 */
function nameSpot(cityId: CityId, hexId: HexId, name: string): CityNameSpot {
    const cell = hexCells(hexId)[0]
    assertExists(cell, `No cell for hex ${hexId}`)
    const cream = insetCellCorners(cell, CITY_CENTRE_INSET)
    const x = cell.center.x
    const y = cell.center.y + TRACK_Y
    const half = Math.min(
        halfSpanAt(cream, x, y - CITY_NAME.halfHeight),
        halfSpanAt(cream, x, y + CITY_NAME.halfHeight)
    )
    return {
        cityId,
        hexId,
        text: drawnCityName(name),
        x,
        y,
        room: 2 * (half - CITY_NAME.margin) - CITY_NAME.haloWidth
    }
}

const SPOTS: ReadonlyMap<MapId, readonly CityNameSpot[]> = new Map(
    MAP_IDS.map((mapId) => [
        mapId,
        boardMap(mapId).cities.map((city) => nameSpot(city.id, city.hexId, city.name))
    ])
)

/** Where each city of a map draws its name, in map order; the same spots every time. */
export function cityNameSpots(mapId: MapId): readonly CityNameSpot[] {
    const spots = SPOTS.get(mapId)
    assertExists(spots, `No city names for ${mapId}`)
    return spots
}

/**
 * Contract, Map: the cities that draw their name in the state shown: each one holding no
 * locomotive. A city's first cube, placed this turn or long ago, takes its name away; an Undo
 * that takes the cube back brings it back.
 */
export function namedCities(state: HydratedRideTheRailsGameState): CityNameSpot[] {
    return cityNameSpots(state.mapId).filter(
        (spot) => railroadsIn(state.track, spot.hexId).length === 0
    )
}

export type CityNameTag = {
    cityId: CityId
    hexId: HexId
    /** The map's full name: "Portland (Oregon)". */
    name: string
}

/**
 * Contract, Look: city name tag. The city a tag names over a hex of the shown map, the one under
 * a resting mouse or a held finger: none over a hex with no city, none where a popup or the Ride
 * button stands (`covered`), and none while pieces fly over the board.
 */
export function cityNameTag(
    mapId: MapId,
    hexId: HexId | undefined,
    covered: readonly (HexId | undefined)[],
    flying: boolean
): CityNameTag | undefined {
    if (!hexId || flying || covered.includes(hexId)) return undefined
    const city = boardMap(mapId).cities.find((candidate) => candidate.hexId === hexId)
    return city && { cityId: city.id, hexId, name: city.name }
}
