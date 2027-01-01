import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import type { HydratedFeudumGameState, LocationKind } from '@tabletop/feudum'
import { stageTabShape, tabWidth, type TabShape } from '$lib/animators/scoreTabs.js'
import {
    fanOffset,
    MapArea,
    TableArea,
    TrackDiscSize,
    trackPlace,
    VoyageFanStep,
    VoyageSpaces
} from '$lib/utils/boardGeometry.js'
import { voyageDiscs } from './boardView.js'
import { boxAround, grownBy, middleOf, overlapOf, squareAround } from './boxes.js'
import { signedPoints } from './dawnScores.js'
import type { EndSum } from './endRun.svelte.js'
import { unionOfBoxes } from './packedChips.js'
import { placeInView, staysInView, type MapShown } from './stageView.js'

/** R-6.2 */
export interface StageScore {
    readonly playerId: string
    readonly vp: number
    /** In board units. */
    readonly by: BoundingBox
    readonly key?: string
    readonly round?: boolean
    /** R-6.2 */
    readonly three?: readonly LocationKind[]
}

export interface StageTab {
    readonly key: string
    readonly playerId: string
    readonly vp: number
    readonly text: string
    readonly shape: TabShape
    /** In px. */
    readonly width: number
    /** Board units for a px on screen. */
    readonly unit: number
    /** In board units. */
    readonly box: BoundingBox
    readonly seen: BoundingBox
    readonly by?: BoundingBox
    readonly three?: readonly LocationKind[]
    /** R-6.3 Whether another's level with it is fuller. */
    readonly barrel?: 'full' | 'less'
}

export interface StageTable {
    /** Px for each board unit. */
    readonly scale: number
    readonly phone: boolean
    /** In board units. */
    readonly around?: readonly BoundingBox[]
    readonly spared?: readonly BoundingBox[]
    readonly shown?: MapShown
}

/** In board units. */
const Gap = 5
/** In px. */
const Clear = 2
interface Side extends Point {
    readonly along?: number
}
const Over: Side = { x: 0, y: -1 }
const Under: Side = { x: 0, y: 1 }
const Beside: readonly Side[] = [
    { x: 1, y: 0 },
    { x: -1, y: 0 }
]
const Corners: readonly Side[] = [
    { x: 1, y: -1 },
    { x: -1, y: -1 },
    { x: 1, y: 1 },
    { x: -1, y: 1 }
]
/** Of a tab's height. */
const Farther = [0, 0.5, 1, 1.5, 2] as const
interface Try {
    readonly side: Side
    readonly out: number
}
const allRound = (sides: readonly Side[]): readonly Try[] =>
    Farther.flatMap((out) => sides.map((side) => ({ side, out })))
const Tried = allRound([Over, Under, ...Beside, ...Corners])
const NextRow = 1.2
const TriedForASet: readonly Try[] = [
    { side: Over, out: 0 },
    { side: Corners[1], out: 0 },
    { side: Over, out: NextRow },
    { side: Corners[0], out: 0 },
    ...allRound([
        ...[0, -0.25, 0.25, -0.5, 0.5].flatMap((along) =>
            [Over, Under].map((side) => ({ ...side, along }))
        ),
        ...Beside,
        ...Corners
    ])
]
const Worse = { marked: 10, tab: 1000 } as const

const isSameBox = (a: BoundingBox, b: BoundingBox) =>
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

function placesBy(
    { by, round = false, three }: StageScore,
    size: RectangleDimensions
): readonly BoundingBox[] {
    const middle = middleOf(by)
    const close = (by.width / 2 + Gap) * Math.SQRT1_2
    const byCorners = Corners.map(({ x, y }) => ({
        x: middle.x + x * (close + size.width / 2),
        y: middle.y + y * (close + size.height / 2)
    }))
    const tried = (three ? TriedForASet : Tried).map(({ side: { x, y, along = 0 }, out }) => {
        const far = Gap + out * size.height
        return {
            x: middle.x + x * ((by.width + size.width) / 2 + far) + along * size.width,
            y: middle.y + y * ((by.height + size.height) / 2 + far)
        }
    })
    return [...(round ? byCorners : []), ...tried].map((at) => boxAround(at, size))
}

