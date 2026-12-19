import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import {
    ActionType,
    Direction,
    PlacedAs,
    spaceFromName,
    type MoveStack,
    type PlacePiece
} from '@tabletop/tak'
import { isTakMove, landedShades, moveSpacesOf } from './moveSpaces.js'

const s = spaceFromName
const base = { id: 'a1', gameId: 'g', source: ActionSource.User, playerId: 'p1' }

describe('the spaces a move marks', () => {
    it('are the space a placement went on', () => {
        const action: PlacePiece = {
            ...base,
            type: ActionType.PlacePiece,
            coords: s('C3'),
            as: PlacedAs.Wall
        }
        expect(moveSpacesOf(action)).toEqual({ landed: [s('C3')], dropped: [1] })
    })

    it('are the stack moved from and each space dropped on', () => {
        const action: MoveStack = {
            ...base,
            type: ActionType.MoveStack,
            from: s('B2'),
            direction: Direction.Right,
            drops: [2, 1, 1]
        }
        expect(moveSpacesOf(action)).toEqual({
            from: s('B2'),
            landed: [s('C2'), s('D2'), s('E2')],
            dropped: [0.5, 0.75, 1]
        })
    })

    it('shade from half on the space left to full where the last stone was dropped', () => {
        const spaces = {
            from: s('B2'),
            landed: [s('C2'), s('D2'), s('E2')],
            dropped: [0.5, 0.75, 1]
        }
        expect(landedShades(spaces).map((shade) => +shade.toFixed(6))).toEqual([0.6, 0.7, 0.8])
        expect(landedShades({ landed: [s('C3')], dropped: [1] })).toEqual([0.8])
    })

    it('come only from a placement or a move', () => {
        expect(isTakMove(undefined)).toBe(false)
    })
})
