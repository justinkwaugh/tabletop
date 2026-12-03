import { describe, expect, it } from 'vitest'
import { CityKind, PRAIRIE_MAP } from '@tabletop/prairie-railroads'
import { boardLayout, cityRadius } from './boardLayout.js'
import {
    LAND_EDGES,
    RIVER_SIDES,
    RIVER_WIDTH,
    RiverWeight,
    distanceToLine,
    ground,
    type RiverSide,
    type Xy
} from './ground.js'
import groundLayerSource from '../components/board/GroundLayer.svelte?raw'
import trackLayerSource from '../components/board/TrackLayer.svelte?raw'

const WEIGHTS = [RiverWeight.Missouri, RiverWeight.Main, RiverWeight.Minor]

const layout = boardLayout(PRAIRIE_MAP)
const drawn = ground(PRAIRIE_MAP)

// The least room a river leaves beside a place's icon: about 8 units.
const RIVER_ROOM = 7.5

// Where the river crosses the vertical (x) or horizontal (y) line through a value, nearest the
// given point along that line.
function crossing(line: readonly Xy[], axis: 0 | 1, value: number, near: number): number | null {
    let best: number | null = null
    for (let i = 0; i < line.length - 1; i++) {
        const a = line[i]
        const b = line[i + 1]
        if ((a[axis] - value) * (b[axis] - value) > 0 || a[axis] === b[axis]) continue
        const t = (value - a[axis]) / (b[axis] - a[axis])
        const other = axis === 0 ? 1 : 0
        const at = a[other] + t * (b[other] - a[other])
        if (best === null || Math.abs(at - near) < Math.abs(best - near)) best = at
    }
    return best
}

function crosses(line: readonly Xy[], from: Xy, to: Xy): boolean {
    const side = (p: Xy, a: Xy, b: Xy) =>
        (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    for (let i = 0; i < line.length - 1; i++) {
        const a = line[i]
        const b = line[i + 1]
        if (side(a, from, to) * side(b, from, to) <= 0 && side(from, a, b) * side(to, a, b) <= 0) {
            return true
        }
    }
    return false
}

function nearestPoint(line: readonly Xy[], p: Xy): Xy {
    let best: Xy = line[0]
    for (let i = 0; i < line.length - 1; i++) {
        const a = line[i]
        const b = line[i + 1]
        const dx = b[0] - a[0]
        const dy = b[1] - a[1]
        const t = Math.max(
            0,
            Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))
        )
        const q: Xy = [a[0] + t * dx, a[1] + t * dy]
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(best[0] - p[0], best[1] - p[1])) {
            best = q
        }
    }
    return best
}

function at(placeId: string): Xy {
    const point = layout.cities[placeId]
    return [point.x, point.y]
}

// True when the river passes the place on the side named.
function passes(line: readonly Xy[], rule: RiverSide): boolean {
    const [x, y] = at(rule.place)
    switch (rule.side) {
        case 'north':
        case 'south': {
            const across = crossing(line, 0, x, y)
            return across !== null && (rule.side === 'north' ? across < y : across > y)
        }
        case 'east':
        case 'west': {
            const across = crossing(line, 1, y, x)
            return across !== null && (rule.side === 'east' ? across > x : across < x)
        }
        case 'between':
            return crosses(line, [x, y], at(rule.other))
        default: {
            const [nx, ny] = nearestPoint(line, [x, y])
            const north = ny < y
            const east = nx > x
            return rule.side === `${north ? 'north' : 'south'}-${east ? 'east' : 'west'}`
        }
    }
}

