import { assert, assertExists } from '@tabletop/common'
import { ERA_DEFINITIONS, WaterworkKind, waterworkFigure } from '../components/eras.js'
import {
    JUNCTION_FIVE,
    LOWER_RIVER,
    MOUTH,
    RIVER_COURSES,
    RiverId,
    isRiver,
    type HexId
} from '../components/map.js'
import { canalConnections } from './canals.js'
import {
    RainStage,
    type HydratedUrGameState,
    type Rain,
    type WaterFrame,
    type Waterwork
} from './gameState.js'

const STAGE_COURSES: Record<RainStage, HexId[]> = {
    [RainStage.RiverOne]: RIVER_COURSES[RiverId.One],
    [RainStage.RiverTwo]: RIVER_COURSES[RiverId.Two],
    [RainStage.RiverThree]: RIVER_COURSES[RiverId.Three],
    [RainStage.Lower]: LOWER_RIVER,
    [RainStage.Mouth]: [JUNCTION_FIVE, MOUTH]
}

export function startRain(state: HydratedUrGameState): Rain {
    return {
        stage: RainStage.RiverOne,
        position: 0,
        water: ERA_DEFINITIONS[state.era].waterPerRiver,
        atJunctionFour: 0,
        atJunctionFive: 0,
        frames: [],
        irrigated: []
    }
}

export function rainOf(state: HydratedUrGameState): Rain {
    const rain = state.rain
    assertExists(rain, 'The rainy season is under way')
    return rain
}

export function isIrrigated(state: HydratedUrGameState, hexId: HexId): boolean {
    return rainOf(state).irrigated.some((entry) => entry.hexId === hexId)
}

function waterworkAtFrame(state: HydratedUrGameState, frame: WaterFrame): Waterwork {
    const waterwork = state.waterworkAt(frame.hexId)
    assertExists(waterwork, `A waterwork at ${frame.hexId} holds the water`)
    return waterwork
}

export function pumpAt(state: HydratedUrGameState, hexId: HexId): Waterwork | undefined {
    const waterwork = state.waterworkAt(hexId)
    return waterwork?.kind === WaterworkKind.Pump ? waterwork : undefined
}

// Irrigation: only land owned by a player, once; land with a pump is irrigated by that pump.
function canIrrigate(state: HydratedUrGameState, hexId: HexId): boolean {
    return (
        !isRiver(hexId) &&
        state.ownerOf(hexId) !== undefined &&
        !isIrrigated(state, hexId) &&
        pumpAt(state, hexId) === undefined
    )
}

export type WaterTargets = {
    // The pump's own land, which it must irrigate first.
    own?: HexId
    lands: HexId[]
    pumps: HexId[]
}

function reach(waterwork: Waterwork): number {
    const figure = waterworkFigure(waterwork.era, waterwork.kind)
    return figure === 'M' ? Number.POSITIVE_INFINITY : figure
}

// Dividing the water: a reservoir pumps one step along a canal; a pump distributes along canals
// up to its reach, never into or across a river, never past another pump, and never to a pump
// the water has already been at.
export function waterTargets(state: HydratedUrGameState, frame: WaterFrame): WaterTargets {
    const waterwork = waterworkAtFrame(state, frame)
    const visited = new Set(frame.visited)
    const lands: HexId[] = []
    const pumps: HexId[] = []
    const consider = (hexId: HexId) => {
        if (pumpAt(state, hexId)) {
            if (!visited.has(hexId) && !pumps.includes(hexId)) pumps.push(hexId)
            return false
        }
        if (canIrrigate(state, hexId) && !lands.includes(hexId)) lands.push(hexId)
        return true
    }
    if (waterwork.kind === WaterworkKind.Reservoir) {
        for (const next of canalConnections(state, frame.hexId)) {
            if (!isRiver(next)) consider(next)
        }
        return { lands, pumps }
    }
    const limit = reach(waterwork)
    const distance = new Map<HexId, number>([[frame.hexId, 0]])
    const queue: HexId[] = [frame.hexId]
    while (queue.length > 0) {
        const current = queue.shift()!
        const steps = distance.get(current)!
        if (steps >= limit) continue
        for (const next of canalConnections(state, current)) {
            if (distance.has(next) || isRiver(next)) continue
            distance.set(next, steps + 1)
            if (consider(next)) queue.push(next)
        }
    }
    const ownLand = state.ownerOf(frame.hexId) !== undefined && !isIrrigated(state, frame.hexId)
    return { ...(ownLand ? { own: frame.hexId } : {}), lands, pumps }
}

