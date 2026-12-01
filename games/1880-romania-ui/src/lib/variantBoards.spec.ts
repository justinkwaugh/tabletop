import { describe, expect, it } from 'vitest'
import {
    BoardTileIdsRomania,
    VariantIdsRomania,
    MapRomania,
    TileSetRomania,
    type VariantRomania
} from '@tabletop/1880-romania'
import { RailwayMapState } from '@tabletop/18xx'
import { createMapDrawing } from '@tabletop/18xx-ui'
import { MapViewRomania } from './mapView.js'

const drawing = (variantId?: VariantRomania) =>
    createMapDrawing(
        MapRomania,
        { tileSet: TileSetRomania, inventory: TileSetRomania.createInventory([], variantId) },
        MapViewRomania
    )
const entry = (scene: ReturnType<typeof drawing>, id: string) => {
    const found = scene.locations.find((location) => location.location.id === id)
    if (!found) throw new Error(`No ${id} drawn`)
    return found
}

describe('1880 Romania variant boards, drawn (§XI)', () => {
    it('draws only each board’s hexes, fitted to them, with no political border', () => {
        const full = drawing()
        for (const variantId of VariantIdsRomania) {
            const scene = drawing(variantId)
            const board = new RailwayMapState(
                MapRomania,
                TileSetRomania,
                TileSetRomania.createInventory([], variantId)
            )
            for (const drawn of scene.locations) {
                expect(drawn.outOfPlay, `${variantId} ${drawn.location.id}`).toBe(
                    !board.inPlay(drawn.location.id)
                )
                expect(drawn.borders.some(({ border }) => border.kind === 'political')).toBe(false)
            }
            expect(scene.bounds.width * scene.bounds.height).toBeLessThan(
                full.bounds.width * full.bounds.height
            )
        }
        expect(
            full.locations.some((drawn) =>
                drawn.borders.some(({ border }) => border.kind === 'political')
            )
        ).toBe(true)
    })

    it('names the boards’ red and gray hexes as printed', () => {
        const names = (variantId: VariantRomania) =>
            drawing(variantId)
                .locations.filter((drawn) => drawn.placed && drawn.nameShown)
                .map((drawn) => [drawn.location.id, drawn.location.name])
        expect(names('transylvania')).toEqual(
            expect.arrayContaining([
                ['A17', 'Cernăuți'],
                ['G13', 'Istanbul'],
                ['B16', 'Rădăuți'],
                ['F16', 'Brașov']
            ])
        )
        expect(names('kingdom')).toEqual(
            expect.arrayContaining([
                ['G9', 'Viena & Budapešta'],
                ['B16', 'Cluj-Napoca']
            ])
        )
        expect(names('amira')).toEqual(expect.arrayContaining([['F12', 'Sibiu']]))
    })

    it('draws Istanbul as one red area over G11 and G13, its values once', () => {
        const scene = drawing('transylvania')
        const west = entry(scene, 'G11'),
            east = entry(scene, 'G13')
        expect(west.nameShown).toBe(false)
        expect(west.joints).toHaveLength(1)
        expect(east.joints).toHaveLength(1)
        expect(west.drawing.nodes.map((node) => node.revenueHidden)).toEqual([true])
        expect(east.drawing.nodes.map((node) => node.revenueHidden)).toEqual([false])
        expect(MapViewRomania.joinedTileEdges?.[BoardTileIdsRomania.istanbulWest]).toEqual([4])
        expect(MapRomania.neighbor('G11', 4)?.id).toBe('G13')
    })

    it('shows the Kingdom board’s reprinted terrain', () => {
        const scene = drawing('kingdom')
        expect(entry(scene, 'H8').location.terrain).toBeUndefined()
        expect(entry(scene, 'I7').location.terrain?.cost).toBe(20)
        expect(entry(drawing(), 'H8').location.terrain?.cost).toBe(20)
    })
})
