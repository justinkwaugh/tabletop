import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { RailroadId } from '../maps/types.js'
import { CardKind } from '../model/cards.js'
import { built, fixtureMap } from '../testing/state.js'
import { atFirstTurn, fixNextRoll } from '../testing/table.js'

const { CRIP } = RailroadId
const PRIMARIES = ['birch', 'cedar', 'elm', 'fir', 'gum', 'hazel']

// A Construct Track whose roll of 13 finds Elm and Fir grown, so its player picks the city.
function choosing(grown: string[] = ['elm', 'fir']) {
    const table = atFirstTurn(4, fixtureMap)
    table.edit((state) => {
        fixNextRoll(state, 13)
        state.grown.push(...grown)
    })
    const actions = table.play({ type: ActionType.PlayCard, kind: CardKind.ConstructTrack })
    return { table, actions }
}

describe('choosing the city that grows', () => {
    it('offers the card’s player every primary city on the chart that has not grown', () => {
        const { table } = choosing()
        expect(table.state.machineState).toBe(MachineState.ChoosingGrowth)
        expect(table.hydrated.growthChoices()).toEqual(['birch', 'cedar', 'gum', 'hazel'])
        expect(table.validActions(table.turnPlayerId)).toEqual([ActionType.ChooseGrowth])
    })

    it('grows the chosen city, raising the income of the railroads touching it', () => {
        const { table } = choosing()
        table.edit((state) => {
            state.track.push(...built(CRIP, 'birch-cedar'))
            state.railroad(CRIP).treasury = 10
        })
        const [choice] = table.play({ type: ActionType.ChooseGrowth, cityId: 'cedar' })
        expect(choice).toHaveProperty('metadata', {
            incomeGains: [{ railroadId: CRIP, gain: 1 }]
        })
        expect(table.state.grown).toEqual(['elm', 'fir', 'cedar'])
        expect(table.state.growth).toEqual({ dice: [1, 3], choiceOwed: false })
        expect(table.state.machineState).toBe(MachineState.ConstructingTrack)
    })

    it('then goes on with the Construct Track', () => {
        const { table } = choosing()
        const [, second] = table.state.turnManager.turnOrder
        const actions = table.play({ type: ActionType.ChooseGrowth, cityId: 'birch' })
        expect(actions.map((action) => action.type)).toEqual([
            ActionType.ChooseGrowth,
            ActionType.SkipAction
        ])
        expect(table.state.growth).toBeUndefined()
        expect(table.hydrated.turnPlayerId()).toBe(second)
    })

    it('refuses a secondary city while a primary city has not grown', () => {
        const { table } = choosing()
        expect(() => table.play({ type: ActionType.ChooseGrowth, cityId: 'dogwood' })).toThrow(
            'That city cannot grow'
        )
    })

    it('refuses a city that has grown', () => {
        const { table } = choosing()
        expect(() => table.play({ type: ActionType.ChooseGrowth, cityId: 'elm' })).toThrow(
            'That city cannot grow'
        )
    })

    it('refuses a choice by anyone but the card’s player', () => {
        const { table } = choosing()
        const other = table.state.turnManager.turnOrder[1]
        expect(table.validActions(other)).toEqual([])
        expect(() =>
            table.play({ type: ActionType.ChooseGrowth, cityId: 'birch' }, other)
        ).toThrow()
    })

    it('falls to the secondary cities once every primary has grown, and makes a single one itself', () => {
        const { actions, table } = choosing(PRIMARIES)
        const choice = actions.find((action) => action.type === ActionType.ChooseGrowth)
        expect(choice).toMatchObject({
            source: ActionSource.System,
            playerId: actions[0].playerId,
            cityId: 'dogwood'
        })
        expect(table.state.grown).toContain('dogwood')
    })
})
