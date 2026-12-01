import { describe, expect, it } from 'vitest'
import { RailwayMapState, rotateTileFace, type TileEdge, type TileRevenue } from '@tabletop/18xx'
import { BoardTileIdsRomania, IstanbulStopGroupRomania } from './boards.js'
import { VariantIdsRomania, type VariantRomania } from './variants.js'
import { DanubeHarborIds, MapRomania } from './map.js'
import { TileSetRomania } from './tiles.js'

const board = (variantId: VariantRomania) =>
    new RailwayMapState(MapRomania, TileSetRomania, TileSetRomania.createInventory([], variantId))
const hexes = (variantId: VariantRomania) =>
    MapRomania.definition.locations
        .map((location) => location.id)
        .filter((id) => board(variantId).inPlay(id))
const stages = (revenue: TileRevenue | undefined) =>
    revenue?.kind === 'staged' ? revenue.values.map((value) => value.amount) : undefined
const exits = (state: RailwayMapState, id: string): TileEdge[] => {
    const tile = state.tile(id)
    return rotateTileFace(tile.face, tile.rotation)
        .paths.flatMap((path) =>
            path.endpoints.flatMap((end) => (end.kind === 'edge' ? [end.edge] : []))
        )
        .toSorted()
}

describe('1880 Romania variant boards (§XI)', () => {
    it('prints part of the full map: 48 hexes for Transylvania, 68 for the Kingdom', () => {
        expect(hexes('transylvania')).toHaveLength(48)
        expect(hexes('kingdom')).toHaveLength(68)
        expect(hexes('amira')).toEqual(
            MapRomania.definition.locations
                .map((location) => location.id)
                .filter((id) => id === 'F12' || hexes('kingdom').includes(id))
        )
        expect(hexes('transylvania')).toEqual(expect.arrayContaining(['B4', 'H2', 'E1', 'F12']))
        expect(hexes('transylvania')).not.toContain('I17')
        expect(hexes('kingdom')).toEqual(expect.arrayContaining(['I17', 'K19', 'J26', 'G9']))
        expect(hexes('kingdom')).not.toContain('F12')
        expect(hexes('kingdom')).not.toContain('B4')
    })

    it('runs every printed track and arrow to a hex on the board', () => {
        for (const variantId of VariantIdsRomania) {
            const state = board(variantId)
            for (const id of hexes(variantId)) {
                for (const edge of exits(state, id)) {
                    const crossing = state.across(id, edge)
                    expect(crossing, `${variantId} ${id} ${edge}`).toBeDefined()
                    const neighbor = crossing!.location
                    // A fixed neighbor must print track to meet it; a white hex can take a tile.
                    if (!neighbor.buildable)
                        expect(
                            exits(state, neighbor.id),
                            `${variantId} ${id} ${edge} meets ${neighbor.id}`
                        ).toContain(crossing!.edge)
                }
            }
        }
    })

    it('prints the Transylvania board’s red and gray hexes', () => {
        const state = board('transylvania')
        const at = (id: string) => state.tile(id)
        expect(at('A17').placement?.definitionId).toBe(BoardTileIdsRomania.cernauti)
        expect(at('A17').face.nodes.map((node) => [node.kind, stages(node.revenue)])).toEqual([
            ['offboard', [30, 40, 50, 60]]
        ])
        expect(exits(state, 'A17')).toEqual([0])
        expect(MapRomania.neighbor('A17', 0)?.id).toBe('B16')
        // Istanbul, one red area over G11 and G13, entered from Sibiu's two southern sides.
        for (const id of ['G11', 'G13']) {
            expect(state.location(id).stopGroup).toBe(IstanbulStopGroupRomania)
            expect(stages(at(id).face.nodes[0]?.revenue)).toEqual([10, 20, 40, 50])
            expect(MapRomania.neighbor(id, exits(state, id)[0]!)?.id).toBe('F12')
        }
        // Rădăuți: a gray town to Cernăuți, B14 and C15.
        expect(at('B16').face).toMatchObject({ color: 'gray' })
        expect(at('B16').face.nodes).toEqual([
            { id: 'town', kind: 'town', revenue: { kind: 'fixed', amount: 20 } }
        ])
        expect(exits(state, 'B16').map((edge) => MapRomania.neighbor('B16', edge)?.id)).toEqual([
            'C15',
            'B14',
            'A17'
        ])
        // Brașov: a gray city of one space to Făgăraș and E15.
        expect(at('F16').face.color).toBe('gray')
        expect(at('F16').face.nodes).toMatchObject([{ kind: 'city', stationSlots: 1 }])
        expect(stages(at('F16').face.nodes[0]?.revenue)).toEqual([20, 30, 40, 50])
        expect(exits(state, 'F16').map((edge) => MapRomania.neighbor('F16', edge)?.id)).toEqual([
            'F14',
            'E15'
        ])
        // Sinnicolau Mare stays as the full board prints it.
        expect(at('E1').placement).toBeUndefined()
    })

    it('prints the Kingdom board’s Vienna & Budapest and Cluj-Napoca', () => {
        for (const variantId of ['kingdom', 'amira'] as const) {
            const state = board(variantId)
            const vienna = state.tile('G9')
            expect(vienna.placement?.definitionId).toBe(BoardTileIdsRomania.vienaBudapesta)
            expect(vienna.face.nodes).toMatchObject([{ id: 'city', kind: 'city', stationSlots: 1 }])
            expect(stages(vienna.face.nodes[0]?.revenue)).toEqual([20, 30, 50, 70])
            expect(exits(state, 'G9').map((edge) => MapRomania.neighbor('G9', edge)?.id)).toEqual([
                'H8',
                'G11',
                'H10'
            ])
            const cluj = state.tile('B16')
            expect(cluj.placement?.definitionId).toBe(BoardTileIdsRomania.clujNapoca)
            expect(cluj.face.nodes).toMatchObject([{ kind: 'offboard' }])
            expect(stages(cluj.face.nodes[0]?.revenue)).toEqual([20, 30, 40, 50])
            expect(exits(state, 'B16').map((edge) => MapRomania.neighbor('B16', edge)?.id)).toEqual(
                ['A17', 'B18']
            )
        }
    })

    it('lays Sibiu’s red tile on F12 for Amira, TR’s home, toward G11 and G13', () => {
        const state = board('amira')
        const sibiu = state.tile('F12')
        expect(sibiu.placement?.definitionId).toBe(BoardTileIdsRomania.sibiu)
        expect(sibiu.face.color).toBe('red')
        expect(sibiu.face.nodes).toMatchObject([{ id: 'city', kind: 'city', stationSlots: 1 }])
        expect(stages(sibiu.face.nodes[0]?.revenue)).toEqual([20, 30, 40, 50])
        expect(exits(state, 'F12').map((edge) => MapRomania.neighbor('F12', edge)?.id)).toEqual([
            'G11',
            'G13'
        ])
        expect(board('kingdom').tile('F12').placement).toBeUndefined()
    })

    it('reprints the Kingdom board’s terrain: none at H8, two mountains at I7', () => {
        for (const variantId of ['kingdom', 'amira'] as const) {
            const state = board(variantId)
            expect(state.location('H8').terrain).toBeUndefined()
            expect(state.location('I7').terrain).toEqual({ cost: 20, kinds: ['mountain'] })
            expect(state.location('G17').terrain).toEqual(MapRomania.location('G17').terrain)
        }
        expect(MapRomania.location('H8').terrain?.cost).toBe(20)
        expect(MapRomania.location('I7').terrain?.cost).toBe(10)
        const transylvania = board('transylvania')
        for (const id of hexes('transylvania').filter((id) => !transylvania.tile(id).placement))
            expect(transylvania.location(id).terrain, id).toEqual(MapRomania.location(id).terrain)
    })

    it('prints no political border on any of them', () => {
        for (const variantId of VariantIdsRomania) {
            const state = board(variantId)
            for (const { id } of MapRomania.definition.locations)
                expect(
                    state.location(id).borders?.some((border) => border.kind === 'political') ??
                        false,
                    `${variantId} ${id}`
                ).toBe(false)
        }
        expect(
            MapRomania.definition.locations.some((location) =>
                location.borders?.some((border) => border.kind === 'political')
            )
        ).toBe(true)
    })

    it('keeps the Danube harbors that stand on each board', () => {
        const harbors = (variantId: VariantRomania) =>
            DanubeHarborIds.filter((id) => board(variantId).inPlay(id))
        expect(harbors('transylvania')).toEqual(['H4'])
        expect(harbors('kingdom')).toEqual(['G23', 'G25', 'I7', 'J20', 'K9', 'K17'])
        for (const id of harbors('kingdom'))
            expect(
                board('kingdom')
                    .location(id)
                    .markers?.map((marker) => marker.id)
            ).toContain('port')
    })

    it('leaves every red and gray board hex fixed', () => {
        for (const variantId of VariantIdsRomania) {
            const state = board(variantId)
            for (const tile of TileSetRomania.boardTiles({
                variantId,
                placements: {},
                retiredPieceIds: []
            }))
                expect(state.location(tile.locationId).buildable, tile.locationId).toBe(false)
        }
    })
})
