import { assertExists, shuffle, type Prng } from '@tabletop/common'
import { Terrain } from '../components/terrain.js'
import { landOf, tileOf, type Land, type LaneId, type PlaceId } from '../model/land.js'
import { SIDES, acrossSide, type Tile, type TileId } from '../model/tiles.js'

// What &Cetera adds to a map.
export enum MapFeature {
    Polders = 'polders',
    Cities = 'cities',
    Trains = 'trains'
}

export const MAP_FEATURES: readonly MapFeature[] = Object.values(MapFeature)

const LAND_PER_POLDER = 7
const LAND_PER_CITY = 14
const LAND_PER_STATION = 3
const LONGEST_LINE = 12
const LINE_ATTEMPTS = 8

type Draft = Map<TileId, Tile>

function neighborsOn(draft: Draft, id: TileId): Tile[] {
    return SIDES.flatMap((side) => draft.get(acrossSide(id, side)) ?? [])
}

function shareOf(draft: Draft, tilesEach: number): number {
    const land = [...draft.values()].filter(({ terrain }) => terrain !== Terrain.Sea)
    return Math.max(1, Math.round(land.length / tilesEach))
}

export function drainPolders(draft: Draft, random: Prng) {
    const coast = [...draft.values()].filter(({ id, terrain }) => {
        const near = neighborsOn(draft, id)
        return (
            terrain === Terrain.Sea &&
            near.some((tile) => tile.terrain !== Terrain.Sea) &&
            near.every(({ rivers }) => rivers === undefined)
        )
    })
    shuffle(coast, random.random)
    for (const tile of coast.slice(0, shareOf(draft, LAND_PER_POLDER))) {
        draft.set(tile.id, { ...tile, terrain: Terrain.Polder })
    }
}

export function foundCities(draft: Draft, random: Prng) {
    const sites = [...draft.values()].filter(
        ({ terrain, rivers }) => terrain === Terrain.Pasture && rivers === undefined
    )
    shuffle(sites, random.random)
    let left = shareOf(draft, LAND_PER_CITY)
    for (const tile of sites) {
        if (left === 0) return
        if (neighborsOn(draft, tile.id).some(({ terrain }) => terrain === Terrain.City)) continue
        draft.set(tile.id, { ...tile, terrain: Terrain.City })
        left -= 1
    }
}

type Track = { readonly end: PlaceId; readonly lanes: readonly LaneId[] }

export function layRailway(tiles: readonly Tile[], random: Prng): LaneId[] {
    const land = landOf(tiles, { irrigated: false, flooded: true })
    const starts = tiles.filter(({ terrain }) => carriesTrack(terrain)).map(({ id }) => id)
    const tracks = Array.from({ length: LINE_ATTEMPTS }, () => {
        const start = starts[random.randInt(starts.length)]
        const [bank] = land.banks(start)
        const { end } = longestTrack(land, bank)
        return longestTrack(land, end).lanes
    })
    const longest = tracks.toSorted((a, b) => b.length - a.length).at(0)
    assertExists(longest, 'Every try finds a track')
    const stations = Math.round(starts.length / LAND_PER_STATION)
    return longest.slice(0, Math.min(stations, LONGEST_LINE))
}

function carriesTrack(terrain: Terrain): boolean {
    return terrain !== Terrain.Sea && terrain !== Terrain.Polder && terrain !== Terrain.City
}

function longestTrack(land: Land, start: PlaceId): Track {
    const tracks: Track[] = [{ end: start, lanes: [] }]
    const seen = new Set([start])
    for (const { end, lanes } of tracks) {
        for (const lane of land.lanes(tileOf(end))) {
            if (lane.from !== end || seen.has(lane.to)) continue
            if (!carriesTrack(land.terrain(tileOf(lane.to)))) continue
            seen.add(lane.to)
            tracks.push({ end: lane.to, lanes: [...lanes, lane.id] })
        }
    }
    const last = tracks.at(-1)
    assertExists(last, 'A track has a start')
    return last
}
