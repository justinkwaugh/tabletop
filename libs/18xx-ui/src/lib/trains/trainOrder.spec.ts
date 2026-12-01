import { describe, expect, it } from 'vitest'
import { TrainDepot } from '@tabletop/18xx'
import { inDepotOrder } from './trainOrder.js'

const distance = { measure: 'revenue-centers', maximum: 2 } as const
const depot = new TrainDepot({
    id: 'test',
    trains: [
        { id: '2', name: '2', price: 80, distance },
        { id: '4', name: '4', price: 180, distance },
        { id: '3/5', name: '3/5', price: 160, distance },
        { id: 'P', name: 'P', price: 0, distance }
    ],
    supply: [
        { definitionId: '2', count: 3 },
        { definitionId: '4', variantDefinitionIds: ['3/5'], count: 2 }
    ],
    assignedTrains: [{ id: 'P1', definitionId: 'P' }]
})

describe('inDepotOrder', () => {
    it('lists trains as the depot chart does, keeping same-kind trains in place', () => {
        const trains = [
            { id: 'a', definitionId: '2' },
            { id: 'b', definitionId: '3/5' },
            { id: 'c', definitionId: '2' },
            { id: 'd', definitionId: '4' }
        ]
        expect(inDepotOrder(depot, trains).map((train) => train.id)).toEqual(['a', 'c', 'b', 'd'])
    })

    it('puts trains outside the supply after it', () => {
        const trains = [
            { id: 'p', definitionId: 'P' },
            { id: 'a', definitionId: '4' }
        ]
        expect(inDepotOrder(depot, trains).map((train) => train.id)).toEqual(['a', 'p'])
    })
})
