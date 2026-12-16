import { describe, expect, it } from 'vitest'
import { upcomingLots } from './upcomingLots.js'

const group = { id: 'minor', label: 'Minor companies', boxIds: ['minor:1', 'minor:2'] }

describe('upcoming lots beside the bid boxes', () => {
    it('lines a shared stack up in the order it deals', () => {
        expect(upcomingLots({ ...group, upcoming: ['M3', 'M1', 'M2'] })).toEqual([
            { label: 'Upcoming', lotIds: ['M3', 'M1', 'M2'] }
        ])
    })

    it('lines up each box’s own stack apart, leaving out the empty ones', () => {
        expect(
            upcomingLots({
                ...group,
                upcoming: ['P3', 'P7', 'P5'],
                boxStacks: [['P3', 'P7'], [], ['P5']]
            })
        ).toEqual([
            { label: 'Upcoming, box 1', lotIds: ['P3', 'P7'] },
            { label: 'Upcoming, box 3', lotIds: ['P5'] }
        ])
    })

    it('lines up nothing once the stack is empty', () => {
        expect(upcomingLots({ ...group, upcoming: [] })).toEqual([])
    })
})
