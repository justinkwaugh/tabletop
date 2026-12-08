import { describe, expect, it } from 'vitest'
import {
    ALL_PIECES,
    pieceColor,
    pieceSize,
    PyramidColor,
    PyramidSize,
    type StarSystem
} from '@tabletop/homeworlds'
import { bothMaps, mapGrows, ringDashLength, tradesSwapped } from './stage.js'
import { TILTED_VIEW } from './view.js'

const piece = (color: PyramidColor, size: PyramidSize, copy = 0) =>
    ALL_PIECES.filter((id) => pieceColor(id) === color && pieceSize(id) === size)[copy]!

const green = piece(PyramidColor.Green, PyramidSize.Large)
const red = piece(PyramidColor.Red, PyramidSize.Large)
const smallRed = piece(PyramidColor.Red, PyramidSize.Small)
const star = piece(PyramidColor.Blue, PyramidSize.Medium)

const home = (ships: StarSystem['ships']): StarSystem => ({ id: 1, stars: [star], ships })
const ship = (id: number, ownerId = 'a') => ({ piece: id, ownerId })

describe('room made for a trade', () => {
    it('stands the ship traded for in place of the one traded', () => {
        const before = [home([ship(green)])]
        const after = [home([ship(red)])]
        const room = tradesSwapped(before, after, bothMaps(before, after))
        expect(room[0]!.ships).toEqual([ship(red)])
    })

    it('stands the ship traded for where the one traded stood among ships of its size', () => {
        const [first, second] = [0, 1].map((copy) =>
            piece(PyramidColor.Green, PyramidSize.Small, copy)
        )
        const before = [home([ship(first!), ship(second!)])]
        const after = [home([ship(smallRed), ship(second!)])]
        const room = tradesSwapped(before, after, bothMaps(before, after))
        expect(room[0]!.ships).toEqual([ship(smallRed), ship(second!)])
    })

    it('keeps both ships when the new one is of another size', () => {
        const before = [home([ship(green)])]
        const after = [home([ship(smallRed)])]
        const room = tradesSwapped(before, after, bothMaps(before, after))
        expect(room[0]!.ships).toEqual([ship(green), ship(smallRed)])
    })

    it('keeps both ships when the new one is another player’s', () => {
        const before = [home([ship(green)])]
        const after = [home([ship(red, 'b')])]
        const room = tradesSwapped(before, after, bothMaps(before, after))
        expect(room[0]!.ships).toEqual([ship(green), ship(red, 'b')])
    })

    it('keeps a ship that only moves to another system', () => {
        const away: StarSystem = { id: 2, stars: [smallRed], ships: [] }
        const before = [home([ship(green)]), away]
        const after = [home([]), { ...away, ships: [ship(green)] }]
        const room = tradesSwapped(before, after, bothMaps(before, after))
        expect(room).toEqual(bothMaps(before, after))
    })
})

describe('room made for a capture', () => {
    it('stands the ship captured only with its captor', () => {
        const before = [home([ship(green), ship(smallRed, 'b')])]
        const after = [home([ship(green), ship(smallRed)])]
        expect(bothMaps(before, after)[0]!.ships).toEqual([ship(green), ship(smallRed)])
    })

    it('does not grow the map', () => {
        const before = [home([ship(green), ship(smallRed, 'b')])]
        const after = [home([ship(green), ship(smallRed)])]
        expect(mapGrows(before, bothMaps(before, after))).toBe(false)
    })
})

describe('whether room grows the map', () => {
    it('grows for a ship built', () => {
        const before = [home([ship(green)])]
        const after = [home([ship(green), ship(smallRed)])]
        expect(mapGrows(before, bothMaps(before, after))).toBe(true)
    })

    it('grows for a system discovered', () => {
        const before = [home([ship(green)])]
        const after = [...before, { id: 2, stars: [smallRed], ships: [] }]
        expect(mapGrows(before, bothMaps(before, after))).toBe(true)
    })

    it('does not grow for a ship sacrificed', () => {
        const before = [home([ship(green), ship(smallRed)])]
        const after = [home([ship(green)])]
        expect(mapGrows(before, bothMaps(before, after))).toBe(false)
    })

    it('does not grow for a trade swapped in place', () => {
        const before = [home([ship(green)])]
        const after = [home([ship(red)])]
        expect(mapGrows(before, tradesSwapped(before, after, bothMaps(before, after)))).toBe(false)
    })
})

describe('a dashed ring', () => {
    it('is as long as whole dashes, to the nearest one', () => {
        // 100 across and 75 deep on screen, 350 round: 29 dashes of 12.
        const square = [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 100 },
            { x: 0, y: 100 }
        ]
        expect(ringDashLength(TILTED_VIEW, square, 12)).toBe(348)
    })
})
