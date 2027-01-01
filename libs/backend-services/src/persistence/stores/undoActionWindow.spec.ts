import { ActionSource, createAction, GameAction } from '@tabletop/common'
import { describe, expect, test } from 'vitest'
import { assertUndoActionStorageSupported, scanUndoActionPrefix } from './undoActionWindow.js'

function action({
    id,
    index,
    source = ActionSource.User,
    simultaneousGroupId,
    instructedBy,
    playerId = 'a',
    outOfTurn
}: {
    id: string
    index: number
    source?: ActionSource
    simultaneousGroupId?: string
    instructedBy?: string
    playerId?: string
    outOfTurn?: true
}): GameAction {
    return createAction(GameAction, {
        id,
        gameId: 'game',
        type: 'test',
        source,
        index,
        simultaneousGroupId,
        instructedBy,
        playerId,
        outOfTurn
    })
}

describe('scanUndoActionPrefix', () => {
    test('extends across same-group user actions while skipping system actions', () => {
        const targetAction = action({ id: 'target', index: 203, simultaneousGroupId: 'auction' })

        expect(
            scanUndoActionPrefix({
                targetAction,
                followingAction: targetAction,
                startIndex: 203,
                precedingActions: [
                    action({ id: 'system-202', index: 202, source: ActionSource.System }),
                    action({ id: 'bid-201', index: 201, simultaneousGroupId: 'auction' }),
                    action({ id: 'system-200', index: 200, source: ActionSource.System }),
                    action({ id: 'bid-199', index: 199, simultaneousGroupId: 'auction' })
                ]
            })
        ).toEqual({ startIndex: 199, boundaryFound: false })
    })

    test('stops at the first unrelated user action', () => {
        const targetAction = action({ id: 'target', index: 203, simultaneousGroupId: 'auction' })

        expect(
            scanUndoActionPrefix({
                targetAction,
                followingAction: targetAction,
                startIndex: 203,
                precedingActions: [
                    action({ id: 'bid-202', index: 202, simultaneousGroupId: 'auction' }),
                    action({ id: 'other-201', index: 201, simultaneousGroupId: 'other' }),
                    action({ id: 'bid-200', index: 200, simultaneousGroupId: 'auction' })
                ]
            })
        ).toEqual({ startIndex: 202, boundaryFound: true })
    })
})

describe('assertUndoActionStorageSupported', () => {
    test('allows chunked action storage', () => {
        expect(() => assertUndoActionStorageSupported(200)).not.toThrow()
    })

    test.each([0, undefined])('rejects legacy action storage size %s', (actionChunkSize) => {
        expect(() => assertUndoActionStorageSupported(actionChunkSize)).toThrow(
            'Undo is not supported for games using legacy action storage'
        )
    })

    test('reaches an instructed target back past its player’s own moves', () => {
        const system = ActionSource.System
        const turn = { source: system, instructedBy: 'x', playerId: 'b' }
        const targetAction = action({ id: 'target', index: 52, ...turn })

        expect(
            scanUndoActionPrefix({
                targetAction,
                followingAction: targetAction,
                startIndex: 52,
                precedingActions: [
                    action({ id: 'own-51', index: 51, playerId: 'b' }),
                    action({ id: 'turn-50', index: 50, ...turn }),
                    action({ id: 'move-49', index: 49, playerId: 'a' }),
                    action({ id: 'move-48', index: 48 })
                ]
            })
        ).toEqual({ startIndex: 49, boundaryFound: true })
    })

    test.each([
        ['an instructed turn', { source: ActionSource.System, instructedBy: 'x', playerId: 'b' }],
        ['a group', { simultaneousGroupId: 'auction', playerId: 'b' }]
    ])('reaches %s back past a declaration that only stands', (_, turn) => {
        const targetAction = action({ id: 'target', index: 52, ...turn })
        const scan = (followingAction: GameAction) =>
            scanUndoActionPrefix({
                targetAction,
                followingAction,
                startIndex: 52,
                precedingActions: [
                    action({ id: 'declared-51', index: 51, playerId: 'c', outOfTurn: true }),
                    action({ id: 'turn-50', index: 50, ...turn }),
                    action({ id: 'move-49', index: 49, playerId: 'a' })
                ]
            })

        const group = targetAction.simultaneousGroupId !== undefined
        const own = action({ id: 'own-52', index: 52, playerId: 'b' })
        expect(scan(own)).toEqual({ startIndex: group ? 50 : 49, boundaryFound: true })
        const cascaded = action({ id: 'acted-52', index: 52, source: ActionSource.System })
        expect(scan(cascaded)).toEqual({ startIndex: group ? 52 : 51, boundaryFound: true })
    })
})
