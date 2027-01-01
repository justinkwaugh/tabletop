import type { Point } from '@tabletop/common'
import type { HydratedFeudumGameState, SpaceId } from '@tabletop/feudum'
import { offerAtStep, pieceTarget, type BoardOffer, type TrailStep } from '$lib/model/boardOffer.js'
import { pieceKey } from '$lib/model/mapView.js'
import type { StepsTakenBack } from '$lib/model/moveDraft.svelte.js'
import { shownOn } from '$lib/model/spaceChips.js'
import { routeOfStep, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { routeWalk, StepGap, stepPath, stepSeconds } from './boardPlan.js'
import { StepBackSeconds, type StepRun } from './stepRunAnimator.svelte.js'

type StepRoad = Pick<StepRun, 'legs' | 'drawnAt'>

/** R-4.1 */
function placeOn(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId: SpaceId,
    piece: string
): Point | undefined {
    const slot = shownOn(state, offer, spaceId).shown.findIndex((one) => pieceKey(one) === piece)
    return spaceGeometry(spaceId).pieceSlots[slot]
}

export function stepBackRoad(
    state: HydratedFeudumGameState,
    now: BoardOffer,
    then: BoardOffer,
    { piece, steps, to }: StepsTakenBack
): StepRoad | undefined {
    const key = pieceTarget(piece)
    const last = steps.at(-1)
    const start = last && placeOn(state, now, last.to, key)
    if (!start) {
        return undefined
    }
    const roads = steps.flatMap((step) => {
        const route = routeOfStep(step)
        return route ? routeWalk(route, step.from) : []
    })
    const path = [
        start,
        ...roads.toReversed(),
        placeOn(state, then, to, key) ?? spaceGeometry(to).centre
    ]
    return { drawnAt: start, legs: [{ path, at: 0, duration: StepBackSeconds }] }
}

export function stepsOnRoad(
    state: HydratedFeudumGameState,
    before: BoardOffer,
    after: BoardOffer,
    trail: readonly TrailStep[],
    count: number
): StepRoad | undefined {
    const steps = trail.slice(-count)
    const [first] = steps
    const last = steps.at(-1)
    if (!first || !last) {
        return undefined
    }
    const key = pieceTarget(first.piece)
    const drawnAt = placeOn(state, after, last.to, key)
    const starts = placeOn(state, before, first.from, key)
    if (!drawnAt) {
        return undefined
    }
    let at = 0
    const legs = steps.flatMap((step) => {
        const routeId = routeOfStep(step)
        if (!routeId) {
            return []
        }
        const { from, to } = step
        const path = stepPath(
            { routeId, from, to },
            {
                ...(step === first && starts ? { starts } : {}),
                ...(step === last ? { ends: drawnAt } : {})
            }
        )
        const offer = offerAtStep(after, trail, step)
        const rides = step.rides !== undefined
        const leg = { path, at, duration: stepSeconds(path), rides, offer }
        at += leg.duration + StepGap
        return [leg]
    })
    return legs.length > 0 ? { drawnAt, legs } : undefined
}
