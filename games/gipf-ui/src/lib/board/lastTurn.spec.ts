import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType, type PushPiece, type RemoveRow } from '@tabletop/gipf'
import { lastTurnOf } from './lastTurn.js'

const base = (id: string, playerId: string) => ({
    id,
    gameId: 'g',
    source: ActionSource.User,
    playerId
})

const line = [0, 1, 2, 3].map((step) => ({ q: 0, r: 3 - step }))

const push = (id: string, playerId: string, shifted: number): PushPiece => ({
    ...base(id, playerId),
    type: ActionType.PushPiece,
    dot: { q: 0, r: 4 },
    to: { q: 0, r: 3 },
    gipf: false,
    metadata: { line, shifted }
})

const take = (id: string, playerId: string, rs: number[]): RemoveRow => ({
    ...base(id, playerId),
    type: ActionType.RemoveRow,
    from: { q: 1, r: 0 },
    to: { q: 1, r: 3 },
    keep: [],
    metadata: { removed: rs.map((r) => ({ playerId, gipf: false, coords: { q: 1, r } })) }
})

describe('lastTurnOf', () => {
    it('runs from the dot along the line up to the last piece the push moved', () => {
        expect(lastTurnOf([push('a', 'w', 2)])).toEqual({
            pushed: [{ q: 0, r: 4 }, ...line.slice(0, 3)],
            taken: []
        })
    })

    it('takes in the rows either player took after the latest push, and none from before', () => {
        const actions: GameAction[] = [
            push('a', 'w', 0),
            take('b', 'w', [0]),
            push('c', 'b', 1),
            take('d', 'b', [1, 2]),
            take('e', 'w', [3])
        ]
        expect(lastTurnOf(actions)?.taken).toEqual([
            { playerId: 'b', gipf: false, coords: { q: 1, r: 1 } },
            { playerId: 'b', gipf: false, coords: { q: 1, r: 2 } },
            { playerId: 'w', gipf: false, coords: { q: 1, r: 3 } }
        ])
    })

    it('is none before the first push', () => {
        expect(lastTurnOf([])).toBeUndefined()
    })
})
