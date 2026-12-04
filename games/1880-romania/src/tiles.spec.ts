import { describe, expect, it } from 'vitest'
import {
    TileCatalog1880,
    isBoomtown,
    sameStopCounts,
    type TileDefinition,
    type TileFace
} from '@tabletop/18xx'
import { BucharestLocationId, MapRomania, TLocationIds } from './map.js'
import {
    OOLabel,
    TileCatalogRomania,
    TileColorOrderRomania,
    TileSetRomania,
    preservesStopsRomania,
    tileFaceRomania
} from './tiles.js'

const total = (filter: (definition: TileDefinition) => boolean = () => true) =>
    TileSetRomania.manifest.entries
        .filter((entry) => entry.faceDefinitionIds.some((id) => filter(tileById(id))))
        .reduce((sum, entry) => sum + (entry.count as number), 0)
const tileById = (id: string) => {
    const definition = TileSetRomania.definitions.find((tile) => tile.id === id)
    if (!definition) throw new Error(`Unknown tile ${id}`)
    return definition
}
const count = (number: string) =>
    TileSetRomania.manifest.entries.find((entry) => entry.id === number)?.count
const exits = (face: TileFace) =>
    new Set(
        face.paths.flatMap((path) =>
            path.endpoints.flatMap((end) => (end.kind === 'edge' ? [end.edge] : []))
        )
    )
const stops = (face: TileFace, kind: string) =>
    face.nodes.filter((node) => node.kind === kind).length
const sameLabels = (a: TileFace, b: TileFace) =>
    a.labels.length === b.labels.length && a.labels.every((label) => b.labels.includes(label))
const nextColor = (color: string) => TileColorOrderRomania[TileColorOrderRomania.indexOf(color) + 1]

/** Whether some tile of the next color may replace the face: label, stops and track kept. */
function upgrades(before: TileFace): TileDefinition[] {
    return TileSetRomania.definitions.filter(
        (definition) =>
            definition.face.color === nextColor(before.color) &&
            sameLabels(before, definition.face) &&
            preservesStopsRomania(before, definition.face) &&
            exits(definition.face).size >= exits(before).size
    )
}

