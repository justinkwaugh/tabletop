import { assert } from '@tabletop/common'

// `to` is whatever the title calls a place: a Player's ID, a Zone.
export type Packet<Place> = { readonly to: Place; readonly size: number }
export type DealtPacket<Place> = { readonly to: Place; readonly cardIds: readonly string[] }

export function packetForEach<Place>(places: readonly Place[], size: number): Packet<Place>[] {
    return places.map((to) => ({ to, size }))
}

// Hands out shuffled Cards from the top, one Packet after another. What the schedule leaves is the
// Stock, a turned Card, or the rest of a deal that play interrupts.
export function dealPackets<Place>(
    cardIds: readonly string[],
    schedule: readonly Packet<Place>[]
): { readonly packets: DealtPacket<Place>[]; readonly rest: string[] } {
    let next = 0
    const packets = schedule.map(({ to, size }) => {
        const start = next
        next += size
        assert(next <= cardIds.length, `${cardIds.length} cards are too few for the schedule`)
        return { to, cardIds: cardIds.slice(start, next) }
    })
    return { packets, rest: cardIds.slice(next) }
}
