import { assert, assertExists } from '@tabletop/common'
import { ERA_DEFINITIONS, WaterworkKind, waterworkFigure } from '../components/eras.js'
import {
    JUNCTION_FIVE,
    LOWER_RIVER,
    MOUTH,
    RIVER_COURSES,
    RiverId,
    canalId,
    isRiver,
    type CanalId,
    type HexId
} from '../components/map.js'
import { canalConnections } from './canals.js'
import {
    RainStage,
    type HydratedUrGameState,
    type Rain,
    type UrGameState,
    type WaterFrame,
    type Waterwork
} from './gameState.js'

// The areas the water passes in each stage of the rainy season, in order.
export const STAGE_COURSES: Record<RainStage, HexId[]> = {
    [RainStage.RiverOne]: RIVER_COURSES[RiverId.One],
    [RainStage.RiverTwo]: RIVER_COURSES[RiverId.Two],
    [RainStage.RiverThree]: RIVER_COURSES[RiverId.Three],
    [RainStage.Lower]: LOWER_RIVER,
    [RainStage.Mouth]: [JUNCTION_FIVE, MOUTH]
}

export function startRain(state: HydratedUrGameState): Rain {
    return {
        stage: RainStage.RiverOne,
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
function canIrrigate(
    state: HydratedUrGameState,
    hexId: HexId,
    irrigated: (hexId: HexId) => boolean
): boolean {
    return (
        !isRiver(hexId) &&
        state.ownerOf(hexId) !== undefined &&
        !irrigated(hexId) &&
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
// Pumps that could put none of the water to use are left out, and so is land that water already
// sent on to other pumps needs.
export function waterTargets(state: HydratedUrGameState, frame: WaterFrame): WaterTargets {
    const irrigated = (hexId: HexId) => isIrrigated(state, hexId)
    const targets = targetsFrom(state, frame, irrigated)
    const visited = visitedBeyond(state, frame)
    const held = reserved(state, frame)
    const pumps = targets.pumps.filter(
        (hexId) => usableBeside(state, [{ hexId, amount: Infinity, visited }], held, irrigated) > 0
    )
    const lands = targets.lands.filter(
        (land) => usableBy(state, held, (hexId) => hexId === land || irrigated(hexId)) >= owed(held)
    )
    return { ...targets, lands, pumps }
}

// Where a waterwork's water can go, given which land is already irrigated this season.
export function targetsFrom(
    state: HydratedUrGameState,
    frame: Pick<WaterFrame, 'hexId' | 'visited'>,
    irrigated: (hexId: HexId) => boolean
): WaterTargets {
    const waterwork = state.waterworkAt(frame.hexId)
    assertExists(waterwork, `A waterwork at ${frame.hexId} holds the water`)
    const visited = new Set(frame.visited)
    const lands: HexId[] = []
    const pumps: HexId[] = []
    const consider = (hexId: HexId) => {
        if (pumpAt(state, hexId)) {
            if (!visited.has(hexId) && !pumps.includes(hexId)) pumps.push(hexId)
            return false
        }
        if (canIrrigate(state, hexId, irrigated) && !lands.includes(hexId)) lands.push(hexId)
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
    const ownLand = state.ownerOf(frame.hexId) !== undefined && !irrigated(frame.hexId)
    return { ...(ownLand ? { own: frame.hexId } : {}), lands, pumps }
}

// The pumps water has been at once it leaves a waterwork: a pump adds itself.
function visitedBeyond(
    state: HydratedUrGameState,
    frame: Pick<WaterFrame, 'hexId' | 'visited'>
): HexId[] {
    const waterwork = state.waterworkAt(frame.hexId)
    return waterwork?.kind === WaterworkKind.Pump ? [...frame.visited, frame.hexId] : frame.visited
}

// Water held at a waterwork, never to go back to a pump in `visited`.
type Source = { hexId: HexId; amount: number; visited: readonly HexId[] }

// The most water the given waterworks, each holding up to its amount, can put to use: a maximum
// flow in which each land takes one water and a pump passes on any amount, never to a pump its
// source's water has been at. A flow splits into simple paths, so no water passes the same pump
// twice. Every augmenting path ends on a land's single unit, so each adds one water and the
// search runs at most once per land.
function usableBy(
    state: HydratedUrGameState,
    sources: readonly Source[],
    irrigated: (hexId: HexId) => boolean
): number {
    const index = new Map<string, number>()
    const node = (key: string) => {
        let at = index.get(key)
        if (at === undefined) {
            at = index.size
            index.set(key, at)
            adjacency.push([])
        }
        return at
    }
    const adjacency: number[][] = []
    const head: number[] = []
    const capacity: number[] = []
    const edge = (from: number, to: number, amount: number) => {
        adjacency[from].push(head.length)
        head.push(to)
        capacity.push(amount)
        adjacency[to].push(head.length)
        head.push(from)
        capacity.push(0)
    }
    const source = node('source')
    const sink = node('sink')
    const lands = new Set<HexId>()
    const land = (hexId: HexId) => {
        const at = node(`land:${hexId}`)
        if (!lands.has(hexId)) {
            lands.add(hexId)
            edge(at, sink, 1)
        }
        return at
    }
    // A waterwork is one node for each set of pumps the water reaching it may not go back to.
    const explored = new Set<string>()
    const queue: { key: string; hexId: HexId; visited: readonly HexId[] }[] = []
    const waterwork = (hexId: HexId, visited: readonly HexId[]) => {
        const key = `waterwork:${hexId}:${visited.join(',')}`
        const at = node(key)
        if (!explored.has(key)) {
            explored.add(key)
            queue.push({ key, hexId, visited })
        }
        return at
    }
    let limit = 0
    for (const entry of sources) {
        if (entry.amount <= 0) continue
        edge(source, waterwork(entry.hexId, entry.visited), entry.amount)
        limit += entry.amount
    }
    while (queue.length > 0) {
        const { key, hexId, visited } = queue.shift()!
        const from = node(key)
        const targets = targetsFrom(state, { hexId, visited: [...visited] }, irrigated)
        for (const target of targets.own ? [targets.own, ...targets.lands] : targets.lands) {
            edge(from, land(target), 1)
        }
        for (const pump of targets.pumps) edge(from, waterwork(pump, visited), Infinity)
    }

    let flow = 0
    while (flow < limit) {
        const via = new Array<number>(index.size).fill(-1)
        const seen = new Set([source])
        const frontier = [source]
        while (frontier.length > 0 && !seen.has(sink)) {
            const at = frontier.shift()!
            for (const id of adjacency[at]) {
                if (capacity[id] <= 0 || seen.has(head[id])) continue
                seen.add(head[id])
                via[head[id]] = id
                frontier.push(head[id])
            }
        }
        if (!seen.has(sink)) break
        for (let at = sink; at !== source; at = head[via[at] ^ 1]) {
            capacity[via[at]] -= 1
            capacity[via[at] ^ 1] += 1
        }
        flow += 1
    }
    return flow
}

// Water already sent on to pumps still to divide it: those pumps are owed the land it was sent
// for, so the waterwork dividing now may not take it. Water given back to a waterwork this water
// came through is not owed anything: it is divided again after.
function reserved(state: HydratedUrGameState, frame: WaterFrame): Source[] {
    const frames = rainOf(state).frames
    const ancestors = new Set<string>()
    for (let id = frame.parentId; id !== undefined;) {
        ancestors.add(id)
        id = frames.find((candidate) => candidate.id === id)?.parentId
    }
    return frames
        .filter(
            (other) =>
                other !== frame && !ancestors.has(other.id) && !other.decided && other.amount > 0
        )
        .map((other) => ({
            hexId: other.hexId,
            amount: other.amount,
            visited: visitedBeyond(state, other)
        }))
}

const owed = (sources: readonly Source[]) =>
    sources.reduce((total, entry) => total + entry.amount, 0)

// What the given water can use with the reserved water using all of its own first: a maximum
// flow found from one that already places the reserved water still places it all.
function usableBeside(
    state: HydratedUrGameState,
    sources: readonly Source[],
    held: readonly Source[],
    irrigated: (hexId: HexId) => boolean
): number {
    return Math.max(0, usableBy(state, [...sources, ...held], irrigated) - owed(held))
}

// The water a waterwork can put to use now: the rest goes back to the waterwork that sent it, or
// for a reservoir on down the river.
export function usableWater(state: HydratedUrGameState, frame: WaterFrame): number {
    return usableBeside(
        state,
        [{ hexId: frame.hexId, amount: frame.amount, visited: visitedBeyond(state, frame) }],
        reserved(state, frame),
        (hexId) => isIrrigated(state, hexId)
    )
}

// How much more water a pump in reach could use on top of an allocation being made.
export function pumpRoom(
    state: HydratedUrGameState,
    frame: WaterFrame,
    allocation: WaterAllocation,
    hexId: HexId
): number {
    const irrigated = (target: HexId) =>
        isIrrigated(state, target) || allocation.irrigate.includes(target)
    const visited = visitedBeyond(state, frame)
    const sent = allocated({ irrigate: [], forward: allocation.forward })
    const others = allocation.forward.filter((entry) => entry.hexId !== hexId)
    // Augmenting a flow never takes water back from a source, so the others keep theirs.
    const sources = [...others, { hexId, amount: Infinity }].map((entry) => ({ ...entry, visited }))
    return Math.max(0, usableBeside(state, sources, reserved(state, frame), irrigated) - sent)
}

// The canals water can run along with the waterworks built so far: a reservoir's own canals
// onto land, and every canal a pump fed by them reaches, never into a river or past another
// pump. Whether water reaches them this season depends on the rain; this is only where it can.
export function wetCanals(state: Pick<UrGameState, 'canals' | 'waterworks'>): Set<CanalId> {
    const wet = new Set<CanalId>()
    const pumps = new Map(
        state.waterworks
            .filter((waterwork) => waterwork.kind === WaterworkKind.Pump)
            .map((pump) => [pump.hexId, pump])
    )
    const fed: HexId[] = []
    const feed = (hexId: HexId) => {
        if (pumps.has(hexId) && !fed.includes(hexId)) fed.push(hexId)
    }
    for (const reservoir of state.waterworks) {
        if (reservoir.kind !== WaterworkKind.Reservoir) continue
        for (const next of canalConnections(state, reservoir.hexId)) {
            if (isRiver(next)) continue
            wet.add(canalId(reservoir.hexId, next))
            feed(next)
        }
    }
    for (let index = 0; index < fed.length; index++) {
        const start = fed[index]
        const limit = reach(pumps.get(start)!)
        const distance = new Map<HexId, number>([[start, 0]])
        const queue: HexId[] = [start]
        while (queue.length > 0) {
            const current = queue.shift()!
            const steps = distance.get(current)!
            if (steps >= limit) continue
            for (const next of canalConnections(state, current)) {
                if (isRiver(next)) continue
                wet.add(canalId(current, next))
                if (pumps.has(next)) {
                    feed(next)
                    continue
                }
                if (distance.has(next)) continue
                distance.set(next, steps + 1)
                queue.push(next)
            }
        }
    }
    return wet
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
    const irrigated = (hexId: HexId) =>
        isIrrigated(state, hexId) || allocation.irrigate.includes(hexId)
    const held = reserved(state, frame)
    if (usableBy(state, held, irrigated) < owed(held)) {
        return 'Water already sent on needs that land'
    }
    // Water a pump cannot use would only come straight back, so it is never sent.
    const sent = total - allocation.irrigate.length
    const visited = visitedBeyond(state, frame)
    const forward = allocation.forward.map((entry) => ({ ...entry, visited }))
    if (usableBeside(state, forward, held, irrigated) < sent) {
        return allocation.forward.length === 1
            ? 'More water than that pump can use'
            : 'More water than those pumps can use'
    }
    if (total !== usableWater(state, frame)) return 'All the water that can be used must be used'
    return undefined
}

// The allocation when the monarch has no choice to make, if there is one: no water can be used,
// a pump's single water goes to its own land, one pump is the only way on, or everything in reach
// can be watered at once with nothing shared between the land and the pumps.
export function forcedAllocation(
    state: HydratedUrGameState,
    frame: WaterFrame
): WaterAllocation | undefined {
    const usable = usableWater(state, frame)
    if (usable === 0) return { irrigate: [], forward: [] }
    const targets = waterTargets(state, frame)
    const irrigable = targets.own ? [targets.own, ...targets.lands] : targets.lands
    if (targets.own && frame.amount === 1) return { irrigate: [targets.own], forward: [] }
    if (irrigable.length === 0 && targets.pumps.length === 1) {
        return { irrigate: [], forward: [{ hexId: targets.pumps[0], amount: usable }] }
    }
    const visited = visitedBeyond(state, frame)
    const held = reserved(state, frame)
    const irrigated = (hexId: HexId) => isIrrigated(state, hexId)
    const forward = targets.pumps.map((hexId) => ({
        hexId,
        amount: usableBeside(state, [{ hexId, amount: Infinity, visited }], held, irrigated)
    }))
    const everything = { irrigate: irrigable, forward: forward.filter((entry) => entry.amount > 0) }
    const fits =
        allocated(everything) === usable &&
        allocationProblem(state, frame, everything) === undefined
    return fits ? everything : undefined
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
    const visited = visitedBeyond(state, frame)
    for (const entry of allocation.forward.toReversed()) {
        rain.frames.push({
            id: `${frame.id}>${entry.hexId}`,
            hexId: entry.hexId,
            amount: entry.amount,
            visited,
            decided: false,
            parentId: frame.id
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
    if (frame.parentId === undefined) {
        rain.water += frame.amount
        steps.push({ kind: 'returned', hexId: frame.hexId, amount: frame.amount })
        return
    }
    const parent = rain.frames.find((candidate) => candidate.id === frame.parentId)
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

export const STAGE_ORDER: RainStage[] = [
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
    const position = stagePosition(rain)
    if (position < course.length) {
        const hexId = course[position]
        rain.reached = hexId
        const reservoir = state.waterworkAt(hexId)
        if (reservoir?.kind === WaterworkKind.Reservoir && rain.water > 0) {
            const capacity = waterworkFigure(reservoir.era, reservoir.kind)
            const amount = capacity === 'M' ? rain.water : Math.min(capacity, rain.water)
            rain.water -= amount
            rain.frames.push({ id: hexId, hexId, amount, visited: [], decided: false })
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
    delete rain.reached
}

// How far along its stage's course the water is: the next river area it reaches.
export function stagePosition(rain: Pick<Rain, 'stage' | 'reached'>): number {
    if (rain.reached === undefined) return 0
    const reached = STAGE_COURSES[rain.stage].indexOf(rain.reached)
    assert(reached >= 0, 'The water has reached an area on its course')
    return reached + 1
}

export function pendingFrame(state: HydratedUrGameState): { frame: WaterFrame; index: number } {
    const rain = rainOf(state)
    const index = rain.frames.length - 1
    const frame = rain.frames[index]
    assertExists(frame, 'Water is waiting for a decision')
    assert(!frame.decided, 'The waiting water has not been divided')
    return { frame, index }
}
