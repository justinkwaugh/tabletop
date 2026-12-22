import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import {
    ActionType,
    type MoveRing,
    type PlaceRing,
    type RemoveRing,
    type RemoveRow
} from '@tabletop/yinsh'
import { lastTurnOf } from './lastTurn.js'

let count = 0
const base = (playerId: string) => {
    count += 1
    return { id: `a${count}`, gameId: 'g', source: ActionSource.User, playerId }
}

const place: PlaceRing = { ...base('w'), type: ActionType.PlaceRing, coords: { q: 0, r: 0 } }
const move = (playerId: string): MoveRing => ({
    ...base(playerId),
    type: ActionType.MoveRing,
    from: { q: 0, r: 0 },
    to: { q: 0, r: 3 },
    metadata: { flipped: [{ q: 0, r: 2 }] }
})
const row: RemoveRow = {
    ...base('w'),
    type: ActionType.RemoveRow,
    from: { q: 1, r: 0 },
    to: { q: 1, r: 4 },
    metadata: { markers: [0, 1, 2, 3, 4].map((r) => ({ q: 1, r })) }
}
const ring: RemoveRing = { ...base('w'), type: ActionType.RemoveRing, coords: { q: 2, r: 2 } }

describe('lastTurnOf', () => {
    it('marks the point a ring was placed on', () => {
        expect(lastTurnOf([place])).toEqual({
            path: [{ q: 0, r: 0 }],
            markersTaken: [],
            ringsTaken: []
        })
    })

    it('runs a move from its marker to its ring, with whose markers and rings were taken after', () => {
        const actions: GameAction[] = [place, move('w'), row, ring]
        expect(lastTurnOf(actions)).toEqual({
            path: [
                { q: 0, r: 0 },
                { q: 0, r: 3 }
            ],
            markersTaken: [0, 1, 2, 3, 4].map((r) => ({ coords: { q: 1, r }, playerId: 'w' })),
            ringsTaken: [{ coords: { q: 2, r: 2 }, playerId: 'w' }]
        })
    })

    it('starts again at the next move', () => {
        expect(lastTurnOf([move('w'), row, ring, move('b')])?.markersTaken).toEqual([])
    })
})
