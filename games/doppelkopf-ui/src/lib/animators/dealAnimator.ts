import { prefersReducedMotion } from 'svelte/motion'
import type { GameAction } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import { isDealHand, type HydratedDoppelkopfGameState } from '@tabletop/doppelkopf'
import type { CardPlaces } from './cardPlaces.js'
import type { CardFlights, Flight } from './flights.js'

const DEAL = { flight: 0.34, spacing: 0.085 }
// TSR 3.3.7: packets of three to each player, drawn as fanned backs. Ten cards each, without the
// nines, end with a single card.
const Packet = 3

export interface DealtPacket {
    readonly playerId: string
    readonly count: number
}

// The packets in the order they are dealt, round and round from the dealer's left.
export function dealOrder(
    turnOrder: readonly string[],
    dealerId: string,
    handSize: number
): DealtPacket[] {
    const start = turnOrder.indexOf(dealerId) + 1
    const round = [...turnOrder.slice(start), ...turnOrder.slice(0, start)]
    const counts = Array.from({ length: Math.ceil(handSize / Packet) }, (_, index) =>
        Math.min(Packet, handSize - index * Packet)
    )
    return counts.flatMap((count) => round.map((playerId) => ({ playerId, count })))
}

// The new hand's cards leave the dealer in packets, after the last hand's trick has gone. Only a
// played deal moves; history shows the new hand at once.
export class DealAnimator {
    constructor(
        private places: CardPlaces,
        private flights: CardFlights
    ) {}

    async onGameStateChange({
        from,
        to,
        action,
        animationContext
    }: {
        from?: HydratedDoppelkopfGameState
        to: HydratedDoppelkopfGameState
        action?: GameAction
        animationContext: AnimationContext
    }) {
        if (!from || !isDealHand(action) || prefersReducedMotion.current) {
            return
        }
        const dealer = this.places.seatOf(to.dealerId)
        if (!dealer) {
            return
        }
        const flights: Flight[] = []
        dealOrder(to.turnManager.turnOrder, to.dealerId, to.handSize()).forEach(
            ({ playerId, count }, index) => {
                const landing = this.flights.landingFor(playerId)
                if (!landing) {
                    return
                }
                flights.push({
                    key: `${action.id}-${index}`,
                    count,
                    from: { element: dealer },
                    to: landing,
                    at: index * DEAL.spacing,
                    duration: DEAL.flight
                })
            }
        )
        // After anything the last hand still had to show, such as its last trick leaving.
        await this.flights.launch(flights, animationContext.finalTimeline, animationContext)
    }
}
