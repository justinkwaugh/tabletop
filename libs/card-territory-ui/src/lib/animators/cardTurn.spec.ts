import { describe, expect, it } from 'vitest'
import { boardView } from '../board/view.js'
import { turningCard } from './cardTurn.js'

function matrixOf(transform: string): number[] {
    const inner = /matrix\(([^)]*)\)/.exec(transform)?.[1] ?? ''
    return inner.split(' ').map(Number)
}

describe('A card turned over', () => {
    for (const flat of [false, true]) {
        for (const turn of [0, 90]) {
            const view = boardView(flat)
            const at = (share: number) =>
                turningCard({ turn, short: 140 }, share * Math.PI, 0, view)

            it(`starts and ends lying as the board draws it, ${flat ? 'flat' : 'tilted'}, turned ${turn}`, () => {
                const radians = (turn * Math.PI) / 180
                const lying = [
                    Math.cos(radians),
                    Math.sin(radians) * view.tilt,
                    -Math.sin(radians),
                    Math.cos(radians) * view.tilt
                ]
                const first = matrixOf(at(0).card)
                const last = matrixOf(at(1).card)
                lying.forEach((value, index) => {
                    expect(first[index]).toBeCloseTo(value, 3)
                    // Over about its long side: that side stays where it was, the other is reversed.
                    expect(last[index]).toBeCloseTo(index < 2 ? -value : value, 3)
                })
            })

            it(`shows one side then the other, once, ${flat ? 'flat' : 'tilted'}, turned ${turn}`, () => {
                const sides = Array.from({ length: 101 }, (_, step) => at(step / 100).up)
                expect(sides[0]).toBe(true)
                expect(sides.at(-1)).toBe(false)
                expect(
                    sides.filter((up, index) => index > 0 && up !== sides[index - 1])
                ).toHaveLength(1)
            })
        }
    }
})
