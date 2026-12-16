import { describe, expect, it } from 'vitest'
import * as Type from 'typebox'
import { ActionSource, type GameAction } from './gameAction.js'
import {
    findStandingAction,
    movesPlay,
    standingActionAtTail,
    unnamedDuplicateReason
} from './actionHistory.js'

function action(overrides: Partial<GameAction> & { id: string }): GameAction {
    return { gameId: 'g', type: 'note', source: ActionSource.User, playerId: 'p1', ...overrides }
}

const apiActions = {
    note: Type.Object({ type: Type.Literal('note'), supersedable: Type.Literal(true) }),
    turn: Type.Object({ type: Type.Literal('turn') }),
    pick: Type.Object({
        type: Type.Literal('pick'),
        supersedable: Type.Literal(true),
        supersessionScope: Type.Literal('companyId'),
        companyId: Type.String()
    })
}
const standing = action({ id: 'standing' })
const turn = action({ id: 'turn', type: 'turn' })
const cascade = action({ id: 'auto', source: ActionSource.System, type: 'auto' })

describe('standing actions', () => {
    it('finds the player’s latest Action of a type anywhere, and at the tail only when last', () => {
        expect(findStandingAction(apiActions, [standing, turn, cascade], standing)).toBe(standing)
        expect(
            standingActionAtTail(apiActions, [standing, turn, cascade], standing)
        ).toBeUndefined()
        expect(standingActionAtTail(apiActions, [turn, standing], standing)).toBe(standing)
        expect(
            findStandingAction(apiActions, [action({ id: 'other', playerId: 'p2' })], standing)
        ).toBeUndefined()
    })
})

describe('scoped declarations', () => {
    const pick = (id: string, companyId: string) => {
        const scoped: GameAction & { companyId: string } = {
            ...action({ id, type: 'pick' }),
            companyId
        }
        return scoped
    }
    it('stand one per scope value, so another company’s declaration is not a duplicate', () => {
        const first = pick('first', 'A')
        expect(unnamedDuplicateReason(apiActions, [first], pick('other', 'B'))).toBeUndefined()
        expect(unnamedDuplicateReason(apiActions, [first], pick('again', 'A'))).toBeDefined()
        expect(findStandingAction(apiActions, [first, pick('b', 'B')], pick('next', 'A'))).toBe(
            first
        )
        expect(findStandingAction(apiActions, [first], pick('next', 'B'))).toBeUndefined()
    })
})

describe('unnamedDuplicateReason', () => {
    it('rejects an unnamed supersedable Action while one stands at the tail', () => {
        expect(
            unnamedDuplicateReason(apiActions, [standing], action({ id: 'again' }))
        ).toBeDefined()
        expect(unnamedDuplicateReason(apiActions, [turn], action({ id: 'again' }))).toBeUndefined()
        expect(
            unnamedDuplicateReason(
                apiActions,
                [standing],
                action({ id: 'again', supersedesActionId: 'standing' })
            )
        ).toBeUndefined()
        expect(
            unnamedDuplicateReason(apiActions, [turn], action({ id: 'next', type: 'turn' }))
        ).toBeUndefined()
    })
})

describe('movesPlay', () => {
    const declaration = action({ id: 'declared', outOfTurn: true })
    const sequenced = action({ id: 'sequenced', outOfTurn: true, sequenced: true })

    it('is false for declarations that only stand and true once anything else is stored', () => {
        expect(movesPlay([declaration])).toBe(false)
        expect(movesPlay([declaration, cascade])).toBe(true)
        expect(movesPlay([turn])).toBe(true)
        expect(movesPlay([sequenced])).toBe(true)
        expect(movesPlay([])).toBe(false)
    })
})
