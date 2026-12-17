import {
    ERA_DEFINITIONS,
    FlowStop,
    RainStage,
    RiverId,
    STAGE_COURSES,
    STAGE_ORDER,
    WaterworkKind,
    canalConnections,
    isDistributeWater,
    isFlowWater,
    isRiver,
    stagePosition,
    waterworkFigure,
    type HexId,
    type UrGameState
} from '@tabletop/ur-1830-bc'
import type { GameAction } from '@tabletop/common'
import { MAP_FRAME, isRiverId, pointAlong, riverStroke, type StrokeId } from './hexGeometry.js'

// The water of the rainy season as the board shows it: a drop on each river holding the water
// still flowing down it, and the water a pump holds while its king decides where it goes.
//
// A drop is named after the river it runs down, which is also the name of the river's stroke on
// the board; it sits a number of stretches down that stroke (see pointAlong).
export type DropKey = StrokeId
export type Drop = { key: DropKey; stretch: number; amount: number }

const STAGE_KEY: Record<RainStage, DropKey> = {
    [RainStage.RiverOne]: RiverId.One,
    [RainStage.RiverTwo]: RiverId.Two,
    [RainStage.RiverThree]: RiverId.Three,
    [RainStage.Lower]: 'lower',
    [RainStage.Mouth]: 'mouth'
}
const RIVER_STAGES: { stage: RainStage; river: RiverId }[] = [
    { stage: RainStage.RiverOne, river: RiverId.One },
    { stage: RainStage.RiverTwo, river: RiverId.Two },
    { stage: RainStage.RiverThree, river: RiverId.Three }
]

// Where each river's drop waits before the rain: where the river comes onto the board, centred
// on the board's edge so it hangs half off into the room around it.
function edgeStretch(river: RiverId): number {
    const stroke = riverStroke(river)
    const inside = (stretch: number) => {
        const { x, y } = pointAlong(stroke, stretch)
        return (
            x >= MAP_FRAME.left &&
            x <= MAP_FRAME.right &&
            y >= MAP_FRAME.top &&
            y <= MAP_FRAME.bottom
        )
    }
    // The first stretch runs in from off the board: find where it crosses the frame.
    let [outside, within] = [0, 1]
    for (let step = 0; step < 20; step++) {
        const middle = (outside + within) / 2
        if (inside(middle)) within = middle
        else outside = middle
    }
    return within
}
export const SOURCE_STRETCH: Record<RiverId, number> = {
    [RiverId.One]: edgeStretch(RiverId.One),
    [RiverId.Two]: edgeStretch(RiverId.Two),
    [RiverId.Three]: edgeStretch(RiverId.Three)
}
// A drop whose water a reservoir is dividing sits just upstream of the reservoir.
export const BESIDE = 0.45
// A tributary's drop waits for the other a little short of where they meet.
const WAITING = 0.55
// The water that leaves the board runs off the end of the mouth's stroke.
export const OUTFLOW_STRETCH = 2

// How far down its river a stage's drop is once the water has reached `position` areas.
export function stretchAt(stage: RainStage, position: number): number {
    const key = STAGE_KEY[stage]
    if (isRiverId(key)) return position === 0 ? SOURCE_STRETCH[key] : position
    // The lower river and the mouth start on the confluence, their first area.
    return Math.max(position - 1, 0)
}

function waitingStretch(stage: RainStage): number {
    return STAGE_COURSES[stage].length + WAITING
}

export function dropsOf(state: UrGameState): Drop[] {
    const perRiver = ERA_DEFINITIONS[state.era].waterPerRiver
    const rain = state.rain
    if (!rain) {
        return RIVER_STAGES.map(({ river }) => ({
            key: river,
            stretch: SOURCE_STRETCH[river],
            amount: perRiver
        }))
    }
    const current = STAGE_ORDER.indexOf(rain.stage)
    const drops: Drop[] = RIVER_STAGES.filter(
        ({ stage }) => STAGE_ORDER.indexOf(stage) > current
    ).map(({ river }) => ({ key: river, stretch: SOURCE_STRETCH[river], amount: perRiver }))
    if (rain.atJunctionFive > 0) {
        drops.push({
            key: RiverId.One,
            stretch: waitingStretch(RainStage.RiverOne),
            amount: rain.atJunctionFive
        })
    }
    if (rain.atJunctionFour > 0) {
        drops.push({
            key: RiverId.Two,
            stretch: waitingStretch(RainStage.RiverTwo),
            amount: rain.atJunctionFour
        })
    }
    if (rain.outflow === undefined) {
        // The water a reservoir holds is still the river's, until it is sent on.
        const reservoir = rain.frames[0]
        const amount = rain.water + (reservoir?.amount ?? 0)
        const stretch = stretchAt(rain.stage, stagePosition(rain)) - (reservoir ? BESIDE : 0)
        if (amount > 0) drops.push({ key: STAGE_KEY[rain.stage], stretch, amount })
    }
    return drops
}

