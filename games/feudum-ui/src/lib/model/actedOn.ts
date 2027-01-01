import type { BoundingBox, GameAction, Point } from '@tabletop/common'
import { isMove, Spaces, type PieceRef, type SpaceId } from '@tabletop/feudum'
import { keyOfRef, placedPieces, type BoardChange } from '$lib/animators/boardPlan.js'
import type { Flight, FlightEnd } from '$lib/animators/flightPlan.js'
import { SpaceRingFrame, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { squareAround } from './boxes.js'
import { unionOfBoxes } from './packedChips.js'

const SpaceReach = 2 * SpaceRingFrame

const discOf = (spaceId: SpaceId): BoundingBox =>
    squareAround(spaceGeometry(spaceId).centre, SpaceRingFrame)

const onSpace = ({ x, y }: Point): boolean =>
    Spaces.some(({ id }) => {
        const { centre } = spaceGeometry(id)
        return Math.hypot(centre.x - x, centre.y - y) <= SpaceReach
    })

const onTheMap = (end: FlightEnd): BoundingBox[] =>
    end.kind === 'board' && onSpace(end.point)
        ? [squareAround(end.point, Math.max(end.size, SpaceRingFrame))]
        : []

const roadOf = ({ from, legs }: Pick<Flight, 'from' | 'legs'>): BoundingBox[] =>
    [from, ...legs.map(({ to }) => to)].flatMap(onTheMap)

export type Walk = readonly SpaceId[]

/** R-3.7 */
export function walksOf({ from, to }: BoardChange, action: GameAction | undefined): Walk[] {
    const after = placedPieces(to)
    const steps = action && isMove(action) ? action.steps : []
    return [...placedPieces(from)].flatMap(([key, { spaceId }]) => {
        const ends = after.get(key)?.spaceId
        const passes = steps.filter(({ piece }) => keyOfRef(piece) === key).map((step) => step.to)
        return ends === undefined || (ends === spaceId && passes.length === 0)
            ? []
            : [[spaceId, ...passes, ...(passes.at(-1) === ends ? [] : [ends])]]
    })
}

/** R-3.7.1, R-3.7.3 */
export function walkersOf(action: GameAction | undefined): ReadonlySet<string> {
    if (!action || !isMove(action)) {
        return new Set()
    }
    const { steps, godspeed, playerId } = action
    const blessed: PieceRef[] =
        godspeed && playerId ? [{ kind: 'pawn', playerId, n: godspeed.pawn }] : []
    return new Set([...steps.map(({ piece }) => piece), ...blessed].map(keyOfRef))
}

export interface MapAct {
    readonly walks: readonly Walk[]
    readonly flights: readonly Pick<Flight, 'from' | 'legs'>[]
    /** R-4.8, R-3.14.2 */
    readonly settles?: { readonly spaceId: SpaceId; readonly tally?: BoundingBox }
}

export function actedOn({ walks, flights, settles }: MapAct): BoundingBox[] {
    const roads = [...walks.map((walk) => walk.map(discOf)), ...flights.map(roadOf)].filter(
        (road) => road.length > 0
    )
    const settled = settles
        ? [discOf(settles.spaceId), ...(settles.tally ? [settles.tally] : [])]
        : []
    const last = settled.length > 0 ? settled : (roads.at(-1) ?? [])
    const end = settles ? discOf(settles.spaceId) : last.at(-1)
    return end ? [unionOfBoxes([...roads.flat(), ...settled]), unionOfBoxes(last), end] : []
}
