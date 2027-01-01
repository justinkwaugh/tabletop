import type { BoundingBox, RectangleDimensions } from '@tabletop/common'
import type { SpaceId } from '@tabletop/feudum'
import { RoundRingReach, SpaceCentres, TableArea } from '$lib/utils/boardGeometry.js'
import { CornerRowBand, CornerRowWidth, FramePadding } from './viewEdges.js'
import type { PickFrame } from './pickFrame.js'
import { squareAround } from './boxes.js'
import { unionOfBoxes } from './packedChips.js'

/** In board units. */
const StepReach = 85

export function stepBox(spaceId: SpaceId): BoundingBox {
    return squareAround(SpaceCentres[spaceId], 2 * StepReach)
}

export interface LeftBeside {
    readonly spaceId: SpaceId
    readonly box: BoundingBox
}

export function stepRings(spaces: readonly SpaceId[]): BoundingBox[] {
    return spaces.map((spaceId) => squareAround(SpaceCentres[spaceId], 2 * RoundRingReach))
}

function holdsWhole(
    { width, height }: RectangleDimensions,
    scale: number,
    view: RectangleDimensions
): boolean {
    const room = {
        width: view.width - 2 * FramePadding.x,
        height: view.height - 2 * FramePadding.y
    }
    const asDrawn = { width: width * scale, height: height * scale }
    return (
        (asDrawn.width <= room.width && asDrawn.height <= room.height - CornerRowBand) ||
        (asDrawn.width <= room.width - CornerRowWidth && asDrawn.height <= room.height)
    )
}

export function stepFrame(
    key: string,
    spaces: readonly SpaceId[],
    view: RectangleDimensions,
    left: readonly LeftBeside[] = []
): PickFrame {
    const each = spaces.map((spaceId) =>
        unionOfBoxes([
            stepBox(spaceId),
            ...left.flatMap((beside) => (beside.spaceId === spaceId ? [beside.box] : []))
        ])
    )
    const whole = each.length > 0 ? unionOfBoxes(each) : undefined
    return {
        key,
        rect: whole ?? TableArea,
        place: (scale) => ({
            anchors: [],
            lit: (whole && holdsWhole(whole, scale, view) ? [whole] : each).map((box) => ({
                box,
                own: true
            }))
        }),
        keepsView: true
    }
}