// The water pumps hold, sent to them and not yet passed on.
export function heldAt(state: UrGameState): Map<HexId, number> {
    const held = new Map<HexId, number>()
    for (const frame of state.rain?.frames ?? []) {
        if (frame.parentId === undefined || frame.amount === 0) continue
        held.set(frame.hexId, (held.get(frame.hexId) ?? 0) + frame.amount)
    }
    return held
}

// The land irrigated this rainy season, each with a water disc on it.
export function irrigatedOf(state: UrGameState): HexId[] {
    return [...new Set(state.rain?.irrigated.map((entry) => entry.hexId) ?? [])]
}

// What one action does with the water, step by step, for the board to show.
export type WaterRoute = { path: HexId[]; to: 'land' | 'pump' }
export type WaterEvent =
    // A drop flows down its river.
    | { kind: 'flow'; key: DropKey; to: number }
    // A waterwork sends water along the canals, one disc a route; a reservoir sends it out of
    // its river's drop.
    | { kind: 'send'; from: HexId; drop?: DropKey; routes: WaterRoute[] }
    // Water a pump could not use goes back to the waterwork that sent it; to a reservoir, back
    // into its river's drop.
    | { kind: 'return'; path: HexId[]; amount: number; drop?: DropKey }
    // A tributary's drop waits short of the confluence.
    | { kind: 'wait'; key: DropKey; to: number }
    // Two drops flow together where their rivers meet and go on as one.
    | { kind: 'merge'; keys: [DropKey, DropKey]; into: DropKey }
    // The last of the water leaves the board.
    | { kind: 'outflow'; key: DropKey }

function waterworkAt(state: UrGameState, hexId: HexId) {
    return state.waterworks.find((waterwork) => waterwork.hexId === hexId)
}

// The canals a disc follows from a waterwork to where it goes: a reservoir's one canal, or the
// shortest way a pump reaches, never through a river or past another pump.
export function routeOf(state: UrGameState, from: HexId, to: HexId): HexId[] {
    if (from === to) return [from]
    const waterwork = waterworkAt(state, from)
    if (waterwork?.kind !== WaterworkKind.Pump) return [from, to]
    const figure = waterworkFigure(waterwork.era, waterwork.kind)
    const reach = figure === 'M' ? Number.POSITIVE_INFINITY : figure
    const isPump = (hexId: HexId) => waterworkAt(state, hexId)?.kind === WaterworkKind.Pump
    const previous = new Map<HexId, HexId>()
    const distance = new Map<HexId, number>([[from, 0]])
    const queue: HexId[] = [from]
    while (queue.length > 0) {
        const current = queue.shift()!
        if (current === to) break
        const steps = distance.get(current)!
        if (steps >= reach || (current !== from && isPump(current))) continue
        for (const next of canalConnections(state, current)) {
            if (distance.has(next) || isRiver(next)) continue
            distance.set(next, steps + 1)
            previous.set(next, current)
            queue.push(next)
        }
    }
    if (!previous.has(to)) return [from, to]
    const path = [to]
    while (path[0] !== from) path.unshift(previous.get(path[0])!)
    return path
}

function send(
    state: UrGameState,
    from: HexId,
    allocation: { irrigate: HexId[]; forward: { hexId: HexId; amount: number }[] },
    drop: DropKey
): WaterEvent {
    const routes: WaterRoute[] = [
        ...allocation.irrigate.map((hexId) => ({
            path: routeOf(state, from, hexId),
            to: 'land' as const
        })),
        ...allocation.forward.flatMap(({ hexId, amount }) =>
            Array.from({ length: amount }, () => ({
                path: routeOf(state, from, hexId),
                to: 'pump' as const
            }))
        )
    ]
    const isReservoir = waterworkAt(state, from)?.kind === WaterworkKind.Reservoir
    return { kind: 'send', from, routes, ...(isReservoir ? { drop } : {}) }
}

