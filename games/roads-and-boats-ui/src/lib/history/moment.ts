import {
    isFly,
    isLandPlane,
    isStartTurn,
    type HydratedRoadsAndBoatsGameState,
    type TileId
} from '@tabletop/roads-and-boats'
import { alone, standOf } from '$lib/animators/boardChange.js'
import { Route, legsOf } from '$lib/animators/route.js'
import { arrange, type Arrangement, type Standing } from '$lib/map/arrangement.js'
import { tileCenter, type Point } from '$lib/map/geometry.js'
import type { Happened } from './happened.js'
import { joinedTrace, journeyOf, traceOf, type Trace } from './trace.js'
import { yieldedIn, type Yielded } from './turnYield.js'

type State = HydratedRoadsAndBoatsGameState

export type Trail = {
    readonly transporterId: string
    readonly from: Standing
    readonly way: readonly Point[]
    readonly flies: boolean
}

// The map as some actions left it, with what they did to it.
export type Moment = {
    readonly state: State
    readonly arrangement: Arrangement
    // How everything stood before them.
    readonly past: Arrangement
    readonly trace: Trace
    readonly trails: readonly Trail[]
    // Stood here before, and is on the map no more.
    readonly gone: readonly Standing[]
    readonly yielded?: Yielded
}

const STRIDE = 22

export function momentOf(happened: readonly Happened[], drawn?: Arrangement): Moment | undefined {
    const [first] = happened
    const last = happened.at(-1)
    if (!first || !last) return undefined
    const { after: state } = last
    const arrangement = arrange(state, state.land(), drawn)
    const past = arrange(first.before, first.before.land(), arrangement)
    const land = state.land()
    const trace = joinedTrace(happened.map(({ action, before }) => traceOf(action, before)))
    const trails = trailsOf(happened, state, past, arrangement)
    const start = happened.map(({ action }) => action).find(isStartTurn)
    return {
        state,
        arrangement,
        past,
        trace: { ...trace, tiles: trace.tiles.filter((id) => land.has(id)) },
        trails,
        gone: goneFrom(first.before, state, past, trace.transporters).filter(({ key }) =>
            trails.every(({ transporterId }) => transporterId !== key)
        ),
        ...(start?.metadata ? { yielded: yieldedIn(start.metadata) } : {})
    }
}

function goneFrom(before: State, after: State, past: Arrangement, ids: readonly string[]) {
    return before.transporters
        .filter(({ id }) => ids.includes(id) && after.transporters.every((one) => one.id !== id))
        .flatMap((lost) => {
            const stood = standOf(past, lost)
            return stood ? [alone(lost, stood, before)] : []
        })
}

function trailsOf(
    happened: readonly Happened[],
    state: State,
    past: Arrangement,
    arrangement: Arrangement
): Trail[] {
    const journeys = Map.groupBy(
        happened.filter(({ action }) => journeyOf(action)),
        ({ action }) => journeyOf(action)?.transporterId ?? ''
    )
    return [...journeys].flatMap(([transporterId, steps]) => {
        const [{ before }] = steps
        const { after } = steps[steps.length - 1]
        const mover = before.transporters.find(({ id }) => id === transporterId)
        const arrived = after.transporters.find(({ id }) => id === transporterId)
        const stood = mover && standOf(past, mover)
        if (!stood) return []
        const from = alone(mover, stood, before)
        const last = state.transporters.find(({ id }) => id === transporterId)
        const isStillThere = last !== undefined && last.place === arrived?.place
        const to = isStillThere ? standOf(arrangement, last) : undefined
        const legs = steps.flatMap((step, index) => legsOfStep(step, index === steps.length - 1))
        const end = to?.at ?? tileCenter(lastTile(steps))
        const route = new Route(from.at, legs, end)
        return [
            {
                transporterId,
                from,
                way: pointsOf(route),
                flies: steps.some(({ action }) => isFly(action) || isLandPlane(action))
            }
        ]
    })
}

function legsOfStep({ action, before }: Happened, isLast: boolean): Point[][] {
    if (isFly(action)) return isLast ? [] : [[tileCenter(action.to)]]
    return legsOf(before, before.land(), action)
}

function lastTile(steps: readonly Happened[]): TileId {
    const tiles = steps.flatMap(({ action }) => journeyOf(action)?.tiles ?? [])
    return tiles[tiles.length - 1]
}

function pointsOf(route: Route): Point[] {
    const count = Math.max(1, Math.ceil(route.length / STRIDE))
    return Array.from({ length: count + 1 }, (_, index) => route.at(index / count))
}
