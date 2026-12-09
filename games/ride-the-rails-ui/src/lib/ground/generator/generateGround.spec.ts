import { describe, expect, it } from 'vitest'
import { MAP_IDS, type HexId, type MapId } from '@tabletop/ride-the-rails'
import { boardGeometry } from '$lib/utils/boardGeometry.js'
import { takesTerrain } from '$lib/utils/boardLook.js'
import { packageFile } from '$lib/testing/paletteSource.js'
import {
    generateGround,
    GROUND_FILES,
    groundModule,
    nameIsClear,
    nameIsInside,
    type GeneratedGround
} from './generateGround.js'
import type { TerrainKind } from './geography.js'

// The whole generator runs once per map, for every check below.
const runs = new Map<MapId, GeneratedGround>()
function ground(mapId: MapId): GeneratedGround {
    const known = runs.get(mapId)
    if (known) return known
    const run = generateGround(mapId)
    runs.set(mapId, run)
    return run
}

function cityHex(mapId: MapId, name: string): HexId {
    const city = boardGeometry(mapId).map.cities.find((candidate) => candidate.name === name)
    if (!city) throw new Error(`No city ${name} on ${mapId}`)
    return city.hexId
}

/** Whether water lies along any side of the hex, within a few board units outside it. */
function hexTouchesWater(mapId: MapId, hexId: HexId): boolean {
    const { waterAt } = ground(mapId)
    const place = boardGeometry(mapId).place(hexId)
    return place.outline.some((corner, index) => {
        const next = place.outline[(index + 1) % place.outline.length]
        return [0.1, 0.3, 0.5, 0.7, 0.9].some((t) => {
            const side = {
                x: corner.x + (next.x - corner.x) * t,
                y: corner.y + (next.y - corner.y) * t
            }
            const out = { x: side.x - place.center.x, y: side.y - place.center.y }
            const length = Math.hypot(out.x, out.y)
            return [3, 7].some((reach) =>
                waterAt({
                    x: side.x + (out.x / length) * reach,
                    y: side.y + (out.y / length) * reach
                })
            )
        })
    })
}

function touchesWater(mapId: MapId, name: string): boolean {
    return hexTouchesWater(mapId, cityHex(mapId, name))
}

/** The hexes next to a city's hex: their centres one hex apart. */
function hexesBeside(mapId: MapId, name: string): HexId[] {
    const geometry = boardGeometry(mapId)
    const center = geometry.place(cityHex(mapId, name)).center
    return geometry.hexIds.filter((hexId) => {
        const other = geometry.place(hexId).center
        const distance = Math.hypot(other.x - center.x, other.y - center.y)
        return distance > 1 && distance < 75
    })
}

function kindOf(mapId: MapId, name: string): TerrainKind | undefined {
    return ground(mapId).kinds.get(cityHex(mapId, name))
}

const FORESTS: readonly TerrainKind[] = ['conifer', 'boreal', 'mixedwood', 'forest', 'eucalypt']
const ARID: readonly TerrainKind[] = ['desert', 'saltbush']
/**
 * The affine part's miss; the correction then passes through every city. The USA's board is drawn
 * freer than the expansions', so its affine fit misses by more: 64.8 against 38.5 to 54.6.
 */
const FIT_BOUND: Readonly<Record<MapId, number>> = {
    'map.usa': 65,
    'map.au': 60,
    'map.ca': 60,
    'map.fr': 60,
    'map.de': 60
}