export function waterEvents(from: UrGameState, action: GameAction): WaterEvent[] {
    const rain = from.rain
    if (isDistributeWater(action)) {
        if (!rain) return []
        return [send(from, action.hexId, action, STAGE_KEY[rain.stage])]
    }
    if (!isFlowWater(action) || !action.metadata) return []

    let stage = rain?.stage ?? RainStage.RiverOne
    const events: WaterEvent[] = []
    const endStage = () => {
        const key = STAGE_KEY[stage]
        switch (stage) {
            case RainStage.RiverOne:
            case RainStage.RiverTwo:
                events.push({ kind: 'wait', key, to: waitingStretch(stage) })
                break
            case RainStage.RiverThree:
                events.push({ kind: 'merge', keys: [RiverId.Two, RiverId.Three], into: 'lower' })
                break
            case RainStage.Lower:
                events.push({ kind: 'merge', keys: [RiverId.One, 'lower'], into: 'mouth' })
                break
            case RainStage.Mouth:
                events.push({ kind: 'outflow', key })
                return
        }
        stage = STAGE_ORDER[STAGE_ORDER.indexOf(stage) + 1]
    }

    for (const step of action.metadata.steps) {
        switch (step.kind) {
            case 'reservoir': {
                while (!STAGE_COURSES[stage].includes(step.hexId)) endStage()
                const position = STAGE_COURSES[stage].indexOf(step.hexId) + 1
                events.push({
                    kind: 'flow',
                    key: STAGE_KEY[stage],
                    to: stretchAt(stage, position) - BESIDE
                })
                break
            }
            case 'forced':
                events.push(send(from, step.hexId, step.allocation, STAGE_KEY[stage]))
                break
            case 'returned': {
                // A reservoir's own leftover stays in its drop and simply flows on.
                if (step.toHexId === undefined) break
                const toReservoir =
                    waterworkAt(from, step.toHexId)?.kind === WaterworkKind.Reservoir
                events.push({
                    kind: 'return',
                    path: routeOf(from, step.toHexId, step.hexId).toReversed(),
                    amount: step.amount,
                    ...(toReservoir ? { drop: STAGE_KEY[stage] } : {})
                })
                break
            }
        }
    }
    if (action.metadata.stop === FlowStop.Done) {
        while (stage !== RainStage.Mouth) endStage()
        endStage()
    }
    return events
}

// Where an action leaves the water, by its events: each drop's place and water, and the water each
// pump holds. The board animator plays the same events; this states their sum.
export function settleWater(
    from: UrGameState,
    events: WaterEvent[]
): { drops: Map<DropKey, Drop>; held: Map<HexId, number>; irrigated: HexId[] } {
    const drops = new Map(dropsOf(from).map((drop) => [drop.key, { ...drop }]))
    const held = new Map(heldAt(from))
    const irrigated = irrigatedOf(from)
    const dropOf = (key: DropKey) => {
        const drop = drops.get(key) ?? { key, stretch: 0, amount: 0 }
        drops.set(key, drop)
        return drop
    }
    const hold = (hexId: HexId, change: number) => {
        const amount = (held.get(hexId) ?? 0) + change
        if (amount === 0) held.delete(hexId)
        else held.set(hexId, amount)
    }
    for (const event of events) {
        switch (event.kind) {
            case 'flow':
            case 'wait':
                dropOf(event.key).stretch = event.to
                break
            case 'send':
                if (event.drop) dropOf(event.drop).amount -= event.routes.length
                else hold(event.from, -event.routes.length)
                for (const route of event.routes) {
                    const target = route.path[route.path.length - 1]
                    if (route.to === 'pump') hold(target, 1)
                    else irrigated.push(target)
                }
                break
            case 'return':
                hold(event.path[0], -event.amount)
                if (event.drop) dropOf(event.drop).amount += event.amount
                else hold(event.path[event.path.length - 1], event.amount)
                break
            case 'merge': {
                const [a, b] = event.keys.map(dropOf)
                const into = dropOf(event.into)
                into.amount = a.amount + b.amount
                into.stretch = 0
                a.amount = 0
                b.amount = 0
                break
            }
            case 'outflow':
                dropOf(event.key).amount = 0
                break
        }
    }
    for (const [key, drop] of drops) if (drop.amount === 0) drops.delete(key)
    return { drops, held, irrigated }
}
