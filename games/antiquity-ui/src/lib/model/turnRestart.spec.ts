import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/antiquity'
import { turnRestart } from './turnRestart.js'

type Step = [type: ActionType, playerId?: string, more?: Partial<GameAction>]

const HARVEST: Partial<GameAction> = { outOfTurn: true }
const CITIES: Partial<GameAction> = { simultaneousGroupId: 'cities-1' }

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
    it('takes back everything built in the cities this round, whatever rivals do meanwhile', () => {
        const actions = history(
            [ActionType.StartRound],
            [ActionType.Build, 'me', CITIES],
            [ActionType.Build, 'rival', CITIES],
            [ActionType.OfferTrade, 'me', CITIES],
            [ActionType.ManBuilding, 'me', CITIES]
        )
        expect(turnRestart(actions, 0, 'me')).toEqual({ target: actions[1], undoneCount: 3 })
    })

    it('goes on past a finish that was called back', () => {
        const actions = history(
            [ActionType.StartRound],
            [ActionType.Build, 'me', CITIES],
            [ActionType.FinishCities, 'me', CITIES],
            [ActionType.Build, 'me', CITIES]
        )
        expect(turnRestart(actions, 0, 'me')).toEqual({ target: actions[1], undoneCount: 3 })
    })

    it('is not offered in part, with a step in it that cannot be taken back', () => {
        const actions = history(
            [ActionType.StartRound],
            [ActionType.Build, 'me', CITIES],
            [ActionType.AcceptOffer, 'rival', { revealsInfo: true }],
            [ActionType.Build, 'me', CITIES],
            [ActionType.Build, 'me', CITIES]
        )
        expect(turnRestart(actions, 0, 'me')).toBeUndefined()
        const own = actions.with(2, { ...actions[1], id: 'b', revealsInfo: false })
        expect(turnRestart(own, 0, 'me')?.undoneCount).toBe(4)
        expect(turnRestart(own, 2, 'me')).toBeUndefined()
    })

    it('begins a turn in the countryside where the last player ended theirs', () => {
        const actions = history(
            [ActionType.SetOrderOfPlay],
            [ActionType.BuildProducer, 'rival'],
            [ActionType.EndFieldTurn, 'rival'],
            [ActionType.BuildProducer, 'me'],
            [ActionType.OrderHarvest, 'me', HARVEST],
            [ActionType.OrderHarvest, 'rival', HARVEST],
            [ActionType.BuildInn, 'me']
        )
        expect(turnRestart(actions, 0, 'me')).toEqual({ target: actions[3], undoneCount: 2 })
    })

    it('is not offered for a single step, nor for a turn that is over', () => {
        const one = history([ActionType.StartRound], [ActionType.Build, 'me'])
        expect(turnRestart(one, 0, 'me')).toBeUndefined()
        const over = history(
            [ActionType.BuildInn, 'me'],
            [ActionType.EndFieldTurn, 'me'],
            [ActionType.SpoilGoods]
        )
        expect(turnRestart(over, 0, 'me')).toBeUndefined()
    })
})
