import { describe, expect, it } from 'vitest'
import { assertExists, type Point } from '@tabletop/common'
import { MAP_IDS, boardMap, cityById, type CityId, type RailroadId } from '@tabletop/ride-the-rails'
import { buildState } from '@tabletop/ride-the-rails/testing'
import { hexCells } from './boardGeometry.js'
import { CITY_CENTRE_INSET } from './boardLook.js'
import { CITY_NAME, cityNameSpots, cityNameTag, drawnCityName, namedCities } from './cityNames.js'
import { insetCellCorners } from './pickMarks.js'

const RED: RailroadId = 'railroad.red'
const DENVER: CityId = 'city.usa.denver'
const KANSAS_CITY: CityId = 'city.usa.kansas-city'
const PORTLAND_OREGON: CityId = 'city.usa.portland-or'

function namedIds(track: Record<string, RailroadId[]>): CityId[] {
    return namedCities(buildState({ track })).map((name) => name.cityId)
}

/** Whether a point lies inside a convex polygon whose corners run round it in either direction. */
function insideConvex(point: Point, corners: readonly Point[]): boolean {
    const turns = corners.map((corner, index) => {
        const next = corners[(index + 1) % corners.length] ?? corner
        return (
            (next.x - corner.x) * (point.y - corner.y) - (next.y - corner.y) * (point.x - corner.x)
        )
    })
    return turns.every((turn) => turn >= 0) || turns.every((turn) => turn <= 0)
}

describe('the city names drawn on the board', () => {
    it('names every city of an empty map, in map order', () => {
        expect(namedIds({})).toEqual(boardMap('map.usa').cities.map((city) => city.id))
    })

    it('draws no name in a city that holds a locomotive, a cube placed this turn too', () => {
        const named = namedIds({
            [cityById(DENVER).hexId]: [RED],
            [cityById(KANSAS_CITY).hexId]: [RED, 'railroad.blue']
        })
        expect(named).not.toContain(DENVER)
        expect(named).not.toContain(KANSAS_CITY)
        expect(named).toHaveLength(boardMap('map.usa').cities.length - 2)
    })

    it('keeps the same name for a city from state to state, so a name is measured once', () => {
        const before = namedCities(buildState())
        const after = namedCities(buildState({ track: { [cityById(DENVER).hexId]: [RED] } }))
        const kansasCity = (names: typeof before) =>
            names.find((name) => name.cityId === KANSAS_CITY)
        expect(kansasCity(after)).toBe(kansasCity(before))
    })

    it('drops the state from both Portlands, as the map prints them', () => {
        expect(drawnCityName('Portland (Oregon)')).toBe('Portland')
        expect(drawnCityName('Portland (Maine)')).toBe('Portland')
        expect(drawnCityName('Saint-Jean-sur-Richelieu')).toBe('Saint-Jean-sur-Richelieu')
        const portland = namedCities(buildState()).find((name) => name.cityId === PORTLAND_OREGON)
        expect(portland?.text).toBe('Portland')
        expect(cityById(PORTLAND_OREGON).name).toBe('Portland (Oregon)')
    })

    it('centres each name on its city’s cube slots, in the city’s own cell (Berlin’s first)', () => {
        for (const mapId of MAP_IDS) {
            for (const spot of cityNameSpots(mapId)) {
                const cell = hexCells(spot.hexId)[0]
                assertExists(cell)
                expect(spot.x).toBe(cell.center.x)
                expect(spot.y).toBe(cell.center.y + 2)
            }
        }
    })

    it('gives every name on every map a room whose box, halo and all, lies inside the cream centre', () => {
        const halo = CITY_NAME.haloWidth / 2
        for (const mapId of MAP_IDS) {
            for (const spot of cityNameSpots(mapId)) {
                const cell = hexCells(spot.hexId)[0]
                assertExists(cell)
                const cream = insetCellCorners(cell, CITY_CENTRE_INSET)
                const half = spot.room / 2 + halo
                const corners = [-1, 1].flatMap((across) =>
                    [-1, 1].map((down) => ({
                        x: spot.x + across * half,
                        y: spot.y + down * CITY_NAME.halfHeight
                    }))
                )
                for (const corner of corners) {
                    expect(insideConvex(corner, cream), `${spot.text} on ${mapId}`).toBe(true)
                }
                // Room enough to read: no narrower than four letters of the serif.
                expect(spot.room).toBeGreaterThan(CITY_NAME.fontSize * 4)
            }
        }
    })
})

describe('the city name tag', () => {
    const denverHex = cityById(DENVER).hexId

    it('names the city under the hex, by the map’s full name', () => {
        expect(cityNameTag('map.usa', denverHex, [], false)).toEqual({
            cityId: DENVER,
            hexId: denverHex,
            name: 'Denver'
        })
        expect(cityNameTag('map.usa', cityById(PORTLAND_OREGON).hexId, [], false)?.name).toBe(
            'Portland (Oregon)'
        )
    })

    it('names nothing over a plain hex, over no hex, or over a hex of another map', () => {
        expect(cityNameTag('map.usa', 'hex.usa.8-24', [], false)).toBeUndefined()
        expect(cityNameTag('map.usa', undefined, [], false)).toBeUndefined()
        expect(cityNameTag('map.de', denverHex, [], false)).toBeUndefined()
    })

    it('hides while a popup or the Ride button stands at the city, and while pieces fly', () => {
        expect(cityNameTag('map.usa', denverHex, [denverHex], false)).toBeUndefined()
        expect(cityNameTag('map.usa', denverHex, ['hex.usa.8-24'], false)?.cityId).toBe(DENVER)
        expect(cityNameTag('map.usa', denverHex, [], true)).toBeUndefined()
    })
})
