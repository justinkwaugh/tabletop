import { Terrain } from '../components/tiles.js'
import type { Countryside, Inn, MapCity, Producer } from './countryside.js'
import { cityHexes, type HexId } from './hexes.js'
import { printedMap, type PrintedMap } from './map.js'

export class Land {
    readonly map: PrintedMap
    readonly cityAt = new Map<HexId, MapCity>()
    readonly innAt = new Map<HexId, Inn>()
    readonly fisheryAt = new Map<HexId, Producer>()
    readonly stockAt = new Map<HexId, Producer>()
    readonly polluted: ReadonlySet<HexId>
    readonly cleared: ReadonlySet<HexId>
    readonly counters: ReadonlySet<HexId>

    constructor(countryside: Countryside) {
        this.map = printedMap(countryside.tiles)
        this.polluted = new Set(countryside.polluted)
        this.cleared = new Set(countryside.cleared)
        this.counters = new Set(countryside.counters)
        for (const city of countryside.cities) {
            for (const hex of cityHexes(city.center)) this.cityAt.set(hex, city)
        }
        for (const inn of countryside.inns) this.innAt.set(inn.hex, inn)
        for (const producer of countryside.producers) {
            for (const hex of producer.stock) this.stockAt.set(hex, producer)
            if (producer.second === undefined) continue
            this.fisheryAt.set(producer.hex, producer)
            this.fisheryAt.set(producer.second, producer)
        }
    }

    has(hex: HexId): boolean {
        return this.map.hexes.has(hex)
    }

    adjacent(hex: HexId): readonly HexId[] {
        return this.map.adjacent(hex)
    }

    terrain(hex: HexId): Terrain {
        return this.cleared.has(hex) ? Terrain.Grass : this.map.hex(hex).terrain
    }

    // A starting city may stand in the sea, which makes land of it.
    isSea(hex: HexId): boolean {
        return this.map.hexes.get(hex)?.terrain === Terrain.Sea && !this.cityAt.has(hex)
    }

    isSettled(hex: HexId): boolean {
        return this.cityAt.has(hex) || this.innAt.has(hex)
    }

    isFree(hex: HexId): boolean {
        return !this.isSettled(hex) && !this.fisheryAt.has(hex) && !this.stockAt.has(hex)
    }

    isPolluted(hex: HexId): boolean {
        return this.polluted.has(hex)
    }

    isEmpty(hex: HexId): boolean {
        return !this.isPolluted(hex) && this.isFree(hex)
    }
}
