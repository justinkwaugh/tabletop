import { describe, expect, it } from 'vitest'
import { besideDeck, deckBox, DeckClear, DeckWidth, lowestClear } from './writDeck.js'

const edges = (left: number, top: number, right: number, bottom: number) => ({
    left,
    top,
    right,
    bottom
})

describe('Contract, Animation plan: the writ deck', () => {
    const view = edges(0, 100, 1440, 700)
    const zoomRow = edges(8, 650, 140, 692)

    it('stands at the board’s lower left corner, its foot over the zoom row', () => {
        const box = deckBox(DeckWidth.desk, { board: edges(40, 110, 1400, 660), view, zoomRow })
        expect(box.left).toBe(40 + DeckClear)
        expect(box.top + box.height).toBe(zoomRow.top - DeckClear)
        expect(box.width).toBe(58)
    })

    it('stands at the board’s own foot where that is higher', () => {
        const box = deckBox(DeckWidth.desk, { board: edges(40, 110, 1400, 500), view, zoomRow })
        expect(box.top + box.height).toBe(500)
    })

    it('stands at the view’s corner where the board’s is off the view', () => {
        const box = deckBox(DeckWidth.phone, { board: edges(-300, 110, 900, 990), view })
        expect(box.left).toBe(view.left + DeckClear)
        expect(box.top + box.height).toBe(view.bottom - DeckClear)
    })

    it('a writ comes in level with it, from its right, clear of its side', () => {
        const box = deckBox(DeckWidth.desk, { board: view, view, zoomRow })
        const at = besideDeck(box)
        expect(at.y).toBe(box.top + box.height / 2)
        expect(at.x - box.width / 2).toBeGreaterThan(box.left + box.width)
        expect(lowestClear(at.x, box.width, [box])).toBeGreaterThanOrEqual(at.y - 0.001)
    })

    it('a writ over the zoom row or the deck stands clear above them', () => {
        const box = { left: 8, top: 650, width: 132, height: 42 }
        expect(lowestClear(70, 58, [box])).toBeLessThan(box.top - DeckClear)
        expect(lowestClear(400, 58, [box])).toBeGreaterThan(lowestClear(70, 58, [box]))
    })
})
