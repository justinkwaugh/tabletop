import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { ActionType, PieceKind, type MovePiece, type PlacePiece } from '@tabletop/punct'
import { lastTurnOf } from './lastTurn.js'

const base = (id: string, playerId: string) => ({
    id,
    gameId: 'g',
    source: ActionSource.User,
    playerId
})

const place: PlacePiece = {
    ...base('a', 'w'),
    type: ActionType.PlacePiece,
    kind: PieceKind.AngleLeft,
    punct: { q: 0, r: 0 },
    rotation: 2,
    metadata: { pieceId: 7 }
}

const moved = { pieceId: 7, kind: PieceKind.AngleLeft, fromLevel: 0, level: 1 }

const move: MovePiece = {
    ...base('b', 'w'),
    type: ActionType.MovePiece,
    from: { q: 0, r: 0 },
    to: { q: 1, r: 1 },
    rotation: 4,
    metadata: moved
}

describe('lastTurnOf', () => {
    it('lays a placed piece where it was put', () => {
        expect(lastTurnOf([place])).toEqual({
            playerId: 'w',
            to: { kind: PieceKind.AngleLeft, punct: { q: 0, r: 0 }, rotation: 2 }
        })
    })

    it('lays a moved piece where it went, and where it lay before at its earlier rotation', () => {
        expect(lastTurnOf([place, move])).toEqual({
            playerId: 'w',
            to: { kind: PieceKind.AngleLeft, punct: { q: 1, r: 1 }, rotation: 4 },
            from: { kind: PieceKind.AngleLeft, punct: { q: 0, r: 0 }, rotation: 2 }
        })
    })

    it('takes the rotation a move kept from where it left', () => {
        const kept: MovePiece = { ...move, metadata: { ...moved, fromRotation: 5 } }
        expect(lastTurnOf([kept])?.from?.rotation).toBe(5)
    })

    it('leaves out where a piece lay while the history that put it there is not loaded', () => {
        expect(lastTurnOf([move])?.from).toBeUndefined()
    })
})