/** In square board units: less than this covers nothing. */
const Least = 0.01

const bestOf = <Place extends { readonly cost: number }>(
    places: readonly Place[]
): Place | undefined =>
    places.find(({ cost }) => cost < Least) ?? places.toSorted((a, b) => a.cost - b.cost).at(0)

/** R-6.2 One moved to where the view shows it keeps off where the later ones stand with no view. */
export function stageTabs(
    scores: readonly StageScore[],
    { shown, ...noView }: StageTable,
    plain: readonly StageTab[] = shown ? stageTabs(scores, noView) : []
): readonly StageTab[] {
    const { scale, phone, around = [], spared = [] } = noView
    const unit = 1 / scale
    const placed: BoundingBox[] = []
    return scores.map((score, index) => {
        const first = plain.at(index)
        if (first && shown && staysInView(first.box, first.by, shown)) {
            placed.push(first.box)
            return first
        }
        const { playerId, vp, by, key = playerId, three } = score
        const shape = stageTabShape(phone, three ? 'set' : 'place')
        const text = signedPoints(vp)
        const width = tabWidth(shape, text)
        const size = { width: width * unit, height: shape.height * unit }
        const roomFor = (boxes: readonly BoundingBox[]) =>
            boxes.filter((box) => !isSameBox(box, by)).map((box) => grownBy(box, Clear * unit))
        const others = roomFor([...around, ...scores.map((one) => one.by)])
        const pieces = roomFor(spared)
        const tabs = roomFor([...placed, ...plain.slice(index + 1).map(({ box }) => box)])
        const overlapWith = (box: BoundingBox, boxes: readonly BoundingBox[]) =>
            boxes.reduce((all, other) => all + overlapOf(box, other), 0)
        const placeAt = (box: BoundingBox) => {
            // A set's long tab keeps off the guild boards at the map's sides, where a phone cuts
            // it.
            const past = box.width * box.height - overlapOf(box, three ? MapArea : TableArea)
            const onTabs = Worse.tab * (past + overlapWith(box, tabs))
            const taken = onTabs + Worse.marked * overlapWith(box, others)
            return {
                box,
                isFree: taken < Least,
                isOffTabs: onTabs < Least,
                cost: taken + overlapWith(box, pieces)
            }
        }
        const tried = placesBy(score, size).map(placeAt)
        const { box } = placeInView(
            first ?? bestOf(tried) ?? tried[0],
            shown,
            by,
            (passes) => bestOf(tried.filter((place) => place.isFree && passes(place))),
            (passes) => bestOf(tried.filter((place) => place.isOffTabs && passes(place)))
        )
        placed.push(box)
        return {
            key,
            playerId,
            vp,
            text,
            shape,
            width,
            unit,
            box,
            seen: unionOfBoxes([box, by]),
            by,
            ...(three ? { three } : {})
        }
    })
}

/** R-6.2 With the discs it pays nothing. */
export function voyageStage(
    state: HydratedFeudumGameState,
    sums: readonly EndSum[]
): { readonly scores: readonly StageScore[]; readonly around: readonly BoundingBox[] } {
    const discs = voyageDiscs(state).map(({ playerId, spaceId, index, count }) => {
        const { x, y } = trackPlace(VoyageSpaces, spaceId)
        const at = { x: x + fanOffset(index, count, VoyageFanStep), y }
        const vp = sums.find((one) => one.playerId === playerId)?.vp ?? 0
        return { playerId, vp, by: squareAround(at, TrackDiscSize) }
    })
    return {
        scores: sums.flatMap(({ playerId }) => discs.filter((disc) => disc.playerId === playerId)),
        around: discs.filter(({ vp }) => vp === 0).map(({ by }) => by)
    }
}