describe('the ground', () => {
    it('anchors every river to places it passes', () => {
        expect(Object.keys(RIVER_SIDES).toSorted()).toEqual(Object.keys(drawn.rivers).toSorted())
        const places = new Set(PRAIRIE_MAP.cities.map((city) => city.id))
        const unknown = Object.values(RIVER_SIDES)
            .flat()
            .flatMap((rule) => (rule.side === 'between' ? [rule.place, rule.other] : [rule.place]))
            .filter((id) => !places.has(id))
        expect(unknown).toEqual([])
    })

    it('passes each anchored place on the side the river really passes it', () => {
        const wrong = Object.entries(RIVER_SIDES).flatMap(([name, rules]) =>
            rules
                .filter((rule) => !passes(drawn.rivers[name].line, rule))
                .map((rule) => `${name} ${rule.side} ${rule.place}`)
        )
        expect(wrong).toEqual([])
    })

    it('finds a river on the wrong side of a place', () => {
        const kansas = drawn.rivers.Kansas.line
        expect(passes(kansas, { place: 'topeka', side: 'south' })).toBe(false)
        expect(passes(kansas, { place: 'topeka', side: 'east' })).toBe(false)
        expect(passes(drawn.rivers.Neosho.line, { place: 'emporia', side: 'south-west' })).toBe(
            false
        )
        expect(
            passes(drawn.rivers.Arkansas.line, {
                place: 'larned',
                side: 'between',
                other: 'great-bend'
            })
        ).toBe(false)
    })

    it('keeps every river about 8 units clear of every place', () => {
        const close = Object.entries(drawn.rivers).flatMap(([name, river]) =>
            PRAIRIE_MAP.cities
                .map((city) => ({
                    city,
                    room: distanceToLine(at(city.id), river.line) - cityRadius(city)
                }))
                .filter(({ room }) => room < RIVER_ROOM)
                .map(({ city, room }) => `${name} ${room.toFixed(1)} from ${city.id}`)
        )
        expect(close).toEqual([])
    })

    it('makes the Missouri the land’s north-east edge, with every start chip in Missouri', () => {
        const missouri = drawn.rivers.Missouri.line
        const west = PRAIRIE_MAP.cities.filter((city) => city.kind === CityKind.Start)
        for (const city of west) {
            const [x, y] = at(city.id)
            if (y < 240) expect(crossing(missouri, 1, y, x)).toBeGreaterThan(x)
        }
        for (const chip of layout.startChips) {
            const top = crossing(missouri, 1, chip.y, chip.x) ?? LAND_EDGES.east
            const bottom = crossing(missouri, 1, chip.y + chip.height, chip.x) ?? LAND_EDGES.east
            expect(chip.x).toBeGreaterThan(Math.max(top, bottom, LAND_EDGES.east))
        }
        // It turns east at Kansas City, between Leavenworth's chips and Kansas City's.
        const chipsOf = (cityId: string) =>
            layout.startChips.filter((chip) => chip.cityId === cityId)
        const above = Math.max(...chipsOf('leavenworth').map((chip) => chip.y + chip.height))
        const below = Math.min(...chipsOf('kansas-city').map((chip) => chip.y))
        for (const chip of chipsOf('kansas-city')) {
            for (const x of [chip.x, chip.x + chip.width]) {
                const turn = crossing(missouri, 0, x, (above + below) / 2)
                expect(turn).toBeGreaterThan(above)
                expect(turn).toBeLessThan(below)
            }
        }
    })

    it('draws the Flint Hills along their whole band, and the ground in under 43,000 characters', () => {
        const strokes = [...drawn.hachure.matchAll(/M([\d.-]+) ([\d.-]+)/g)].map((m) => [
            Number(m[1]),
            Number(m[2])
        ])
        expect(strokes.length).toBe(drawn.hachureStrokes)
        // From Manhattan to the south edge, every stretch of the band holds strokes.
        for (let top = 180; top < LAND_EDGES.south; top += 80) {
            expect(strokes.filter(([, y]) => y >= top && y < top + 80).length).toBeGreaterThan(10)
        }
        const size =
            drawn.land.length +
            drawn.hachure.length +
            drawn.stateLines.length +
            drawn.riverPaths
                .flatMap((paths) => [paths.centre, ...paths.linings.map((lining) => lining.d)])
                .join('').length
        expect(size).toBeLessThan(43_000)
    })

    it('draws every river thinner than a link, so a river is never taken for one', () => {
        const link = Number(
            /stroke="var\(--pr-track\)"\s+stroke-width="([\d.]+)"/.exec(trackLayerSource)?.[1]
        )
        expect(link).toBeGreaterThan(0)
        expect(Object.keys(RIVER_WIDTH)).toHaveLength(WEIGHTS.length)
        for (const width of Object.values(RIVER_WIDTH)) {
            expect(width).toBeLessThan(link)
        }
        expect(RIVER_WIDTH[RiverWeight.Missouri]).toBeGreaterThanOrEqual(
            RIVER_WIDTH[RiverWeight.Main]
        )
        expect(RIVER_WIDTH[RiverWeight.Main]).toBeGreaterThan(RIVER_WIDTH[RiverWeight.Minor])
    })

    it('lines only the Missouri with water, three strokes, and no other river', () => {
        const lined = drawn.riverPaths.filter((paths) => paths.linings.length > 0)
        expect(lined.map((paths) => paths.weight)).toEqual([RiverWeight.Missouri])
        expect(lined[0].linings).toHaveLength(3)
        expect(drawn.riverPaths.map((paths) => paths.weight)).toEqual(WEIGHTS)
    })

    it('is one static group: no filter, raster, mask or animation, and only classic’s hatch pattern', () => {
        expect(groundLayerSource).not.toMatch(/<filter|<image|<animate|mask=|<foreignObject/)
        expect(groundLayerSource.match(/<g[\s>]/g)?.length).toBe(1)
        // The atlas draws no pattern; classic's surround is the one hatch it was drawn with
        // before the atlas.
        const atlas = groundLayerSource.slice(groundLayerSource.indexOf('{:else}'))
        expect(atlas).not.toMatch(/<pattern/)
        expect(groundLayerSource.match(/<pattern/g)).toHaveLength(1)
    })
})
