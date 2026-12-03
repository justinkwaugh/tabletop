import { describe, expect, it } from 'vitest'
import {
    DEFAULT_BOARD_LOOK,
    MAP_IDS,
    USA_CITIES,
    USA_HEXES,
    boardMap,
    type HexId
} from '@tabletop/ride-the-rails'
import { appCss, paletteNames } from '$lib/testing/paletteSource.js'
import { atlasPaint, BOARD_LOOK, hexPaint, LOOK_OPTIONS, takesTerrain } from './boardLook.js'

const components = import.meta.glob<string>('../components/**/*.svelte', {
    query: '?raw',
    import: 'default',
    eager: true
})

function hexOf(cityName: string): HexId {
    const city = USA_CITIES.find((candidate) => candidate.name === cityName)
    if (!city) throw new Error(`No city ${cityName}`)
    return city.hexId
}

function plainHex(): HexId {
    const hex = USA_HEXES.find((candidate) => candidate.terrain === 'plain')
    if (!hex) throw new Error('No plain hex')
    return hex.id
}

function mountainHex(): HexId {
    const hex = USA_HEXES.find((candidate) => candidate.terrain === 'mountain')
    if (!hex) throw new Error('No mountain hex')
    return hex.id
}

describe('the board look', () => {
    it('picks one option for each of the thirteen questions, the classic ground by default', () => {
        expect(BOARD_LOOK).toEqual({
            palette: 'mist',
            startMark: 'band',
            hexFill: 'start-cities',
            bonus: 'pill',
            piece: 'flat-square',
            passenger: 'meeple',
            startCue: 'band',
            litRailroads: 'none',
            litHex: 'hole',
            cityCentre: 'cream-inset',
            mapFrame: 'sea-line',
            journeyStart: 'ring-only',
            ground: 'classic'
        })
    })

    it('makes every pick one of the options drawn for it', () => {
        const questions = Object.keys(LOOK_OPTIONS)
        expect(Object.keys(BOARD_LOOK)).toEqual(questions)
        for (const [question, pick] of Object.entries(BOARD_LOOK)) {
            const options: readonly string[] =
                Object.entries(LOOK_OPTIONS).find(([name]) => name === question)?.[1] ?? []
            expect(options, question).toContain(pick)
        }
    })

    it('declares a palette block in the stylesheet for every palette option', () => {
        expect(paletteNames()).toEqual([...LOOK_OPTIONS.palette])
        for (const palette of LOOK_OPTIONS.palette) {
            expect(appCss).toContain(`[data-rtr-palette='${palette}']`)
        }
    })

    it('puts the picked palette on the table', () => {
        const table = Object.entries(components).find(([path]) =>
            path.endsWith('/GameTable.svelte')
        )?.[1]
        expect(table).toContain('data-rtr-palette={BOARD_LOOK.palette}')
    })
})

