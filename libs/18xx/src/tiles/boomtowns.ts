import type { TileFace, TileNode } from './tile.js'

/**
 * A medium city ("boomtown"), printed as a town within a city: its first yellow tile is a town
 * or a city, chosen by the tile laid (1880 China §X Laying Track; 1880 Romania §VII.3.1).
 */
export const BoomtownNodes: readonly TileNode[] = [
    { id: 'boomtown-city', kind: 'city', stationSlots: 1, revenue: { kind: 'fixed', amount: 0 } },
    { id: 'boomtown-town', kind: 'town', revenue: { kind: 'fixed', amount: 0 } }
]

/** A double medium city: two towns or an OO city, chosen by the yellow tile laid. */
export const DoubleBoomtownNodes: readonly TileNode[] = [0, 1].flatMap((index): TileNode[] => [
    {
        id: `boomtown-city-${index}`,
        kind: 'city',
        stationSlots: 1,
        revenue: { kind: 'fixed', amount: 0 }
    },
    { id: `boomtown-town-${index}`, kind: 'town', revenue: { kind: 'fixed', amount: 0 } }
])

/** The printed hex of a medium city, without track. */
export const BoomtownFace: TileFace = {
    color: 'white',
    nodes: [...BoomtownNodes],
    paths: [],
    labels: []
}

/** The printed hex of a double medium city, without track. */
export const DoubleBoomtownFace: TileFace = {
    color: 'white',
    nodes: [...DoubleBoomtownNodes],
    paths: [],
    labels: []
}

/** Whether the printed hex is a medium city or a double one, whose first tile chooses. */
export function isBoomtown(face: TileFace): boolean {
    return face.nodes.some((node) => node.id.startsWith('boomtown-'))
}

/**
 * A medium city is printed with both its choices; its first tile shows towns or cities, and the
 * printed stops of the other kind go (1880 China §X Laying Track; 1880 Romania §VII.3.1). A tile
 * showing neither keeps them all. Suits ``TrackRules.removedStops``.
 */
export function unchosenBoomtownStops(before: TileFace, after: TileFace): string[] {
    if (!isBoomtown(before)) return []
    const shows = (kind: TileNode['kind']) => after.nodes.some((node) => node.kind === kind)
    const unchosen = shows('city') ? 'town' : shows('town') ? 'city' : undefined
    return before.nodes.filter((node) => node.kind === unchosen).map((node) => node.id)
}
