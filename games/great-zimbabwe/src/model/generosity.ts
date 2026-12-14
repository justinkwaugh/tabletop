import * as Type from 'typebox'
import { assert, assertExists } from '@tabletop/common'
import { ELEGUA_GIFT, GodId } from '../components/gods.js'
import type { Generosity, HydratedZimbabweGameState, Plaque } from './gameState.js'
import { requirementOrder } from './requirements.js'

export function generosityOf(state: HydratedZimbabweGameState): Generosity {
    assertExists(state.generosity, 'The kings are not giving gifts')
    return state.generosity
}

// The plaques queue by requirement, highest first, and their players give in that order;
// Shadipinyi's plaque leads the queue once a player adores him.
export function startGenerosity(state: HydratedZimbabweGameState): Generosity {
    const queue = requirementOrder(state)
    const plaques: Plaque[] = queue.map((playerId) => ({ id: playerId, playerId, cattle: 0 }))
    if (state.adoredGod(GodId.Shadipinyi)) plaques.unshift({ id: GodId.Shadipinyi, cattle: 0 })
    const generosity: Generosity = {
        plaques,
        nextPlaqueId: plaques[0].id,
        highestGift: 0,
        passed: [],
        givers: []
    }
    state.generosity = generosity
    state.turnManager.turnOrder = queue
    return generosity
}

export function givingPlayers(generosity: Generosity): string[] {
    return generosity.plaques.flatMap((plaque) =>
        plaque.playerId !== undefined && !generosity.passed.includes(plaque.playerId)
            ? [plaque.playerId]
            : []
    )
}

// The order of play as far as the gifts have settled it: those still giving in the queue's
// order, then those who have passed, the first to pass last.
export function playOrderSoFar(generosity: Generosity): string[] {
    return [...givingPlayers(generosity), ...[...generosity.passed].reverse()]
}

export function startNextGift(state: HydratedZimbabweGameState): string {
    const { passed } = generosityOf(state)
    return state.turnManager.startNextTurn(
        state.actionCount,
        (playerId) => !passed.includes(playerId)
    )
}

export function minimumGift(generosity: Generosity): number {
    return generosity.highestGift + 1
}

// Elegua helps with his player's first gift each round.
function eleguaHelps(state: HydratedZimbabweGameState, playerId: string): boolean {
    const first = !generosityOf(state).givers.includes(playerId)
    return first && state.adores(playerId, GodId.Elegua)
}

export function stockShare(
    state: HydratedZimbabweGameState,
    playerId: string,
    amount: number
): number {
    return eleguaHelps(state, playerId) ? Math.min(ELEGUA_GIFT, amount) : 0
}

export function largestGift(state: HydratedZimbabweGameState, playerId: string): number {
    return state.cattle(playerId) + (eleguaHelps(state, playerId) ? ELEGUA_GIFT : 0)
}

// Aja's player may lay one gift a round on her card, away from the plaques.
export function ajaOpen(state: HydratedZimbabweGameState, playerId: string): boolean {
    return state.adores(playerId, GodId.Aja) && generosityOf(state).ajaUsed !== true
}

export function canGive(state: HydratedZimbabweGameState, playerId: string): boolean {
    return largestGift(state, playerId) >= minimumGift(generosityOf(state))
}

function plaqueIndex(generosity: Generosity, plaqueId: string): number {
    const index = generosity.plaques.findIndex((plaque) => plaque.id === plaqueId)
    assert(index >= 0, `No plaque ${plaqueId} in the queue`)
    return index
}

// A gift goes out a head at a time along the queue, taking up where the last gift stopped.
// Returns what each plaque received, in the queue's order.
export function distributeGift(generosity: Generosity, amount: number): number[] {
    const received = generosity.plaques.map(() => 0)
    let index = plaqueIndex(generosity, generosity.nextPlaqueId)
    for (let head = 0; head < amount; head++) {
        generosity.plaques[index].cattle += 1
        received[index] += 1
        index = (index + 1) % generosity.plaques.length
    }
    generosity.nextPlaqueId = generosity.plaques[index].id
    return received
}

export function plaqueShare(generosity: Generosity, plaqueId: string, amount: number): number {
    const plaques = generosity.plaques.length
    const next = plaqueIndex(generosity, generosity.nextPlaqueId)
    const headsBefore = (plaqueIndex(generosity, plaqueId) - next + plaques) % plaques
    return amount > headsBefore ? Math.ceil((amount - headsBefore) / plaques) : 0
}

export function cattleAfterGift(
    state: HydratedZimbabweGameState,
    playerId: string,
    amount: number,
    toAja = false
): number {
    const generosity = generosityOf(state)
    const shadipinyiId = state.adoredGod(GodId.Shadipinyi)?.playerId
    const inHand = state.cattle(playerId) - (amount - stockShare(state, playerId, amount))
    return generosity.plaques.reduce(
        (total, plaque) =>
            (plaque.playerId ?? shadipinyiId) === playerId
                ? total + plaque.cattle + (toAja ? 0 : plaqueShare(generosity, plaque.id, amount))
                : total,
        inHand
    )
}

export type PlaquePayout = Type.Static<typeof PlaquePayout>
export const PlaquePayout = Type.Object({
    playerId: Type.String(),
    cattle: Type.Integer(),
    shadipinyiPlaque: Type.Optional(Type.Literal(true))
})

// The gifts end when one player is left, who leads the order of play; the others follow from the
// last to pass back to the first.
export function endGenerosity(state: HydratedZimbabweGameState): PlaquePayout[] {
    const generosity = generosityOf(state)
    state.turnManager.turnOrder = playOrderSoFar(generosity)
    const shadipinyiPlayerId = state.adoredGod(GodId.Shadipinyi)?.playerId
    const shadipinyiPlaque = generosity.plaques.find((plaque) => plaque.playerId === undefined)
    const payouts = state.players.flatMap(({ playerId }): PlaquePayout[] => {
        const ownPlaque = generosity.plaques.find((plaque) => plaque.playerId === playerId)
        const fromOwn = { playerId, cattle: ownPlaque?.cattle ?? 0 }
        return shadipinyiPlaque && shadipinyiPlayerId === playerId
            ? [fromOwn, { playerId, cattle: shadipinyiPlaque.cattle, shadipinyiPlaque: true }]
            : [fromOwn]
    })
    const cattleOn = (piles: readonly { cattle: number }[]) =>
        piles.reduce((sum, pile) => sum + pile.cattle, 0)
    assert(cattleOn(payouts) === cattleOn(generosity.plaques), 'Every plaque belongs to a player')
    for (const payout of payouts) state.getPlayerState(payout.playerId).cattle += payout.cattle
    state.generosity = undefined
    return payouts
}