// Each run draws a map's whole field, a few seconds of work.
describe('the terrain atlas generator', { timeout: 60_000 }, () => {
    it.each(MAP_IDS)(
        '%s: the committed ground is exactly a fresh run of the generator',
        (mapId) => {
            expect(groundModule(ground(mapId).data)).toBe(packageFile(GROUND_FILES[mapId]))
        }
    )

    it('draws the same ground on every run', () => {
        expect(groundModule(generateGround('map.ca').data)).toBe(
            groundModule(ground('map.ca').data)
        )
    })

    it.each(MAP_IDS)(
        '%s: every plain and mountain hex has a terrain colour, and only those',
        (mapId) => {
            const { terrain } = ground(mapId).data
            const coloured = boardGeometry(mapId).hexIds.filter(takesTerrain)
            expect(coloured.length).toBeGreaterThan(100)
            expect(Object.keys(terrain).sort()).toEqual([...coloured].sort())
            for (const hexId of coloured) expect(terrain[hexId], hexId).toMatch(/^#[0-9a-f]{6}$/)
        }
    )

    it.each(MAP_IDS)(
        '%s: the affine fit misses its cities by no more than its bound (rms)',
        (mapId) => {
            expect(ground(mapId).fit.rms).toBeLessThanOrEqual(FIT_BOUND[mapId])
        }
    )

    it.each(MAP_IDS)(
        '%s: draws water, its shoreline, three lining lines, and hachure on each mountain map',
        (mapId) => {
            const { data } = ground(mapId)
            for (const path of [data.water, data.shoreline, ...data.lining])
                expect(path).toMatch(/^M/)
            expect(data.lining).toHaveLength(3)
            const mountains = boardGeometry(mapId).map.hexes.some(
                (hex) => hex.terrain === 'mountain'
            )
            if (mountains) expect(data.hachure).toMatch(/^M[\d.]+ [\d.]+l/)
            else expect(data.hachure).toBe('')
        }
    )

    it.each(MAP_IDS)(
        '%s: no name on a hex, the title or the start legend, every name inside the frame',
        (mapId) => {
            const { names } = ground(mapId).data
            const geometry = boardGeometry(mapId)
            expect(names.length).toBeGreaterThan(2)
            for (const name of names) {
                expect(nameIsClear(name, geometry), name.text).toBe(true)
                expect(nameIsInside(name, geometry), name.text).toBe(true)
            }
        }
    )

    it('USA: Lake Michigan touches Chicago and Milwaukee, not Denver; Phoenix is desert, Seattle forest', () => {
        expect(touchesWater('map.usa', 'Chicago')).toBe(true)
        expect(touchesWater('map.usa', 'Milwaukee')).toBe(true)
        expect(touchesWater('map.usa', 'Denver')).toBe(false)
        expect(kindOf('map.usa', 'Phoenix')).toBe('desert')
        expect(FORESTS).toContain(kindOf('map.usa', 'Seattle'))
    })

    it('Australia: Adelaide and Melbourne touch water, Broken Hill is arid (the saltbush plains east of the desert line)', () => {
        expect(touchesWater('map.au', 'Adelaide')).toBe(true)
        expect(touchesWater('map.au', 'Melbourne')).toBe(true)
        expect(ARID).toContain(kindOf('map.au', 'Broken Hill'))
    })

    it('Canada: Toronto touches Lake Ontario, Sudbury is forest, the United States is land south of the lake', () => {
        const { fit, waterAt } = ground('map.ca')
        expect(touchesWater('map.ca', 'Toronto')).toBe(true)
        expect(waterAt(fit.toBoard([43.6, -78.0]))).toBe(true)
        expect(FORESTS).toContain(kindOf('map.ca', 'Sudbury'))
        expect(waterAt(fit.toBoard([42.9, -77.2]))).toBe(false)
    })

    it('France: Marseille, Brest and Geneve touch water, Paris and Lyon do not', () => {
        expect(touchesWater('map.fr', 'Marseille')).toBe(true)
        expect(touchesWater('map.fr', 'Brest')).toBe(true)
        expect(touchesWater('map.fr', 'Geneve')).toBe(true)
        expect(touchesWater('map.fr', 'Paris')).toBe(false)
        expect(touchesWater('map.fr', 'Lyon')).toBe(false)
    })

    it('Germany: Kiel and the coast beside Hamburg touch water, Berlin and München do not', () => {
        expect(touchesWater('map.de', 'Kiel')).toBe(true)
        expect(
            hexesBeside('map.de', 'Hamburg').some((hexId) => hexTouchesWater('map.de', hexId))
        ).toBe(true)
        expect(touchesWater('map.de', 'Berlin')).toBe(false)
        expect(touchesWater('map.de', 'München')).toBe(false)
    })
})
