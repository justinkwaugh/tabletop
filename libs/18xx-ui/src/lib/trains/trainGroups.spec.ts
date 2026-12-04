import { describe, expect, it } from 'vitest'
import { attachedStockPrefix, trainGroups } from './trainGroups.js'

describe('trainGroups', () => {
    it('counts each kind of train in the order it first appears', () => {
        expect(trainGroups(['2', '2', '3', '2'])).toEqual([
            { definitionId: '2', count: 3 },
            { definitionId: '3', count: 1 }
        ])
    })

    it('keeps a train that ran with rolling stock attached apart, with its stock', () => {
        expect(trainGroups(['2R', '4', '2R'], [undefined, undefined, ['tender']])).toEqual([
            { definitionId: '2R', count: 1 },
            { definitionId: '4', count: 1 },
            { definitionId: '2R', count: 1, attachedDefinitionIds: ['tender'] }
        ])
    })
})

describe('attachedStockPrefix', () => {
    it('joins stock with a plus unless its name leads with one', () => {
        expect(attachedStockPrefix('Pullman')).toBe('+')
        expect(attachedStockPrefix('+1')).toBe('')
    })
})
