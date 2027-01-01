import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import {
    EpicVoyageTrack,
    MilitaryServiceTrack,
    Spaces,
    type HydratedFeudumGameState,
    type SpaceId
} from '@tabletop/feudum'
import {
    MarkerSize,
    ServiceSpaces,
    SpaceRingFrame,
    StackCentres,
    StackSize,
    TableArea,
    VoyageSpaces,
    spaceGeometry,
    trackPlace
} from '$lib/utils/boardGeometry.js'
import {
    chipOf,
    declinesOf,
    type BoardOffer,
    type BoardTarget,
    type MarkerPreview
} from './boardOffer.js'
import { chipBox, crossBox, declineAt, DeclinePress } from './chipPairs.js'
import { DeclineGap, DeclineRadius, PlainSizes, sizeOf } from './chipSize.js'
import { ReeveRing, reeveChipPlace, reeveSpotAt } from './reeveChip.js'
import { reeveSpaceNamed } from './reeveSpot.js'
import { ChipRise, chipLayout, mapChips, placedBoxes, type PlacedChip } from './spaceChips.js'

export const MarkerFrame = MarkerSize + 10
export const StackFrame = StackSize + 8
export const TrackSpaceRadius = 16
export const VoyageRing = TrackSpaceRadius * 2 + 10
export const ServiceRing: RectangleDimensions = {
    width: 92,
    height: 38
}

export interface OwnChipRing {
    readonly at: Point
    readonly height: number
    /**
     * R-4.1.2 A subject's and a ruler's away from the space's middle, a serf's toward it, so two
     * never meet.
     */
    readonly beside?: -1 | 1
    /** R-3.7.5 */
    readonly under?: true
    /** R-4.7 */
    readonly chipAt?: Point
    readonly cross?: -1 | 1
    readonly crossRight?: number
}

const BesideGap = 4

function spaceIdOf(id: string): SpaceId | undefined {
    return Spaces.find((space) => space.id === id)?.id
}

/** R-4.1.2, R-4.7, R-3.7.5, R-4.9.1 */
export function ownChipRing(offer: BoardOffer, target: BoardTarget): OwnChipRing | undefined {
    const [kind = '', id = '', ...rest] = target.split(':')
    switch (kind) {
        case 'marker': {
            const spaceId = spaceIdOf(id)
            const role = rest.at(-1)
            if (!spaceId || (role !== 'ruler' && role !== 'subject' && role !== 'serf')) {
                return undefined
            }
            const geometry = spaceGeometry(spaceId)
            const outward = geometry.subject.x < geometry.centre.x ? -1 : 1
            return {
                at: geometry[role],
                height: MarkerFrame,
                beside: role === 'serf' ? (outward === 1 ? -1 : 1) : outward
            }
        }
        case 'stack': {
            const at = Object.entries(StackCentres).find(([region]) => region === id)?.[1]
            return at && { at, height: StackFrame }
        }
        case 'voyage': {
            const space = EpicVoyageTrack.find((row) => String(row.space) === id)
            return (
                space && {
                    at: trackPlace(VoyageSpaces, space.id),
                    height: VoyageRing,
                    ...(chipOf(offer, target)?.size?.low ? { under: true as const } : {})
                }
            )
        }
        case 'military': {
            const space = MilitaryServiceTrack.find((row) => String(row.space) === id)
            return space && { at: trackPlace(ServiceSpaces, space.id), height: ServiceRing.height }
        }
        case 'reeve': {
            const space = reeveSpaceNamed(id)
            const chip = chipOf(offer, target)
            if (!space) {
                return undefined
            }
            const ring = { at: reeveSpotAt(space), height: ReeveRing }
            if (!chip) {
                return ring
            }
            const { x, y, cross } = reeveChipPlace(space, {
                ...chipLayout(chip),
                unit: sizeOf(chip).unit
            })
            return { ...ring, chipAt: { x, y }, cross }
        }
        default: {
            return undefined
        }
    }
}

/** R-3.7.5 */
export function ownChipAt(
    ring: Pick<OwnChipRing, 'height' | 'beside' | 'under' | 'chipAt'> &
        Partial<Pick<OwnChipRing, 'at'>>,
    { width, height }: RectangleDimensions
): Point {
    if (ring.chipAt) {
        return ring.chipAt
    }
    if (ring.beside) {
        return { x: ring.beside * (ring.height / 2 + BesideGap + width / 2), y: 0 }
    }
    const away = ring.height / 2 + ChipRise + height / 2
    const over =
        !ring.under && (ring.at === undefined || ring.at.y - away - height / 2 >= TableArea.y)
    return { x: 0, y: over ? -away : away }
}

function ownChipPlace(offer: BoardOffer, target: BoardTarget) {
    const ring = ownChipRing(offer, target)
    const chip = chipOf(offer, target)
    if (!ring || !chip) {
        return undefined
    }
    const { x, y } = ownChipAt(ring, chipLayout(chip))
    return { ring, chip, at: { x: ring.at.x + x, y: ring.at.y + y } }
}

