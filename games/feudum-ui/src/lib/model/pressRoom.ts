import type { BoundingBox } from '@tabletop/common'

/** In px: the least a finger needs. */
export const PressSize = 44

/** In px. */
export interface PressReach {
    readonly left: number
    readonly top: number
    readonly right: number
    readonly bottom: number
}

const centreOf = (start: number, size: number) => start + size / 2

/** In the boxes' own unit. */
export interface PressRoom {
    readonly size?: number
    readonly split?: boolean
    readonly within?: BoundingBox
    readonly clear?: readonly BoundingBox[]
}

function keptIn(reach: PressReach, box: BoundingBox, within: BoundingBox): PressReach {
    const cut = (reached: number, room: number) => Math.min(reached, Math.max(0, room))
    return {
        left: cut(reach.left, box.x - within.x),
        top: cut(reach.top, box.y - within.y),
        right: cut(reach.right, within.x + within.width - box.x - box.width),
        bottom: cut(reach.bottom, within.y + within.height - box.y - box.height)
    }
}

/** In px; below nought where they share that way. */
const apartOf = (box: BoundingBox, other: BoundingBox) => ({
    x: Math.max(other.x - box.x - box.width, box.x - other.x - other.width),
    y: Math.max(other.y - box.y - box.height, box.y - other.y - other.height)
})

function sideTo(box: BoundingBox, other: BoundingBox) {
    const apart = apartOf(box, other)
    const across = apart.x >= apart.y
    const after = across
        ? centreOf(other.x, other.width) >= centreOf(box.x, box.width)
        : centreOf(other.y, other.height) >= centreOf(box.y, box.height)
    const side: keyof PressReach = across ? (after ? 'right' : 'left') : after ? 'bottom' : 'top'
    return { side, gap: across ? apart.x : apart.y }
}

/** `boxes` in one unit with `size`, as the player reads them. */
export function pressReaches(
    boxes: readonly BoundingBox[],
    { size = PressSize, split = false, within, clear = [] }: PressRoom = {}
): PressReach[] {
    const wide = boxes.map(({ width, height }) => ({
        x: Math.max(0, (size - width) / 2),
        y: Math.max(0, (size - height) / 2)
    }))
    return boxes.map((box, index) => {
        const reach = {
            left: wide[index].x,
            right: wide[index].x,
            top: wide[index].y,
            bottom: wide[index].y
        }
        boxes.forEach((other, at) => {
            if (at === index) {
                return
            }
            const apart = apartOf(box, other)
            const meets =
                apart.x < wide[index].x + wide[at].x && apart.y < wide[index].y + wide[at].y
            if (!meets) {
                return
            }
            const { side, gap } = sideTo(box, other)
            reach[side] = Math.min(reach[side], split ? gap / 2 : Math.max(0, gap / 2))
        })
        for (const chip of clear) {
            const apart = apartOf(box, chip)
            if (apart.x < wide[index].x && apart.y < wide[index].y) {
                const { side, gap } = sideTo(box, chip)
                reach[side] = Math.min(reach[side], Math.max(0, gap))
            }
        }
        return within ? keptIn(reach, box, within) : reach
    })
}
