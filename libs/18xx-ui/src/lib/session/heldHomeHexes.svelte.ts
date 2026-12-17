import type { HexReservation } from '@tabletop/18xx'

/**
 * Home hexes a sent Action picked, held on the map until the state that records them is
 * published: the session releases them before its next state.
 */
export class HeldHomeHexes {
    hexes: readonly HexReservation[] = $state.raw([])
    hold(hexes: readonly HexReservation[]): void {
        this.hexes = hexes
    }
    release(): void {
        if (this.hexes.length) this.hexes = []
    }
}
