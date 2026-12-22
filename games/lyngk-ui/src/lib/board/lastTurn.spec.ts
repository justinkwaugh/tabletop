import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { ActionType, PieceColor, type MoveStack, type PlacePiece } from '@tabletop/lyngk'
import { lastTurnOf } from './lastTurn.js'

const base = (id: string) => ({ id, gameId: 'g', source: ActionSource.User, playerId: 'p' })

const place: PlacePiece = {
    ...base('a'),
    type: ActionType.PlacePiece,
    coords: { q: 0, r: 0 },
    color: PieceColor.Ivory
}

const move: MoveStack = {
    ...base('b'),
    type: ActionType.MoveStack,
    from: { q: 0, r: 0 },
    via: [{ q: 1, r: 0 }],
    to: { q: 1, r: 1 },
    metadata: { moved: [], landedOn: [], scored: true, completedSix: false }
}

describe('lastTurnOf', () => {
    it('marks the point a piece was placed on', () => {
        expect(lastTurnOf([place])).toEqual({ path: [{ q: 0, r: 0 }] })
    })

    it('follows a move through each LYNGK-point it passed', () => {
        expect(lastTurnOf([place, move])).toEqual({
            path: [
                { q: 0, r: 0 },
                { q: 1, r: 0 },
                { q: 1, r: 1 }
            ]
        })
    })
})
