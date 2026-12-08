import { afterEach, describe, expect, it } from 'vitest'
import { PrairieRuntime, RAILROADS } from '@tabletop/prairie-railroads'
import { PrairieUiRuntime } from '$lib/definitions/runtime.js'
import {
    closePairs,
    colourDifference,
    contrastRatio,
    lightness,
    type NamedColour
} from '$lib/testing/colourMetrics.js'
import { declaredTokens } from '$lib/testing/paletteSource.js'
import {
    disposeSessions,
    initialOfferingTable,
    openSessionOn
} from '$lib/testing/sessionHarness.js'
import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
import { seatCircleInk } from '$lib/utils/seatCircle.js'

const sources = import.meta.glob<string>(['./**/*.svelte', './utils/*.ts'], {
    query: '?raw',
    import: 'default',
    eager: true
})

/** The smallest CIE76 difference two seats may have. */
const MinColourDifference = 30
/** Two railroads, a railroad and a seat, or a railroad and the map's lit navy or grown wheat. The
 * palette's nearest such pairs are ATSF and KP (29.5), MKT and the teal seat (28.0), and the CRIP
 * and the lit navy (27.3). */
const IdentityDifference = 27
/** A seat against the colours of the table, the cards and the map. */
const SeatNeutralDifference = 20
/** The grown wheat, the lit navy ring and the start chips against each ground they stand on. The
 * nearest are wheat on the west wash at 33.7, the ring on the east wash at 6.2 : 1 and the MKT on
 * the east wash at 40.1. */
const WheatGroundDifference = 33.5
const RingGroundRatio = 6.2
const ChipGroundDifference = 40
/** The white seat is a paper colour, as in Preussische Ostbahn, so it is not held apart from the
 * paper-light neutrals it sits among (L* this high or higher). */
const PaperLightness = 80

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

/** The halfway colour of two opaque `#rrggbb` colours. */
function mixed(a: string, b: string): string {
    const channel = (colour: string, at: number) => Number.parseInt(colour.slice(at, at + 2), 16)
    return `#${[1, 3, 5]
        .map((at) =>
            Math.round((channel(a, at) + channel(b, at)) / 2)
                .toString(16)
                .padStart(2, '0')
        )
        .join('')}`
}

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

// Every colour the table draws that belongs to no player: the railroads, the table, the cards and
// the map.
const nonPlayerColours: NamedColour[] = [...tokens].map(([name, value]) => ({ name, value }))
const railroadTokens = new Set(RAILROADS.map((railroad) => RAILROAD_STYLE[railroad.id].token))
// The ground's colours are drawn only under the map, where no seat colour is drawn, so a seat is
// not held apart from them; its blue-grey rivers sit near the grey seat.
const neutralColours = nonPlayerColours.filter(
    (colour) => !railroadTokens.has(colour.name) && !colour.name.startsWith('pr-ground-')
)
const grounds: NamedColour[] = ['pr-ground-west', 'pr-ground-east', 'pr-ground-neighbours'].map(
    (name) => ({ name, value: token(name) })
)
const stateColours: NamedColour[] = ['pr-lit', 'pr-grown'].map((name) => ({
    name,
    value: token(name)
}))

// The pairs of seat and neutral colours closer than SeatNeutralDifference, but for the white seat
// among the paper-light neutrals.
function seatsNearNeutrals(seats: readonly NamedColour[]): string[] {
    return seats.flatMap((seat) => {
        const white = colourDifference(seat.value, '#ffffff') < 1
        const against = neutralColours.filter(
            (neutral) => !white || lightness(neutral.value) < PaperLightness
        )
        return closePairs(SeatNeutralDifference, [seat], against)
    })
}

