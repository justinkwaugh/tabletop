import { describe, expect, it } from 'vitest'
import { ActionSource, Color, type GameAction } from '@tabletop/common'
import { ActionType, type ChooseColor, type MoveStack, type PlacePiece } from '@tabletop/dvonn'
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
    coords: { q: 0, r: 0 }
}

const move: MoveStack = {
    ...base('b', 'b'),
    type: ActionType.MoveStack,
    from: { q: 0, r: 0 },
    to: { q: 2, r: 0 },
    metadata: {
        moved: [],
        landedOn: [],
        removed: [{ coords: { q: 4, r: -1 }, stack: [] }]
    }
}

describe('lastTurnOf', () => {
    it('marks the space a piece was placed on', () => {
        expect(lastTurnOf([place])).toEqual({ path: [{ q: 0, r: 0 }], taken: [] })
    })

    it('runs a move from the space it left to the one it landed on, with the stacks it cut off', () => {
        expect(lastTurnOf([place, move])).toEqual({
            path: [
                { q: 0, r: 0 },
                { q: 2, r: 0 }
            ],
            taken: [{ q: 4, r: -1 }]
        })
    })

    it('looks past a choice of colour', () => {
        const choose: ChooseColor = {
            ...base('c', 'w'),
            type: ActionType.ChooseColor,
            color: Color.White
        }
        const actions: GameAction[] = [move, choose]
        expect(lastTurnOf(actions)?.path).toEqual([move.from, move.to])
    })
})
