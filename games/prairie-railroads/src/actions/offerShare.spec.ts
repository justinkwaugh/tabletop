import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { RailroadId } from '../maps/types.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { SHARES_PER_RAILROAD } from '../model/railroads.js'
import { atFirstTurn, putOnTop } from '../testing/table.js'
import { SkipReason } from './skipAction.js'

const { CRIP, ATSF, KP, MKT, SLSF, MP } = RailroadId
const ALL = [CRIP, ATSF, KP, MKT, SLSF, MP]

// A first turn's Offer Stock, played or drawn. Every initial share went free to the turn
// player, so each railroad holds four shares; the CRIP (track Ash–Birch) is worth $5, so its
// minimum bid is $1. The change runs before the card is played.
function offering({
    drawn = false,
    change = (_state: HydratedPrairieGameState) => {}
}: {
    drawn?: boolean
    change?: (state: HydratedPrairieGameState) => void
} = {}) {
    const table = atFirstTurn()
    table.edit(change)
    if (drawn) {
        table.edit((state) => putOnTop(state, CardKind.OfferStock))
    }
    const actions = table.play(
        drawn
            ? { type: ActionType.DrawCard }
            : { type: ActionType.PlayCard, kind: CardKind.OfferStock }
    )
    return { table, actions, seats: table.state.turnManager.turnOrder }
}

// Every railroad's shares are held by the turn player, leaving the given unsold counts.
function unsold(counts: Partial<Record<RailroadId, number>>) {
    return (state: HydratedPrairieGameState) => {
        const [player] = state.turnManager.turnOrder
        for (const railroadId of ALL) {
            const left = counts[railroadId] ?? 0
            state.railroad(railroadId).owners = Array.from(
                { length: SHARES_PER_RAILROAD - left },
                () => player
            )
        }
    }
}

