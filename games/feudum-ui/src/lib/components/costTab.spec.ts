// @vitest-environment node
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { CostPiece } from '$lib/model/costTab.js'
import { paintOf } from '$lib/testing/fakePaint.js'
import CostTab from './panel/CostTab.svelte'

const paint = paintOf('p1')

const drawn = (
    costs: readonly CostPiece[],
    more: { gives?: readonly CostPiece[]; side?: boolean; lit?: boolean } = {}
) => render(CostTab, { props: { costs, paint, ...more } }).body

const counts = (body: string) =>
    [...body.matchAll(/data-cost-count[^>]*>([^<]*)</g)].map(([, text]) => text)
const nameOf = (body: string) => body.match(/role="img" aria-label="([^"]*)" data-cost-tab/)?.[1]

describe('the cost tab (contract: Pick conventions)', () => {
    it('a cost of one is its picture alone, its name the full words', () => {
        const body = drawn([{ kind: 'good', good: 'food', count: 1 }])
        expect(body).toContain('data-cost-piece="good"')
        expect(counts(body)).toEqual([])
        expect(nameOf(body)).toBe('1 food')
    })

    it('a cost of two or more is the picture and the plain number', () => {
        const body = drawn([
            { kind: 'shilling', count: 2 },
            { kind: 'marker', count: 1 },
            { kind: 'writ', count: 3 }
        ])
        expect(counts(body)).toEqual(['2', '3'])
        expect(nameOf(body)).toBe('2 shillings, 1 marker, 3 writs')
    })

    it('pips stay, one each, filled as they are taken', () => {
        const body = drawn([
            { kind: 'beads', count: 1, bead: 2 },
            { kind: 'pips', filled: 1, of: 2 }
        ])
        expect(body.match(/data-cost-pip="filled"/g)).toHaveLength(1)
        expect(body.match(/data-cost-pip="empty"/g)).toHaveLength(1)
        expect(counts(body)).toEqual([])
        expect(nameOf(body)).toBe('1 bead turns to a seal, 1 of 2 favours taken')
    })

    it('R-4.3.3 a good the seat is short of is ringed red on its piece, the rest not', () => {
        const body = drawn([
            { kind: 'good', good: 'wood', count: 1, short: true },
            { kind: 'good', good: 'food', count: 1 }
        ])
        expect(body.match(/data-cost-short/g)).toHaveLength(1)
        expect(body).toMatch(/data-cost-piece="good"[^>]*data-cost-short/)
        // R-4.3.3
        expect(nameOf(body)).toBe('1 wood, short, 1 food')
        expect(body).not.toMatch(/feudum-danger/)
    })

    it('R-4.4.2 what a payment gives stands after an arrow, its count signed plus, one included', () => {
        const body = drawn([{ kind: 'good', good: 'food', count: 1 }], {
            gives: [
                { kind: 'shilling', count: 3 },
                { kind: 'seal', count: 1 }
            ]
        })
        expect(body).toContain('data-cost-gives')
        expect(counts(body)).toEqual(['+3', '+1'])
        expect(nameOf(body)).toBe('1 food for 3 shillings, 1 seal')
    })

    it('a popup’s picture is 26 px, one beside a writ 22', () => {
        const food: CostPiece[] = [{ kind: 'good', good: 'food', count: 1 }]
        expect(drawn(food)).toContain('width="26"')
        expect(drawn(food, { side: true })).toContain('width="22"')
    })

    it('R-4.4.2 a tab beside a writ is told apart when it can’t be pressed', () => {
        const food: CostPiece[] = [{ kind: 'good', good: 'food', count: 1 }]
        const told = (body: string) => /class="[^"]*\btold\b/.test(body)
        expect(told(drawn(food, { side: true }))).toBe(true)
        expect(told(drawn(food, { side: true, lit: true }))).toBe(false)
        expect(told(drawn(food))).toBe(false)
    })
})
