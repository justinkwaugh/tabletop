import { describe, expect, it } from 'vitest'
import { ActionSource, GameResult, validateGameResult } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { PrairieRuntime } from '../definition/runtime.js'
import { MachineState } from '../definition/states.js'
import { RailroadId } from '../maps/types.js'
import { CardKind, noCards } from '../model/cards.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { built, fixtureMap } from '../testing/state.js'
import { type Table, atFirstTurn, emptyDrawDeck, putOnTop } from '../testing/table.js'
import { GameEnd } from './finalPayoff.js'

const { CRIP, ATSF, KP, MKT, SLSF, MP } = RailroadId

// A first turn where the CRIP (Ash–Birch, Birch–Cedar, Cedar–Elm: income $9, value $15,
// treasury $10) is held two shares by the first seat and one by the second, the KP (Gum–
// Juniper: $1, $5) by the third, and the ATSF (Ash–Hazel: $2, $5), SLSF (Gum–Hazel: $3, $5),
// MKT and MP (no track) by the fourth. The change runs last.
function shareholders(change = (_state: HydratedPrairieGameState) => {}): Table {
    const table = atFirstTurn(4, fixtureMap)
    table.edit((state) => {
        const [first, second, third, fourth] = state.turnManager.turnOrder
        state.railroad(CRIP).owners = [first, first, second]
        state.railroad(CRIP).treasury = 10
        state.track.push(...built(CRIP, 'birch-cedar', 'cedar-elm'))
        state.railroad(KP).owners = [third]
        for (const railroadId of [ATSF, SLSF, MKT, MP]) {
            state.railroad(railroadId).owners = [fourth]
        }
        change(state)
    })
    return table
}

function cashGained(table: Table, before: HydratedPrairieGameState): number[] {
    const after = table.hydrated
    return before.turnManager.turnOrder.map(
        (playerId) => after.getPlayerState(playerId).cash - before.getPlayerState(playerId).cash
    )
}

const payDividends = { type: ActionType.PlayCard, kind: CardKind.PayDividends }

describe('paying dividends', () => {
    it('pays every held share its railroad’s income divided by five, rounded up, from the bank', () => {
        const table = shareholders()
        const before = table.hydrated
        const actions = table.play(payDividends)
        expect(actions.map((action) => action.type)).toEqual([
            ActionType.PlayCard,
            ActionType.PayDividends
        ])
        const seats = before.turnManager.turnOrder
        expect(actions[1]).toMatchObject({
            source: ActionSource.System,
            metadata: {
                dividendNumber: 1,
                rates: [
                    { railroadId: CRIP, perShare: 2 },
                    { railroadId: ATSF, perShare: 1 },
                    { railroadId: KP, perShare: 1 },
                    { railroadId: MKT, perShare: 0 },
                    { railroadId: SLSF, perShare: 1 },
                    { railroadId: MP, perShare: 0 }
                ],
                payouts: seats.map((playerId, seat) => ({ playerId, amount: [4, 2, 1, 2][seat] }))
            }
        })
        expect(cashGained(table, before)).toEqual([4, 2, 1, 2])
        expect(table.hydrated.railroad(CRIP).treasury).toBe(10)
        expect(table.hydrated.dividendsPlayed()).toBe(1)
    })

    it('ends the turn', () => {
        const table = shareholders()
        const [, second] = table.state.turnManager.turnOrder
        table.play(payDividends)
        const state = table.hydrated
        expect(state.machineState).toBe(MachineState.ChoosingCard)
        expect(state.cardInPlay).toBeUndefined()
        expect(state.turnPlayerId()).toBe(second)
    })

    it('pays the same for a drawn card', () => {
        const table = shareholders((state) => putOnTop(state, CardKind.PayDividends))
        const before = table.hydrated
        const actions = table.play({ type: ActionType.DrawCard })
        expect(actions.map((action) => action.type)).toEqual([
            ActionType.DrawCard,
            ActionType.PayDividends
        ])
        expect(cashGained(table, before)).toEqual([4, 2, 1, 2])
    })

    it('counts the seventh card as an ordinary dividend', () => {
        const table = shareholders((state) => {
            state.used[CardKind.PayDividends] = 6
        })
        const actions = table.play(payDividends)
        expect(actions[1]).toMatchObject({
            type: ActionType.PayDividends,
            metadata: { dividendNumber: 7 }
        })
        expect(table.state.machineState).toBe(MachineState.ChoosingCard)
    })
})

