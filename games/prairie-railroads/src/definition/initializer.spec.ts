import { describe, expect, it } from 'vitest'
import { GameEngine } from '@tabletop/common'
import { RailroadId } from '../maps/types.js'
import { AuctionKind } from '../model/auction.js'
import { CARD_KINDS, cardCount } from '../model/cards.js'
import { HydratedDrawDeck } from '../model/drawDeck.js'
import { SHARES_PER_RAILROAD } from '../model/railroads.js'
import { drawDeckCounts, personalHand, startingCash } from '../model/setup.js'
import { MASTER_SEED, createGame, startState } from '../testing/game.js'
import { PrairieRuntime } from './runtime.js'
import { MachineState } from './states.js'

const OTHER_SEED = 'fedcba9876543210fedcba9876543210'

function deckCounts(items: readonly string[]) {
    return Object.fromEntries(
        CARD_KINDS.map((kind) => [kind, items.filter((item) => item === kind).length])
    )
}

describe.each([3, 4, 5])('setting up a %i player game', (count) => {
    it('gives every player their starting cash and personal cards', () => {
        const state = startState(count)
        expect(state.players).toHaveLength(count)
        for (const player of state.players) {
            expect(player.cash).toBe(startingCash(count))
            expect(player.hand).toEqual(personalHand(count))
        }
    })

    it('shuffles every card not dealt into the Draw deck', () => {
        const state = startState(count)
        expect(state.drawDeck.remaining).toBe(cardCount(drawDeckCounts(count)))
        expect(deckCounts(state.drawDeck.items)).toEqual(drawDeckCounts(count))
        expect(state.drawDeck.items).not.toEqual(
            HydratedDrawDeck.fromCounts(drawDeckCounts(count)).items
        )
        expect(cardCount(state.used)).toBe(0)
        expect(state.dividendsPlayed).toBe(0)
    })

    it('starts every railroad with five unsold shares, an empty treasury and no track', () => {
        const state = PrairieRuntime.hydrator.hydrateState(startState(count))
        for (const railroad of state.railroads) {
            expect(state.unsoldShares(railroad.id)).toBe(SHARES_PER_RAILROAD)
            expect(railroad.treasury).toBe(0)
        }
        expect(state.track).toEqual([])
        expect(state.westernBuilds).toEqual([])
        expect(state.grown).toEqual([])
    })

    it('opens the CRIP auction with the starting player, who bids first', () => {
        const state = PrairieRuntime.hydrator.hydrateState(startState(count))
        const [startingPlayerId] = state.turnManager.turnOrder
        expect(state.machineState).toBe(MachineState.Bidding)
        expect(state.auction?.kind).toBe(AuctionKind.InitialOffering)
        expect(state.auction?.railroadId).toBe(RailroadId.CRIP)
        expect(state.auction?.bidding.auctioneerId).toBe(startingPlayerId)
        expect(state.bidding().currentBidderId).toBe(startingPlayerId)
        expect(state.smallestBid()).toBe(1)
        expect(state.bidding().remainingPlayerIds).toEqual(state.turnManager.turnOrder)
        expect(state.activePlayerIds).toEqual([startingPlayerId])
    })

    it('deals the same deck and starting player from the same master seed', () => {
        const first = startState(count)
        const second = startState(count)
        expect(second.drawDeck).toEqual(first.drawDeck)
        expect(second.turnManager.turnOrder).toEqual(first.turnManager.turnOrder)
        expect(startState(count, OTHER_SEED).drawDeck.items).not.toEqual(first.drawDeck.items)
    })
})

describe('the setup’s randomness', () => {
    const engine = new GameEngine(PrairieRuntime)

    function initializeWith(publicSeed: string, protectedSeed: string) {
        const game = createGame(5)
        const streams = engine.generateUninitializedState(game, protectedSeed)
        const state = engine.generateUninitializedState(game, publicSeed)
        state.protectedPrng = streams.protectedPrng
        return PrairieRuntime.initializer.initializeGameState(game, state).dehydrate()
    }

    it('shuffles the Draw deck from the protected stream alone', () => {
        const mixed = initializeWith(MASTER_SEED, OTHER_SEED)
        expect(mixed.drawDeck).toEqual(startState(5, OTHER_SEED).drawDeck)
        expect(mixed.drawDeck).not.toEqual(startState(5, MASTER_SEED).drawDeck)
    })

    it('moves the protected stream on past the shuffle', () => {
        expect(startState(5).protectedPrng?.invocations).toBeGreaterThan(0)
    })

    it('chooses the starting player from the public stream alone', () => {
        const mixed = initializeWith(MASTER_SEED, OTHER_SEED)
        expect(mixed.turnManager.turnOrder).toEqual(
            startState(5, MASTER_SEED).turnManager.turnOrder
        )
        expect(mixed.turnManager.turnOrder).not.toEqual(
            startState(5, OTHER_SEED).turnManager.turnOrder
        )
    })
})
