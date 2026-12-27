import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import {
    ActionType,
    PieceKind,
    pointAt,
    type ExtraMove,
    type MovePotential,
    type PushPiece,
    type RemoveRow
} from '@tabletop/gipf-potentials'
import { lastTurnOf } from './lastTurn.js'

let count = 0
function base(playerId: string) {
    count += 1
    return { id: `a${count}`, gameId: 'g', source: ActionSource.User, playerId }
}

const push: PushPiece = {
    ...base('w'),
    type: ActionType.PushPiece,
    dot: pointAt('E1'),
    to: pointAt('E2'),
    kind: PieceKind.Tamsk,
    metadata: { shifted: 2, tamskOwnerId: 'w' }
}
const extra: ExtraMove = {
    ...base('w'),
    type: ActionType.ExtraMove,
    dot: pointAt('A3'),
    to: pointAt('B3'),
    metadata: { shifted: 0 }
}
const row: RemoveRow = {
    ...base('w'),
    type: ActionType.RemoveRow,
    from: pointAt('E5'),
    to: pointAt('E2'),
    keep: [],
    metadata: {
        removed: [
            { coords: pointAt('E2'), unit: { playerId: 'w', kind: PieceKind.Basic, discIds: [1] } }
        ]
    }
}
const move: MovePotential = {
    ...base('b'),
    type: ActionType.MovePotential,
    from: pointAt('D6'),
    to: pointAt('D7'),
    metadata: { kind: PieceKind.Dvonn }
}

describe('lastTurnOf', () => {
    it('lays a push and its extra move along the spots each moved, with the rows taken after', () => {
        expect(lastTurnOf([push, extra, row])).toEqual({
            playerId: 'w',
            moves: [
                { kind: 'push', path: ['E1', 'E2', 'E3', 'E4'].map(pointAt) },
                { kind: 'push', path: ['A3', 'B3'].map(pointAt) }
            ],
            taken: [
                {
                    coords: pointAt('E2'),
                    units: [{ playerId: 'w', kind: PieceKind.Basic, discIds: [1] }]
                }
            ]
        })
    })

    it('starts at the latest move, a DVONN hopping and a YINSH sliding', () => {
        expect(lastTurnOf([push, extra, row, move])).toEqual({
            playerId: 'b',
            moves: [{ kind: 'hop', from: pointAt('D6'), to: pointAt('D7') }],
            taken: []
        })
        const slide: MovePotential = { ...move, metadata: { kind: PieceKind.Yinsh } }
        expect(lastTurnOf([slide])?.moves).toEqual([
            { kind: 'slide', from: pointAt('D6'), to: pointAt('D7') }
        ])
    })
})
