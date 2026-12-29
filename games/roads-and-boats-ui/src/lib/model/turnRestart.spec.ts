import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/roads-and-boats'
import { turnRestart } from './turnRestart.js'

type Step = [type: ActionType, playerId?: string, more?: Partial<GameAction>]

const MOVEMENT: Partial<GameAction> = { simultaneousGroupId: 'turn-3' }

function history(...steps: Step[]): GameAction[] {
    return steps.map(([type, playerId, more], index) => ({
        id: `a${index}`,
        gameId: 'game',
        type,
        source: playerId === undefined ? ActionSource.System : ActionSource.User,
        index,
        ...(playerId === undefined ? {} : { playerId }),
        ...more
    }))
}

describe('restarting a turn', () => {
    it('takes back all of a phase, whatever others do meanwhile', () => {
        const actions = history(
            [ActionType.StartTurn],
            [ActionType.EndPhase, 'me', MOVEMENT],
            [ActionType.Move, 'me', MOVEMENT],
            [ActionType.Move, 'rival', MOVEMENT],
            [ActionType.MoveGoods, 'me', MOVEMENT]
        )
        expect(turnRestart(actions, 0, 'me')).toEqual({ target: actions[2], undoneCount: 2 })
    })

    it('passes over a phase that others have nothing to do in', () => {
        const skipped: Partial<GameAction> = { source: ActionSource.System }
        const actions = history(
            [ActionType.EndPhase, 'me', MOVEMENT],
            [ActionType.Move, 'me', MOVEMENT],
            [ActionType.EndPhase, 'rival', MOVEMENT],
            [ActionType.SkipPhase, 'rival', skipped],
            [ActionType.Move, 'me', MOVEMENT]
        )
        expect(turnRestart(actions, 0, 'me')).toEqual({ target: actions[1], undoneCount: 2 })
    })

    it('begins after a phase that was skipped for the player', () => {
        const skipped: Partial<GameAction> = { source: ActionSource.System }
        const actions = history(
            [ActionType.Move, 'me', MOVEMENT],
            [ActionType.SkipPhase, 'me', skipped],
            [ActionType.Build, 'me', MOVEMENT],
            [ActionType.Build, 'me', MOVEMENT]
        )
        expect(turnRestart(actions, 0, 'me')?.target).toBe(actions[2])
    })

    it('begins where the game itself did something', () => {
        const actions = history(
            [ActionType.Move, 'me', MOVEMENT],
            [ActionType.StartTurn],
            [ActionType.Produce, 'me', MOVEMENT],
            [ActionType.Produce, 'me', MOVEMENT]
        )
        expect(turnRestart(actions, 0, 'me')?.target).toBe(actions[2])
    })

    it('counts nothing for where a plan begins and ends', () => {
        const actions = history(
            [ActionType.StartTurn],
            [ActionType.Move, 'me', MOVEMENT],
            [ActionType.PlanAhead, 'me'],
            [ActionType.Move, 'me', MOVEMENT],
            [ActionType.EndPlan, 'me']
        )
        expect(turnRestart(actions, 0, 'me')).toEqual({ target: actions[1], undoneCount: 2 })
    })

    it('is not offered for a single Action, which Undo takes back', () => {
        const actions = history([ActionType.StartTurn], [ActionType.Move, 'me', MOVEMENT])
        expect(turnRestart(actions, 0, 'me')).toBeUndefined()
    })

    it('is not offered when the first Action is out of reach', () => {
        const actions = history(
            [ActionType.StartTurn],
            [ActionType.Move, 'me', MOVEMENT],
            [ActionType.Move, 'me', MOVEMENT]
        )
        expect(turnRestart(actions, 1, 'me')?.undoneCount).toBe(2)
        expect(turnRestart(actions, 2, 'me')).toBeUndefined()
    })
})
