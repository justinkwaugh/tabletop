import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Hydratable, assertExists } from '@tabletop/common'
import { Good } from '../components/goods.js'
import { FISHERY_SUPPLY } from '../components/setup.js'
import { HexId } from './hexes.js'
import { Land } from './land.js'
import { PlacedTile } from './map.js'

export enum ProducerKind {
    Woodcutter = 'woodcutter',
    Farm = 'farm',
    Mine = 'mine',
    Fishery = 'fishery'
}

export type MapCity = Type.Static<typeof MapCity>
export const MapCity = Type.Object({
    id: Type.String(),
    playerId: Type.String(),
    center: HexId
})

export type Inn = Type.Static<typeof Inn>
export const Inn = Type.Object({ playerId: Type.String(), hex: HexId })

export type Producer = Type.Static<typeof Producer>
export const Producer = Type.Object({
    id: Type.String(),
    playerId: Type.String(),
    kind: Type.Enum(ProducerKind),
    good: Type.Enum(Good),
    // The man stands here, so this good goes last, except from a fishery, whose goods all lie on
    // the water.
    hex: HexId,
    // A fishery stands on two hexes.
    second: Type.Optional(HexId),
    stock: Type.Array(HexId),
    order: Type.Optional(Type.Array(HexId))
})

export type RangeProduct = Type.Static<typeof RangeProduct>
export const RangeProduct = Type.Object({ range: HexId, good: Type.Enum(Good) })

export type Countryside = Type.Static<typeof Countryside>
export const Countryside = Type.Object({
    tiles: Type.Array(PlacedTile),
    cities: Type.Array(MapCity),
    inns: Type.Array(Inn),
    producers: Type.Array(Producer),
    producersBuilt: Type.Integer(),
    cleared: Type.Array(HexId),
    polluted: Type.Array(HexId),
    counters: Type.Array(HexId),
    ranges: Type.Array(RangeProduct)
})

const CountrysideValidator = Compile(Countryside)

export class HydratedCountryside extends Hydratable<typeof Countryside> implements Countryside {
    declare tiles: PlacedTile[]
    declare cities: MapCity[]
    declare inns: Inn[]
    declare producers: Producer[]
    declare producersBuilt: number
    declare cleared: HexId[]
    declare polluted: HexId[]
    declare counters: HexId[]
    declare ranges: RangeProduct[]

    constructor(data: Countryside) {
        super(data, CountrysideValidator)
    }

    // A snapshot: take a new one after changing anything.
    survey(): Land {
        return new Land(this)
    }

    citiesOf(playerId: string): MapCity[] {
        return this.cities.filter((city) => city.playerId === playerId)
    }

    producersOf(playerId: string): Producer[] {
        return this.producers.filter((producer) => producer.playerId === playerId)
    }

    producer(id: string): Producer {
        const producer = this.producers.find((candidate) => candidate.id === id)
        assertExists(producer, `No producer ${id}`)
        return producer
    }

    fisheriesLeft(): number {
        const built = this.producers.filter(({ kind }) => kind === ProducerKind.Fishery).length
        return FISHERY_SUPPLY - built
    }

    pollute(hexes: readonly HexId[]) {
        this.polluted = [...new Set([...this.polluted, ...hexes])]
        this.cover(hexes)
    }

    clean(hexes: readonly HexId[]) {
        this.polluted = this.polluted.filter((hex) => !hexes.includes(hex))
    }

    clear(hexes: readonly HexId[]) {
        this.cleared = [...new Set([...this.cleared, ...hexes])]
    }

    // A counter is taken away unseen when anything covers its hex (the designer).
    cover(hexes: readonly HexId[]) {
        this.counters = this.counters.filter((hex) => !hexes.includes(hex))
    }
}
