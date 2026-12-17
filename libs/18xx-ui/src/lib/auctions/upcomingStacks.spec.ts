import { describe, expect, it } from 'vitest'
import { upcomingLabel, upcomingStacks } from './upcomingStacks.js'

const group = { id: 'minor', label: 'Minor companies', boxIds: ['minor:1', 'minor:2'] }

describe('the stacks still to come beside the bid boxes', () => {
    it('keeps a shared stack in the order it deals', () => {
        const stacks = upcomingStacks({ ...group, upcoming: ['M3', 'M1', 'M2'] })
        expect(stacks).toEqual([{ lotIds: ['M3', 'M1', 'M2'] }])
        expect(stacks.map(upcomingLabel)).toEqual(['Upcoming'])
    })

    it('keeps each box’s own stack apart, numbered by its box, empty ones too', () => {
        const stacks = upcomingStacks({
            ...group,
            upcoming: ['P3', 'P7', 'P5'],
            boxStacks: [['P3', 'P7'], [], ['P5']]
        })
        expect(stacks).toEqual([
            { box: 1, lotIds: ['P3', 'P7'] },
            { box: 2, lotIds: [] },
            { box: 3, lotIds: ['P5'] }
        ])
        expect(stacks.map(upcomingLabel)).toEqual([
            'Upcoming, box 1',
            'Upcoming, box 2',
            'Upcoming, box 3'
        ])
    })
})
