import type { Bridge, Tile } from '@tabletop/ponte-del-diavolo'

// A tile's or bridge's id is its place in the order of play, so Undo hands it to the next piece
// placed, on another square. The board and its animator know each piece by its id together with
// where it stands, so a piece taken back and another placed in one step are two pieces: one
// sinks or lifts off as the other rises or drops in. Each key is fit for an element id.

export function tileKey(tile: Tile): string {
    return `tile-${tile.id}-${tile.square}-${tile.color}`
}

export function bridgeKey(bridge: Bridge): string {
    return `bridge-${bridge.id}-${bridge.ends[0]}-${bridge.ends[1]}`
}
