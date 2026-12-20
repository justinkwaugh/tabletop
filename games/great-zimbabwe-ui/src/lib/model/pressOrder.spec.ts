import { describe, expect, it } from 'vitest'
import type { LocalSelection } from '@tabletop/frontend-components'
import { latestPressFirst } from './pressOrder.js'

function stack(): { presses: string[]; selection: LocalSelection } {
    const presses: string[] = []
    return {
        presses,
        selection: {
            hasManual: () => presses.length > 0,
            undo: () => presses.pop() !== undefined,
            clear: () => {
                presses.length = 0
            }
        }
    }
}

function both() {
    const passing = stack()
    const lasting = stack()
    const order = latestPressFirst(passing.selection, lasting.selection)
    return {
        passing: passing.presses,
        lasting: lasting.presses,
        selection: order.selection,
        gift: (press: string) => {
            passing.presses.push(press)
            order.pressed('passing')
        },
        plan: (press: string) => {
            lasting.presses.push(press)
            order.pressed('lasting')
        }
    }
}

describe('two selections behind one Undo', () => {
    it('takes back the latest press of either', () => {
        const held = both()
        held.plan('a')
        held.gift('1')
        held.plan('b')
        expect(held.selection.undo()).toBe(true)
        expect([held.passing, held.lasting]).toEqual([['1'], ['a']])
        expect(held.selection.undo()).toBe(true)
        expect([held.passing, held.lasting]).toEqual([[], ['a']])
        expect(held.selection.undo()).toBe(true)
        expect(held.selection.hasManual()).toBe(false)
        expect(held.selection.undo()).toBe(false)
    })

    it('keeps the lasting selection through a new state, out of Undo’s reach', () => {
        const held = both()
        held.plan('a')
        held.gift('1')
        held.selection.clear()
        expect([held.passing, held.lasting]).toEqual([[], ['a']])
        expect(held.selection.hasManual()).toBe(false)
        expect(held.selection.undo()).toBe(false)
        expect(held.lasting).toEqual(['a'])

        held.plan('b')
        expect(held.selection.hasManual()).toBe(true)
        expect(held.selection.undo()).toBe(true)
        expect(held.lasting).toEqual(['a'])
        expect(held.selection.hasManual()).toBe(false)
    })

    it('passes over a press that is gone, and takes back the one before it', () => {
        const held = both()
        held.gift('1')
        held.plan('a')
        held.lasting.length = 0
        expect(held.selection.hasManual()).toBe(true)
        expect(held.selection.undo()).toBe(true)
        expect(held.passing).toEqual([])
    })

    it('takes back a passing press it was not told of', () => {
        const held = both()
        held.passing.push('tool')
        expect(held.selection.undo()).toBe(true)
        expect(held.passing).toEqual([])
    })
})
