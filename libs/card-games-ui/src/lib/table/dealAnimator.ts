import { prefersReducedMotion } from 'svelte/motion'
import type { Packet } from '@tabletop/card-games'
import type { GameAction } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import type { CardFlights, CardSpot } from './cardFlights.svelte.js'
import type { CardPlaces } from './cardPlaces.js'

export type Deal = {
    readonly dealerId: string
    // In the order dealt. `to` is a player or a place of the title's own.
    readonly packets: readonly Packet<string>[]
}

export type DealtTable<State> = {
    // The deal an action made, if it made one.
    dealOf(state: State, action: GameAction): Deal | undefined
    // Where a packet for no player lands.
    placeOf?(to: string): CardSpot | undefined
}

export type DealTiming = {
    readonly flight: number
    readonly spacing: number
    // A larger packet is drawn as this many fanned backs.
    readonly mostBacks: number
}

const Usual: DealTiming = { flight: 0.38, spacing: 0.13, mostBacks: 3 }

// A new deal's cards leave the dealer in packets, after the last round's trick has gone. Only a
// played deal moves; history shows the new hands at once.
export class DealAnimator<State> {
    private readonly timing: DealTiming

    constructor(
        private places: CardPlaces,
        private flights: CardFlights,
        private table: DealtTable<State>,
        timing: Partial<DealTiming> = {}
    ) {
        this.timing = { ...Usual, ...timing }
    }

    async onGameStateChange({
        from,
        to,
        action,
        animationContext
    }: {
        from?: State
        to: State
        action?: GameAction
        animationContext: AnimationContext
    }) {
        if (from === undefined || action === undefined || prefersReducedMotion.current) {
            return
        }
        const deal = this.table.dealOf(to, action)
        const dealer = deal && this.places.seatOf(deal.dealerId)
        if (!dealer) {
            return
        }
        const { flight, spacing, mostBacks } = this.timing
        const flights = deal.packets.flatMap((packet, index) => {
            const landing = this.table.placeOf?.(packet.to) ?? this.flights.landingFor(packet.to)
            return landing
                ? [
                      {
                          key: `${action.id}-${index}`,
                          count: Math.min(packet.size, mostBacks),
                          from: { element: dealer },
                          to: landing,
                          at: index * spacing,
                          duration: flight
                      }
                  ]
                : []
        })
        // After anything the last round still had to show, such as its last trick leaving.
        await this.flights.launch(flights, animationContext.finalTimeline, animationContext)
    }
}