/** R-4.1.2 */
export function markerChips(offer: BoardOffer): PlacedChip[] {
    return [...offer.targets.keys()].flatMap((target) => {
        const placed = target.startsWith('marker:') ? ownChipPlace(offer, target) : undefined
        return placed ? [{ target, chip: placed.chip, at: placed.at }] : []
    })
}

export function ownChipBoxes(offer: BoardOffer, target: BoardTarget): BoundingBox[] {
    const placed = ownChipPlace(offer, target)
    if (!placed) {
        return []
    }
    const { ring, chip, at } = placed
    const cross = { x: at.x + (ring.cross ?? 1) * declineAt(chip), y: at.y }
    return [
        chipBox(chip, at),
        ...(declinesOf(offer, target) ? [crossBox(sizeOf(chip), cross)] : [])
    ]
}

export function ownCrossEdges(offer: BoardOffer, target: BoardTarget): Point[] {
    const placed = ownChipPlace(offer, target)
    if (!placed || !declinesOf(offer, target)) {
        return []
    }
    const { ring, chip, at } = placed
    const reach = declineAt(chip) + DeclinePress.after * sizeOf(chip).unit
    return [{ x: at.x + (ring.cross ?? 1) * reach, y: at.y }]
}

export function spaceChipBoxes(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId?: SpaceId
): BoundingBox[] {
    return [...mapChips(state, offer)]
        .filter(([id]) => spaceId === undefined || id === spaceId)
        .flatMap(([, placed]) => placedBoxes(offer, placed))
}

export const PreviewRing = MarkerSize / 2 + 2
export const PreviewHalo = 4

function previewRings({ spaceId, role }: MarkerPreview): readonly (Point & { radius: number })[] {
    const { centre, [role]: at } = spaceGeometry(spaceId)
    return [
        { ...centre, radius: SpaceRingFrame / 2 },
        { ...at, radius: PreviewRing + PreviewHalo / 2 }
    ]
}

const CrossTurns = [1, 2, 3, 4, 5, 6, 7, 8].map((step) => (step * Math.PI) / 12)

export function previewCrossAt(
    preview: MarkerPreview,
    previews: readonly MarkerPreview[] = []
): Point {
    const { spaceId, role, size = PlainSizes.pressed } = preview
    const { centre, [role]: at } = spaceGeometry(spaceId)
    const radius = DeclineRadius * size.unit
    const apart = PreviewRing + PreviewHalo / 2 + DeclineGap * size.unit + radius
    const away = at.x > centre.x ? 1 : -1
    const rings = [
        { ...centre, radius: SpaceRingFrame / 2 },
        ...previews.filter((other) => other.spaceId !== spaceId).flatMap(previewRings)
    ]
    const isClear = ({ x, y }: Point) =>
        at.y + y + radius <= TableArea.y + TableArea.height &&
        rings.every(
            (ring) => Math.hypot(at.x + x - ring.x, at.y + y - ring.y) >= ring.radius + radius
        )
    const under = { x: 0, y: apart }
    const turned = CrossTurns.map((turn) => ({
        x: away * apart * Math.sin(turn),
        y: apart * Math.cos(turn)
    }))
    return [under, ...turned].find(isClear) ?? under
}

export function previewCrossBoxes(
    { previews = [] }: Pick<BoardOffer, 'previews'>,
    of?: BoardTarget
): BoundingBox[] {
    return previews
        .filter(({ declines, target }) => declines && (of === undefined || target === of))
        .map((preview) => {
            const at = spaceGeometry(preview.spaceId)[preview.role]
            const from = previewCrossAt(preview, previews)
            return crossBox(preview.size ?? PlainSizes.pressed, {
                x: at.x + from.x,
                y: at.y + from.y
            })
        })
}

export function previewMarks(previews: readonly MarkerPreview[]): BoundingBox[] {
    const radius = PreviewRing + PreviewHalo / 2
    const markers = previews.map(({ spaceId, role }) => {
        const { [role]: at } = spaceGeometry(spaceId)
        return { x: at.x - radius, y: at.y - radius, width: 2 * radius, height: 2 * radius }
    })
    return [...markers, ...previewCrossBoxes({ previews })]
}

export function crossEdges(state: HydratedFeudumGameState, offer: BoardOffer): Point[] {
    const chips = [...mapChips(state, offer).values()].flatMap((placed) =>
        placed
            .filter(({ target }) => declinesOf(offer, target))
            .map(({ chip, at }) => ({
                x: at.x + declineAt(chip) + DeclinePress.after * sizeOf(chip).unit,
                y: at.y
            }))
    )
    const previews = (offer.previews ?? [])
        .filter(({ declines }) => declines)
        .map((preview) => {
            const at = spaceGeometry(preview.spaceId)[preview.role]
            const { x, y } = previewCrossAt(preview, offer.previews)
            const reach = DeclinePress.after * (preview.size ?? PlainSizes.pressed).unit
            return { x: at.x + x + (x < 0 ? -reach : reach), y: at.y + y }
        })
    return [...chips, ...previews]
}
