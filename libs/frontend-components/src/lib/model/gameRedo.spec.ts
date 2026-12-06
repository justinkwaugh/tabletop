import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import {
    redoableActions,
    undoneActionsAfterRedo,
    undoneActionsAt,
    undoneActionsStanding
} from './gameRedo.js'

const gameId = 'game'

function userAction(id: string, playerId: string, fields: Partial<GameAction> = {}): GameAction {
    return { id, gameId, type: 'move', source: ActionSource.User, playerId, ...fields }
}

function systemAction(id: string, fields: Partial<GameAction> = {}): GameAction {
    return { id, gameId, type: 'resolve', source: ActionSource.System, ...fields }
}

const ids = (actions: readonly GameAction[]) => actions.map((action) => action.id)

describe('the Actions an Undo leaves to redo', () => {
    it('are the Player’s own User Actions, as they would be submitted', () => {
        const processed = {
            ...userAction('a1', 'p1', { index: 4, supersedesActionId: 'a0' }),
            undoPatch: [],
            forwardPatch: [],
            updatedAt: new Date(),
            metadata: { cost: 3 }
        }
        const undone = [processed, systemAction('s1'), userAction('a2', 'p1')]

        const redoable = redoableActions(undone, [])

        expect(ids(redoable)).toEqual(['a1', 'a2'])
        expect(redoable[0]).toStrictEqual(userAction('a1', 'p1'))
    })

    it('leave out what the Undo reapplied', () => {
        const undone = [
            userAction('a1', 'p1', { simultaneousGroupId: 'round' }),
            userAction('b1', 'p2', { simultaneousGroupId: 'round' }),
            userAction('n1', 'p1', { outOfTurn: true })
        ]

        expect(ids(redoableActions(undone, [undone[1], undone[2]]))).toEqual(['a1'])
    })

    it('are none when the Undo took back an instructed turn', () => {
        const undone = [
            userAction('a1', 'p1'),
            systemAction('i1', { playerId: 'p1', instructedBy: 'autopass' })
        ]

        expect(redoableActions(undone, [])).toEqual([])
    })
})

describe('Redo after an Undo', () => {
    const before = [userAction('b0', 'p2'), systemAction('s0')]
    const mine = userAction('a1', 'p1', { simultaneousGroupId: 'round' })
    const undone = undoneActionsAt([mine], before)

    function nextAfter(later: GameAction[]) {
        return undoneActionsStanding(undone, [...before, ...later])?.nextFirst.at(0)
    }

    it('stands while nothing has been recorded since', () => {
        expect(nextAfter([])).toBe(mine)
    })

    it('stands when another Player acts in the same simultaneous group', () => {
        expect(nextAfter([userAction('b1', 'p2', { simultaneousGroupId: 'round' })])).toBe(mine)
    })

    it('stands when another Player makes a standing declaration', () => {
        expect(nextAfter([userAction('n1', 'p2', { outOfTurn: true })])).toBe(mine)
    })

    it('ends when another Player acts outside the group', () => {
        expect(nextAfter([userAction('b1', 'p2')])).toBeUndefined()
        expect(nextAfter([userAction('b1', 'p2', { simultaneousGroupId: 'next' })])).toBeUndefined()
    })

    it('ends when another Player’s sequenced Out-of-Turn Action arrives', () => {
        expect(
            nextAfter([userAction('t1', 'p2', { outOfTurn: true, sequenced: true })])
        ).toBeUndefined()
    })

    it('ends when another Player’s declaration has acted', () => {
        expect(
            nextAfter([
                userAction('n1', 'p2', { outOfTurn: true }),
                systemAction('i1', { playerId: 'p2', instructedBy: 'autopass' })
            ])
        ).toBeUndefined()
    })

    it('ends when the Player acts again, even with a declaration', () => {
        expect(nextAfter([userAction('n1', 'p1', { outOfTurn: true })])).toBeUndefined()
    })

    it('ends when a later Action’s cascade reveals information', () => {
        expect(
            nextAfter([
                userAction('b1', 'p2', { simultaneousGroupId: 'round' }),
                systemAction('s1', { revealsInfo: true })
            ])
        ).toBeUndefined()
    })

    it('ends when the history it was undone to is undone', () => {
        expect(undoneActionsStanding(undone, [])).toBeUndefined()
        expect(undoneActionsStanding(undone, [userAction('c0', 'p3')])).toBeUndefined()
    })
})

describe('Redo while another Player replaces a standing declaration', () => {
    const declaration = userAction('n0', 'p2', { outOfTurn: true })
    const mine = userAction('a1', 'p1')

    it('stands when the replaced declaration was recorded before the Undo', () => {
        const before = [declaration, userAction('b0', 'p3'), systemAction('s0')]
        const undone = undoneActionsAt([mine], before)
        const replaced = [
            userAction('b0', 'p3'),
            systemAction('s0-regenerated'),
            userAction('n1', 'p2', { outOfTurn: true, supersedesActionId: 'n0' })
        ]

        expect(undoneActionsStanding(undone, replaced)?.nextFirst).toEqual([mine])
    })

    it('stands through a second replacement once the first has been settled', () => {
        const undone = undoneActionsAt([mine], [declaration])
        const first = [userAction('n1', 'p2', { outOfTurn: true, supersedesActionId: 'n0' })]
        const second = [userAction('n2', 'p2', { outOfTurn: true, supersedesActionId: 'n1' })]

        const settled = undoneActionsStanding(undone, first)

        expect(settled && undoneActionsStanding(settled, second)?.nextFirst).toEqual([mine])
    })
})

describe('Redo of a turn of several Actions', () => {
    const first = userAction('a1', 'p1')
    const second = userAction('a2', 'p1')
    const undone = undoneActionsAt([first, second], [])

    it('counts what follows the redone Action as recorded since', () => {
        const redone = [userAction('r1', 'p1'), systemAction('s1')]

        const remaining = undoneActionsAfterRedo(undone, 'r1', redone)

        expect(remaining && undoneActionsStanding(remaining, redone)?.nextFirst).toEqual([second])
    })

    it('ends when another Player acts after the redone Action', () => {
        const redone = [userAction('r1', 'p1'), systemAction('s1'), userAction('b1', 'p2')]

        const remaining = undoneActionsAfterRedo(undone, 'r1', redone)

        expect(remaining && undoneActionsStanding(remaining, redone)).toBeUndefined()
    })

    it('leaves nothing when the redone Action was not recorded', () => {
        expect(undoneActionsAfterRedo(undone, 'r1', [])).toBeUndefined()
    })
})
