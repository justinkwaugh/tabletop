import type { HexId, MapId } from '@tabletop/ride-the-rails'

/** A name in the sea or on a neighbour's land, centred on its place and turned about it. */
export type GroundName = {
    readonly text: string
    readonly kind: 'water' | 'land'
    readonly x: number
    readonly y: number
    readonly size: number
    readonly rotate: number
}

/**
 * A map's terrain atlas ground, drawn ahead of time from real geography (the generator in
 * `./generator`): board-space paths, one per layer, and each land hex's terrain colour.
 */
export type GroundData = {
    /** Each terrain-coloured hex's fill, softened with its neighbours'. */
    readonly terrain: Readonly<Partial<Record<HexId, string>>>
    /** The sea and the large lakes, islands as holes (even-odd). */
    readonly water: string
    /** The dark line along every coast, on the water side. */
    readonly shoreline: string
    /** The water-lining, three lines round every coast, nearest first. */
    readonly lining: readonly [string, string, string]
    /** The mountains' hachure: short ticks clear of each peak. */
    readonly hachure: string
    readonly names: readonly GroundName[]
}

const GROUND_MODULES: Readonly<Record<MapId, () => Promise<GroundData>>> = {
    'map.usa': () => import('./data/usa.js').then((module) => module.GROUND),
    'map.au': () => import('./data/australia.js').then((module) => module.GROUND),
    'map.ca': () => import('./data/canada.js').then((module) => module.GROUND),
    'map.fr': () => import('./data/france.js').then((module) => module.GROUND),
    'map.de': () => import('./data/germany.js').then((module) => module.GROUND)
}

const loaded = new Map<MapId, Promise<GroundData>>()

/**
 * A map's ground, loaded with the map only (each its own chunk), once. A failed load (a dropped
 * connection) is not kept, so the next request for that map loads it again.
 */
export function loadGround(mapId: MapId): Promise<GroundData> {
    const known = loaded.get(mapId)
    if (known) return known
    const loading = GROUND_MODULES[mapId]()
    loaded.set(mapId, loading)
    loading.catch(() => {
        if (loaded.get(mapId) === loading) loaded.delete(mapId)
    })
    return loading
}
