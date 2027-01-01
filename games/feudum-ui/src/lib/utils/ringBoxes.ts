import type { BoundingBox } from '@tabletop/common'
import { unionOfBoxes } from '$lib/model/packedChips.js'
import { grownBy, meets } from '$lib/model/boxes.js'

export interface RingRoom {
    /** In board units. */
    readonly inner: BoundingBox
    readonly outer: BoundingBox
    readonly round: boolean
}

export function ringRound(pieces: readonly BoundingBox[], gap: number, least: number): RingRoom {
    const inner = unionOfBoxes(pieces)
    const round = pieces.length === 1
    const by = round ? Math.max(gap, (least - Math.max(inner.width, inner.height)) / 2) : gap
    return { inner, outer: grownBy(inner, by), round }
}

interface Span {
    readonly from: number
    readonly to: number
}

const across = ({ x, width }: BoundingBox): Span => ({ from: x, to: x + width })
const down = ({ y, height }: BoundingBox): Span => ({ from: y, to: y + height })
const between = (a: Span, b: Span) => Math.max(a.from - b.to, b.from - a.to)

function cut(outer: Span, inner: Span, other: Span): Span {
    return inner.to <= other.from
        ? { from: outer.from, to: Math.min(outer.to, (inner.to + other.from) / 2) }
        : { from: Math.max(outer.from, (inner.from + other.to) / 2), to: outer.to }
}

function cutBack(ring: RingRoom, other: BoundingBox): RingRoom {
    const { inner, outer } = ring
    const side = between(across(inner), across(other)) >= between(down(inner), down(other))
    const x = side ? cut(across(outer), across(inner), across(other)) : across(outer)
    const y = side ? down(outer) : cut(down(outer), down(inner), down(other))
    const box = { x: x.from, y: y.from, width: x.to - x.from, height: y.to - y.from }
    return { ...ring, outer: ring.round ? circleIn(inner, box) : box }
}

function circleIn(piece: BoundingBox, box: BoundingBox): BoundingBox {
    const x = piece.x + piece.width / 2
    const y = piece.y + piece.height / 2
    const reach = Math.min(x - box.x, box.x + box.width - x, y - box.y, box.y + box.height - y)
    return { x: x - reach, y: y - reach, width: 2 * reach, height: 2 * reach }
}

export function keptApart(rings: readonly RingRoom[]): readonly RingRoom[] {
    const apart: RingRoom[] = []
    for (const ring of rings) {
        let next = ring
        for (let index = apart.length - 1; index >= 0; index -= 1) {
            const other = apart[index]
            if (meets(next.inner, other.inner)) {
                next = {
                    inner: unionOfBoxes([next.inner, other.inner]),
                    outer: unionOfBoxes([next.outer, other.outer]),
                    round: false
                }
                apart.splice(index, 1)
            } else if (meets(next.outer, other.outer)) {
                apart[index] = cutBack(other, next.inner)
                next = cutBack(next, other.inner)
            }
        }
        apart.push(next)
    }
    return apart
}
