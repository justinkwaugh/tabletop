import { describe, expect, it } from 'vitest'
import { ActionSource, assertExists } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { PrairieRuntime } from '../definition/runtime.js'
import { MachineState } from '../definition/states.js'
import { RailroadId } from '../maps/types.js'
import { CardKind } from '../model/cards.js'
import { built, fixtureMap } from '../testing/state.js'
import { Table, atFirstTurn, fixNextRoll, nextRoll, putOnTop } from '../testing/table.js'
import { isRollGrowth } from './rollGrowth.js'

const { CRIP, ATSF } = RailroadId
const { ConstructTrack } = CardKind
const CHART_CITIES = [
    ...new Set(fixtureMap.growthChart.flatMap((row) => [row.primaryId, row.secondaryId]))
]

// A first turn whose next growth roll is fixed, with the given cities already grown.
function turnRolling(roll: number, grown: string[] = []) {
    const table = atFirstTurn(4, fixtureMap)
    table.edit((state) => {
        fixNextRoll(state, roll)
        state.grown.push(...grown)
    })
    return table
}

function rollOf(table: Table) {
    const actions = table.play({ type: ActionType.PlayCard, kind: ConstructTrack })
    const roll = actions.find(isRollGrowth)
    assertExists(roll, 'A Construct Track rolls for growth')
    return { actions, roll }
}

describe('discovering growth', () => {
    it('rolls two dice from the protected stream at the start of every Construct Track', () => {
        const table = atFirstTurn(4, fixtureMap)
        const player = table.turnPlayerId
        const dice = nextRoll(table.hydrated)
        const invocations = table.state.protectedPrng?.invocations ?? 0
        const { actions, roll } = rollOf(table)
        expect(actions[1]).toBe(roll)
        expect(roll).toMatchObject({
            source: ActionSource.System,
            playerId: player,
            revealsInfo: true,
            metadata: { dice }
        })
        expect(table.state.protectedPrng?.invocations).toBe(invocations + 2)
    })

    it('rolls for a drawn Construct Track too', () => {
        const table = atFirstTurn(4, fixtureMap)
        table.edit((state) => putOnTop(state, ConstructTrack))
        const actions = table.play({ type: ActionType.DrawCard })
        expect(actions.map((action) => action.type)).toEqual([
            ActionType.DrawCard,
            ActionType.RollGrowth,
            ActionType.SkipAction
        ])
    })

    it('grows the primary city when it has not grown', () => {
        const table = turnRolling(13)
        const { roll } = rollOf(table)
        expect(roll).toHaveProperty('metadata', {
            dice: [1, 3],
            cityId: 'elm',
            choiceOwed: false,
            incomeGains: []
        })
        expect(table.state.grown).toEqual(['elm'])
    })

    it('grows the secondary city when the primary has grown', () => {
        const table = turnRolling(13, ['elm'])
        const { roll } = rollOf(table)
        expect(roll).toMatchObject({ metadata: { cityId: 'fir', choiceOwed: false } })
        expect(table.state.grown).toEqual(['elm', 'fir'])
    })

    it('leaves the city to the card’s player when both have grown', () => {
        const table = turnRolling(13, ['elm', 'fir'])
        const player = table.turnPlayerId
        const { roll } = rollOf(table)
        expect(roll).toHaveProperty('metadata', {
            dice: [1, 3],
            choiceOwed: true,
            incomeGains: []
        })
        expect(table.state.machineState).toBe(MachineState.ChoosingGrowth)
        expect(table.state.activePlayerIds).toEqual([player])
        expect(table.state.growth).toEqual({ dice: [1, 3], choiceOwed: true })
    })

    it('grows nothing when every city on the chart has grown', () => {
        const table = turnRolling(13, CHART_CITIES)
        const { actions, roll } = rollOf(table)
        expect(roll).toHaveProperty('metadata', {
            dice: [1, 3],
            choiceOwed: false,
            incomeGains: []
        })
        expect(actions.at(-1)?.type).toBe(ActionType.SkipAction)
    })

    it('raises the income of every railroad touching the grown city', () => {
        const table = turnRolling(13)
        table.edit((state) => {
            state.track.push(
                ...built(CRIP, 'birch-cedar', 'cedar-elm'),
                ...built(ATSF, 'dogwood-elm')
            )
        })
        const before = table.hydrated
        const { roll } = rollOf(table)
        expect(roll).toMatchObject({
            metadata: {
                cityId: 'elm',
                incomeGains: [
                    { railroadId: CRIP, gain: 1 },
                    { railroadId: ATSF, gain: 1 }
                ]
            }
        })
        expect(table.hydrated.income(CRIP)).toBe(before.income(CRIP) + 1)
        expect(table.hydrated.income(ATSF)).toBe(before.income(ATSF) + 1)
    })

    it('shows the dice to every player', () => {
        const table = atFirstTurn(4, fixtureMap)
        const { roll } = rollOf(table)
        for (const player of table.state.players) {
            const shown = PrairieRuntime.visibility.actions.project(
                roll,
                { kind: 'player', playerId: player.playerId },
                { config: {} }
            )
            expect(shown).toHaveProperty('metadata', roll.metadata)
        }
    })
})
