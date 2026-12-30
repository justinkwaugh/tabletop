// @vitest-environment node
import { render } from 'svelte/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GuildIds, HydratedFeudumGameState, type GuildId } from '@tabletop/feudum'
import { PlainChrome, type BoardChrome } from '$lib/model/boardChrome.js'
import { guildTarget } from '$lib/model/boardOffer.js'
import { readChipOf } from '$lib/model/guildRead.js'
import { colourPaintOf, nameOf, paintOf } from '$lib/testing/fakePaint.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import GuildAreasOnTable from '$lib/testing/GuildAreasOnTable.svelte'
import GuildArea from './GuildArea.svelte'

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    vi.restoreAllMocks()
})

async function stateOf(fixture: string) {
    const { host } = await fixtureNamed(fixture).build()
    return new HydratedFeudumGameState(structuredClone(host.state))
}

function onTable(
    state: HydratedFeudumGameState,
    more: { chrome?: BoardChrome; waiting?: boolean }
) {
    return render(GuildAreasOnTable, { props: { state, paintOf, colourPaintOf, ...more } }).body
}

function waitingIn(markup: string, guild: GuildId): string[][] {
    const markers = markup.matchAll(
        new RegExp(
            `<g[^>]*data-waiting="${guild}:([^"]*)"[^>]*>.*?<g role="img" aria-label="([^"]*)"[^>]*>.*?<title>([^<]*)</title>`,
            'gs'
        )
    )
    return [...markers].map(([, playerId, label, title]) => [playerId, label, title])
}

const namesOf = (markup: string) =>
    Object.fromEntries(GuildIds.map((guild) => [guild, waitingIn(markup, guild)]))

describe('Contract, Guild standings: the seats with stars and no place wait beside the track', () => {
    it.each([
        ['standings-waiting', { merchant: ['p4', 'p5'] }],
        ['standings-crowded', { merchant: ['p4', 'p5'] }],
        ['waiting-three-seats', { alchemist: ['p3'], merchant: ['p3'], farmer: ['p3'] }],
        ['standings-markers-spent', { merchant: ['p4', 'p5'], knight: ['p2'] }],
        [
            'waiting-east-four',
            Object.fromEntries(
                ['knight', 'noble', 'monk'].map((guild) => [guild, ['p2', 'p3', 'p4', 'p5']])
            )
        ]
    ])(
        'R-4.5.2, R-4.5.3 %s: each guild’s small markers are its read chip’s faded seats, their words and order the same',
        async (fixture, expected: Partial<Record<GuildId, string[]>>) => {
            const state = await stateOf(fixture)
            const shown = namesOf(onTable(state, {}))
            const chips = Object.fromEntries(
                GuildIds.map((guild) => [
                    guild,
                    readChipOf(state, guild, nameOf)
                        .filter(({ faded }) => faded)
                        .map(({ playerId, label }) => [playerId, label, label])
                ])
            )
            expect(shown).toEqual(chips)
            for (const guild of GuildIds) {
                expect(shown[guild].map(([playerId]) => playerId)).toEqual(expected[guild] ?? [])
            }
        }
    )

    it('R-4.5.2 says why each waits: outranked, or out of markers', async () => {
        const markup = onTable(await stateOf('standings-markers-spent'), {})
        const [, fifth] = waitingIn(markup, 'merchant')
        expect(fifth.slice(0, 2)).toEqual(['p5', 'Name of p5, 1 star, outranked'])
        const [spent] = waitingIn(markup, 'knight')
        expect(spent.slice(0, 2)).toEqual(['p2', 'Name of p2, 1 star, no marker'])
    })

    it('docs/phone-rendering.md: they fade in their own paint, and no flight can take one for a rank’s marker', async () => {
        const markup = onTable(await stateOf('standings-waiting'), {})
        const [group] = markup.match(/<g[^>]*data-waiting="merchant:p4"[^>]*>/) ?? []
        expect(group).toContain('fill-opacity="0.85"')
        expect(group).toContain('stroke-opacity="0.85"')
        expect(group).not.toMatch(/ opacity=|filter|mask|data-motion|data-world/)
        expect(markup.match(/data-motion="rank:guild\.merchant/g)).toHaveLength(3)
    })

    it('Contract, Guild and Feast: none on a lit board, in a Guild turn or on a board read upright', async () => {
        const state = await stateOf('waiting-west-four')
        const chrome: BoardChrome = {
            ...PlainChrome,
            offer: { targets: new Map([[guildTarget('farmer'), { role: 'lit' }]]), dimsRest: true }
        }
        const lit = namesOf(onTable(state, { chrome }))
        expect(lit.farmer).toEqual([])
        expect(lit.merchant).toHaveLength(4)
        expect(onTable(state, { waiting: false })).not.toContain('data-waiting')
        const alone = render(GuildArea, {
            props: { guild: 'merchant', state, paintOf, colourPaintOf }
        }).body
        expect(alone).not.toContain('data-waiting')
    })
})
