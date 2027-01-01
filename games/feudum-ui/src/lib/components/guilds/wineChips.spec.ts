// @vitest-environment node
import { render } from 'svelte/server'
import { describe, expect, it, vi } from 'vitest'
import type { GrownWine } from '$lib/model/guildDraft.svelte.js'
import WineChips from './WineChips.svelte'

const board = { x: 0, y: 0, width: 354, height: 500 }
const square = (y: number) => ({ x: 100, y, width: 36, height: 36 })

function wineOf(picked?: 'barrel' | 'supply'): GrownWine {
    return {
        index: 0,
        barrel: square(200),
        supply: square(160),
        press: vi.fn(),
        ...(picked ? { picked } : {})
    }
}

const chipsOf = (wine: readonly GrownWine[]) =>
    render(WineChips, {
        props: {
            wine,
            turn: 90,
            board: { box: board, unit: 1 },
            room: { clear: [], within: [board], step: 4 },
            phone: false,
            press: (action: () => void) => action
        }
    }).body

describe('R-4.10.2 Contract, Pick conventions: the Wine chips are the kit’s two-way choice', () => {
    it('draws each sulfur’s pair through the two-way chips, a picture each, neither picked', () => {
        const html = chipsOf([wineOf()])
        expect([...html.matchAll(/data-two-way=""/g)]).toHaveLength(1)
        expect([...html.matchAll(/data-chip-press/g)]).toHaveLength(2)
        expect(html).toMatch(
            /data-two-way-choice="0"[^>]*data-wine-chip="barrel"[^>]*data-wine-of="0"/
        )
        expect(html).toMatch(
            /data-two-way-choice="1"[^>]*data-wine-chip="supply"[^>]*data-wine-of="0"/
        )
        expect(html).toContain('data-chip-picture="barrel"')
        expect(html).toContain('data-chip-picture="sack"')
        expect([...html.matchAll(/aria-pressed="false"/g)]).toHaveLength(2)
        expect(html).not.toContain('data-two-way-picked')
        expect([...html.matchAll(/data-chip="amber"/g)]).toHaveLength(2)
    })

    it('rings the chip pressed, the other still a press', () => {
        const html = chipsOf([wineOf('supply')])
        expect([...html.matchAll(/data-two-way-picked/g)]).toHaveLength(1)
        expect(html).toMatch(/aria-pressed="true"[^>]*data-two-way-choice="1"/)
        expect([...html.matchAll(/data-chip-press/g)]).toHaveLength(2)
    })

    it('gives two sulfurs a pair each', () => {
        const html = chipsOf([wineOf(), { ...wineOf(), index: 1 }])
        expect([...html.matchAll(/data-two-way=""/g)]).toHaveLength(2)
        expect(html).toContain('data-wine-of="1"')
    })
})
