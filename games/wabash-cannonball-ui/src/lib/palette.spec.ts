import { afterEach, describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { RAILROADS, WabashRuntime } from '@tabletop/wabash-cannonball'
import { WabashUiRuntime } from '$lib/definitions/runtime.js'
import { closePairs, type NamedColour } from '$lib/testing/colourMetrics.js'
import { declaredTokens } from '$lib/testing/paletteSource.js'
import { disposeSessions, openSessionOn, startTable } from '$lib/testing/sessionHarness.js'
import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

const sources = import.meta.glob<string>(['./**/*.svelte', './utils/*.ts'], {
    query: '?raw',
    import: 'default',
    eager: true
})

/** The smallest CIE76 difference two colours a player must tell apart may have. */
const MinColourDifference = 30

const ColourUtilities =
    'bg|text|border(?:-[trblxyse])?|ring|outline|divide|from|via|to|fill|stroke|decoration|shadow|accent|caret|placeholder'
const PaletteHues =
    'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'
const NamedColours =
    'white|black|red|green|blue|yellow|orange|purple|pink|brown|gr[ae]y|silver|gold|navy|teal|maroon|olive|lime|aqua|fuchsia|cyan|magenta'

const RawColourPatterns: Record<string, RegExp> = {
    'hex literal':
        /(?<!url\(|href=["']|&)#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g,
    'colour function': /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/g,
    'named colour': new RegExp(
        `(?:fill|stroke|stop-color|flood-color|color|background(?:-color)?|border(?:-[a-z]+)?-color)\\s*[:=]\\s*["']?(?:${NamedColours})(?![\\w-])`,
        'g'
    ),
    'palette class': new RegExp(
        `(?<![\\w-])(?:[a-z-]+:)*(?:${ColourUtilities})-(?:(?:${PaletteHues})-\\d{2,3}|white|black)(?:\\/\\d+)?(?![\\w-])`,
        'g'
    ),
    'arbitrary colour class': new RegExp(
        `(?<![\\w-])(?:[a-z-]+:)*(?:${ColourUtilities})-\\[(?:#|rgb|hsl|oklch|color)[^\\]]*\\]`,
        'g'
    )
}

function rawColours(source: string): string[] {
    return Object.entries(RawColourPatterns).flatMap(([kind, pattern]) =>
        [...source.matchAll(pattern)].map((match) => `${kind}: ${match[0]}`)
    )
}

const tokens = declaredTokens()

// The palette's colours: every token but the three font stacks and the certificate frame.
const colourTokens = [...tokens].filter(([, value]) => value.startsWith('#'))

function token(name: string): string {
    const value = tokens.get(name)
    if (value === undefined) {
        throw new Error(`--${name} is not declared`)
    }
    return value
}

const railroadColours: NamedColour[] = RAILROADS.map((railroad) => ({
    name: railroad.abbreviation,
    value: token(RAILROAD_STYLE[railroad.id].token)
}))

// Text inks: type on a panel or a band, never a fill, marker or outline a seat could be read as.
function isInk(name: string): boolean {
    return name === 'wc-ink' || name === 'wc-ink-soft' || name.startsWith('wc-on-')
}

// Every colour the table draws that belongs to no player, read from the declared palette: the
// railroads, the development cube, gold, the tan markers, the board's fills and figures, and
// the panels, lines and greys.
const nonPlayerMarks: NamedColour[] = colourTokens
    .filter(([name]) => !isInk(name))
    .map(([name, value]) => ({ name, value }))

// The platform picks a viewer's preferred colour from the title's seat colours, so these are
// every colour a seat can be drawn in.
const seatColours: NamedColour[] = WabashRuntime.playerColors.map((color) => ({
    name: `seat ${color}`,
    value: WabashUiRuntime.colorizer.getUiColor(color)
}))

afterEach(() => disposeSessions())

describe('palette', () => {
    it('finds a raw colour wherever a component could write one', () => {
        const samples = [
            'fill="#c8372d"',
            "style:color={'#fff'}",
            'stroke: rgb(1 2 3)',
            'stroke="white"',
            'class="bg-red-500"',
            'class="hover:text-white"',
            'class="text-[#ad9c80]"'
        ]
        expect(samples.filter((sample) => rawColours(sample).length === 0)).toEqual([])
    })

    it('takes no token, id reference or entity for a raw colour', () => {
        const source = '&#215; fill="url(#cube)" href="#cube" fill="var(--wc-gold)"'
        expect(rawColours(source)).toEqual([])
    })

    it('no component names a raw colour', () => {
        expect(Object.keys(sources).length).toBeGreaterThan(0)
        const offending = Object.entries(sources).flatMap(([path, source]) =>
            rawColours(source).map((found) => `${path}: ${found}`)
        )
        expect(offending).toEqual([])
    })

    it('every token a component names is declared', () => {
        const unknown = Object.entries(sources).flatMap(([path, source]) =>
            [...source.matchAll(/--(wc-[a-z-]+)/g)]
                .filter(([, name]) => !tokens.has(name) && !name.endsWith('-'))
                .map(([found]) => `${path}: ${found}`)
        )
        expect(unknown).toEqual([])
    })

    it('declares every token as a colour but the three font stacks and the certificate frame', () => {
        expect(
            [...tokens].filter(([, value]) => !value.startsWith('#')).map(([name]) => name)
        ).toEqual(['wc-font-display', 'wc-font-text', 'wc-font-figures', 'wc-certificate'])
        expect(token('wc-certificate').match(/var\(--wc-[a-z]+\)/g)).toEqual([
            'var(--wc-panel)',
            'var(--wc-rule)',
            'var(--wc-panel)',
            'var(--wc-rule)',
            'var(--wc-gold)'
        ])
    })

    it('dresses the table as a stock certificate: bank-note green, cream panels, dark green ink, gold rules and an engraving ink per railroad', () => {
        const names = [
            'wc-table',
            'wc-table-hatch',
            'wc-panel',
            'wc-pill',
            'wc-hover-tint',
            'wc-ink',
            'wc-ink-soft',
            'wc-muted',
            'wc-line',
            'wc-rule',
            'wc-gold',
            'wc-gold-fill',
            'wc-tan',
            'wc-stamp',
            'wc-wave',
            'wc-on-table',
            'wc-board-frame',
            'wc-engrave-pa',
            'wc-engrave-bo',
            'wc-engrave-nyc',
            'wc-engrave-co',
            'wc-engrave-wabash'
        ]
        expect(names.map(token)).toEqual([
            '#1f3b2e',
            '#274235',
            '#f4ecd6',
            '#ebe2c6',
            '#f0e8d1',
            '#1d2a22',
            '#2f3d33',
            '#5d6b5f',
            '#b9b08f',
            '#2f5d46',
            '#c09a3e',
            '#f3e6bf',
            '#c09a3e',
            '#8f2626',
            '#d9c27a',
            '#efe2b8',
            '#e9dfc2',
            '#5a1818',
            '#21395b',
            '#284c2f',
            '#36341a',
            '#1d211f'
        ])
    })

    it('draws the railroads in engraving inks: PA red, B&O blue, NYC green, C&O gold and the Wabash black, apart from each other', () => {
        expect(railroadColours.map((colour) => colour.value)).toEqual([
            '#9b2a24',
            '#233f73',
            '#2d5a35',
            '#c9a227',
            '#1d1d1d'
        ])
        expect(closePairs(MinColourDifference, railroadColours)).toEqual([])
    })

    it('keeps the development cube apart from every railroad and every seat colour', () => {
        const development = [{ name: 'development', value: token('wc-development') }]
        expect(closePairs(MinColourDifference, development, railroadColours)).toEqual([])
        expect(closePairs(MinColourDifference, development, seatColours)).toEqual([])
    })

    // The terrain (the kinds, the farm edge, the rims and the hatch) is 1.35 times as saturated as
    // it was, at the same lightness; the hex edge, the marks and the ground round the map are not.
    it('draws the map in its palette: kinds, rims, the industrial hatch, the key’s frame, coins and value cubes', () => {
        const names = [
            'wc-cream',
            'wc-farm-edge',
            'wc-hex-edge',
            'wc-timber',
            'wc-mine',
            'wc-city',
            'wc-city-rim',
            'wc-chicago',
            'wc-chicago-rim',
            'wc-industrial',
            'wc-industrial-hatch',
            'wc-frame',
            'wc-coin',
            'wc-value-edge',
            'wc-timber-pay',
            'wc-development'
        ]
        expect(names.map(token)).toEqual([
            '#f9eed1',
            '#c2b07f',
            '#efe5c8',
            '#d3dcae',
            '#ebd1a5',
            '#dad2b9',
            '#a49a75',
            '#b6ccc0',
            '#8c9999',
            '#d7bc8b',
            '#c0a57a',
            '#6f7f6a',
            '#e2b33c',
            '#3e4a3f',
            '#a68308',
            '#7a1fa2'
        ])
    })

    it('draws the ground round the map in its palette: eight terrains, the sea, the water line, the coast, the rivers, the hachure and the two name inks', () => {
        const names = [
            'wc-terrain-tallgrass',
            'wc-terrain-prairie-edge',
            'wc-terrain-deciduous',
            'wc-terrain-mixed',
            'wc-terrain-conifer',
            'wc-terrain-pine',
            'wc-terrain-coast-edge',
            'wc-terrain-parchment',
            'wc-sea',
            'wc-water-line',
            'wc-coast',
            'wc-river',
            'wc-hachure',
            'wc-water-name',
            'wc-land-name'
        ]
        expect(names.map(token)).toEqual([
            '#dfdfa6',
            '#d5dba8',
            '#cbd8aa',
            '#c4d2a9',
            '#bccba8',
            '#d4dba9',
            '#d0daaa',
            '#e9dfc3',
            '#d3dfda',
            '#abc3c3',
            '#4d5a52',
            '#909aa3',
            '#7c8556',
            '#46636c',
            '#5f5f4d'
        ])
        const ground = names.map((name) => ({ name, value: token(name) }))
        expect(closePairs(MinColourDifference, seatColours, ground)).toEqual([])
    })

    it('keeps every seat colour apart from the coin gold, the timber green and the industrial tan', () => {
        const map = ['wc-coin', 'wc-timber', 'wc-industrial'].map((name) => ({
            name,
            value: token(name)
        }))
        expect(closePairs(MinColourDifference, seatColours, map)).toEqual([])
    })

    it('compares the seats with every declared token but the text inks', () => {
        const compared = nonPlayerMarks.map((mark) => mark.name)
        // Seventy-four colour tokens, less six text inks: wc-ink, wc-ink-soft and the four wc-on-*
        // (railroad, C&O, development, table). The certificates' engraving inks and the ground's
        // name inks are marks, not text inks, so they are compared.
        expect(colourTokens).toHaveLength(74)
        expect(compared).toHaveLength(68)
        expect(compared).toEqual(
            expect.arrayContaining([
                'wc-city',
                'wc-panel',
                'wc-hex-figure',
                'wc-muted',
                'wc-gold',
                'wc-coin',
                'wc-sea',
                'wc-terrain-parchment',
                'wc-river',
                'wc-hachure',
                'wc-water-name',
                'wc-land-name',
                'wc-start-edge-co',
                'wc-engrave-pa',
                'wc-engrave-bo',
                'wc-engrave-nyc',
                'wc-engrave-co',
                'wc-engrave-wabash'
            ])
        )
        expect(compared).not.toEqual(expect.arrayContaining(['wc-ink']))
    })

    it('draws the six seat colours apart from every non-player mark and one another', () => {
        expect(WabashRuntime.playerColors).toEqual([
            Color.Orange,
            Color.Pink,
            Color.Brown,
            Color.Gray,
            Color.White,
            Color.Purple
        ])
        expect(closePairs(MinColourDifference, seatColours, nonPlayerMarks)).toEqual([])
        expect(closePairs(MinColourDifference, seatColours)).toEqual([])
    })

    it('keeps them apart with a viewer’s preferred colour switched on', async () => {
        // The harness signs in one user; the first seat is theirs.
        const table = startTable(6)
        const players = table.game.players.map((player, index) =>
            index === 0 ? { ...player, userId: 'harness-user' } : player
        )
        const session = await openSessionOn({ ...table, game: { ...table.game, players } })
        const seats = session.gameState.players.map((player) => player.playerId)
        const assigned = seats.map((playerId) => session.colors.getPlayerColor(playerId))
        session.colors.setPreferencePreview({
            preferredColorsEnabled: true,
            colorBlindPalette: false
        })
        const preferred = seats.map((playerId) => session.colors.getPlayerColor(playerId))
        expect(preferred).not.toEqual(assigned)
        const drawn = seats.map((playerId) => ({
            name: playerId,
            value: session.colors.getPlayerUiColor(playerId)
        }))
        expect(closePairs(MinColourDifference, drawn, nonPlayerMarks)).toEqual([])
        expect(closePairs(MinColourDifference, drawn)).toEqual([])
    })

    it('keeps the seat palette, and so keeps it apart, with the colour-blind palette switched on', async () => {
        const session = await openSessionOn(startTable(6))
        const seats = session.gameState.players.map((player) => player.playerId)
        const drawn = () =>
            seats.map((playerId) => ({
                name: playerId,
                value: session.colors.getPlayerUiColor(playerId)
            }))
        const before = drawn()
        session.colors.setPreferencePreview({
            preferredColorsEnabled: false,
            colorBlindPalette: true
        })
        expect(session.colors.colorBlind).toBe(true)
        const after = drawn()
        expect(after).toEqual(before)
        expect(closePairs(MinColourDifference, after, nonPlayerMarks)).toEqual([])
    })
})
