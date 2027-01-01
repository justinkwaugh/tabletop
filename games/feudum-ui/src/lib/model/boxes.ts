import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'

export const middleOf = ({ x, y, width, height }: BoundingBox): Point => ({
    x: x + width / 2,
    y: y + height / 2
})

export const boxAround = (
    { x, y }: Point,
    { width, height }: RectangleDimensions
): BoundingBox => ({
    x: x - width / 2,
    y: y - height / 2,
    width,
    height
})

export const squareAround = (centre: Point, size: number): BoundingBox =>
    boxAround(centre, { width: size, height: size })

export const grownBy = ({ x, y, width, height }: BoundingBox, by: number): BoundingBox => ({
    x: x - by,
    y: y - by,
    width: width + 2 * by,
    height: height + 2 * by
})

export const rightOf = ({ x, width }: BoundingBox): number => x + width
export const footOf = ({ y, height }: BoundingBox): number => y + height

export const holds = (outer: BoundingBox, inner: BoundingBox, hair = 0): boolean =>
    inner.x >= outer.x - hair &&
    inner.y >= outer.y - hair &&
    inner.x + inner.width <= outer.x + outer.width + hair &&
    inner.y + inner.height <= outer.y + outer.height + hair

export const meets = (a: BoundingBox, b: BoundingBox, hair = 0): boolean =>
    a.x + hair < b.x + b.width &&
    b.x + hair < a.x + a.width &&
    a.y + hair < b.y + b.height &&
    b.y + hair < a.y + a.height

export function overlapOf(a: BoundingBox, b: BoundingBox): number {
    const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
    const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
    return across > 0 && down > 0 ? across * down : 0
}
