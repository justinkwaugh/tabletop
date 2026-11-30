import { describe, expect, it } from 'vitest'
import {
    ALL_PIECES,
    pieceColor,
    pieceSize,
    PyramidColor,
    PyramidSize,
    type StarSystem
} from '@tabletop/homeworlds'
import { bothMaps, tradesSwapped } from './stage.js'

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
