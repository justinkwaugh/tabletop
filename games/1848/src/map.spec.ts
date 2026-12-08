import { describe, expect, it } from 'vitest'
import { TileEdges, rotateTileEdge } from '@tabletop/18xx'
import { Colonies1848, Map1848, colony1848 } from './map.js'
import { TileSet1848 } from './tiles.js'

/** The gauge borders the research engine prints, each side named once, by printed coordinate. */
const ResearchBorders: Readonly<Record<string, readonly number[]>> = {
    B4: [4, 5],
    B5: [1],
    C3: [4],
    C4: [0, 1, 2, 5],
    C5: [0, 5],
    C6: [0, 5],
    C7: [0, 5],
    C8: [0, 5],
    C9: [0, 5],
    C10: [0],
    F7: [0],
    D4: [3, 4, 5],
    F4: [3, 4, 5],
    D5: [1, 2, 3],
    D10: [2, 3],
    D8: [2, 3],
    D7: [2, 3],
    D6: [2, 3],
    D9: [2, 3],
    E3: [4],
    E4: [0, 1, 2, 5],
    E5: [0],
    F5: [1, 2, 3, 4],
    F6: [0, 1, 5],
    G3: [4],
    G4: [0, 1, 2],
    G5: [3],
    G6: [2, 3, 4],
    G7: [0, 1, 5],
    G8: [0],
    H4: [3, 4],
    H5: [1],
    H7: [3],
    H8: [2, 3]
}

/** A hex side by the two hexes it divides. */
function side(locationId: string, edge: number): string {
    const neighbor = TileEdges.find((entry) => entry === edge)
    const across = neighbor === undefined ? undefined : Map1848.neighbor(locationId, neighbor)
    return [locationId, across?.id ?? '?'].sort().join('|')
}

describe('the 1848 map', () => {
    it('draws the colony borders exactly where the gauge changes', () => {
        const research = new Set(
            Object.entries(ResearchBorders).flatMap(([id, edges]) =>
                edges.map((edge) => side(id, edge))
            )
        )
        const drawn = new Set(
            Map1848.definition.locations.flatMap((location) =>
                (location.borders ?? [])
                    .filter((border) => border.kind === 'province')
                    .map((border) => side(location.id, border.edge))
            )
        )
        expect([...drawn].sort()).toEqual([...research].sort())
    })

    it('marks each border from both sides', () => {
        for (const location of Map1848.definition.locations)
            for (const border of location.borders ?? []) {
                const across = Map1848.neighbor(location.id, border.edge)
                expect(
                    across?.borders?.some((other) => other.edge === rotateTileEdge(border.edge, 3)),
                    `${location.id} ${border.edge}`
                ).toBe(true)
            }
    })

    it('puts every land hex in one colony, and the offboards and sea in none', () => {
        const ids = Colonies1848.flatMap((colony) => colony.locationIds.split(' '))
        expect(new Set(ids).size).toBe(ids.length)
        for (const location of Map1848.definition.locations)
            expect(!!colony1848(location.id), location.id).toBe(
                location.preprintedTile.color === 'white' || location.id === 'D1'
            )
    })

    it('holds the 100 tiles of the manifest', () => {
        const counts = TileSet1848.manifest.entries.reduce(
            (sum, entry) => sum + (entry.count === 'unlimited' ? 0 : entry.count),
            0
        )
        expect(counts).toBe(100)
    })
})
