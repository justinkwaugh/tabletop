// @vitest-environment node
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { anasPaintOf as paintOf } from '$lib/testing/fakePaint.js'
import { PawnSize } from '$lib/utils/boardGeometry.js'
import PieceArt from './PieceArt.svelte'

function picturesOf(dim: boolean) {
    const piece = {
        kind: 'pawn',
        playerId: 'p1',
        n: 1,
        character: 'farmer',
        vessel: 'ship',
        drunk: false
    } as const
    const { body } = render(PieceArt, { props: { piece, paintOf, dim } })
    return [...body.matchAll(/<svg[^>]*>/g)].map(([tag]) => {
        const read = (name: string) => Number(new RegExp(`\\s${name}="([-\\d.]+)"`).exec(tag)?.[1])
        return { x: read('x'), y: read('y'), width: read('width'), height: read('height') }
    })
}

describe('R-4.2.2 Contract, Drawn in code: a pawn on its vessel', () => {
    for (const [name, dim] of [
        ['at rest', false],
        ['dimmed', true]
    ] as const) {
        it(`${name}, it stands 12 units over its place, on a vessel 42 wide whose top is 1 under it, so over two fifths of the vessel shows`, () => {
            const [vessel, pawn] = picturesOf(dim)
            expect(vessel).toEqual({ x: -21, y: 1, width: 42, height: 28 })
            expect(pawn).toEqual({
                x: -PawnSize / 2,
                y: -PawnSize / 2 - 12,
                width: PawnSize,
                height: PawnSize
            })
            const shown = vessel.y + vessel.height - pawn.y - pawn.height
            expect(shown / vessel.height).toBeGreaterThan(0.4)
        })
    }
})
