import type { BoundingBox } from '@tabletop/common'

/** In board units, from its chip's or cross's centre. */
export interface PressReach {
    readonly up: number
    readonly down: number
}

function apart(a: number, aSize: number, b: number, bSize: number): boolean {
    return a >= b + bSize || b >= a + aSize
}

export function pressReach(
    box: BoundingBox,
    want: number,
    others: readonly BoundingBox[],
    across: { readonly x: number; readonly width: number } = box
): PressReach {
    const half = box.height / 2
    const spare = Math.max(0, want - half)
    const beside = others.filter(({ x, width }) => !apart(x, width, across.x, across.width))
    const above = beside.map((other) => box.y - (other.y + other.height)).filter((gap) => gap >= 0)
    const below = beside.map((other) => other.y - (box.y + box.height)).filter((gap) => gap >= 0)
    return {
        up: half + Math.min(spare, ...above.map((gap) => gap / 2)),
        down: half + Math.min(spare, ...below.map((gap) => gap / 2))
    }
}

export function pressRight(
    cross: BoundingBox,
    want: number,
    others: readonly BoundingBox[]
): number {
    const half = cross.width / 2
    const gaps = others
        .filter(({ y, height }) => !apart(y, height, cross.y, cross.height))
        .map(({ x }) => x - (cross.x + cross.width))
        .filter((gap) => gap >= 0)
    return Math.min(want, ...gaps.map((gap) => half + gap / 2))
}
