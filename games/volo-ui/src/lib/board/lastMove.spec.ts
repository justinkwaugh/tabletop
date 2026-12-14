import { describe, expect, it } from 'vitest'
import { BirdColor } from '@tabletop/volo'
import type { PlayerEntry } from '$lib/history/historyEntries.js'
import { lastMoveOf } from './lastMove.js'

const span = { id: 'a', firstIndex: 0, lastIndex: 0, playerId: 'p' }

// Yellow birds are numbered 0-59, blue 60-119.
const added: PlayerEntry = { ...span, kind: 'add', birdId: 3, coords: { q: 0, r: 2 } }

// A line of two flying one point south (direction 3), its rear bird landing where the leading
// bird stood.
const flown: PlayerEntry = {
    ...span,
    kind: 'fly',
    birdIds: [4, 5],
    from: [
        { q: 1, r: -2 },
        { q: 1, r: -1 }
    ],
    to: [
        { q: 1, r: -1 },
        { q: 1, r: 0 }
    ],
    direction: 3,
    cleared: [{ id: 61, coords: { q: -3, r: 4 }, heading: 2 }],
    kept: { q: 4, r: 1 }
}

const flownMove = () => {
    const move = lastMoveOf(flown, [{ id: 4, coords: { q: 1, r: 0 }, heading: 3 }])
    if (move === undefined) throw Error('A flight is a move')
    return move
}

describe('lastMoveOf', () => {
    it('marks an added bird where it stands, facing the way it rests', () => {
        expect(lastMoveOf(added, [{ id: 3, coords: { q: 0, r: 2 }, heading: 4 }])).toEqual({
            color: BirdColor.Yellow,
            arrived: [{ coords: { q: 0, r: 2 }, heading: 4 }],
            left: [],
            cleared: []
        })
    })

    it('leaves out the points a flight lands back on, and keeps the birds it cleared', () => {
        const move = flownMove()
        expect(move.left).toEqual([{ coords: { q: 1, r: -2 }, heading: 3 }])
        expect(move.arrived.map((bird) => bird.coords)).toEqual(flown.to)
        expect(move.cleared).toEqual([
            { color: BirdColor.Blue, bird: { coords: { q: -3, r: 4 }, heading: 2 } }
        ])
    })

    it('gives a region choice on its own to the other colour, clearing only', () => {
        const keep: PlayerEntry = {
            ...span,
            kind: 'keep',
            cleared: [{ id: 61, coords: { q: -3, r: 4 } }],
            kept: { q: 4, r: 1 }
        }
        expect(lastMoveOf(keep, [])).toMatchObject({
            color: BirdColor.Yellow,
            arrived: [],
            left: [],
            cleared: [{ color: BirdColor.Blue }]
        })
    })

    it('marks nothing for a pass, or before the first move', () => {
        const pass: PlayerEntry = { ...span, kind: 'pass' }
        expect(lastMoveOf(pass, [])).toBeUndefined()
        expect(lastMoveOf(undefined, [])).toBeUndefined()
    })
})
