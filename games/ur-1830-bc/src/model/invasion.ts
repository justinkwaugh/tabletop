import { ERA_DEFINITIONS, WaterworkKind, waterworkFigure } from '../components/eras.js'
import type { HexId } from '../components/map.js'
import { RainStage, type HydratedUrGameState, type Waterwork } from './gameState.js'
import { STAGE_COURSES, STAGE_ORDER, targetsFrom } from './water.js'

// The Southern Peoples invade when no water leaves the river's mouth (6.1, 7). Each waterwork must
// use all the water it can (6.1), so the sea's share turns only on which land the monarchs pick
// where waterworks reach the same land: the forecast plays every such choice.
export type InvasionForecast = {
    rain: number
    // Water reaching the sea: the least and the most the monarchs' choices allow.
    least: number
    most: number
    // The choices were too many to play out; `most` is then the whole rain, not worked out.
    rough?: boolean
}

export enum InvasionRisk {
    None = 'none',
    Possible = 'possible',
    Certain = 'certain'
}

export function invasionRisk(forecast: InvasionForecast): InvasionRisk {
    if (forecast.most === 0) return InvasionRisk.Certain
    if (forecast.least === 0) return InvasionRisk.Possible
    return InvasionRisk.None
}

type Reservoir = { stage: RainStage; capacity: number; reach: HexId[] }

// A reservoir's water reaches the land on its canals and, through the pumps it feeds, every
// area those pumps reach; a pump's own land is irrigated only by that pump.
function reachOf(state: HydratedUrGameState, hexId: HexId): HexId[] {
    const nothingIrrigated = () => false
    const lands = new Set<HexId>()
    const seen = new Set<HexId>([hexId])
    const queue: { hexId: HexId; visited: HexId[] }[] = [{ hexId, visited: [] }]
    for (let frame = queue.shift(); frame !== undefined; frame = queue.shift()) {
        const targets = targetsFrom(state, frame, nothingIrrigated)
        if (targets.own) lands.add(targets.own)
        for (const land of targets.lands) lands.add(land)
        const visited =
            state.waterworkAt(frame.hexId)?.kind === WaterworkKind.Pump
                ? [...frame.visited, frame.hexId]
                : frame.visited
        for (const pump of targets.pumps) {
            if (seen.has(pump)) continue
            seen.add(pump)
            queue.push({ hexId: pump, visited })
        }
    }
    return [...lands]
}

function reservoirsInFlowOrder(state: HydratedUrGameState): Reservoir[] {
    const reservoirs: Reservoir[] = []
    for (const stage of STAGE_ORDER) {
        for (const hexId of STAGE_COURSES[stage]) {
            const waterwork = state.waterworkAt(hexId)
            if (waterwork?.kind !== WaterworkKind.Reservoir) continue
            const figure = waterworkFigure(waterwork.era, waterwork.kind)
            reservoirs.push({
                stage,
                capacity: figure === 'M' ? Number.POSITIVE_INFINITY : figure,
                reach: reachOf(state, hexId)
            })
        }
    }
    return reservoirs
}

// The water flowing at a point of the season: the stage's water and what waits at the
// junctions, as the rainy season moves it on.
type Flow = { stage: RainStage; water: number; atFour: number; atFive: number }

// The flow at the start of `stage`, having left `flow.stage` with its water.
function flowInto(flow: Flow, stage: RainStage, perRiver: number): Flow {
    let { water, atFour, atFive } = flow
    for (let index = STAGE_ORDER.indexOf(flow.stage); index < STAGE_ORDER.indexOf(stage); index++) {
        switch (STAGE_ORDER[index]) {
            case RainStage.RiverOne:
                atFive += water
                water = perRiver
                break
            case RainStage.RiverTwo:
                atFour += water
                water = perRiver
                break
            case RainStage.RiverThree:
                water = atFour + water
                atFour = 0
                break
            case RainStage.Lower:
                water = atFive + water
                atFive = 0
                break
        }
    }
    return { stage, water, atFour, atFive }
}

