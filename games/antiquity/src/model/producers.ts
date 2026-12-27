import { assertExists } from '@tabletop/common'
import { BuildingType } from '../components/buildings.js'
import type { Cost } from '../components/costs.js'
import { Good } from '../components/goods.js'
import { Terrain } from '../components/tiles.js'
import { ProducerKind, type HydratedCountryside, type Producer } from './countryside.js'
import type { HydratedEstate } from './estate.js'
import type { HexId } from './hexes.js'
import type { Land } from './land.js'

export const PRODUCER_KINDS = Object.values(ProducerKind)

const PRODUCTS: Record<ProducerKind, readonly Good[]> = {
    [ProducerKind.Woodcutter]: [Good.Wood],
    [ProducerKind.Farm]: [Good.Grain, Good.Olives, Good.Sheep, Good.Wine],
    [ProducerKind.Mine]: [Good.Stone, Good.Gold],
    [ProducerKind.Fishery]: [Good.Fish, Good.Pearls, Good.Dye]
}

const GROUND: Record<Exclude<ProducerKind, ProducerKind.Fishery>, Terrain> = {
    [ProducerKind.Woodcutter]: Terrain.Forest,
    [ProducerKind.Farm]: Terrain.Grass,
    [ProducerKind.Mine]: Terrain.Mountain
}

export function productsOf(kind: ProducerKind): readonly Good[] {
    return PRODUCTS[kind]
}

export function producerCost(kind: ProducerKind): Cost {
    return kind === ProducerKind.Farm ? {} : { wood: 1 }
}

export function seedPayment(kind: ProducerKind, good: Good, freeSeed: boolean): Good[] {
    if (kind !== ProducerKind.Farm) return [Good.Wood]
    return freeSeed ? [] : [good]
}

export function hasFreeSeed(estate: HydratedEstate, seedUsed: boolean): boolean {
    return estate.works(BuildingType.Biology) && !seedUsed
}

function isOpen(land: Land, hex: HexId, ground: Terrain): boolean {
    return land.terrain(hex) === ground && land.isEmpty(hex)
}

function openWater(land: Land, hex: HexId): HexId[] {
    return land.adjacent(hex).filter((next) => land.isSea(next) && !land.isPolluted(next))
}

function isShore(land: Land, hex: HexId): boolean {
    return !land.isSea(hex) && land.isFree(hex) && openWater(land, hex).length > 0
}

export function stockFor(land: Land, kind: ProducerKind, hex: HexId, second?: HexId): HexId[] {
    if (!land.has(hex)) return []
    if (kind === ProducerKind.Fishery) {
        if (second === undefined || !land.adjacent(hex).includes(second)) return []
        if (!isShore(land, hex) || !isShore(land, second)) return []
        return [...new Set([...openWater(land, hex), ...openWater(land, second)])]
    }
    const ground = GROUND[kind]
    if (second !== undefined || !isOpen(land, hex, ground)) return []
    return [hex, ...land.adjacent(hex).filter((next) => isOpen(land, next, ground))]
}

export type ProducerSite = { hex: HexId; second?: HexId; stock: HexId[] }

export function producerSites(land: Land, zone: ReadonlySet<HexId>, kind: ProducerKind) {
    if (kind === ProducerKind.Fishery) return fisherySites(land, zone)
    return [...zone].flatMap((hex): ProducerSite[] => {
        const stock = stockFor(land, kind, hex)
        return stock.length > 0 ? [{ hex, stock }] : []
    })
}

// Only one of a fishery's two hexes has to lie in the zone of control.
function fisherySites(land: Land, zone: ReadonlySet<HexId>): ProducerSite[] {
    return [...zone].flatMap((hex) =>
        isShore(land, hex)
            ? land.adjacent(hex).flatMap((second): ProducerSite[] => {
                  if (zone.has(second) && second < hex) return []
                  const stock = stockFor(land, ProducerKind.Fishery, hex, second)
                  return stock.length > 0 ? [{ hex, second, stock }] : []
              })
            : []
    )
}

export function rangeProduct(
    countryside: HydratedCountryside,
    land: Land,
    hex: HexId
): Good | undefined {
    const range = land.map.rangeOf(hex)
    return countryside.ranges.find((claimed) => claimed.range === range)?.good
}

export type ProducerOrder = { kind: ProducerKind; good: Good; hex: HexId; second?: HexId }

export function siteProblem(
    countryside: HydratedCountryside,
    land: Land,
    zone: ReadonlySet<HexId>,
    { kind, good, hex, second }: ProducerOrder
): string | undefined {
    if (!PRODUCTS[kind].includes(good)) return `A ${kind} does not produce ${good}`
    const inZone = zone.has(hex) || (second !== undefined && zone.has(second))
    if (!inZone) return 'That is outside your zone of control'
    if (stockFor(land, kind, hex, second).length === 0) return `A ${kind} cannot be built there`
    if (kind === ProducerKind.Fishery) {
        return countryside.fisheriesLeft() > 0 ? undefined : 'There are no fisheries left'
    }
    if (kind !== ProducerKind.Mine) return undefined
    const product = rangeProduct(countryside, land, hex)
    return product === undefined || product === good
        ? undefined
        : `These mountains produce ${product} for the rest of the game`
}

export function placeProducer(
    countryside: HydratedCountryside,
    land: Land,
    playerId: string,
    { kind, good, hex, second }: ProducerOrder
): Producer {
    const stock = stockFor(land, kind, hex, second)
    countryside.producersBuilt += 1
    const producer: Producer = {
        id: `producer-${countryside.producersBuilt}`,
        playerId,
        kind,
        good,
        hex,
        ...(second === undefined ? {} : { second }),
        stock
    }
    countryside.producers.push(producer)
    if (kind === ProducerKind.Woodcutter) countryside.clear(stock)
    else countryside.pollute(stock)
    countryside.cover([...stock, hex, ...(second === undefined ? [] : [second])])
    if (kind === ProducerKind.Mine && rangeProduct(countryside, land, hex) === undefined) {
        const range = land.map.rangeOf(hex)
        assertExists(range, 'A mine stands in a mountain range')
        countryside.ranges.push({ range, good })
    }
    return producer
}