export type WaterAllocation = {
    irrigate: HexId[]
    forward: { hexId: HexId; amount: number }[]
}

export function allocated(allocation: WaterAllocation): number {
    return (
        allocation.irrigate.length +
        allocation.forward.reduce((total, entry) => total + entry.amount, 0)
    )
}

// The monarch controlling a waterwork must get rid of as much water as possible: irrigate as
// much land as it can or send the water on to a pump; a pump always irrigates its own land.
export function allocationProblem(
    state: HydratedUrGameState,
    frame: WaterFrame,
    allocation: WaterAllocation
): string | undefined {
    const targets = waterTargets(state, frame)
    const irrigable = targets.own ? [targets.own, ...targets.lands] : targets.lands
    if (new Set(allocation.irrigate).size !== allocation.irrigate.length) {
        return 'Each land is irrigated once'
    }
    if (allocation.irrigate.some((hexId) => !irrigable.includes(hexId))) {
        return 'That land is out of reach'
    }
    const forwardIds = allocation.forward.map((entry) => entry.hexId)
    if (new Set(forwardIds).size !== forwardIds.length) return 'Each pump is named once'
    if (allocation.forward.some((entry) => !targets.pumps.includes(entry.hexId))) {
        return 'That pump is out of reach'
    }
    if (
        allocation.forward.some((entry) => !Number.isSafeInteger(entry.amount) || entry.amount < 1)
    ) {
        return 'Send whole water'
    }
    const total = allocated(allocation)
    if (total > frame.amount) return 'More water than there is'
    if (targets.own && frame.amount > 0 && !allocation.irrigate.includes(targets.own)) {
        return 'A pump must irrigate its own land'
    }
    const required =
        targets.pumps.length > 0 ? frame.amount : Math.min(frame.amount, irrigable.length)
    if (total !== required) return 'All the water that can be used must be used'
    return undefined
}

// The allocation when the monarch has no choice to make, if there is one.
export function forcedAllocation(
    state: HydratedUrGameState,
    frame: WaterFrame
): WaterAllocation | undefined {
    const targets = waterTargets(state, frame)
    const irrigable = targets.own ? [targets.own, ...targets.lands] : targets.lands
    if (targets.pumps.length === 0) {
        if (irrigable.length <= frame.amount) return { irrigate: irrigable, forward: [] }
        if (targets.own && frame.amount === 1) return { irrigate: [targets.own], forward: [] }
        return undefined
    }
    if (irrigable.length === 0 && targets.pumps.length === 1) {
        return { irrigate: [], forward: [{ hexId: targets.pumps[0], amount: frame.amount }] }
    }
    if (targets.own && frame.amount === 1) return { irrigate: [targets.own], forward: [] }
    return undefined
}

export function applyAllocation(
    state: HydratedUrGameState,
    frameIndex: number,
    allocation: WaterAllocation
) {
    const rain = rainOf(state)
    const frame = rain.frames[frameIndex]
    const waterwork = waterworkAtFrame(state, frame)
    for (const hexId of allocation.irrigate) {
        rain.irrigated.push({ hexId, kingdomId: waterwork.kingdomId })
    }
    frame.amount -= allocated(allocation)
    frame.decided = true
    const visited =
        waterwork.kind === WaterworkKind.Pump ? [...frame.visited, frame.hexId] : frame.visited
    for (const entry of allocation.forward.toReversed()) {
        rain.frames.push({
            hexId: entry.hexId,
            amount: entry.amount,
            visited,
            decided: false,
            parent: frameIndex
        })
    }
}

export function deciderOf(state: HydratedUrGameState, frame: WaterFrame): string {
    const waterwork = waterworkAtFrame(state, frame)
    const monarchId = state.kingdom(waterwork.kingdomId).monarchId
    assertExists(monarchId, 'A state with waterworks has a monarch')
    return monarchId
}

export enum FlowStop {
    Decision = 'decision',
    Done = 'done'
}

export type FlowStep =
    | { kind: 'forced'; hexId: HexId; allocation: WaterAllocation }
    | { kind: 'reservoir'; hexId: HexId; amount: number }
    | { kind: 'returned'; hexId: HexId; amount: number; toHexId?: HexId }

