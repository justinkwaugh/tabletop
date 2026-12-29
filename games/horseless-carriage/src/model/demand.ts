import * as Type from 'typebox'
import { shuffle } from '@tabletop/common'
import {
    BUYERS_PER_SPARK,
    PRICES,
    QUADRANT_SIZE,
    SEGMENT_STARTS,
    segmentOf,
    type QuadrantId
} from '../components/board.js'
import {
    deckFor,
    demandCard,
    neutralDeck,
    type CardSpot,
    type DemandCard
} from '../components/cards.js'
import { VEHICLES, Vehicle, totalVehicles } from '../components/vehicles.js'
import { Quadrant, Timecard, type HydratedHorselessGameState } from './gameState.js'
import { Cell } from './geometry.js'
import type { HydratedHorselessPlayerState } from './playerState.js'

export type Arrival = Type.Static<typeof Arrival>
export const Arrival = Type.Object({
    x: Type.Integer(),
    y: Type.Integer(),
    vehicle: Type.Enum(Vehicle),
    count: Type.Integer()
})

export type NeutralBuyer = Type.Static<typeof NeutralBuyer>
export const NeutralBuyer = Type.Object({
    cardId: Type.String(),
    quadrant: Quadrant,
    arrival: Arrival
})

export type RevealedCard = Type.Static<typeof RevealedCard>
export const RevealedCard = Type.Object({
    playerId: Type.String(),
    cardId: Type.String(),
    quadrant: Quadrant,
    sparks: Type.Array(Arrival),
    clocks: Type.Integer()
})

export type DemandReport = Type.Static<typeof DemandReport>
export const DemandReport = Type.Object({
    cards: Type.Array(RevealedCard),
    buyers: Type.Array(Arrival),
    neutral: Type.Array(NeutralBuyer),
    pricesBefore: Type.Array(Type.Integer()),
    prices: Type.Array(Type.Integer()),
    timecard: Timecard
})

/** The niche a spot of a card stands for once the card lies at a quadrant. */
export function spotNiche({ column, row }: CardSpot, quadrant: QuadrantId): Cell {
    return {
        x: ((quadrant - 1) % 2) * QUADRANT_SIZE + column,
        y: Math.floor((quadrant - 1) / 2) * QUADRANT_SIZE + (QUADRANT_SIZE - 1 - row)
    }
}

export function handOf(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState
): DemandCard[] {
    const inPlay = state.cardsInPlay
        .filter(({ playerId }) => playerId === player.playerId)
        .map(({ cardId }) => cardId)
    return deckFor(player.brand, state.introductory).filter(
        ({ id }) => !player.playedCards.includes(id) && !inPlay.includes(id)
    )
}

export function cardProblem(
    state: HydratedHorselessGameState,
    player: HydratedHorselessPlayerState,
    cardId: string
): string | undefined {
    const card = handOf(state, player).find(({ id }) => id === cardId)
    if (!card) return 'You do not hold that card'
    return card.year > state.year ? `That card is for year ${card.year} and later` : undefined
}

function placeSparks(
    state: HydratedHorselessGameState,
    card: DemandCard,
    quadrant: QuadrantId
): Arrival[] {
    const arrivals: Arrival[] = []
    for (const spot of card.spots) {
        const { x, y } = spotNiche(spot, quadrant)
        const { vehicle } = spot
        state.openNiche(x, y).sparks[vehicle] += 1
        const same = arrivals.find(
            (arrival) => arrival.x === x && arrival.y === y && arrival.vehicle === vehicle
        )
        if (same) same.count += 1
        else arrivals.push({ x, y, vehicle, count: 1 })
    }
    return arrivals
}

function sparkBuyers(state: HydratedHorselessGameState): Arrival[] {
    return state.market.flatMap(({ x, y, sparks, buyers }) =>
        VEHICLES.flatMap((vehicle) => {
            const room = sparks[vehicle] * BUYERS_PER_SPARK - buyers[vehicle]
            const count = Math.min(sparks[vehicle], Math.max(0, room))
            buyers[vehicle] += count
            return count > 0 ? [{ x, y, vehicle, count }] : []
        })
    )
}

function drawNeutral(
    state: HydratedHorselessGameState,
    quadrants: readonly QuadrantId[]
): NeutralBuyer[] {
    const deck = [...neutralDeck(state.introductory)]
    shuffle(deck, state.getProtectedPrng().random)
    return quadrants.map((quadrant, index) => {
        const { id, spot } = deck[index]
        const { x, y } = spotNiche(spot, quadrant)
        state.openNiche(x, y).buyers[spot.vehicle] += 1
        return { cardId: id, quadrant, arrival: { x, y, vehicle: spot.vehicle, count: 1 } }
    })
}

/** The highest segment with buyers has the highest price; segments without buyers have none. */
export function segmentPrices(state: HydratedHorselessGameState): number[] {
    const hasBuyers = SEGMENT_STARTS.map((_start, segment) =>
        state.market.some(
            ({ x, y, buyers }) => segmentOf(x, y) === segment && totalVehicles(buyers) > 0
        )
    )
    return SEGMENT_STARTS.map((_start, segment) => {
        if (!hasBuyers[segment]) return 0
        return PRICES[hasBuyers.slice(segment + 1).filter(Boolean).length]
    })
}

export type OpeningReport = Type.Static<typeof OpeningReport>
export const OpeningReport = Type.Object({
    neutral: Type.Array(NeutralBuyer),
    prices: Type.Array(Type.Integer())
})

export function openMarket(state: HydratedHorselessGameState): OpeningReport {
    const quadrants = Array.from({ length: state.players.length + 1 }, () => 1 as const)
    const neutral = drawNeutral(state, quadrants)
    state.prices = segmentPrices(state)
    return { neutral, prices: [...state.prices] }
}

export function growDemand(state: HydratedHorselessGameState): DemandReport {
    const cards = state.cardsInPlay
        .toSorted((a, b) => a.quadrant - b.quadrant)
        .map(({ playerId, cardId, quadrant }): RevealedCard => {
            if (cardId === undefined) throw Error('A hidden card cannot be turned open')
            const card = demandCard(cardId)
            const sparks = placeSparks(state, card, quadrant)
            state.tick(card.clocks)
            state.getPlayerState(playerId).playedCards.push(cardId)
            return { playerId, cardId, quadrant, sparks, clocks: card.clocks }
        })
    state.cardsInPlay = []
    const buyers = sparkBuyers(state)
    const inFirst = Array.from({ length: state.players.length - 2 }, () => 1 as const)
    const neutral = drawNeutral(state, [2, 3, ...inFirst])
    const pricesBefore = [...state.prices]
    state.prices = segmentPrices(state)
    return {
        cards,
        buyers,
        neutral,
        pricesBefore,
        prices: [...state.prices],
        timecard: { ...state.timecard }
    }
}
