import { packetForEach, type Packet } from '@tabletop/card-games'
import { PacketSize, TalonSize } from '@tabletop/koenigrufen'

export const ToTalon = 'talon'

// Pagat: starting with the next player in turn order after the dealer, a packet of six to each
// player, six face down to the talon, then a second packet of six to each player.
export function dealOrder(turnOrder: readonly string[], dealerId: string): Packet<string>[] {
    const first = turnOrder.indexOf(dealerId) + 1
    const round = packetForEach(
        [...turnOrder.slice(first), ...turnOrder.slice(0, first)],
        PacketSize
    )
    return [...round, { to: ToTalon, size: TalonSize }, ...round]
}