describe('the final payoff', () => {
    it('is paid by the eighth Pay Dividends card instead of a dividend', () => {
        const table = shareholders((state) => {
            state.used[CardKind.PayDividends] = 7
        })
        const before = table.hydrated
        const actions = table.play(payDividends)
        expect(actions.map((action) => action.type)).toEqual([
            ActionType.PlayCard,
            ActionType.FinalPayoff
        ])
        // Per held share: (value + income) ÷ shares held by players, rounded up.
        expect(actions[1]).toMatchObject({
            source: ActionSource.System,
            metadata: {
                end: GameEnd.EighthPayDividends,
                rates: [
                    { railroadId: CRIP, perShare: 8 },
                    { railroadId: ATSF, perShare: 7 },
                    { railroadId: KP, perShare: 6 },
                    { railroadId: MKT, perShare: 0 },
                    { railroadId: SLSF, perShare: 8 },
                    { railroadId: MP, perShare: 0 }
                ]
            }
        })
        expect(cashGained(table, before)).toEqual([16, 8, 6, 15])
        expect(table.hydrated.dividendsPlayed()).toBe(8)
    })

    it('is paid by a drawn eighth card too', () => {
        const table = shareholders((state) => {
            state.used[CardKind.PayDividends] = 7
            putOnTop(state, CardKind.PayDividends)
        })
        const actions = table.play({ type: ActionType.DrawCard })
        expect(actions.at(-1)).toMatchObject({
            type: ActionType.FinalPayoff,
            metadata: { end: GameEnd.EighthPayDividends }
        })
        expect(table.state.machineState).toBe(MachineState.EndOfGame)
    })

    it('ends the game at once, with no turn left to finish', () => {
        const table = shareholders((state) => {
            state.used[CardKind.PayDividends] = 7
        })
        const seats = table.state.turnManager.turnOrder
        table.play(payDividends)
        const state = table.hydrated
        expect(state.machineState).toBe(MachineState.EndOfGame)
        expect(state.cardInPlay).toBeUndefined()
        expect(state.activePlayerIds).toEqual([])
        expect(state.turnManager.currentTurn()).toBeUndefined()
        for (const playerId of seats) {
            expect(table.validActions(playerId)).toEqual([])
        }
    })

    it('discards every treasury', () => {
        const table = shareholders((state) => {
            state.used[CardKind.PayDividends] = 7
            state.railroad(KP).treasury = 25
        })
        table.play(payDividends)
        expect(table.state.railroads.map((railroad) => railroad.treasury)).toEqual([
            0, 0, 0, 0, 0, 0
        ])
    })

    it('is paid at the start of a turn whose player holds no cards when the Draw deck is empty', () => {
        const table = shareholders((state) => {
            emptyDrawDeck(state)
            state.getPlayerState(state.turnManager.turnOrder[1]).hand = noCards()
        })
        const [, second] = table.state.turnManager.turnOrder
        const before = table.hydrated
        const actions = table.play(payDividends)
        expect(actions.map((action) => action.type)).toEqual([
            ActionType.PlayCard,
            ActionType.PayDividends,
            ActionType.FinalPayoff
        ])
        expect(actions[2]).toMatchObject({
            source: ActionSource.System,
            metadata: { end: GameEnd.OutOfCards }
        })
        expect(table.hydrated.dividendsPlayed()).toBe(1)
        expect(cashGained(table, before)).toEqual([4 + 16, 2 + 8, 1 + 6, 2 + 15])
        const state = table.hydrated
        expect(state.machineState).toBe(MachineState.EndOfGame)
        expect(state.railroads.every((railroad) => railroad.treasury === 0)).toBe(true)
        expect(state.turnManager.lastPlayer()).toBe(second)
    })

    it('refuses to end a game whose turn player can still take a turn', () => {
        const state = shareholders().hydrated
        const action = PrairieRuntime.hydrator.hydrateAction({
            id: 'final',
            gameId: state.gameId,
            source: ActionSource.System,
            type: ActionType.FinalPayoff
        })
        expect(() => action.apply(state)).toThrow('The turn player can still take a turn')
    })
})

describe('the end of the game', () => {
    it('makes the player with the most money the winner', () => {
        const table = shareholders((state) => {
            state.used[CardKind.PayDividends] = 7
        })
        const [first] = table.state.turnManager.turnOrder
        table.play(payDividends)
        const state = table.state
        expect(state.result).toBe(GameResult.Win)
        expect(state.winningPlayerIds).toEqual([first])
        expect(() => validateGameResult(state)).not.toThrow()
    })

    it('lets players tied on the most money share the win', () => {
        const table = shareholders((state) => {
            state.used[CardKind.PayDividends] = 7
            const [first, second] = state.turnManager.turnOrder
            state.getPlayerState(second).cash = state.getPlayerState(first).cash + 8
        })
        const [first, second] = table.state.turnManager.turnOrder
        table.play(payDividends)
        expect(table.state.result).toBe(GameResult.Draw)
        expect(table.state.winningPlayerIds.toSorted()).toEqual([first, second].toSorted())
        expect(() => validateGameResult(table.state)).not.toThrow()
    })

    it('scores each player their cash', () => {
        const table = shareholders((state) => {
            state.used[CardKind.PayDividends] = 7
        })
        table.play(payDividends)
        expect(PrairieRuntime.scoring.finalScores(table.state)).toEqual(
            Object.fromEntries(table.state.players.map((player) => [player.playerId, player.cash]))
        )
    })
})
