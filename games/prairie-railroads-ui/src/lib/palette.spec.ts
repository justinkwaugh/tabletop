import { afterEach, describe, expect, it } from 'vitest'
import { PrairieRuntime, RAILROADS } from '@tabletop/prairie-railroads'
import { PrairieUiRuntime } from '$lib/definitions/runtime.js'
import { closePairs, type NamedColour } from '$lib/testing/colourMetrics.js'
import { declaredTokens } from '$lib/testing/paletteSource.js'
import {
    disposeSessions,
    initialOfferingTable,
    openSessionOn
} from '$lib/testing/sessionHarness.js'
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

function token(name: string): string {
    const value = tokens.get(name)
    if (value === undefined) {
        throw new Error(`--${name} is not declared`)
    }
    return value
}

const railroadColours: NamedColour[] = RAILROADS.map((railroad) => ({
    name: railroad.shortName,
    value: token(RAILROAD_STYLE[railroad.id].token)
}))

// Every colour the table draws that belongs to no player: the railroads, gold and the greys.
const nonPlayerColours: NamedColour[] = [...tokens].map(([name, value]) => ({ name, value }))

// The platform picks a viewer's preferred colour from the title's player colours, so these are
// every colour a seat can be drawn in.
const seatColours: NamedColour[] = PrairieRuntime.playerColors.map((color) => ({
    name: `seat ${color}`,
    value: PrairieUiRuntime.colorizer.getUiColor(color)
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
        const source = '&#215; fill="url(#cube)" href="#cube" fill="var(--pr-gold)"'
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
            [...source.matchAll(/--(pr-[a-z-]+)/g)]
                .filter(([, name]) => !tokens.has(name) && !name.endsWith('-'))
                .map(([found]) => `${path}: ${found}`)
        )
        expect(unknown).toEqual([])
    })

    it('draws the CRIP in black and keeps the railroads apart', () => {
        expect(token('pr-railroad-crip')).toBe('#1d1d1f')
        expect(closePairs(MinColourDifference, railroadColours)).toEqual([])
        expect(
            closePairs(MinColourDifference, railroadColours, [
                { name: 'gold', value: token('pr-gold') }
            ])
        ).toEqual([])
    })

    it('keeps every seat colour apart from the railroads, gold, the greys and one another', () => {
        expect(seatColours).toHaveLength(5)
        expect(closePairs(MinColourDifference, seatColours, nonPlayerColours)).toEqual([])
        expect(closePairs(MinColourDifference, seatColours)).toEqual([])
    })

    it('keeps them apart with a viewer’s preferred colour switched on', () => {
        // The harness signs in one user; the first seat is theirs.
        const table = initialOfferingTable(0)
        const players = table.game.players.map((player, index) =>
            index === 0 ? { ...player, userId: 'harness-user' } : player
        )
        const session = openSessionOn({ ...table, game: { ...table.game, players } })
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
        expect(closePairs(MinColourDifference, drawn, nonPlayerColours)).toEqual([])
        expect(closePairs(MinColourDifference, drawn)).toEqual([])
    })

    it('keeps the seat palette, and so keeps it apart, with the colour-blind palette switched on', () => {
        const session = openSessionOn(initialOfferingTable(0))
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
        expect(closePairs(MinColourDifference, after, nonPlayerColours)).toEqual([])
        expect(closePairs(MinColourDifference, after)).toEqual([])
    })
})
