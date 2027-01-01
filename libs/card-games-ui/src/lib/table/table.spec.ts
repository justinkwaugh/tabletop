import { describe, expect, it } from 'vitest'
import { createRawSnippet } from 'svelte'
import { render } from 'svelte/server'
import CardBacks from './CardBacks.svelte'
import { CardPlaces } from './cardPlaces.js'
import SeatRing from './SeatRing.svelte'
import TableSeat, { type WonCount } from './TableSeat.svelte'
import TrickArea, { type TrickOutcome } from './TrickArea.svelte'

const back = createRawSnippet(() => ({ render: () => '<i>back</i>' }))
const card = createRawSnippet((cardId: () => string) => ({
    render: () => `<b>${cardId()}</b>`
}))
const animator = { trickCard: () => () => {}, shade: () => () => {}, caption: () => () => {} }

const Names = ['Anna', 'Bert', 'Cora', 'Dora', 'Emil', 'Fritz', 'Gusti']

describe('SeatRing', () => {
    const seat = createRawSnippet((playerId: () => string, side: () => string) => ({
        render: () => `<b>${playerId()} ${side()}</b>`
    }))

    it.each([
        [2, ['Bert top']],
        [3, ['Bert left', 'Cora right']],
        [4, ['Bert left', 'Cora top', 'Dora right']],
        [5, ['Bert left', 'Cora top', 'Dora top', 'Emil right']],
        [7, ['Bert left', 'Cora left', 'Dora top', 'Emil top', 'Fritz right', 'Gusti right']]
    ])('seats the others at a table of %i clockwise from the viewer', (count, expected) => {
        const { body } = render(SeatRing, { props: { seats: Names.slice(0, count), seat } })
        expect([...body.matchAll(/<b>([^<]*)<\/b>/g)].map(([, text]) => text)).toEqual(expected)
    })
})

describe('TrickArea', () => {
    const plays = ['Cora', 'Dora', 'Anna', 'Bert'].map((playerId) => ({
        playerId,
        cardId: `card of ${playerId}`
    }))
    const shown = (trick: Parameters<typeof render<typeof TrickArea>>[1]) =>
        render(TrickArea, trick).body
    const props = {
        seats: Names.slice(0, 4),
        animator,
        card,
        back,
        playerName: (playerId: string) => playerId,
        outcome: (): TrickOutcome => ({ gain: 1 })
    }

    it('lays each card before its player, in the order played', () => {
        const body = shown({ props: { ...props, trick: { plays } } })
        const places = [...body.matchAll(/z-index: (\d+);\s*transform: translate\(([^)]*)\)/g)]
        expect(places.map(([, order]) => order)).toEqual(['0', '1', '2', '3'])
        expect(
            places.map(([, , place]) =>
                place?.split(', ').map((part) => Math.round(parseFloat(part)))
            )
        ).toEqual([
            [-50, -78],
            [12, -50],
            [-50, -22],
            [-112, -50]
        ])
        expect(body).not.toContain('shade')
        expect(body).not.toContain('won the trick')
    })

    it.each([
        [1, '+1'],
        [11, '+11'],
        [0, '+0'],
        [-5, '−5']
    ])('marks a won trick that gains %i', (gain, text) => {
        const won = { plays, winnerId: 'Dora' }
        const body = shown({
            props: { ...props, outcome: () => ({ gain }), trick: { plays: [], won } }
        })
        expect(body.match(/class="shade/g)).toHaveLength(3)
        expect(body.match(/class="reverse/g)).toHaveLength(4)
        const shownGain = /class="gain right[^"]*"[^>]*>(?:<!--.*?-->|\s)*([^<\s]*)/.exec(body)?.[1]
        expect(shownGain).toBe(text)
        expect(body).toContain('Dora won the trick')
    })

    it('says what the title has to say in place of the gain', () => {
        const won = { plays, winnerId: 'Dora' }
        const caption = 'Dora won the Emperor Trick'
        const body = shown({
            props: { ...props, outcome: () => ({ caption }), trick: { plays: [], won } }
        })
        expect(body).toContain(caption)
        expect(body).not.toContain('class="gain')
    })
})

describe('TableSeat', () => {
    const shown = (won?: WonCount) =>
        render(TableSeat, {
            props: {
                playerId: 'Anna',
                places: new CardPlaces(),
                name: 'Anna',
                fill: 'red',
                ink: 'white',
                chips: [{ letter: 'D', title: 'Dealer' }],
                badges: [{ text: 'Declarer', color: 'green' }],
                ...(won ? { won } : {})
            }
        }).body

    it('names the player, with their chips and badges', () => {
        const body = shown()
        expect(body).toContain('title="Dealer"')
        expect(body).toContain('Declarer')
        expect(body).not.toContain('class="won')
    })

    it.each([
        [{ count: 0, unit: 'card', stacked: false }, '0 cards won', ['empty']],
        [{ count: 8, unit: 'card', stacked: true }, '8 cards won', ['deep']],
        [{ count: 0, unit: 'trick', stacked: false }, '0 tricks won', ['crossed', 'empty']],
        [{ count: 1, unit: 'trick', stacked: false }, '1 trick won', ['crossed']],
        [{ count: 2, unit: 'trick', stacked: true }, '2 tricks won', ['crossed', 'deep']]
    ] as const)('counts what it has won: %o', (won, title, look) => {
        const body = shown(won)
        expect(body).toContain(`title="${title}"`)
        const pile = /class="pile[^"]*"/.exec(body)?.[0].match(/\b(empty|deep|crossed)\b/g)
        expect(pile?.toSorted()).toEqual(look)
    })
})

describe('CardBacks', () => {
    it.each([0, 1, 13])('shows %i cards from behind', (count) => {
        const { body } = render(CardBacks, { props: { count, dealKey: 1, back } })
        expect(body.match(/<i>back<\/i>/g) ?? []).toHaveLength(count)
        // An empty hand takes no room in its seat.
        expect(body.includes('class="backs')).toBe(count > 0)
    })
})
