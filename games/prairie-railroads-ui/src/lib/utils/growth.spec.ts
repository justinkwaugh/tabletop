import { afterEach, describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import {
    ActionType,
    CARD_TOTALS,
    CardKind,
    MachineState,
    isChooseGrowth,
    isRollGrowth
} from '@tabletop/prairie-railroads'
import {
    cardChoiceTable,
    disposeSessions,
    growthChoiceTable,
    hydrated,
    openSessionOn,
    tableWhere
} from '$lib/testing/sessionHarness.js'
import { counters, growthChoiceButtons, growthResult } from './growth.js'

afterEach(() => disposeSessions())

// Random games reach growth positions slowly.
const SLOW = { timeout: 60_000 }

describe('the growth result', () => {
    it('reads the dice and the grown city from the roll, with each railroad’s gain', SLOW, () => {
        const table = tableWhere(
            (state) =>
                state.machineState === MachineState.ConstructingTrack &&
                state.growth !== undefined &&
                !state.growth.choiceOwed
        )
        const roll = table.actions.findLast((action) => isRollGrowth(action))
        assertExists(roll?.metadata, 'The card rolled for growth')
        const result = growthResult(hydrated(table), table.actions)
        expect(result?.dice).toEqual(roll.metadata.dice)
        expect(roll.metadata.cityId).toBeDefined()
        expect(result?.grown).toEqual({
            cityId: roll.metadata.cityId,
            gains: roll.metadata.incomeGains
        })
        expect(result?.bothGrown).toBeUndefined()
    })

    it(
        'names the row’s two cities when both had grown, and the choice once made',
        SLOW,
        async () => {
            const table = growthChoiceTable()
            const state = hydrated(table)
            const roll = table.actions.findLast((action) => isRollGrowth(action))
            assertExists(roll?.metadata, 'The card rolled for growth')
            const row = state.map.growthRow(roll.metadata.dice[0] * 10 + roll.metadata.dice[1])
            const result = growthResult(state, table.actions)
            expect(result).toEqual({
                dice: roll.metadata.dice,
                bothGrown: [row.primaryId, row.secondaryId],
                grown: undefined
            })

            const session = await openSessionOn(table)
            const chosen = session.growthTargets[0]
            const choice = {
                ...table.actions[0],
                id: 'chosen',
                type: ActionType.ChooseGrowth,
                playerId: state.turnPlayerId(),
                cityId: chosen,
                metadata: { incomeGains: state.growthIncomeGains(chosen) }
            }
            expect(isChooseGrowth(choice)).toBe(true)
            expect(growthResult(state, [...table.actions, choice])?.grown).toEqual({
                cityId: chosen,
                gains: state.growthIncomeGains(chosen)
            })
        }
    )

    it('shows nothing while no Construct Track is in play', () => {
        const table = cardChoiceTable()
        expect(growthResult(hydrated(table), table.actions)).toBeUndefined()
    })
})

describe('the growth choice', () => {
    it(
        'offers a button per city the chart allows, with what each railroad gains',
        SLOW,
        async () => {
            const session = await openSessionOn(growthChoiceTable())
            const buttons = growthChoiceButtons(session.gameState, session.growthTargets)
            expect(buttons.map((button) => button.cityId)).toEqual(session.growthTargets)
            for (const button of buttons) {
                expect(button.name).toBe(session.gameState.map.city(button.cityId).name)
                expect(button.gains).toEqual(session.gameState.growthIncomeGains(button.cityId))
            }
        }
    )

    it('offers none to a player who may not choose', async () => {
        const session = await openSessionOn(cardChoiceTable())
        expect(growthChoiceButtons(session.gameState, session.growthTargets)).toEqual([])
    })
})

describe('the counters', () => {
    it('count the Pay Dividends played of eight and the cards left in the deck', () => {
        const state = hydrated(cardChoiceTable())
        expect(counters(state)).toEqual({
            dividendsPlayed: state.dividendsPlayed(),
            dividendsTotal: CARD_TOTALS[CardKind.PayDividends],
            deck: state.drawDeck.count()
        })
        expect(counters(state).dividendsTotal).toBe(8)
    })
})