describe('hex paint', () => {
    const PLAIN = { fill: 'var(--rtr-plain)', edge: 'var(--rtr-hex-edge)', edgeWidth: 0.9 }
    const patch = (fill: string) => ({ fill, edge: 'var(--rtr-patch-edge)', edgeWidth: 1.4 })

    it('fills plains on a thin grid and mountains as pale-edged patches in every scheme', () => {
        for (const scheme of LOOK_OPTIONS.hexFill) {
            expect(hexPaint(plainHex(), scheme)).toEqual(PLAIN)
            expect(hexPaint(mountainHex(), scheme)).toEqual(patch('var(--rtr-mountain)'))
        }
    })

    it('leaves cities as plain land in the terrain scheme', () => {
        expect(hexPaint(hexOf('New York'), 'terrain')).toEqual(PLAIN)
    })

    it('greys every city hex alike in the city tint scheme', () => {
        for (const city of ['New York', 'Chicago', 'Denver', 'Omaha']) {
            expect(hexPaint(hexOf(city), 'city-tint')).toEqual(patch('var(--rtr-hex-city)'))
        }
    })

    it('lightens the cities with printed starts and sets Chicago apart', () => {
        const paint = (city: string) => hexPaint(hexOf(city), 'start-cities')
        expect(paint('New York')).toEqual(patch('var(--rtr-hex-start-city)'))
        expect(paint('Seattle')).toEqual(patch('var(--rtr-hex-start-city)'))
        expect(paint('Chicago')).toEqual(patch('var(--rtr-hex-chicago)'))
        expect(paint('Denver')).toEqual(patch('var(--rtr-hex-city)'))
        expect(paint('Omaha')).toEqual(patch('var(--rtr-hex-city)'))
    })

    it('greys a city printed with Black alone as the USA’s plain city, and lightens the rest (R-8)', () => {
        const paint = (mapId: 'map.ca' | 'map.fr' | 'map.de', name: string) => {
            const city = boardMap(mapId).cities.find((candidate) => candidate.name === name)
            if (!city) throw new Error(`No ${name}`)
            return hexPaint(city.hexId, 'start-cities')
        }
        expect(paint('map.ca', 'Sudbury')).toEqual(patch('var(--rtr-hex-city)'))
        expect(paint('map.fr', 'Caen')).toEqual(patch('var(--rtr-hex-city)'))
        expect(paint('map.de', 'Bremen')).toEqual(patch('var(--rtr-hex-city)'))
        expect(paint('map.fr', 'Lille')).toEqual(patch('var(--rtr-hex-start-city)'))
        expect(paint('map.ca', 'Montréal')).toEqual(patch('var(--rtr-hex-start-city)'))
        expect(paint('map.de', 'Berlin')).toEqual(patch('var(--rtr-hex-chicago)'))
    })

    it('fills the Alps as mountains and a long-distance hex in its ochre, both as patches (R-8.2)', () => {
        const hexOf = (terrain: string) => {
            const hex = boardMap('map.au').hexes.find((candidate) => candidate.terrain === terrain)
            if (!hex) throw new Error(`No ${terrain} hex`)
            return hex.id
        }
        expect(hexPaint(hexOf('alps'))).toEqual(patch('var(--rtr-mountain)'))
        expect(hexPaint(hexOf('long-distance'))).toEqual(patch('var(--rtr-long-haul)'))
    })

    it('tints the six Paris entry hexes pale navy on the plains’ grid (R-8.4)', () => {
        const france = boardMap('map.fr')
        const entries = france.hexes.filter((hex) =>
            france.groupsOf(hex.id).includes('paris-entry')
        )
        expect(entries).toHaveLength(6)
        for (const hex of entries) {
            expect(hexPaint(hex.id)).toEqual({ ...PLAIN, fill: 'var(--rtr-entry)' })
        }
    })

    it('greys every city with no limit as Chicago: Toronto, Paris and Berlin (R-8)', () => {
        for (const [mapId, name] of [
            ['map.ca', 'Toronto'],
            ['map.fr', 'Paris'],
            ['map.de', 'Berlin']
        ] as const) {
            const city = boardMap(mapId).cities.find((candidate) => candidate.name === name)
            if (!city) throw new Error(`No city ${name}`)
            expect(hexPaint(city.hexId, 'start-cities'), name).toEqual(
                patch('var(--rtr-hex-chicago)')
            )
        }
    })

    it('starts every account on the ground its preference defaults to, the classic ground', () => {
        expect(BOARD_LOOK.ground).toBe(DEFAULT_BOARD_LOOK)
        expect(BOARD_LOOK.ground).toBe('classic')
        expect(LOOK_OPTIONS.ground).toEqual(['atlas', 'classic'])
    })

    it('colours the plains and mountains by terrain on the atlas; cities, long-distance and entry hexes keep their paint', () => {
        for (const mapId of MAP_IDS) {
            for (const hex of boardMap(mapId).hexes) {
                const plain = hexPaint(hex.id).fill === 'var(--rtr-plain)'
                const mountain = hex.terrain === 'mountain' || hex.terrain === 'alps'
                expect(takesTerrain(hex.id), hex.id).toBe(plain || mountain)
            }
        }
        expect(atlasPaint(plainHex(), '#d2d8aa')).toEqual({
            fill: '#d2d8aa',
            edge: 'var(--rtr-atlas-grid)',
            edgeWidth: 0.9
        })
        expect(atlasPaint(hexOf('New York'), undefined)).toEqual(hexPaint(hexOf('New York')))
    })
})