describe('1880 Romania tiles', () => {
    it('counts the tile overview (p. 18)', () => {
        expect(total()).toBe(179)
        expect(total((tile) => tile.face.color === 'yellow')).toBe(83)
        expect(total((tile) => tile.face.color === 'green')).toBe(58)
        expect(total((tile) => tile.face.color === 'brown')).toBe(29)
        expect(total((tile) => tile.face.color === 'gray')).toBe(9)
        // The tile overview's seven #6 and six #57 (the BoardGameGeek tile thread found the
        // reverse in some boxes), its two #611 and six #887.
        expect([count('6'), count('57'), count('611'), count('887')]).toEqual([7, 6, 2, 6])
        expect(count('19')).toBe(1)
        expect(count('18')).toBeUndefined()
        expect(count('8858')).toBe(1)
        expect(count('8858a')).toBe(1)
    })

    it('shares 1880 China’s tile definitions under their own ids', () => {
        const shared = TileSetRomania.manifest.entries.filter((entry) =>
            entry.faceDefinitionIds.some((id) => id.startsWith('1880:'))
        )
        expect(shared.map((entry) => entry.id).toSorted()).toEqual(
            [
                '235',
                '8850',
                '8851',
                '8852',
                '8854',
                '8855',
                '8856',
                '8857',
                '8858',
                '8862',
                '8863',
                '8864',
                '8865',
                '8866',
                '8871',
                '8872',
                '8873'
            ].toSorted()
        )
        for (const entry of shared)
            expect(tileById(entry.faceDefinitionIds[0])).toBe(
                TileCatalog1880.get(entry.faceDefinitionIds[0])
            )
        expect(TileCatalogRomania.entries().map((tile) => tile.id)).toEqual([
            '1880-romania:L141',
            '1880-romania:8858a',
            '1880-romania:L152',
            '1880-romania:L153',
            '1880-romania:L154',
            '1880-romania:L148',
            '1880-romania:L149',
            '1880-romania:L150',
            '1880-romania:L151'
        ])
    })

    it('prints Bucharest’s tiles with two cities until brown', () => {
        const [yellow, green, brown, gray] = ['L148', 'L149', 'L150', 'L151'].map((number) =>
            tileFaceRomania(`1880-romania:${number}`)
        )
        expect([yellow, green, brown, gray].map((face) => face.labels)).toEqual([
            ['B'],
            ['B'],
            ['B'],
            ['B']
        ])
        expect(
            [yellow, green, brown, gray].map((face) =>
                face.nodes.map((node) =>
                    node.kind === 'city' && node.revenue.kind === 'fixed'
                        ? [node.revenue.amount, node.stationSlots]
                        : undefined
                )
            )
        ).toEqual([
            [
                [30, 1],
                [30, 1]
            ],
            [
                [40, 1],
                [40, 1]
            ],
            [[60, 4]],
            [[80, 4]]
        ])
    })

    it('upgrades Bucharest B from the printed hex to yellow L148, green L149, brown L150, gray L151', () => {
        const printed = MapRomania.location(BucharestLocationId).preprintedTile
        const chain = [printed]
        for (;;) {
            const next = upgrades(chain[chain.length - 1])
            if (!next.length) break
            expect(next, chain[chain.length - 1].color).toHaveLength(1)
            chain.push(next[0].face)
        }
        expect(
            chain
                .slice(1)
                .map(
                    (face) =>
                        TileSetRomania.definitions.find((tile) => tile.face === face)?.printedNumber
                )
        ).toEqual(['L148', 'L149', 'L150', 'L151'])
        // Its printed sections stay on L148 unrotated.
        expect([...exits(printed)].every((edge) => exits(chain[1]).has(edge))).toBe(true)
    })

    it('gives every printed hex kind a way up to gray, or to brown for towns', () => {
        const printedKinds = new Map<string, TileFace>()
        for (const location of MapRomania.definition.locations.filter((entry) => entry.buildable)) {
            const face = location.preprintedTile
            if (!face.nodes.length) continue
            const key = `${face.labels.join()}/${face.nodes.map((node) => node.kind).join()}`
            if (!printedKinds.has(key)) printedKinds.set(key, face)
        }
        const reach = (face: TileFace): string[] => {
            const next = upgrades(face)
            return next.length ? [next[0].face.color, ...reach(next[0].face)] : []
        }
        for (const [key, face] of printedKinds) {
            if (isBoomtown(face)) continue
            const chain = reach(face)
            const towns = stops(face, 'town') > 0
            const twoTowns = stops(face, 'town') === 2
            expect(chain, key).toEqual(
                twoTowns
                    ? ['yellow']
                    : towns
                      ? ['yellow', 'green', 'brown']
                      : ['yellow', 'green', 'brown', 'gray']
            )
        }
    })

    it('lets a medium city become a town or a city, and a double one two towns or OO', () => {
        const medium = MapRomania.location('H12').preprintedTile
        const double = MapRomania.location('B18').preprintedTile
        const yellow = TileSetRomania.definitions.filter((tile) => tile.face.color === 'yellow')
        const kindsOf = (tile: TileDefinition) => [
            stops(tile.face, 'city'),
            stops(tile.face, 'town')
        ]
        const unlabelled = yellow.filter((tile) => !tile.face.labels.length)
        expect(unlabelled.some((tile) => kindsOf(tile).join() === '1,0')).toBe(true)
        expect(unlabelled.some((tile) => kindsOf(tile).join() === '0,1')).toBe(true)
        expect(
            unlabelled
                .filter((tile) => kindsOf(tile).join() === '0,2')
                .map((tile) => tile.printedNumber)
        ).toEqual(['8854', '8855', '8856', '8857', '8858', 'L152', 'L153', 'L154'])
        expect(tileFaceRomania('1880:235').labels).toEqual([OOLabel])
        expect(isBoomtown(medium) && medium.nodes.length === 2).toBe(true)
        expect(isBoomtown(double) && double.nodes.length === 4).toBe(true)
        // The OO tile then follows the OO chain to the single gray OO, 123a.
        expect(reachNumbers(tileFaceRomania('1880:235'))).toEqual(['8862', '8872', '123a'])
    })

    it('upgrades the T cities through 401/447, 405, 497 and 494', () => {
        for (const id of TLocationIds) {
            const printed = MapRomania.location(id).preprintedTile
            expect(
                upgrades(printed)
                    .map((tile) => tile.printedNumber)
                    .toSorted()
            ).toEqual(['401', '447'])
        }
        expect(reachNumbers(tileFaceRomania('18xx:401'))).toEqual(['405', '497', '494'])
    })

    it('joins OO and Bucharest cities in brown and keeps other stops', () => {
        expect(
            preservesStopsRomania(tileFaceRomania('1880:8862'), tileFaceRomania('1880:8872'))
        ).toBe(true)
        expect(
            preservesStopsRomania(
                tileFaceRomania('1880-romania:L149'),
                tileFaceRomania('1880-romania:L150')
            )
        ).toBe(true)
        expect(preservesStopsRomania(tileFaceRomania('18xx:57'), tileFaceRomania('18xx:14'))).toBe(
            sameStopCounts(tileFaceRomania('18xx:57'), tileFaceRomania('18xx:14'))
        )
        expect(
            preservesStopsRomania(tileFaceRomania('1880:8850'), tileFaceRomania('18xx:14'))
        ).toBe(false)
    })
})

function reachNumbers(face: TileFace): string[] {
    const next = upgrades(face)
    if (!next.length) return []
    return [next[0].printedNumber, ...reachNumbers(next[0].face)]
}
