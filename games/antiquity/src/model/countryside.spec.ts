import { describe, expect, it } from 'vitest'
import { Good } from '../components/goods.js'
import { countrysideOf } from '../testing/position.js'
import { ProducerKind, type HydratedCountryside } from './countryside.js'
import { harvestSequence } from './harvest.js'
import type { HexId } from './hexes.js'
import {
    placeProducer,
    producerSites,
    siteProblem,
    stockFor,
    type ProducerOrder
} from './producers.js'
import { settledHexes, zoneFrom, type Reach } from './zone.js'

// Tile 2 alone. A strait runs down column 1 and is bridged by the hexes 1,0 and 1,1.
//   q=-2: F M M M F F S  from r=-2     q=0: G G G F F M M F S  from r=-4
//   q=-1: G M M M M F F S from r=-3    q=1: S S S S m F S S    from r=-4
//                                      q=2: F G F F G F F      from r=-4
function island(): HydratedCountryside {
    return countrysideOf([{ tileId: '2', rotation: 0, center: { q: 0, r: 0 } }])
}

const walking: Reach = { steps: 2, sails: false }

function zoneAt(countryside: HydratedCountryside, reach = walking): Set<HexId> {
    return zoneFrom(countryside.survey(), settledHexes(countryside, 'ann'), reach)
}

describe('zone of control', () => {
    it('reaches two steps over land, never over water', () => {
        const countryside = island()
        countryside.inns.push({ playerId: 'ann', hex: '0,-3' })
        const zone = zoneAt(countryside)
        expect(zone.has('0,-1')).toBe(true)
        expect(zone.has('0,0')).toBe(false)
        expect(zone.has('1,-3')).toBe(false)
        expect(zone.has('2,-4')).toBe(false)
        expect(zone.has('0,-3')).toBe(false)
        expect(zoneAt(countryside, { steps: 3, sails: false }).has('0,0')).toBe(true)
    })

    it('adds the water beside a city or inn and its whole coast with a harbour', () => {
        const countryside = island()
        countryside.inns.push({ playerId: 'ann', hex: '0,-3' })
        const zone = zoneAt(countryside, { steps: 2, sails: true })
        expect(['1,-4', '1,-1', '2,-4', '2,-2', '1,0'].every((hex) => zone.has(hex))).toBe(true)
        expect(zone.has('3,-4')).toBe(false)
        expect(zone.has('1,2')).toBe(false)
    })

    it('has no use for a harbour away from the water', () => {
        const countryside = island()
        countryside.inns.push({ playerId: 'ann', hex: '-2,0' })
        expect(zoneAt(countryside, { steps: 2, sails: true })).toEqual(zoneAt(countryside))
    })

    it('passes through the cities and inns of others without counting their hexes', () => {
        const countryside = island()
        countryside.inns.push({ playerId: 'ann', hex: '0,-3' })
        countryside.inns.push({ playerId: 'ben', hex: '0,-2' })
        const zone = zoneAt(countryside)
        expect(zone.has('0,-2')).toBe(false)
        expect(zone.has('0,-1')).toBe(true)
    })
})

describe('producers', () => {
    function erect(countryside: HydratedCountryside, order: ProducerOrder, playerId = 'ann') {
        return placeProducer(countryside, countryside.survey(), playerId, order)
    }

    it('cuts the forest around the man and leaves grass', () => {
        const countryside = island()
        const order = { kind: ProducerKind.Woodcutter, good: Good.Wood, hex: '0,0' }
        expect(new Set(erect(countryside, order).stock)).toEqual(new Set(['0,0', '0,-1']))
        const land = countryside.survey()
        expect(land.isPolluted('0,0')).toBe(false)
        expect(stockFor(land, ProducerKind.Farm, '0,0')).toEqual([])
        countryside.producers = []
        expect(stockFor(countryside.survey(), ProducerKind.Farm, '0,0')).toContain('0,-1')
    })

    it('takes nothing that belongs to a neighbor (figure 7)', () => {
        const countryside = island()
        erect(countryside, { kind: ProducerKind.Farm, good: Good.Grain, hex: '0,-4' })
        expect(countryside.survey().isPolluted('0,-3')).toBe(true)
        expect(stockFor(countryside.survey(), ProducerKind.Farm, '0,-2')).toEqual(['0,-2'])
    })

    it('gives a mountain range one product for the whole game', () => {
        const countryside = island()
        const everywhere = new Set(countryside.survey().map.hexes.keys())
        erect(countryside, { kind: ProducerKind.Mine, good: Good.Gold, hex: '-2,-1' })
        countryside.producers = []
        const mine = (hex: HexId, good: Good) =>
            siteProblem(countryside, countryside.survey(), everywhere, {
                kind: ProducerKind.Mine,
                good,
                hex
            })
        expect(mine('-1,1', Good.Stone)).toMatch(/gold/)
        expect(mine('-1,1', Good.Gold)).toBeUndefined()
        expect(mine('0,1', Good.Stone)).toMatch(/gold/)
    })

    it('fishes all clean water beside its two hexes (figure 5)', () => {
        const countryside = island()
        countryside.pollute(['0,-3', '1,-3'])
        const land = countryside.survey()
        const stock = stockFor(land, ProducerKind.Fishery, '0,-3', '0,-2')
        expect(new Set(stock)).toEqual(new Set(['1,-4', '1,-2']))
        expect(stockFor(land, ProducerKind.Fishery, '0,-3', '-1,-3')).toEqual([])
        const sites = producerSites(land, new Set(['0,-3']), ProducerKind.Fishery)
        expect(sites.map(({ second }) => second).toSorted()).toEqual(['0,-2', '0,-4'])
        const { stock: caught } = erect(countryside, {
            kind: ProducerKind.Fishery,
            good: Good.Pearls,
            hex: '0,-3',
            second: '0,-2'
        })
        expect(caught.every((hex) => countryside.survey().isPolluted(hex))).toBe(true)
        expect(countryside.survey().isFree('0,-2')).toBe(false)
    })

    it('harvests the good under the man last, and the hexes its player asked for first', () => {
        const countryside = island()
        const producer = erect(countryside, {
            kind: ProducerKind.Mine,
            good: Good.Stone,
            hex: '-2,0'
        })
        const nobody = { mine: new Set<HexId>(), rivals: [] }
        expect(harvestSequence(producer, nobody).at(-1)).toBe('-2,0')
        const wanted = producer.stock.at(-1) ?? ''
        producer.order = [wanted]
        expect(harvestSequence(producer, nobody)[0]).toBe(wanted)
        expect(harvestSequence(producer, nobody)).toHaveLength(producer.stock.length)
    })

    it('frees first what its player can use and rivals cannot', () => {
        const countryside = island()
        const producer = erect(countryside, {
            kind: ProducerKind.Mine,
            good: Good.Stone,
            hex: '-2,0'
        })
        const [, shared, mine, theirs] = producer.stock
        const sequence = harvestSequence(producer, {
            mine: new Set([mine, shared]),
            rivals: [new Set([shared, theirs])]
        })
        expect(sequence.slice(0, 2)).toEqual([mine, shared])
        expect(sequence.at(-2)).toBe(theirs)
    })
})
