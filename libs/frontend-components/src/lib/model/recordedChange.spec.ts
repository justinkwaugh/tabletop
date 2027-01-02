import { applyPatchImmutable } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { OverlappingChangeError, patchForRecordedChange } from './recordedChange.js'

type Versions = { before: unknown; after: unknown; current: unknown }

const made = ({ before, after, current }: Versions) => {
    const patch = patchForRecordedChange({
        before: { value: before },
        after: { value: after },
        current: { value: current }
    })
    return applyPatchImmutable({ value: current }, patch).value
}

describe('A recorded change made to another value', () => {
    it.each<[string, Versions, unknown]>([
        [
            'takes the same entry off a list, wherever it is',
            { before: ['bob', 'cat'], after: ['cat'], current: ['ann', 'bob', 'cat'] },
            ['ann', 'cat']
        ],
        [
            'adds to the end of a list that is shorter now',
            { before: [{ id: 'a' }], after: [{ id: 'a' }, { id: 'b' }], current: [] },
            [{ id: 'b' }]
        ],
        [
            'leaves what it did not change',
            { before: { a: 1, b: 1 }, after: { a: 1, b: 2 }, current: { a: 5, b: 1 } },
            { a: 5, b: 2 }
        ],
        [
            'adds and removes fields',
            { before: { a: 1 }, after: { b: 2 }, current: { a: 1, c: 3 } },
            { b: 2, c: 3 }
        ],
        [
            'finds the field that changed in an entry both changed',
            {
                before: [{ playerId: 'ann', bid: 1, done: false }],
                after: [{ playerId: 'ann', bid: 1, done: true }],
                current: [{ playerId: 'ann', bid: 2, done: false }]
            },
            [{ playerId: 'ann', bid: 2, done: true }]
        ],
        [
            'replaces an entry where it is',
            { before: [{ bid: 1 }], after: [{ bid: 2 }], current: [{ bid: 1 }, { bid: 9 }] },
            [{ bid: 2 }, { bid: 9 }]
        ]
    ])('%s', (_, versions, expected) => {
        expect(made(versions)).toEqual(expected)
    })

    it.each<[string, Versions]>([
        ['changes a value that is another one now', { before: 2, after: 3, current: 0 }],
        ['removes an entry that is not there', { before: ['a'], after: [], current: ['b', 'c'] }],
        [
            'removes an entry that is there twice',
            { before: ['a'], after: [], current: ['a', 'b', 'a'] }
        ],
        ['adds ahead of others', { before: ['b'], after: ['a', 'b'], current: ['b', 'c', 'd'] }],
        [
            'changes an entry whose place another one has now',
            {
                before: [{ playerId: 'bob', bid: 1 }],
                after: [{ playerId: 'bob', bid: 2 }],
                current: [{ playerId: 'ann', bid: 1 }]
            }
        ],
        [
            'changes an entry that nothing identifies, and that has changed since',
            {
                before: [{ bid: 1, done: false }],
                after: [{ bid: 2, done: false }],
                current: [{ bid: 1, done: true }]
            }
        ],
        [
            'changes a list in a list that has changed since',
            { before: [['bob', 1]], after: [['bob', 2]], current: [['ann', 1]] }
        ],
        [
            'adds an entry that has come back since',
            { before: ['ann'], after: ['ann', 'bob'], current: ['cat', 'bob', 'ann'] }
        ],
        [
            'puts an entry where it would be there twice',
            { before: ['a', 'b'], after: ['a', 'c'], current: ['c', 'b'] }
        ],
        [
            'removes one entry and adds another',
            { before: ['a', 'b'], after: ['c'], current: ['d', 'a', 'b'] }
        ]
    ])('is refused if it %s', (_, versions) => {
        expect(() => made(versions)).toThrow(OverlappingChangeError)
    })
})