// A seat colour against the railroads, the neutrals and the other seats.
function seatClashes(seats: readonly NamedColour[]): string[] {
    return [
        ...closePairs(IdentityDifference, seats, railroadColours),
        ...seatsNearNeutrals(seats),
        ...closePairs(MinColourDifference, seats)
    ]
}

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
        const source = '&#215; fill="url(#cube)" href="#cube" fill="var(--pr-lit)"'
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

    it('draws the railroads in Preussische Ostbahn’s colours, the CRIP black, and keeps them apart', () => {
        expect(Object.fromEntries(railroadColours.map(({ name, value }) => [name, value]))).toEqual(
            {
                CRIP: '#232323',
                ATSF: '#2f6db5',
                KP: '#5a3d8f',
                MKT: '#2e7d4a',
                SLSF: '#c4302b',
                MP: '#6e3b1e'
            }
        )
        expect(closePairs(IdentityDifference, railroadColours)).toEqual([])
    })

    it('keeps the lit navy and the grown wheat apart from every railroad and from each other', () => {
        expect(closePairs(IdentityDifference, railroadColours, stateColours)).toEqual([])
        expect(closePairs(MinColourDifference, stateColours)).toEqual([])
    })

    it('keeps the grown wheat, the lit ring and the start chips clear of every ground, in both looks', () => {
        const wheat = token('pr-grown')
        const ring = token('pr-lit')
        // The atlas's grounds, and classic's flat land.
        const lands = [...grounds, { name: 'pr-land', value: token('pr-land') }]
        expect(
            lands
                .filter((ground) => colourDifference(wheat, ground.value) < WheatGroundDifference)
                .map((ground) => ground.name)
        ).toEqual([])
        expect(
            lands
                .filter((ground) => contrastRatio(ring, ground.value) < RingGroundRatio)
                .map((ground) => ground.name)
        ).toEqual([])
        expect(closePairs(ChipGroundDifference, railroadColours, lands)).toEqual([])
    })

    it('finds a ground too near the wheat, the ring or a chip', () => {
        expect(colourDifference(token('pr-grown'), '#e0c868')).toBeLessThan(WheatGroundDifference)
        expect(contrastRatio(token('pr-lit'), '#7a8aa0')).toBeLessThan(RingGroundRatio)
        expect(
            closePairs(ChipGroundDifference, railroadColours, [{ name: 'probe', value: '#4f8f60' }])
        ).not.toEqual([])
    })

    it('draws every river lighter against each ground than a link is, so a river is background', () => {
        const link = token('pr-track')
        const land = [
            ...grounds,
            {
                name: 'pr-ground-mid',
                value: mixed(token('pr-ground-west'), token('pr-ground-east'))
            }
        ]
        const nearer = (colour: string) =>
            land
                .filter(
                    (ground) =>
                        contrastRatio(colour, ground.value) >= contrastRatio(link, ground.value)
                )
                .map((ground) => ground.name)
        expect(nearer(token('pr-ground-river'))).toEqual([])
        expect(nearer(token('pr-ground-lining'))).toEqual([])
    })

    it('finds a river as dark against the ground as a link', () => {
        const land = [
            token('pr-ground-west'),
            token('pr-ground-east'),
            token('pr-ground-neighbours')
        ]
        expect(
            land.every(
                (ground) =>
                    contrastRatio('#5f8796', ground) > contrastRatio(token('pr-track'), ground)
            )
        ).toBe(true)
    })

    it('keeps the navy table and the lit navy unchanged on the atlas paper', () => {
        expect(token('pr-table')).toBe('#1b2b44')
        expect(token('pr-lit')).toBe('#1f3a5f')
        expect(token('pr-card')).toBe('#f4ecd2')
        expect(token('pr-slate')).toBe('#26332d')
    })

    it('draws text on every railroad’s colour in the palette white at AA, and the slate band’s text at AA', () => {
        const ink = (value: string) => token(value.replace(/^var\(--(.*)\)$/, '$1'))
        const below = RAILROADS.flatMap((railroad) => {
            const style = RAILROAD_STYLE[railroad.id]
            const ratio = contrastRatio(ink(style.band), token(style.token))
            return ratio < 4.5 ? [`${railroad.shortName} ${ratio.toFixed(2)}`] : []
        })
        expect(below).toEqual([])
        for (const railroad of RAILROADS) {
            expect(RAILROAD_STYLE[railroad.id].band).toBe('var(--pr-white)')
        }
        expect(contrastRatio(token('pr-on-lit'), token('pr-slate'))).toBeGreaterThanOrEqual(4.5)
    })

    it('draws the initial in a seat circle at AA on every seat colour: the navy frame, and the palette white on the grey', () => {
        const ink = (value: string) => token(value.replace(/^var\(--(.*)\)$/, '$1'))
        const seats = PrairieRuntime.playerColors.map((color) => ({
            color,
            fill: PrairieUiRuntime.colorizer.getUiColor(color),
            ink: seatCircleInk(color)
        }))
        expect(seats).toHaveLength(5)
        const below = seats.flatMap((seat) => {
            const ratio = contrastRatio(ink(seat.ink), seat.fill)
            return ratio < 4.5 ? [`${seat.color} ${ratio.toFixed(2)}`] : []
        })
        expect(below).toEqual([])
        expect(seats.map((seat) => [seat.fill, seat.ink])).toEqual([
            ['#d9609c', 'var(--pr-frame)'],
            ['#6c7884', 'var(--pr-white)'],
            ['#ffffff', 'var(--pr-frame)'],
            ['#1f9e94', 'var(--pr-frame)'],
            ['#8cc8ef', 'var(--pr-frame)']
        ])
    })

    it('finds a circle ink below AA: the cream of the seats’ own text pair on the pink, grey and teal', () => {
        for (const fill of ['#d9609c', '#6c7884', '#1f9e94']) {
            expect(contrastRatio('#f4efe0', fill)).toBeLessThan(4.5)
        }
    })

    it('keeps the text on every paper at AA or better', () => {
        const papers = ['pr-card', 'pr-pill', 'pr-chit', 'pr-chat-hover']
        const inks = ['pr-ink', 'pr-ink-soft', 'pr-muted']
        const below = papers.flatMap((paper) =>
            inks
                .filter((ink) => contrastRatio(token(ink), token(paper)) < 4.5)
                .map((ink) => `${ink} on ${paper}`)
        )
        expect(below).toEqual([])
    })

    it('finds a seat too near a railroad, a neutral or another seat', () => {
        const near = (value: string) => [{ name: 'probe', value }]
        expect(seatClashes(near(token('pr-railroad-mkt')))).not.toEqual([])
        expect(seatClashes(near(token('pr-card')))).not.toEqual([])
        expect(seatClashes([...near('#d9609c'), { name: 'twin', value: '#d9619c' }])).not.toEqual(
            []
        )
    })

    it('draws the seats in Preussische Ostbahn’s palette', () => {
        expect(seatColours.map((seat) => seat.value)).toEqual([
            '#d9609c',
            '#6c7884',
            '#ffffff',
            '#1f9e94',
            '#8cc8ef'
        ])
    })

    it('keeps every seat colour apart from the railroads, the neutrals and one another', () => {
        expect(seatColours).toHaveLength(5)
        expect(seatClashes(seatColours)).toEqual([])
    })

    it('keeps them apart with a viewer’s preferred colour switched on', async () => {
        // The harness signs in one user; the first seat is theirs.
        const table = initialOfferingTable(0)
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
        expect(seatClashes(drawn)).toEqual([])
    })

    it('keeps the seat palette, and so keeps it apart, with the colour-blind palette switched on', async () => {
        const session = await openSessionOn(initialOfferingTable(0))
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
        expect(seatClashes(after)).toEqual([])
    })
})
