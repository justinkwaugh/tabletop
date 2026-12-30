import { describe, expect, it } from 'vitest'
import { ActionCards } from '@tabletop/feudum'
import { matHeight, MatSizes } from '$lib/model/matLayout.js'
import { dawnPlace, type DawnRow } from './dawnPlace.js'
import { emptyHandPlace, fanFits, fanRoom } from './handLayout.js'

const place = (row: Partial<DawnRow>) =>
    dawnPlace({ width: 1000, carousel: false, writs: 0, over: false, ...row })

const matWidth = ({ writ, gap, rim }: (typeof MatSizes)['desk']) =>
    3 * writ + 2 * gap + 2 * rim.inline

describe('Contract, Round end: the dawn’s table takes the height of the hand to come', () => {
    it('on a desk too narrow for a fan beside them, the writs’ mat wraps over the hand', () => {
        const height = matHeight(MatSizes.desk)
        const beside = fanRoom(ActionCards.length) + matWidth(MatSizes.desk) + 8 + 12
        const narrow = { width: Math.ceil(beside) - 1 }
        expect(fanFits(narrow.width)).toBe(true)
        expect(place({ ...narrow, writs: 3 }) - place(narrow)).toBeCloseTo(height + 8 + 6)
        const wide = { width: beside + 400 }
        expect(place({ ...wide, writs: 3 })).toBeLessThan(place({ ...narrow, writs: 3 }))
        expect(place({ ...wide, writs: 3 })).toBeGreaterThanOrEqual(height + 8)
    })

    it('upright the writs lie over the hand, and take their mat’s height and a gap', () => {
        const upright = { width: 329.5, hold: 'upright', carousel: true, column: 700 } as const
        // The hand under a mat is 212 px here.
        const height = 212 + 6 + matHeight(MatSizes.phone)
        expect(place({ ...upright, writs: 3 })).toBeCloseTo(height)
        expect(place({ ...upright, writs: 1 })).toBeCloseTo(height)
    })

    it('held sideways the writs are folded beside the hand, and cost it no height', () => {
        const sideways = { width: 468, hold: 'sideways', carousel: true, column: 327 } as const
        expect(place({ ...sideways, writs: 3 })).toBe(place(sideways))
        expect(place({ ...sideways, writs: 5 })).toBe(place(sideways))
    })

    it('R-6.1 after the last dawn a desk keeps the height of its last card, and no hold leaves room for writs', () => {
        for (const width of [680, 936, 1096]) {
            const row = { width, carousel: !fanFits(width) }
            expect(place({ ...row, last: true })).toBe(emptyHandPlace(width, 1))
            expect(place({ ...row, writs: 3, last: true })).toBe(emptyHandPlace(width, 1))
        }
        const upright = { width: 329.5, hold: 'upright', carousel: true, column: 700 } as const
        expect(place({ ...upright, writs: 3, last: true })).toBe(place(upright))
    })
})