describe('offering a share with a personal Offer Stock', () => {
    it('offers any railroad’s treasury share, bidding from the offering player, the price to the treasury', () => {
        const { table, seats } = offering()
        expect(table.state.machineState).toBe(MachineState.OfferingStock)
        expect(table.validActions(seats[0])).toEqual([ActionType.OfferShare])
        const [offer] = table.play({
            type: ActionType.OfferShare,
            railroadId: CRIP,
            ownShare: false
        })
        expect(offer).toMatchObject({ metadata: { minimum: 1, withdrawnPlayerIds: [] } })
        expect(table.state.machineState).toBe(MachineState.Bidding)
        expect(table.state.auction?.bidding.participants.map((p) => p.playerId)).toEqual(seats)
        expect(table.activePlayerId).toBe(seats[0])

        table.play({ type: ActionType.PlaceBid, amount: 3 })
        table.play({ type: ActionType.PlaceBid, amount: 4 })
        table.play({ type: ActionType.PassBid })
        table.play({ type: ActionType.PassBid })
        const sold = table.play({ type: ActionType.PassBid })
        expect(sold[0]).toMatchObject({
            playerId: seats[0],
            metadata: { sale: { railroadId: CRIP, buyerId: seats[1], price: 4 } }
        })
        const state = table.hydrated
        expect(state.railroad(CRIP).owners).toEqual([seats[0], seats[1]])
        expect(state.railroad(CRIP).treasury).toBe(4)
        expect(state.getPlayerState(seats[1]).cash).toBe(66)
        expect(state.machineState).toBe(MachineState.ChoosingCard)
        expect(state.cardInPlay).toBeUndefined()
        expect(state.turnPlayerId()).toBe(seats[1])
    })

    it('offers the player’s own share, which they may not bid on, the price to them', () => {
        const { table, seats } = offering()
        table.play({ type: ActionType.OfferShare, railroadId: CRIP, ownShare: true })
        expect(table.state.auction?.bidding.participants.map((p) => p.playerId)).toEqual(
            seats.slice(1)
        )
        expect(table.activePlayerId).toBe(seats[1])
        table.play({ type: ActionType.PlaceBid, amount: 4 })
        table.play({ type: ActionType.PassBid })
        table.play({ type: ActionType.PassBid })
        const state = table.hydrated
        expect(state.railroad(CRIP).owners).toEqual([seats[1]])
        expect(state.railroad(CRIP).treasury).toBe(0)
        expect(state.getPlayerState(seats[0]).cash).toBe(74)
        expect(state.getPlayerState(seats[1]).cash).toBe(66)
        expect(state.turnPlayerId()).toBe(seats[1])
    })

    it('leaves a treasury share in the treasury when nobody bids, and ends the turn', () => {
        const { table, seats } = offering()
        table.play({ type: ActionType.OfferShare, railroadId: CRIP, ownShare: false })
        let last = table.play({ type: ActionType.PassBid })
        for (let pass = 1; pass < seats.length; pass++) {
            last = table.play({ type: ActionType.PassBid })
        }
        expect(last[0]).toMatchObject({ metadata: { sale: { railroadId: CRIP, price: 0 } } })
        expect(last[0]).not.toHaveProperty('metadata.sale.buyerId')
        const state = table.hydrated
        expect(state.railroad(CRIP).owners).toEqual([seats[0]])
        expect(state.unsoldShares(CRIP)).toBe(4)
        expect(state.machineState).toBe(MachineState.ChoosingCard)
        expect(state.turnPlayerId()).toBe(seats[1])
    })

    it('leaves the player’s own share with them when nobody bids', () => {
        const { table, seats } = offering()
        table.play({ type: ActionType.OfferShare, railroadId: CRIP, ownShare: true })
        for (let pass = 1; pass < seats.length; pass++) {
            table.play({ type: ActionType.PassBid })
        }
        const state = table.hydrated
        expect(state.railroad(CRIP).owners).toEqual([seats[0]])
        expect(state.getPlayerState(seats[0]).cash).toBe(70)
        expect(state.turnPlayerId()).toBe(seats[1])
    })

    it('leaves the share where it was when nobody can afford the minimum', () => {
        const { table, seats } = offering({
            change: (state) => {
                for (const player of state.players) {
                    player.cash = 0
                }
            }
        })
        const [offer] = table.play({
            type: ActionType.OfferShare,
            railroadId: CRIP,
            ownShare: false
        })
        expect(offer).toMatchObject({
            metadata: { minimum: 1, withdrawnPlayerIds: seats, sale: { railroadId: CRIP } }
        })
        expect(table.state.auction).toBeUndefined()
        expect(table.hydrated.railroad(CRIP).owners).toEqual([seats[0]])
        expect(table.state.machineState).toBe(MachineState.ChoosingCard)
        expect(table.hydrated.turnPlayerId()).toBe(seats[1])
    })

    it('refuses a share of a railroad with none in its treasury', () => {
        const { table } = offering({ change: unsold({ KP: 2 }) })
        expect(() =>
            table.play({ type: ActionType.OfferShare, railroadId: CRIP, ownShare: false })
        ).toThrow('That railroad has no share to offer')
    })

    it('refuses an own share the player does not hold', () => {
        const { table } = offering({
            change: (state) => {
                state.railroad(CRIP).owners = [state.turnManager.turnOrder[1]]
            }
        })
        expect(() =>
            table.play({ type: ActionType.OfferShare, railroadId: CRIP, ownShare: true })
        ).toThrow('You hold no share of that railroad')
    })

    it('refuses an offer from a player whose turn it is not', () => {
        const { table, seats } = offering()
        expect(table.validActions(seats[1])).toEqual([])
        expect(() =>
            table.play({ type: ActionType.OfferShare, railroadId: CRIP, ownShare: false }, seats[1])
        ).toThrow()
    })

    it('is made by the game when only one share can be offered', () => {
        const { actions, seats } = offering({
            change: (state) => {
                unsold({ KP: 1 })(state)
                for (const railroadId of ALL) {
                    state.railroad(railroadId).owners = state
                        .railroad(railroadId)
                        .owners.map(() => state.turnManager.turnOrder[1])
                }
            }
        })
        expect(actions[1]).toMatchObject({
            type: ActionType.OfferShare,
            source: ActionSource.System,
            playerId: seats[0],
            railroadId: KP,
            ownShare: false
        })
    })

    it('with nothing to offer, is used and ends the turn', () => {
        const { actions, table, seats } = offering({
            change: (state) => {
                unsold({})(state)
                for (const railroadId of ALL) {
                    state.railroad(railroadId).owners = state
                        .railroad(railroadId)
                        .owners.map(() => state.turnManager.turnOrder[1])
                }
            }
        })
        expect(actions.map((action) => action.type)).toEqual([
            ActionType.PlayCard,
            ActionType.SkipAction
        ])
        expect(actions[1]).toMatchObject({
            source: ActionSource.System,
            playerId: seats[0],
            reason: SkipReason.NothingToOffer,
            metadata: { card: { kind: CardKind.OfferStock, drawn: false } }
        })
        expect(table.state.machineState).toBe(MachineState.ChoosingCard)
        expect(table.hydrated.turnPlayerId()).toBe(seats[1])
    })
})

