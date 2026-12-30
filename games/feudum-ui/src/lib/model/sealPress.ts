import type { BoundingBox } from '@tabletop/common'
import { Spaces, StarveRoles } from '@tabletop/feudum'
import { ImmunitySealSize, sealCentre, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { sealTarget, type BoardOffer, type BoardTarget } from './boardOffer.js'
import { meets, squareAround } from './boxes.js'
import type { ChipSize } from './chipSize.js'
import { pressReaches, type PressReach } from './pressRoom.js'

/** R-3.14.2 */
export const SealRing = ImmunitySealSize + 8

function reachedBy(
    { x, y, width, height }: BoundingBox,
    { left, right, top, bottom }: PressReach
): BoundingBox {
    return { x: x - left, y: y - top, width: width + left + right, height: height + top + bottom }
}

function madeUp(
    box: BoundingBox,
    reach: PressReach,
    size: number,
    others: readonly BoundingBox[]
): PressReach {
    const wide = Math.max(0, (size - box.width) / 2)
    const tall = Math.max(0, (size - box.height) / 2)
    const wanted = {
        left: reach.left + (wide - reach.right),
        right: reach.right + (wide - reach.left),
        top: reach.top + (tall - reach.bottom),
        bottom: reach.bottom + (tall - reach.top)
    }
    const area = reachedBy(box, wanted)
    return others.some((other) => meets(area, other)) ? reach : wanted
}

/** R-3.14.2 In board units. */
export function sealPresses(
    offer: BoardOffer,
    { press, across }: ChipSize,
    pressBoxes: readonly BoundingBox[]
): ReadonlyMap<BoardTarget, PressReach> {
    if (across === undefined) {
        return new Map()
    }
    const seals = Spaces.flatMap(({ id }) =>
        StarveRoles.flatMap((role) => {
            const target = sealTarget(id, role)
            const box = squareAround(sealCentre(spaceGeometry(id)[role]), SealRing)
            return offer.targets.has(target) ? [{ target, box }] : []
        })
    )
    if (seals.length === 0) {
        return new Map()
    }
    const size = 2 * press
    const reaches = pressReaches(
        seals.map(({ box }) => box),
        { size, clear: pressBoxes }
    )
    return new Map(
        seals.map(({ target, box }, index) => {
            const others = [
                ...pressBoxes,
                ...seals.flatMap((seal, at) =>
                    at === index ? [] : [reachedBy(seal.box, reaches[at])]
                )
            ]
            return [target, madeUp(box, reaches[index], size, others)] as const
        })
    )
}
