import { assertExists, shuffle, type Prng } from '@tabletop/common'
import { Terrain } from '../components/terrain.js'
import {
    SIDES,
    acrossSide,
    oppositeSide,
    tileId,
    type Side,
    type Tile,
    type TileId
} from '../model/tiles.js'
import type { MapLayout } from './catalog.js'
import { MapFeature, drainPolders, foundCities, layRailway } from './features.js'

export enum MapSize {
    Small = 'small',
    Medium = 'medium',
    Large = 'large'
}

// The rulebook advises about ten land tiles for each player.
const LAND_PER_PLAYER: Record<MapSize, number> = {
    [MapSize.Small]: 8,
    [MapSize.Medium]: 11,
    [MapSize.Large]: 15
}
const SMALLEST_LAND: Record<MapSize, number> = {
    [MapSize.Small]: 16,
    [MapSize.Medium]: 20,
    [MapSize.Large]: 26
}
const SEA_SHARE = 0.3
const LAND_PER_RIVER = 12
const ATTEMPTS = 24

const LAND_MIX: readonly (readonly [Terrain, number])[] = [
    [Terrain.Pasture, 0.31],
    [Terrain.Woods, 0.22],
    [Terrain.Rock, 0.14],
    [Terrain.Mountain, 0.19],
    [Terrain.Desert, 0.14]
]

const NEEDED_NEAR_HOME = [Terrain.Woods, Terrain.Rock, Terrain.Pasture, Terrain.Mountain] as const

type Draft = Map<TileId, Tile>

export type MapPlan = { readonly size: MapSize; readonly features: readonly MapFeature[] }

export function generateMap(players: number, { size, features }: MapPlan, random: Prng): MapLayout {
    const land = Math.max(SMALLEST_LAND[size], players * LAND_PER_PLAYER[size])
    const drafts = Array.from({ length: ATTEMPTS }, () => draftMap(land, random))
    const scored = drafts.map((draft) => ({ draft, score: scoreOf(draft, players) }))
    const best = scored.toSorted((a, b) => b.score - a.score).at(0)
    assertExists(best, 'A map has been drafted')
    const { draft } = best
    carveRivers(draft, Math.max(1, Math.round(land / LAND_PER_RIVER)), random)
    if (features.includes(MapFeature.Polders)) drainPolders(draft, random)
    if (features.includes(MapFeature.Cities)) foundCities(draft, random)
    const tiles = [...draft.values()]
    return { tiles, rails: features.includes(MapFeature.Trains) ? layRailway(tiles, random) : [] }
}

function draftMap(land: number, random: Prng): Draft {
    const total = Math.round(land / (1 - SEA_SHARE))
    const cells = blob(total, random)
    const sea = new Set(seaCells(cells, total - land, random))
    const terrains = LAND_MIX.flatMap(([terrain, share]) =>
        Array.from({ length: Math.ceil(land * share) }, () => terrain)
    )
    shuffle(terrains, random.random)
    const draft: Draft = new Map()
    for (const id of cells) {
        const terrain = sea.has(id) ? Terrain.Sea : (terrains.pop() ?? Terrain.Pasture)
        draft.set(id, { id, terrain })
    }
    return draft
}

function blob(total: number, random: Prng): TileId[] {
    const reach = Math.ceil(Math.sqrt(total / 3)) + 2
    const cells: { id: TileId; far: number }[] = []
    for (let r = -reach; r <= reach; r++) {
        for (let q = -reach; q <= reach; q++) {
            const x = q + r / 2
            const y = r * 0.866
            cells.push({ id: tileId({ q, r }), far: Math.hypot(x, y) + random.random() * 0.9 })
        }
    }
    return cells
        .toSorted((a, b) => a.far - b.far)
        .slice(0, total)
        .map(({ id }) => id)
}

function seaCells(cells: readonly TileId[], count: number, random: Prng): TileId[] {
    const onMap = new Set(cells)
    const sea = new Set<TileId>()
    const seeds = 2 + random.randInt(3)
    const edge = cells.slice(Math.floor(cells.length / 2))
    for (let seed = 0; seed < seeds; seed++) sea.add(edge[random.randInt(edge.length)])
    while (sea.size < count) {
        const from = [...sea][random.randInt(sea.size)]
        const next = acrossSide(from, random.randInt(SIDES.length))
        if (onMap.has(next)) sea.add(next)
    }
    return [...sea]
}