describe('offering a share with a drawn Offer Stock', () => {
    it('offers only a treasury share of a railroad with the most unsold, the player choosing among ties', () => {
        const { table, seats } = offering({
            drawn: true,
            change: unsold({ CRIP: 2, KP: 3, MKT: 3, SLSF: 1 })
        })
        expect(table.validActions(seats[0])).toEqual([ActionType.OfferShare])
        expect(table.hydrated.shareOffers(seats[0])).toEqual([
            { railroadId: KP, ownShare: false },
            { railroadId: MKT, ownShare: false }
        ])
        expect(() =>
            table.play({ type: ActionType.OfferShare, railroadId: CRIP, ownShare: false })
        ).toThrow('A drawn Offer Stock offers a railroad with the most unsold shares')
        expect(() =>
            table.play({ type: ActionType.OfferShare, railroadId: KP, ownShare: true })
        ).toThrow('A drawn Offer Stock offers only treasury shares')
        table.play({ type: ActionType.OfferShare, railroadId: MKT, ownShare: false })
        expect(table.state.auction).toMatchObject({ railroadId: MKT })
        expect(table.activePlayerId).toBe(seats[0])
    })

    it('is made by the game when one railroad has the most unsold', () => {
        const { actions, seats } = offering({
            drawn: true,
            change: unsold({ CRIP: 2, ATSF: 1, MP: 3 })
        })
        expect(actions[1]).toMatchObject({
            type: ActionType.OfferShare,
            source: ActionSource.System,
            playerId: seats[0],
            railroadId: MP,
            ownShare: false
        })
    })

    it('with no unsold share anywhere, does nothing and ends the turn', () => {
        const { actions, table, seats } = offering({ drawn: true, change: unsold({}) })
        expect(actions.map((action) => action.type)).toEqual([
            ActionType.DrawCard,
            ActionType.SkipAction
        ])
        expect(actions[1]).toMatchObject({
            source: ActionSource.System,
            playerId: seats[0],
            reason: SkipReason.NoUnsoldShare,
            metadata: { card: { kind: CardKind.OfferStock, drawn: true } }
        })
        expect(table.hydrated.turnPlayerId()).toBe(seats[1])
    })

    it('runs its auction like a personal one', () => {
        const { table, seats } = offering({ drawn: true, change: unsold({ ATSF: 4 }) })
        expect(table.state.auction).toMatchObject({ railroadId: ATSF })
        for (let pass = 0; pass < seats.length; pass++) {
            table.play({ type: ActionType.PassBid })
        }
        expect(table.hydrated.unsoldShares(ATSF)).toBe(4)
        expect(table.hydrated.turnPlayerId()).toBe(seats[1])
    })
})
