import { describe, expect, it } from 'vitest'
import { spaceTarget } from './boardOffer.js'
import type { PanelChoice } from './cardFlows.js'
import { nothingLeft } from './nothingLeft.js'

const A = spaceTarget('space.desert.3')
const B = spaceTarget('space.desert.4')
const press = () => undefined
const row = (fields: Partial<PanelChoice> = {}): PanelChoice => ({
    label: 'Row',
    picked: false,
    press,
    ...fields
})

describe('nothing left to decide (contract: Pick conventions)', () => {
    it('no pick, no row and no popup: only the send is left', () => {
        expect(nothingLeft({ picks: [], picked: [], rows: [] })).toBe(true)
    })

    it('a lit pick not yet picked is still a choice', () => {
        expect(nothingLeft({ picks: [{ target: A }], picked: [], rows: [] })).toBe(false)
    })

    it('every pick picked is nothing left; one of two picked is not', () => {
        expect(nothingLeft({ picks: [{ target: A }], picked: [A], rows: [] })).toBe(true)
        expect(nothingLeft({ picks: [{ target: A }, { target: B }], picked: [A], rows: [] })).toBe(
            false
        )
    })

    it('a row that can still be pressed is a choice; a picked or pressless row is not', () => {
        expect(nothingLeft({ picks: [], picked: [], rows: [row()] })).toBe(false)
        expect(nothingLeft({ picks: [], picked: [], rows: [row({ picked: true })] })).toBe(true)
        expect(nothingLeft({ picks: [], picked: [], rows: [{ picked: false }] })).toBe(true)
    })

    it('an open popup is a choice', () => {
        expect(
            nothingLeft({
                picks: [],
                picked: [],
                rows: [],
                popup: { anchor: A, choices: [row()] }
            })
        ).toBe(false)
    })

    it('with the most staged, a piece still lit takes no more; a question still open does', () => {
        const step = { picks: [{ target: 'iron' }], picked: [], rows: [] }
        expect(nothingLeft(step)).toBe(false)
        expect(nothingLeft({ ...step, full: true })).toBe(true)
        expect(nothingLeft({ ...step, full: true, asks: 1 })).toBe(false)
    })
})
