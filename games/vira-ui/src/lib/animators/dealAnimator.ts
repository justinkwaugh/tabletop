import { prefersReducedMotion } from 'svelte/motion'
import type { GameAction } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import { isDealHand, type HydratedViraGameState } from '@tabletop/vira'
import type { CardPlaces } from './cardPlaces.js'
import type { CardFlights, Flight } from './flights.js'

const DEAL = { flight: 0.34, spacing: 0.09 }
// Pagat: a packet of four to each player, then three rounds of three.
const Packets: readonly number[] = [4, 3, 3, 3]

export type Packet = { playerId: string; count: number }

// From the dealer's left round the table, each round of packets in turn.
export function dealOrder(turnOrder: readonly string[], dealerId: string): Packet[] {
    const dealer = turnOrder.indexOf(dealerId)
    const players = turnOrder.map(
        (_, index) => turnOrder[(dealer + 1 + index) % turnOrder.length] ?? dealerId
    )
    return Packets.flatMap((count) => players.map((playerId) => ({ playerId, count })))
}

// The new hand's cards leave the dealer in packets, after the last hand's trick has gone, and lie
// where they land until the hands are drawn; the stock stays with the dealer. Only a played deal
// moves; history shows the new hand at once.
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
        from?: HydratedViraGameState
        to: HydratedViraGameState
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
        const flights: Flight[] = dealOrder(to.turnManager.turnOrder, to.dealerId).flatMap(
            ({ playerId, count }, index) => {
                const landing = this.flights.landingFor(playerId)
                return landing
                    ? [
                          {
                              key: `${action.id}-${index}`,
                              count,
                              from: { element: dealer },
                              to: landing,
                              at: index * DEAL.spacing,
                              duration: DEAL.flight,
                              stays: true
                          }
                      ]
                    : []
            }
        )
        await this.flights.launch(flights, animationContext.finalTimeline, animationContext)
    }
}
