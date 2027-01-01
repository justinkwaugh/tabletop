import { describe, expect, it } from 'vitest'
import type { BoardChip } from './boardOffer.js'
import {
    ChoiceGap,
    chipBox,
    crossPressBox,
    DeclinePress,
    declineAt,
    twoWayAt
} from './chipPairs.js'
import { chipSizesAt, DeclineGap, DeclineRadius } from './chipSize.js'
import { chipLayout } from './spaceChips.js'

const iron: BoardChip = { kind: 'gain', label: 'iron', tone: 'amber' }
const keep: BoardChip = {
    kind: 'gain',
    label: 'keep',
    tone: 'amber',
    art: [{ kind: 'good', good: 'sulfur', count: 1 }]
}
const harvest: BoardChip = {
    kind: 'gain',
    label: 'Harvest 7',
    tone: 'haul',
    haul: 'farm',
    art: [
        { kind: 'good', good: 'food' },
        { kind: 'good', good: 'wood' },
        { kind: 'good', good: 'iron' },
        { kind: 'total', count: 7 }
    ]
}
const barrel: BoardChip = { kind: 'gain', label: 'into the barrel', tone: 'amber' }

describe('chip pairs (contract: Pick conventions)', () => {
    it("the red cross stands beside its chip, clear of the chip's edge", () => {
        const half = chipLayout(iron).width / 2
        expect(declineAt(iron)).toBe(half + DeclineGap + DeclineRadius)
        expect(declineAt(barrel)).toBeGreaterThan(declineAt(iron))
    })

    it('two picture chips stand side by side, centred, a gap apart', () => {
        const [left, right] = twoWayAt(keep, barrel)
        const leftWidth = chipLayout(keep).width
        const rightWidth = chipLayout(barrel).width
        expect(right - rightWidth / 2 - (left + leftWidth / 2)).toBeCloseTo(ChoiceGap)
        expect(left - leftWidth / 2 + (right + rightWidth / 2)).toBeCloseTo(0)
    })

    it("the cross's press area reaches well past its drawing, and stops short of its chip", () => {
        const chipEdge = chipLayout(iron).width / 2
        const centre = declineAt(iron)
        expect(centre - DeclinePress.before).toBeGreaterThan(chipEdge)
        expect(DeclinePress.before).toBeGreaterThanOrEqual(DeclineRadius)
        expect(DeclinePress.after).toBeGreaterThanOrEqual(DeclineRadius + 12)
    })

    it('a Harvest’s tab covers its own size round its centre, 138 by 40 px on a desk and 60 by 34 on a phone', () => {
        const boxAt = (phone: boolean) => {
            const { haul } = chipSizesAt(0.5, phone)
            const { x, y, width, height } = chipBox(
                { ...harvest, size: haul.farm },
                { x: 300, y: 200 }
            )
            expect([x + width / 2, y + height / 2]).toEqual([300, 200])
            return [Math.round(width / haul.farm.pixel), Math.round(height / haul.farm.pixel)]
        }
        expect(boxAt(false)).toEqual([138, 40])
        expect(boxAt(true)).toEqual([60, 34])
    })

    it("the cross's press box lies out from its chip, whichever side the chip stands", () => {
        const at = { x: 100, y: 50 }
        const right = crossPressBox({ unit: 2, press: 22 }, at, 1)
        const left = crossPressBox({ unit: 2, press: 22 }, at, -1)
        expect(right.x).toBe(at.x - DeclinePress.before * 2)
        expect(right.x + right.width).toBe(at.x + DeclinePress.after * 2)
        expect(left.x).toBe(at.x - DeclinePress.after * 2)
        expect(left.x + left.width).toBe(at.x + DeclinePress.before * 2)
        expect([right.y, right.height]).toEqual([28, 44])
    })
})
