import * as Type from 'typebox'
import { AxialCoordinates, assertExists } from '@tabletop/common'
import { ROTATIONS, TILE_IDS, Terrain, rotateHex, tileHexes } from '../components/tiles.js'
import { adjacentHexes, hexId, type HexId } from './hexes.js'

export type PlacedTile = Type.Static<typeof PlacedTile>
export const PlacedTile = Type.Object({
    tileId: Type.Enum(TILE_IDS),
    rotation: Type.Enum(ROTATIONS),
    center: AxialCoordinates
})

export type PrintedHex = {
    id: HexId
    terrain: Terrain
    tile: number
    explorable: boolean
    adjacent: readonly HexId[]
}

export class PrintedMap {
    readonly hexes: ReadonlyMap<HexId, PrintedHex>
    private readonly ranges = new Map<HexId, HexId>()

    constructor(tiles: readonly PlacedTile[]) {
        const terrain = new Map<HexId, Omit<PrintedHex, 'adjacent'>>()
        tiles.forEach(({ tileId, rotation, center }, tile) => {
            for (const hex of tileHexes(tileId)) {
                const turned = rotateHex(hex, rotation)
                const id = hexId({ q: center.q + turned.q, r: center.r + turned.r })
                terrain.set(id, {
                    id,
                    terrain: hex.terrain,
                    tile,
                    explorable: hex.explorable
                })
            }
        })
        this.hexes = new Map(
            [...terrain].map(([id, hex]) => [
                id,
                { ...hex, adjacent: adjacentHexes(id).filter((other) => terrain.has(other)) }
            ])
        )
        for (const hex of this.hexes.values()) this.chartRange(hex)
    }

    hex(id: HexId): PrintedHex {
        const hex = this.hexes.get(id)
        assertExists(hex, `${id} is not on the map`)
        return hex
    }

    adjacent(id: HexId): readonly HexId[] {
        return this.hexes.get(id)?.adjacent ?? []
    }

    // The mountain range a hex belongs to, named after one of its hexes (rulebook figure 4).
    rangeOf(id: HexId): HexId | undefined {
        return this.ranges.get(id)
    }

    private chartRange(start: PrintedHex) {
        if (start.terrain !== Terrain.Mountain || this.ranges.has(start.id)) return
        const found = [start.id]
        this.ranges.set(start.id, start.id)
        for (const id of found) {
            for (const next of this.adjacent(id)) {
                if (this.hex(next).terrain !== Terrain.Mountain || this.ranges.has(next)) continue
                this.ranges.set(next, start.id)
                found.push(next)
            }
        }
    }
}

const charted = new Map<string, PrintedMap>()

// The tiles never change during a game, so its map is charted once.
export function printedMap(tiles: readonly PlacedTile[]): PrintedMap {
    const key = tiles
        .map(({ tileId, rotation, center }) => `${tileId}:${rotation}:${hexId(center)}`)
        .join('|')
    const known = charted.get(key)
    if (known) return known
    const map = new PrintedMap(tiles)
    if (charted.size >= 8) charted.clear()
    charted.set(key, map)
    return map
}
