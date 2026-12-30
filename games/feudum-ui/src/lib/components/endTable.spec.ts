// @vitest-environment node
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { wholeEndTable } from '$lib/model/endTable.js'
import { gameEndOf, type GameEndView } from '$lib/model/gameEnd.js'
import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { assertExists } from '@tabletop/common'
import EndTable from './table/EndTable.svelte'

const paint = {
    fill: 'var(--feudum-map-ink)',
    ink: 'var(--feudum-text)',
    edge: 'var(--feudum-map-ink)',
    owner: "Ana's"
}
const Names = { p1: 'Ana', p2: 'Ben', p3: 'Cy' } as const
const seats = {
    nameOf: (playerId: string) =>
        Object.entries(Names).find(([id]) => id === playerId)?.[1] ?? playerId,
    paintOf: () => paint
}

const none = { label: '', vp: 0 }
const Won: GameEndView = {
    winners: ['p2'],
    tieBreak: {
        broken: true,
        shared: false,
        seats: [
            { playerId: 'p1', barrel: 1 },
            { playerId: 'p2', barrel: 3 }
        ]
    },
    rows: [
        {
            playerId: 'p2',
            beforeDawn: 31,
            fifthDawn: 22,
            voyage: { label: 'Section 3 · space 5', vp: 13 },
            largeEmpire: { label: '1 set', vp: 7 },
            shillings: { label: '7s', vp: 2 },
            charters: [
                { writId: 'writ.charter.sulfur-barrel', vp: 5 },
                { writId: 'writ.charter.central-kingdom', vp: 0 }
            ],
            score: 80,
            winner: true,
            place: 1,
            barrel: 3
        },
        {
            playerId: 'p1',
            beforeDawn: 83,
            fifthDawn: -3,
            voyage: { label: 'No disc', vp: 0 },
            largeEmpire: { label: '0 sets', vp: 0 },
            shillings: { label: '2s', vp: 0 },
            charters: [],
            score: 80,
            winner: false,
            place: 2,
            barrel: 1
        },
        {
            playerId: 'p3',
            beforeDawn: -4,
            voyage: none,
            largeEmpire: none,
            shillings: none,
            charters: [],
            score: -4,
            winner: false,
            place: 3
        }
    ]
}

const tableOf = (view: GameEndView, more: { viewer?: string; hold?: PhoneHold } = {}) =>
    render(EndTable, {
        props: { view: wholeEndTable(view), seats, room: 200, width: 800, ...more }
    }).body

const rowsOf = (markup: string) =>
    markup
        .split('<tr')
        .slice(1)
        .map((row) => `<tr${row}`)

const seenIn = (markup: string) => wordsOf(markup.replace(/<span class="sr-only.*?<\/span>/gs, ''))
const spokenIn = (markup: string) =>
    wordsOf(markup.replace(/<([a-z]+)[^>]*aria-hidden="true"[^>]*>.*?<\/\1>/gs, ''))

const wordsOf = (markup: string) =>
    markup
        .replace(/<svg.*?<\/svg>|<!--.*?-->/gs, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()

describe('S56 R-6.2, R-6.3 the end table', () => {
    const [head, ben, ana, cy] = rowsOf(tableOf(Won))

    it('S56 a column for each source, the total and the barrel, each named', () => {
        expect(tableOf(Won)).toContain('aria-label="Final scores"')
        expect(wordsOf(head)).toBe(
            'Dawns I to IV Dawn V Voyage Large empire Shillings Charters Total Tie broken by barrel sulfur'
        )
    })

    it('S56 a row a seat: what it had, what each source added, its total and its barrel', () => {
        expect(seenIn(ben)).toBe('Ben 31 +22 +13 +7 +2 +5 80 3')
        expect(seenIn(ana)).toBe('2 Ana 83 −3 · · · · 80 1')
    })

    it('S56 R-6.2 the voyage is named by the step its points are paid for', async () => {
        expect(spokenIn(ben)).toContain('+13, Section 3 · space 5')
        const { host } = await fixtureNamed('end-five').build()
        const view = gameEndOf(host.actions)
        assertExists(view, 'R-6.2 The game was scored')
        for (const { voyage } of view.rows) {
            expect(voyage.label).toMatch(/^(Section \d · space \d+|No disc)$/)
        }
    })

    it('S56 a 0 is a dim dot named 0; a dawn no record tells of is a dash named so', () => {
        expect(ana.match(/<td[^>]*class="[^"]*\bnone\b/g)).toHaveLength(4)
        expect(spokenIn(ana)).toBe('Place 2 Ana 83 −3 0, No disc 0, 0 sets 0, 2s 0 80 1')
        expect(seenIn(cy)).toBe('3 Cy −4 – · · · · −4')
        expect(spokenIn(cy)).toContain('Cy −4 not recorded 0')
    })

    it('S56 only what is lost stands in rose', () => {
        expect(ana.match(/<td[^>]*class="[^"]*\blost\b/g)).toHaveLength(1)
        expect(ben).not.toMatch(/<td[^>]*class="[^"]*\blost\b/)
    })

    it('S56 a winner has its laurel in place of a number, and its row is tinted', () => {
        expect(ben).toContain('data-score-leader')
        expect(ben).toMatch(/^<tr[^>]*class="[^"]*\bwon\b/)
        expect(spokenIn(ben)).toMatch(/^Winner Ben/)
        for (const row of [ana, cy]) {
            expect(row).not.toContain('data-score-leader')
            expect(row).not.toMatch(/^<tr[^>]*class="[^"]*\bwon\b/)
        }
    })

    it('S56 the totals level at the top are ringed, and no other', () => {
        const ringed = (row: string) => /data-end-total[^>]*data-level|\blevel\b/.test(row)
        expect([ben, ana, cy].map(ringed)).toEqual([true, true, false])
        const clear: GameEndView = {
            winners: ['p2'],
            rows: Won.rows.map(({ barrel: _, ...row }) => row)
        }
        expect(tableOf(clear)).not.toMatch(/\blevel\b/)
        expect(tableOf(clear)).not.toContain('barrel')
    })

    it('S56 R-6.3 the fullest barrel’s number is bright, and only that one', () => {
        const isBright = (row: string) => /class="[^"]*\bfullest\b/.test(row)
        expect([ben, ana, cy].map(isBright)).toEqual([true, false, false])
    })

    it('S56 a shared win is said at the barrels', () => {
        const shared: GameEndView = {
            ...Won,
            tieBreak: { broken: false, shared: true, seats: [] }
        }
        expect(wordsOf(rowsOf(tableOf(shared))[0])).toMatch(/Tie · shared win$/)
    })

    it('S56 the viewer’s own row is outlined, and none where nobody plays', () => {
        const own = (markup: string) =>
            rowsOf(markup).map((row) => /^<tr[^>]*class="[^"]*\bown\b/.test(row))
        expect(own(tableOf(Won, { viewer: 'p1' }))).toEqual([false, false, true, false])
        expect(own(tableOf(Won))).toEqual([false, false, false, false])
    })

    it('R-4.4.3 the charters are one number: the table names no writ', () => {
        expect(tableOf(Won)).not.toMatch(/writ|kingdom|sulfur-barrel/i)
    })
})
