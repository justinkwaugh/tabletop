import { describe, expect, it } from 'vitest'
import { facingAlong, parseSquare as sq } from '@tabletop/amazons'
import { boardView, quarterTurnsOf } from './view.js'
import { amazonHeading, ARROW_HEADINGS, arrowHeading } from './looks.js'

describe('An amazon on screen', () => {
    it('faces right towards J, and away up the board towards the tenth rank, as White sees it', () => {
        const view = boardView(false, 0)
        expect(amazonHeading(view, facingAlong(sq('D4'), sq('H4')))).toBe(0)
        expect(amazonHeading(view, facingAlong(sq('D4'), sq('D8')))).toBe(6)
        expect(amazonHeading(view, facingAlong(sq('D4'), sq('D1')))).toBe(2)
        expect(amazonHeading(view, facingAlong(sq('D4'), sq('A1')))).toBe(3)
    })

    it('turns with the board', () => {
        const view = boardView(false, 1)
        expect(amazonHeading(view, facingAlong(sq('D4'), sq('H4')))).toBe(2)
        expect(amazonHeading(view, facingAlong(sq('D4'), sq('D8')))).toBe(0)
    })

    it('is leaned back towards by her arrow, in every view', () => {
        const shots = [
            ['D4', 'H4'],
            ['D4', 'G7'],
            ['D4', 'D9'],
            ['D4', 'A7'],
            ['D4', 'A4'],
            ['D4', 'A1'],
            ['D4', 'D1'],
            ['D4', 'G1']
        ]
        for (const flat of [false, true]) {
            for (const turns of [0, 1, 2, 3]) {
                const view = boardView(flat, quarterTurnsOf(turns))
                for (const [from, to] of shots) {
                    const { dx, dy } =
                        ARROW_HEADINGS[arrowHeading(view, facingAlong(sq(from), sq(to)))]
                    const shooter = view.centre(sq(from))
                    const struck = view.centre(sq(to))
                    const x = shooter.x - struck.x
                    const y = (shooter.y - struck.y) / view.tilt
                    const far = Math.max(Math.abs(x), Math.abs(y))
                    expect(Math.round(dx)).toBeCloseTo(x / far)
                    expect(Math.round(dy)).toBeCloseTo(y / far)
                }
            }
        }
    })
})

describe('The arrow on her string', () => {
    it('is where her drawing puts it', async () => {
        const { NOCKED_ARROW: drawn } = await import('./art/amazonDesigns.js')
        const { FLAT_AMAZON } = await import('./art/catalog.js')
        const { NOCKED_ARROW: copy, FLAT_GROWTH } = await import('./nockedArrow.js')
        expect(copy.middle.x).toBeCloseTo(drawn.middle.x, 3)
        expect(copy.middle.y).toBeCloseTo(drawn.middle.y, 3)
        expect(copy.middle.z).toBeCloseTo(drawn.middle.z, 3)
        expect(FLAT_GROWTH).toBe(FLAT_AMAZON)
    })
})