// Moves the water on until a monarch must decide where it goes, or the rain has run off.
export function flowWater(state: HydratedUrGameState): { stop: FlowStop; steps: FlowStep[] } {
    const rain = rainOf(state)
    const steps: FlowStep[] = []
    for (;;) {
        const top = rain.frames[rain.frames.length - 1]
        if (top) {
            if (!top.decided) {
                const forced = forcedAllocation(state, top)
                if (!forced) return { stop: FlowStop.Decision, steps }
                applyAllocation(state, rain.frames.length - 1, forced)
                steps.push({ kind: 'forced', hexId: top.hexId, allocation: forced })
                continue
            }
            rain.frames.pop()
            if (top.amount > 0) {
                returnWater(state, top, steps)
            }
            continue
        }
        if (!advanceRiver(state, steps)) return { stop: FlowStop.Done, steps }
    }
}

// Excess water returns to the waterwork that sent it, which must use it again; the reservoir's
// own excess joins the main flow.
function returnWater(state: HydratedUrGameState, frame: WaterFrame, steps: FlowStep[]) {
    const rain = rainOf(state)
    if (frame.parent === undefined) {
        rain.water += frame.amount
        steps.push({ kind: 'returned', hexId: frame.hexId, amount: frame.amount })
        return
    }
    const parent = rain.frames[frame.parent]
    assertExists(parent, 'Returned water goes back to the waterwork that sent it')
    parent.amount += frame.amount
    parent.decided = false
    parent.visited = [...new Set([...parent.visited, ...frame.visited, frame.hexId])]
    steps.push({
        kind: 'returned',
        hexId: frame.hexId,
        amount: frame.amount,
        toHexId: parent.hexId
    })
}

const STAGE_ORDER: RainStage[] = [
    RainStage.RiverOne,
    RainStage.RiverTwo,
    RainStage.RiverThree,
    RainStage.Lower,
    RainStage.Mouth
]

// Returns false once the water has left the board.
function advanceRiver(state: HydratedUrGameState, steps: FlowStep[]): boolean {
    const rain = rainOf(state)
    if (rain.outflow !== undefined) return false
    const course = STAGE_COURSES[rain.stage]
    if (rain.position < course.length) {
        const hexId = course[rain.position]
        rain.position += 1
        const reservoir = state.waterworkAt(hexId)
        if (reservoir?.kind === WaterworkKind.Reservoir && rain.water > 0) {
            const capacity = waterworkFigure(reservoir.era, reservoir.kind)
            const amount = capacity === 'M' ? rain.water : Math.min(capacity, rain.water)
            rain.water -= amount
            rain.frames.push({ hexId, amount, visited: [], decided: false })
            steps.push({ kind: 'reservoir', hexId, amount })
        }
        return true
    }
    endStage(state)
    return true
}

// At a river confluence the water of one tributary waits for the other.
function endStage(state: HydratedUrGameState) {
    const rain = rainOf(state)
    const riverWater = ERA_DEFINITIONS[state.era].waterPerRiver
    switch (rain.stage) {
        case RainStage.RiverOne:
            rain.atJunctionFive += rain.water
            rain.water = riverWater
            break
        case RainStage.RiverTwo:
            rain.atJunctionFour += rain.water
            rain.water = riverWater
            break
        case RainStage.RiverThree:
            rain.atJunctionFour += rain.water
            rain.water = rain.atJunctionFour
            rain.atJunctionFour = 0
            break
        case RainStage.Lower:
            rain.atJunctionFive += rain.water
            rain.water = rain.atJunctionFive
            rain.atJunctionFive = 0
            break
        case RainStage.Mouth:
            rain.outflow = rain.water
            rain.water = 0
            return
    }
    const next = STAGE_ORDER[STAGE_ORDER.indexOf(rain.stage) + 1]
    assert(next !== undefined, 'The mouth is the last stage')
    rain.stage = next
    rain.position = 0
}

export function pendingFrame(state: HydratedUrGameState): { frame: WaterFrame; index: number } {
    const rain = rainOf(state)
    const index = rain.frames.length - 1
    const frame = rain.frames[index]
    assertExists(frame, 'Water is waiting for a decision')
    assert(!frame.decided, 'The waiting water has not been divided')
    return { frame, index }
}
