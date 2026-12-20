import { describe, expect, it } from 'vitest'
import { CraftsmanType, Resource } from '@tabletop/great-zimbabwe'
import { piecesAdded, type BoardPieces } from './boardChange.js'

const bare: BoardPieces = { monuments: [], craftsmen: [], resourceTiles: [], waterTiles: [] }

describe('the pieces a step lays on the map', () => {
    it('names a new monument whole and a raised one by the discs added, bottom first', () => {
        const from = { ...bare, monuments: [{ cell: '1,1', playerId: 'a', level: 1 }] }
        const to = {
            ...bare,
            monuments: [
                { cell: '1,1', playerId: 'a', level: 3 },
                { cell: '4,2', playerId: 'b', level: 1 }
            ]
        }
        expect(piecesAdded(from, to)).toEqual(['disc:1,1:2', 'disc:1,1:3', 'monument:4,2'])
        expect(piecesAdded(to, from)).toEqual([])
    })

    it('names the levels and pieces a step back takes away', () => {
        const before = { ...bare, monuments: [{ cell: '1,1', playerId: 'a', level: 2 }] }
        const after = { ...bare, monuments: [{ cell: '1,1', playerId: 'a', level: 3 }] }
        expect(piecesAdded(before, after)).toEqual(['disc:1,1:3'])
        expect(piecesAdded(after, before)).toEqual([])
        expect(piecesAdded(bare, before)).toEqual(['monument:1,1'])
    })

    it('names a craftsman by its id, a resource by its square and water by its first square', () => {
        const to: BoardPieces = {
            ...bare,
            craftsmen: [
                { id: 'c1', type: CraftsmanType.Potter, playerId: 'a', cell: '2,2', turned: false }
            ],
            resourceTiles: [{ cell: '5,5', resource: Resource.Clay }],
            waterTiles: [{ cells: ['7,1', '7,2'] }]
        }
        expect(piecesAdded(bare, to)).toEqual(['craftsman:c1', 'resource:5,5', 'water:7,1'])
        expect(piecesAdded(to, to)).toEqual([])
    })
})
