import { describe, expect, it } from 'vitest'
import { Facing, PyramidSize } from '@tabletop/card-territory'
import { cardLayout } from './geometry.js'
import { footprintOf, LayoutMemory } from './placement.js'
import { hiddenMost } from './slots.js'
import { poseOfFacing } from './poses.js'

const { Small, Medium, Large } = PyramidSize
const layout = cardLayout(true, false)
const card = { across: layout.shape.short, deep: layout.shape.short }
const roomOf = (size: PyramidSize) => footprintOf(size, poseOfFacing(Facing.Up), layout.pieceScale)
const keepOffFor = (count: number) => ({ rises: Array.from({ length: count }, () => 1.3) })

// A card's pyramids by id and size, laid out in turn as the board shows them.
function shown(memory: LayoutMemory, pyramids: readonly (readonly [number, PyramidSize])[]) {
    return memory.offsets(
        '0,0',
        pyramids.map(([id]) => id),
        card,
        pyramids.map(([, size]) => roomOf(size)),
        keepOffFor(pyramids.length),
        true
    )
}

describe('a pyramid replaced on its card', () => {
    it('stays where the old one stood when it is no larger', () => {
        for (const size of [Small, Medium, Large]) {
            const memory = new LayoutMemory()
            const was = shown(memory, [[1, Large]])
            expect(shown(memory, [[2, size]])).toEqual(was)
        }
    })

    it('leaves the others where they stood, and is not left mostly hidden', () => {
        const SIZES = [Small, Medium, Large]
        for (const a of SIZES)
            for (const b of SIZES)
                for (const c of [undefined, ...SIZES])
                    for (const to of SIZES) {
                        if (to >= a) continue
                        const others: (readonly [number, PyramidSize])[] = c
                            ? [
                                  [2, b],
                                  [3, c]
                              ]
                            : [[2, b]]
                        for (const at of others.map((_, index) => index).concat(others.length)) {
                            const memory = new LayoutMemory()
                            const was = shown(memory, others.toSpliced(at, 0, [1, a]))
                            const now = shown(memory, others.toSpliced(at, 0, [9, to]))
                            expect(now).toEqual(was)
                            const sizes = others.toSpliced(at, 0, [9, to]).map(([, size]) => size)
                            const hidden = hiddenMost(
                                sizes.map(roomOf),
                                keepOffFor(sizes.length),
                                now
                            )
                            expect(hidden).toBeLessThan(0.5)
                        }
                    }
    })

    it('comes out from behind a larger one that would hide it', () => {
        // A strip of a card, too shallow and narrow for the two to stand clear of each other.
        const strip = { across: 70, deep: 80 }
        const memory = new LayoutMemory()
        const lay = (id: number, size: PyramidSize) =>
            memory.offsets(
                '0,0',
                [id, 2],
                strip,
                [roomOf(size), roomOf(Large)],
                keepOffFor(2),
                true
            )
        const hidden = (offsets: ReturnType<typeof lay>) =>
            hiddenMost([roomOf(Small), roomOf(Large)], keepOffFor(2), offsets)
        const was = lay(1, Large)
        expect(hidden(was)).toBeGreaterThan(0.4)
        const now = lay(9, Small)
        expect(hidden(now)).toBeLessThan(hidden(was))
    })

    it('grows where it stands, alone or beside another', () => {
        for (const size of [Small, Medium])
            for (const others of [[], [[2, Small]], [[2, Medium]], [[2, Large]]] as const) {
                const memory = new LayoutMemory()
                const was = shown(memory, [[1, size], ...others])
                expect(shown(memory, [[9, size + 1], ...others])).toEqual(was)
            }
    })

    it('moves the pyramids of a full card no further than one growing needs', () => {
        for (const size of [Small, Medium])
            for (const b of [Small, Medium, Large])
                for (const c of [Small, Medium, Large]) {
                    const memory = new LayoutMemory()
                    const was = shown(memory, [
                        [1, size],
                        [2, b],
                        [3, c]
                    ])
                    const now = shown(memory, [
                        [9, size + 1],
                        [2, b],
                        [3, c]
                    ])
                    now.forEach((at, index) => {
                        const from = was[index] ?? at
                        expect(Math.hypot(at.x - from.x, at.y - from.y)).toBeLessThan(25)
                        const { across, deep } = roomOf([size + 1, b, c][index] ?? size)
                        expect(Math.abs(at.x) + across / 2).toBeLessThan(card.across / 2 + 1)
                        expect(Math.abs(at.y) + deep / 2).toBeLessThan(card.deep / 2 + 1)
                    })
                }
    })
})
