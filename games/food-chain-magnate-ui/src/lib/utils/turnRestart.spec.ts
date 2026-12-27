import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/food-chain-magnate'
import { turnRestart } from './turnRestart.js'

const PLACED_WITHOUT_A_STEP = [
    ActionType.PlaceCoffeeShop,
    ActionType.PlaceOfframp,
    ActionType.PlaceFreeMailbox,
    ActionType.PlaceMapTile,
    ActionType.SkipBonus
]

function played(...types: ActionType[]): GameAction[] {
    return types.map((type, index) => ({
        id: `a${index}`,
        gameId: 'game',
        index,
        type,
        playerId: 'player',
        source: ActionSource.User
    }))
}

function restartOf(actions: GameAction[]) {
    const restart = turnRestart(
        actions,
        0,
        actions.findLast((action) => action.source === ActionSource.User)
    )
    return restart && { from: restart.target.id, undoes: restart.undoneCount }
}

describe('restarting the turn', () => {
    it.each(PLACED_WITHOUT_A_STEP)('is offered straight after %s', (type) => {
        const day = played(ActionType.Hire, ActionType.Train, type)
        expect(restartOf(day)).toEqual({ from: 'a0', undoes: 3 })
    })

    it.each(PLACED_WITHOUT_A_STEP)('reaches the start of the day past %s', (type) => {
        const day = played(ActionType.Hire, type, ActionType.Produce, ActionType.Produce)
        expect(restartOf(day)).toEqual({ from: 'a0', undoes: 4 })
    })

    it('stops at the end of the day before a coffee shop placed at clean-up', () => {
        const actions = played(
            ActionType.Hire,
            ActionType.Produce,
            ActionType.EndTurn,
            ActionType.PlaceCoffeeShop
        )
        actions[2].source = ActionSource.System
        expect(restartOf(actions)).toBeUndefined()
    })

    it('takes back a turn the game ended by itself', () => {
        const actions = played(ActionType.Hire, ActionType.Produce, ActionType.EndTurn)
        actions[2].source = ActionSource.System
        expect(restartOf(actions)).toEqual({ from: 'a0', undoes: 2 })
    })
})