function neighborsOn(draft: Draft, id: TileId): Tile[] {
    return SIDES.flatMap((side) => draft.get(acrossSide(id, side)) ?? [])
}

function within(draft: Draft, id: TileId, steps: number): Tile[] {
    const found = new Set([id])
    let edge = [id]
    for (let step = 0; step < steps; step++) {
        edge = edge
            .flatMap((from) => neighborsOn(draft, from))
            .filter(({ terrain }) => terrain !== Terrain.Sea)
            .map((tile) => tile.id)
            .filter((next) => !found.has(next))
        for (const next of edge) found.add(next)
    }
    return [...found].flatMap((next) => draft.get(next) ?? [])
}

function scoreOf(draft: Draft, players: number): number {
    const land = [...draft.values()].filter(({ terrain }) => terrain !== Terrain.Sea)
    const starts = land.filter(({ id, terrain }) => {
        if (terrain === Terrain.Mountain || terrain === Terrain.Desert) return false
        const near = within(draft, id, 2).map((tile) => tile.terrain)
        return NEEDED_NEAR_HOME.every((needed) => near.includes(needed))
    })
    const same = land.reduce(
        (sum, { id, terrain }) =>
            sum + neighborsOn(draft, id).filter((other) => other.terrain === terrain).length,
        0
    )
    const lonely = land.filter(({ id }) => within(draft, id, 3).length < 4).length
    return Math.min(starts.length, players * 4) * 3 - same * 0.5 - lonely * 2
}

function carveRivers(draft: Draft, count: number, random: Prng) {
    const springs = [...draft.values()].filter(({ terrain }) => terrain === Terrain.Mountain)
    shuffle(springs, random.random)
    let carved = 0
    for (const { id } of springs) {
        if (carved === count) return
        const course = riverFrom(draft, id, random)
        if (course === undefined) continue
        for (const { tile, sides } of course) {
            const before = draft.get(tile)
            assertExists(before, 'A river stays on the map')
            draft.set(tile, { ...before, rivers: [sides] })
        }
        carved += 1
    }
}

type Reach = { readonly tile: TileId; readonly sides: Side[] }

function riverFrom(draft: Draft, spring: TileId, random: Prng): Reach[] | undefined {
    const cameBy = new Map<TileId, Side>()
    const open = [spring]
    for (let index = 0; index < open.length; index++) {
        const from = open[index]
        const sides = [...SIDES]
        shuffle(sides, random.random)
        for (const side of sides) {
            if (isDesert(draft, from) && cameBy.get(from) === side) continue
            const next = draft.get(acrossSide(from, side))
            if (next === undefined || cameBy.has(next.id) || next.id === spring) continue
            if (next.terrain === Terrain.Sea) {
                const course = traceBack(cameBy, spring, from, side)
                return course.length > 1 ? course : undefined
            }
            if (!canCarry(draft, next)) continue
            cameBy.set(next.id, side)
            open.push(next.id)
        }
    }
    return undefined
}

function isDesert(draft: Draft, id: TileId): boolean {
    return draft.get(id)?.terrain === Terrain.Desert
}

function canCarry(draft: Draft, { id, terrain, rivers }: Tile): boolean {
    return (
        terrain !== Terrain.Mountain &&
        rivers === undefined &&
        !neighborsOn(draft, id).some((neighbor) => neighbor.rivers !== undefined)
    )
}

function traceBack(
    cameBy: ReadonlyMap<TileId, Side>,
    spring: TileId,
    mouth: TileId,
    out: Side
): Reach[] {
    const course: Reach[] = []
    let tile = mouth
    let leaving = out
    while (tile !== spring) {
        const by = cameBy.get(tile)
        assertExists(by, 'Every reach of a river has one before it')
        const entering = oppositeSide(by)
        course.unshift({ tile, sides: [entering, leaving].toSorted((a, b) => a - b) })
        leaving = by
        tile = acrossSide(tile, entering)
    }
    course.unshift({ tile: spring, sides: [leaving] })
    return course
}
