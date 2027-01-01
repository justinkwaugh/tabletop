import type { BoundingBox, Point } from '@tabletop/common'
import type { HydratedFeudumGameState } from '@tabletop/feudum'
import { SpaceRingFrame, TableArea, plateBox, spaceGeometry } from '$lib/utils/boardGeometry.js'
import type { BoardOffer, MarkerPreview } from './boardOffer.js'
import { crossBox, crossPressBox } from './chipPairs.js'
import { pressReach, type PressReach } from './chipPress.js'
import { DeclineGap, DeclineRadius, PlainSizes } from './chipSize.js'
import { PreviewHalo, PreviewRing, previewCrossAt } from './ownChips.js'
import { goodKinds } from './mapView.js'
import type { CostTabPlace } from './tabNudge.js'

export interface PreviewCross {
    readonly preview: MarkerPreview
    /** From its marker's centre. */
    readonly from: Point
    readonly reach: PressReach
    readonly place: CostTabPlace & { readonly dropAt: (across: number) => number | undefined }
}

interface Kept {
    readonly box: BoundingBox
    readonly round: number
}

const keptRound = ({ x, y }: Point, round: number): Kept => ({
    box: { x, y, width: 0, height: 0 },
    round
})

function dropPast(at: Point, radius: number, kept: readonly Kept[]): number {
    const past = kept.flatMap(({ box, round }) => {
        const off = Math.max(box.x - at.x, 0, at.x - box.x - box.width)
        const reach = round + radius
        if (off >= reach) {
            return []
        }
        const down = Math.sqrt(reach ** 2 - off ** 2)
        return [{ from: box.y - down, to: box.y + box.height + down }]
    })
    // By their lower ends, so one that is passed stays passed.
    return (
        past
            .toSorted((one, other) => one.to - other.to)
            .reduce((y, { from, to }) => (y > from && y < to ? to : y), at.y) - at.y
    )
}

export function previewCrosses(
    state: HydratedFeudumGameState,
    { previews = [] }: Pick<BoardOffer, 'previews'>,
    pressBoxes: readonly BoundingBox[] = []
): PreviewCross[] {
    const declining = previews.filter(({ declines }) => declines)
    const placed = declining.map((preview) => {
        const { [preview.role]: marker } = spaceGeometry(preview.spaceId)
        const from = previewCrossAt(preview, previews)
        const size = preview.size ?? PlainSizes.pressed
        const at = { x: marker.x + from.x, y: marker.y + from.y }
        return { preview, from, size, at, box: crossBox(size, at) }
    })
    const rings = previews.flatMap(({ spaceId, role }) => {
        const { centre, [role]: marker } = spaceGeometry(spaceId)
        return [
            keptRound(centre, SpaceRingFrame / 2),
            keptRound(marker, PreviewRing + PreviewHalo / 2)
        ]
    })
    return placed.map(({ preview, from, size, at, box }) => {
        const { centre, plate } = spaceGeometry(preview.spaceId)
        const kinds = goodKinds(state.spaces[preview.spaceId].goods).length
        const radius = DeclineRadius * size.unit
        const kept = [
            ...rings,
            ...(kinds > 0 ? [{ box: plateBox(plate, kinds), round: DeclineGap }] : [])
        ]
        const reach = pressReach(box, size.press, pressBoxes)
        const { x, width } = crossPressBox(size, at, from.x < 0 ? -1 : 1)
        return {
            preview,
            from,
            reach,
            place: {
                target: preview.target,
                box,
                press: { x, y: at.y - reach.up, width, height: reach.up + reach.down },
                ring: {
                    x: centre.x - SpaceRingFrame / 2,
                    y: centre.y - SpaceRingFrame / 2,
                    width: SpaceRingFrame,
                    height: SpaceRingFrame
                },
                others: [
                    ...pressBoxes,
                    ...placed.filter((other) => other.preview !== preview).map((other) => other.box)
                ],
                dropAt: (across) => {
                    const drop = dropPast({ x: at.x + across, y: at.y }, radius, kept)
                    const low = at.y + drop + radius
                    return drop > radius || low > TableArea.y + TableArea.height ? undefined : drop
                }
            }
        }
    })
}
