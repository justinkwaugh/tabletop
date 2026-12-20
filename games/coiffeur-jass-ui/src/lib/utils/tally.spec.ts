import { describe, expect, it } from 'vitest'
import { initials, markGroups, netTally, tallyText } from './tally.js'

describe('the sticks and potatoes on the slate', () => {
    it('strikes a potato through for each stick, then shows what is left', () => {
        expect(markGroups({ sticks: 3, potatoes: 1 })).toEqual([
            { mark: 'cancelled', count: 1 },
            { mark: 'stick', count: 2 }
        ])
        expect(markGroups({ sticks: 0, potatoes: 2 })).toEqual([{ mark: 'potato', count: 2 }])
    })

    it('groups sticks in fives and potatoes in threes', () => {
        expect(markGroups({ sticks: 13, potatoes: 0 }).map((group) => group.count)).toEqual([
            5, 5, 3
        ])
        expect(markGroups({ sticks: 0, potatoes: 6 }).map((group) => group.count)).toEqual([3, 3])
    })

    it('has no marks before any are earned', () => {
        expect(markGroups({ sticks: 0, potatoes: 0 })).toEqual([])
    })

    it('leaves only sticks or only potatoes in the total', () => {
        expect(netTally({ sticks: 15, potatoes: 2 })).toEqual({ sticks: 13, potatoes: 0 })
        expect(netTally({ sticks: 3, potatoes: 12 })).toEqual({ sticks: 0, potatoes: 9 })
    })

    it('reads the net score in numbers', () => {
        expect(tallyText({ sticks: 3, potatoes: 1 })).toBe('Score +2: 3 sticks, 1 potato')
        expect(tallyText({ sticks: 0, potatoes: 2 })).toBe('Score −2: 0 sticks, 2 potatoes')
    })

    it('heads each column with as much of the name as tells it apart', () => {
        expect(initials(['Ana', 'Bruno', 'Carmen'])).toEqual(['A', 'B', 'C'])
        expect(initials(['Ana', 'Alois', 'Bruno'])).toEqual(['An', 'Al', 'B'])
        expect(initials(['Jo', 'Jonas', 'Mia'])).toEqual(['Jo', 'Jon', 'M'])
    })
})
