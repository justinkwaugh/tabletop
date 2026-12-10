import { prefersReducedMotion } from 'svelte/motion'
import type { GameAction } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import { isDealHand, type HydratedCoiffeurJassGameState } from '@tabletop/coiffeur-jass'
import type { CardPlaces } from './cardPlaces.js'
import type { CardFlights, Flight } from './flights.js'

const DEAL = { flight: 0.34, spacing: 0.09 }
// Each packet of three is drawn as three fanned backs.
const PacketSize = 3
const HandSize = 12

// From the dealer's left round the table, a packet of three to each player in turn until the
// pack is dealt.
export function dealOrder(turnOrder: readonly string[], dealerId: string): string[] {
    const dealer = turnOrder.indexOf(dealerId)
    const players = turnOrder.map(
        (_, index) => turnOrder[(dealer + 1 + index) % turnOrder.length] ?? dealerId
    )
    return Array.from({ length: HandSize / PacketSize }, () => players).flat()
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
        from?: HydratedCoiffeurJassGameState
        to: HydratedCoiffeurJassGameState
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
            (recipient, index) => {
                const landing = this.flights.landingFor(recipient)
                return landing
                    ? [
                          {
                              key: `${action.id}-${index}`,
                              count: PacketSize,
                              from: { element: dealer },
                              to: landing,
                              at: index * DEAL.spacing,
                              duration: DEAL.flight
                          }
                      ]
                    : []
            }
        )
        // After anything the last hand still had to show, such as its last trick leaving.
        await this.flights.launch(flights, animationContext.finalTimeline, animationContext)
    }
}
