import * as Type from 'typebox'
import { BuildingType } from '../components/buildings.js'
import { Good, GoodCounts, addGoods, noGoods } from '../components/goods.js'
import { Saint } from '../components/saints.js'
import { FORCED_LABOUR_TAKES } from '../components/setup.js'
import { ProducerKind, type Producer } from './countryside.js'
import type { HydratedAntiquityGameState } from './gameState.js'
import { HexId } from './hexes.js'

export type ProducerHarvest = Type.Static<typeof ProducerHarvest>
export const ProducerHarvest = Type.Object({
    producerId: Type.String(),
    kind: Type.Enum(ProducerKind),
    good: Type.Enum(Good),
    hexes: Type.Array(HexId),
    gained: Type.Integer(),
    finished: Type.Boolean()
})

export type PlayerHarvest = Type.Static<typeof PlayerHarvest>
export const PlayerHarvest = Type.Object({
    playerId: Type.String(),
    goods: GoodCounts,
    producers: Type.Array(ProducerHarvest),
    fish: Type.Integer(),
    forced: Type.Boolean()
})

export type HarvestReport = Type.Static<typeof HarvestReport>
export const HarvestReport = Type.Object({ players: Type.Array(PlayerHarvest) })

export function mayOrderHarvest(producer: Producer): boolean {
    return loose(producer).length > 1
}

// A fishery's man stands on shore, so all its goods are free.
export function loose(producer: Producer): HexId[] {
    return producer.stock.filter((hex) => hex !== producer.hex)
}

export function harvestOrderProblem(
    producer: Producer,
    playerId: string,
    order: readonly HexId[]
): string | undefined {
    if (producer.playerId !== playerId) return 'That is not your producer'
    if (new Set(order).size < order.length) return 'Choose each hex once'
    const free = loose(producer)
    return order.every((hex) => free.includes(hex))
        ? undefined
        : 'Choose among its goods, except the one under the man'
}

type Wishes = { mine: ReadonlySet<HexId>; rivals: readonly ReadonlySet<HexId>[] }

// Our reading: without other orders a producer first frees the hexes its player can use and rivals
// cannot (rulings.md).
export function harvestSequence(producer: Producer, { mine, rivals }: Wishes): HexId[] {
    const wanted = (producer.order ?? []).filter((hex) => producer.stock.includes(hex))
    const use = (hex: HexId) => {
        const shared = rivals.some((zone) => zone.has(hex))
        if (mine.has(hex)) return shared ? 1 : 0
        return shared ? 3 : 2
    }
    const rest = loose(producer)
        .filter((hex) => !wanted.includes(hex))
        .toSorted((a, b) => use(a) - use(b))
    const last = producer.stock.filter((hex) => hex === producer.hex)
    return [...wanted, ...rest, ...last]
}

export function harvest(state: HydratedAntiquityGameState): HarvestReport {
    const { countryside } = state
    const land = countryside.survey()
    const zones = new Map(
        state.players.map(({ playerId }) => [playerId, state.zone(playerId, land)])
    )
    const players = state.contenders().map((player): PlayerHarvest => {
        const { playerId, estate } = player
        const forced = estate.works(BuildingType.ForcedLabour)
        const wishes = {
            mine: zones.get(playerId) ?? new Set<HexId>(),
            rivals: [...zones].filter(([id]) => id !== playerId).map(([, zone]) => zone)
        }
        const goods = noGoods()
        const producers = countryside.producersOf(playerId).map((producer): ProducerHarvest => {
            const takes = forced ? FORCED_LABOUR_TAKES : 1
            const hexes = harvestSequence(producer, wishes).slice(0, takes)
            const gained = forced ? hexes.length - 1 : hexes.length
            producer.stock = producer.stock.filter((hex) => !hexes.includes(hex))
            goods[producer.good] += gained
            const { id: producerId, kind, good } = producer
            const finished = producer.stock.length === 0
            return { producerId, kind, good, hexes, gained, finished }
        })
        const fish = estate.hasGiftOf(Saint.Giorgio) ? state.cathedralsBuilt : 0
        goods[Good.Fish] += fish
        addGoods(estate.goods, goods)
        return { playerId, goods, producers, fish, forced }
    })
    countryside.producers = countryside.producers.filter(({ stock }) => stock.length > 0)
    return { players }
}
