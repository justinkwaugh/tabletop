import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { CardKind, noCards } from '../model/cards.js'
import { personalHand } from '../model/setup.js'
import { SkipReason } from './skipAction.js'
import { atFirstTurn, emptyDrawDeck, putOnTop } from '../testing/table.js'

const { ConstructTrack, OfferStock } = CardKind

describe('drawing a card', () => {
    it('reveals the top card of the Draw deck and puts it in play, drawn', () => {
        const table = atFirstTurn()
        const player = table.turnPlayerId
        table.edit((state) => putOnTop(state, OfferStock))
        const remaining = table.state.drawDeck.remaining
        const [draw] = table.play({ type: ActionType.DrawCard })
        expect(draw).toMatchObject({
            type: ActionType.DrawCard,
            playerId: player,
            revealsInfo: true,
            metadata: { kind: OfferStock }
        })
        const state = table.hydrated
        expect(state.drawDeck.remaining).toBe(remaining - 1)
        expect(state.used).toEqual({ ...noCards(), [OfferStock]: 1 })
        expect(state.cardInPlay).toEqual({ kind: OfferStock, drawn: true })
        expect(state.getPlayerState(player).hand).toEqual(personalHand(4))
        expect(state.machineState).toBe(MachineState.OfferingStock)
    })

    it('stops the player’s undo', () => {
        const table = atFirstTurn()
        const player = table.turnPlayerId
        table.edit((state) => putOnTop(state, OfferStock))
        table.play({ type: ActionType.DrawCard })
        expect(table.canUndo(player)).toBe(false)
    })

    it('may be taken by a player who still holds cards', () => {
        const table = atFirstTurn()
        expect(table.validActions(table.turnPlayerId)).toContain(ActionType.DrawCard)
    })

    it('refuses a draw from an empty Draw deck', () => {
        const table = atFirstTurn()
        table.edit(emptyDrawDeck)
        expect(() => table.play({ type: ActionType.DrawCard })).toThrow('The Draw deck is empty')
    })

    it('uses a drawn card with nothing to do, says why, and ends the turn', () => {
        const table = atFirstTurn()
        const [, second] = table.state.turnManager.turnOrder
        table.edit((state) => putOnTop(state, ConstructTrack))
        const actions = table.play({ type: ActionType.DrawCard })
        expect(actions.at(-1)).toMatchObject({
            type: ActionType.SkipAction,
            reason: SkipReason.NoRailroadCanBuild,
            metadata: { card: { kind: ConstructTrack, drawn: true } }
        })
        expect(table.hydrated.cardInPlay).toBeUndefined()
        expect(table.hydrated.turnPlayerId()).toBe(second)
    })

    it('is made by the game for a player who holds no cards', () => {
        const table = atFirstTurn()
        const [, second] = table.state.turnManager.turnOrder
        table.edit((state) => {
            state.getPlayerState(second).hand = noCards()
            putOnTop(state, OfferStock)
        })
        const actions = table.play({ type: ActionType.PlayCard, kind: ConstructTrack })
        expect(actions.at(-1)).toMatchObject({
            type: ActionType.DrawCard,
            source: ActionSource.System,
            playerId: second,
            metadata: { kind: OfferStock }
        })
        expect(table.hydrated.cardInPlay).toEqual({ kind: OfferStock, drawn: true })
    })
})