// The search gives up past this many positions and says only what it can be sure of.
const SEARCH_LIMIT = 50_000

export function invasionForecast(state: HydratedUrGameState): InvasionForecast {
    const perRiver = ERA_DEFINITIONS[state.era].waterPerRiver
    const rain = 3 * perRiver
    const reservoirs = reservoirsInFlowOrder(state)

    // Each area a reservoir reaches, numbered, and for each reservoir the later ones that reach
    // the same area: only those choices change what follows.
    const lands = [...new Set(reservoirs.flatMap((reservoir) => reservoir.reach))]
    const landIndex = new Map(lands.map((hexId, index) => [hexId, index]))
    const reaches = reservoirs.map((reservoir) =>
        reservoir.reach.map((hexId) => landIndex.get(hexId)!)
    )
    const laterReach = reservoirs.map((_, index) => {
        const later = new Map<number, string>()
        for (const land of reaches[index]) {
            const by = reaches
                .map((reach, other) => (other > index && reach.includes(land) ? other : -1))
                .filter((other) => other >= 0)
            later.set(land, by.join(','))
        }
        return later
    })

    const memo = new Map<string, { least: number; most: number }>()
    let positions = 0
    let rough = false

    // The least and the most land the reservoirs from `index` on can irrigate.
    const play = (index: number, flow: Flow, free: boolean[]): { least: number; most: number } => {
        if (index === reservoirs.length) return { least: 0, most: 0 }
        const reservoir = reservoirs[index]
        const here = flowInto(flow, reservoir.stage, perRiver)
        const open = reaches[index].filter((land) => free[land])
        const used = Math.min(reservoir.capacity, here.water, open.length)
        const key = `${index}|${here.water}|${here.atFour}|${here.atFive}|${free.map((f) => (f ? 1 : 0)).join('')}`
        const known = memo.get(key)
        if (known) return known
        positions += 1
        if (positions > SEARCH_LIMIT) rough = true

        // Areas no later reservoir reaches are alike; so are areas the same later ones reach.
        const groups = new Map<string, number[]>()
        for (const land of open) {
            const by = laterReach[index].get(land)!
            groups.set(by, [...(groups.get(by) ?? []), land])
        }
        const kinds = [...groups.values()]
        const next = { ...here, water: here.water - used }
        let least = Number.POSITIVE_INFINITY
        let most = 0
        const choose = (kind: number, left: number, taken: number[]) => {
            if (rough) return
            if (kind === kinds.length) {
                if (left > 0) return
                const after = [...free]
                for (const land of taken) after[land] = false
                const rest = play(index + 1, next, after)
                least = Math.min(least, used + rest.least)
                most = Math.max(most, used + rest.most)
                return
            }
            const group = kinds[kind]
            for (let count = Math.min(left, group.length); count >= 0; count--) {
                choose(kind + 1, left - count, [...taken, ...group.slice(0, count)])
            }
        }
        choose(0, used, [])
        const result = { least, most }
        memo.set(key, result)
        return result
    }

    const start: Flow = { stage: RainStage.RiverOne, water: perRiver, atFour: 0, atFive: 0 }
    const irrigated = play(
        0,
        start,
        lands.map(() => true)
    )
    if (rough) {
        // Too many choices: the sea gets at least what no reservoir could use, and nothing
        // certain is said about the most.
        const reachable = reservoirs.reduce(
            (total, reservoir) => total + Math.min(reservoir.capacity, reservoir.reach.length),
            0
        )
        return {
            rain,
            least: Math.max(0, rain - Math.min(reachable, lands.length)),
            most: rain,
            rough
        }
    }
    return { rain, least: rain - irrigated.most, most: rain - irrigated.least }
}

// The forecast were one more waterwork built: the state seen with it added, nothing changed.
export function forecastWith(state: HydratedUrGameState, waterwork: Waterwork): InvasionForecast {
    const built: HydratedUrGameState = Object.create(state, {
        waterworks: { value: [...state.waterworks, waterwork] }
    })
    return invasionForecast(built)
}
