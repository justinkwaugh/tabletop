import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { CardKind, noCards } from '../model/cards.js'
import { personalHand } from '../model/setup.js'
import { SkipReason } from './skipAction.js'
import { atFirstTurn, emptyDrawDeck } from '../testing/table.js'

const { ConstructTrack, OfferStock, PayDividends } = CardKind

describe('playing a card', () => {
    it('puts a card from the player’s hand in play and on the used pile', () => {
        const table = atFirstTurn()
        const player = table.turnPlayerId
        const [play] = table.play({ type: ActionType.PlayCard, kind: OfferStock })
        expect(play).toMatchObject({
            type: ActionType.PlayCard,
            playerId: player,
            kind: OfferStock
        })
        const state = table.hydrated
        expect(state.getPlayerState(player).hand[OfferStock]).toBe(personalHand(4)[OfferStock] - 1)
        expect(state.used).toEqual({ ...noCards(), [OfferStock]: 1 })
        expect(state.cardInPlay).toEqual({ kind: OfferStock, drawn: false })
    })

    it('carries out the card the player chose', () => {
        const played = (kind: CardKind) => atFirstTurn().play({ type: ActionType.PlayCard, kind })
        expect(played(ConstructTrack)[1]).toMatchObject({ type: ActionType.RollGrowth })
        expect(played(OfferStock)).toHaveLength(1)
        expect(played(PayDividends)[1]).toMatchObject({ type: ActionType.PayDividends })
        const table = atFirstTurn()
        table.play({ type: ActionType.PlayCard, kind: OfferStock })
        expect(table.state.machineState).toBe(MachineState.OfferingStock)
    })

    it('refuses a card the player does not hold', () => {
        const table = atFirstTurn()
        const player = table.turnPlayerId
        table.edit((state) => {
            state.getPlayerState(player).hand[PayDividends] = 0
        })
        expect(() => table.play({ type: ActionType.PlayCard, kind: PayDividends })).toThrow(
            'You hold no such card'
        )
    })

    it('refuses a card from a player whose turn it is not', () => {
        const table = atFirstTurn()
        const other = table.state.turnManager.turnOrder[1]
        expect(table.validActions(other)).toEqual([])
        expect(() => table.play({ type: ActionType.PlayCard, kind: OfferStock }, other)).toThrow()
    })

    it('is the only way to take a turn once the Draw deck is empty', () => {
        const table = atFirstTurn()
        expect(table.validActions(table.turnPlayerId)).toEqual([
            ActionType.PlayCard,
            ActionType.DrawCard
        ])
        table.edit(emptyDrawDeck)
        expect(table.validActions(table.turnPlayerId)).toEqual([ActionType.PlayCard])
    })

    it('uses a card with nothing to do, says why, and ends the turn', () => {
        const table = atFirstTurn()
        const [first, second] = table.state.turnManager.turnOrder
        const actions = table.play({ type: ActionType.PlayCard, kind: ConstructTrack })
        expect(actions.map((action) => action.type)).toEqual([
            ActionType.PlayCard,
            ActionType.RollGrowth,
            ActionType.SkipAction
        ])
        expect(actions[2]).toMatchObject({
            source: ActionSource.System,
            playerId: first,
            reason: SkipReason.NoRailroadCanBuild,
            metadata: { card: { kind: ConstructTrack, drawn: false } }
        })
        const state = table.hydrated
        expect(state.used[ConstructTrack]).toBe(1)
        expect(state.cardInPlay).toBeUndefined()
        expect(state.machineState).toBe(MachineState.ChoosingCard)
        expect(state.turnPlayerId()).toBe(second)
        expect(state.activePlayerIds).toEqual([second])
    })

    it('is made by the game when the player holds one kind of card and the deck is empty', () => {
        const table = atFirstTurn()
        const [, second] = table.state.turnManager.turnOrder
        table.edit((state) => {
            emptyDrawDeck(state)
            state.getPlayerState(second).hand = { ...noCards(), [ConstructTrack]: 2 }
        })
        const actions = table.play({ type: ActionType.PlayCard, kind: ConstructTrack })
        const automatic = actions.slice(3).map(({ type, source, playerId }) => ({
            type,
            source,
            playerId
        }))
        expect(automatic).toEqual(
            [ActionType.PlayCard, ActionType.RollGrowth, ActionType.SkipAction].map((type) => ({
                type,
                source: ActionSource.System,
                playerId: second
            }))
        )
        expect(table.hydrated.getPlayerState(second).hand[ConstructTrack]).toBe(1)
    })

    it('ends the game when the next player holds no cards and the Draw deck is empty', () => {
        const table = atFirstTurn()
        const [, second] = table.state.turnManager.turnOrder
        table.edit((state) => {
            emptyDrawDeck(state)
            state.getPlayerState(second).hand = noCards()
        })
        table.play({ type: ActionType.PlayCard, kind: ConstructTrack })
        expect(table.state.machineState).toBe(MachineState.EndOfGame)
    })
})
