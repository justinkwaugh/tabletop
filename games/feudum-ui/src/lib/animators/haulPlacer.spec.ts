import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { spaceTarget } from '$lib/model/boardOffer.js'
import type { HaulGround } from '$lib/model/haulTabs.js'
import { chipSizesAt } from '$lib/model/chipSize.js'
import { ViewRestMs, type TableView } from '$lib/utils/tableView.js'
import { HaulPlacer } from './haulPlacer.svelte.js'

const Farm = spaceTarget('space.desert.3')
const Ring = { x: 1100, y: 500, width: 82, height: 82 }
const Ground: HaulGround = {
    tabs: [
        {
            target: Farm,
            ring: Ring,
            chip: {
                kind: 'gain',
                label: 'Harvest 7',
                tone: 'haul',
                haul: 'farm',
                art: [
                    { kind: 'good', good: 'food' },
                    { kind: 'good', good: 'wood' },
                    { kind: 'good', good: 'iron' },
                    { kind: 'total', count: 7 }
                ],
                size: chipSizesAt(0.5, true).haul.farm
            },
            rather: { x: 1262, y: 541 }
        }
    ],
    rings: [Ring],
    kept: [],
    spared: [],
    pixel: 2
}
const viewTo = (right: number): TableView => ({
    x: right - 600,
    y: 100,
    width: 600,
    height: 800,
    scale: 0.5
})

/** Near enough to the ring that only a tab to its right has room. */
const Beside: HaulGround = {
    ...Ground,
    kept: [
        { x: 1000, y: 380, width: 160, height: 110 },
        { x: 1000, y: 592, width: 160, height: 110 },
        { x: 960, y: 500, width: 130, height: 82 }
    ]
}

describe('Contract, Playing a card: a Harvest’s tabs as the view slides', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })
    afterEach(() => {
        vi.useRealTimers()
    })

    const placed = ({ stand }: HaulPlacer) => stand?.tabs.map(({ at }) => at)
    const drawn = ({ stand }: HaulPlacer) =>
        stand && { tabs: stand.tabs.length, counts: stand.counts.length }

    it('hold where they stand while the view shows them there', () => {
        const placer = new HaulPlacer()
        placer.see(Ground, viewTo(1500))
        expect(placed(placer)).toEqual([{ x: 1262, y: 541 }])
        placer.see(Ground, viewTo(1400))
        expect(placed(placer)).toEqual([{ x: 1262, y: 541 }])
    })

    it('change sides at once', () => {
        const placer = new HaulPlacer()
        placer.see(Ground, viewTo(1500))
        placer.see(Ground, viewTo(1200))
        const [at] = placed(placer) ?? []
        expect(at.x).toBeLessThan(1200)
        expect(Math.abs(at.y - 541)).toBeGreaterThan(41)
    })

    it('turn to numbers as they lose their room, and back only once the view rests', () => {
        const placer = new HaulPlacer()
        const seen = [1500, 1200, 1500, 1200, 1500].map((right) => {
            placer.see(Beside, viewTo(right))
            vi.advanceTimersByTime(16)
            return drawn(placer)
        })
        const [tab, number] = [
            { tabs: 1, counts: 0 },
            { tabs: 0, counts: 1 }
        ]
        expect(seen).toEqual([tab, number, number, number, number])
        vi.advanceTimersByTime(ViewRestMs)
        expect(drawn(placer)).toEqual(tab)
        placer.see(Beside, viewTo(1501))
        expect(drawn(placer)).toEqual(tab)
    })

    it('a farm past the view has none, and none is left once the Harvest is over', () => {
        const placer = new HaulPlacer()
        placer.see(Ground, viewTo(1050))
        expect(drawn(placer)).toEqual({ tabs: 0, counts: 0 })
        placer.see(Ground, viewTo(1500))
        placer.leave()
        expect(placer.stand).toBeUndefined()
    })
})
