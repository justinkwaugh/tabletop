// @vitest-environment node
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { DawnTableView } from '$lib/model/dawnTally.svelte.js'
import DawnTable from './table/DawnTable.svelte'

const paint = {
    fill: 'var(--feudum-map-ink)',
    ink: 'var(--feudum-text)',
    edge: 'var(--feudum-map-ink)',
    owner: "Ana's"
}
const seats = {
    nameOf: (playerId: string) => (playerId === 'p1' ? 'Ana' : 'Ben'),
    paintOf: () => paint
}

const Full: DawnTableView = {
    epoch: 2,
    now: 'regions',
    rows: [
        { playerId: 'p1', points: [5, 4, 3, -3], total: 9 },
        { playerId: 'p2', points: [0, undefined, 1, 0], total: 1 }
    ]
}

const tableOf = (view: DawnTableView) =>
    render(DawnTable, { props: { view, seats, room: 200 } }).body

const wordsOf = (markup: string) =>
    markup
        .replace(/<svg.*?<\/svg>|<!--.*?-->/gs, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()

describe('S54 R-4.12 the dawn’s table', () => {
    const [head, ana, ben] = tableOf(Full)
        .split('<tr')
        .slice(1)
        .map((row) => wordsOf(`<tr${row}`))

    it('S54 a column for ranks, landscapes, regions, disloyalty and the total, each named', () => {
        expect(head).toBe('Ranks Landscapes Regions Disloyalty Total')
        expect(tableOf(Full)).toContain('aria-label="Dawn II"')
    })

    it('S54 a row a seat: its points, a dash for none, and nothing where they are still to come', () => {
        expect(ana).toBe('Ana +5 +4 +3 −3 9')
        expect(ben).toBe('Ben – +1 – 1')
    })

    it('S54 only what is lost stands in rose', () => {
        expect(tableOf(Full).match(/<td[^>]*class="[^"]*\blost\b/g)).toHaveLength(1)
    })
})
