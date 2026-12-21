import { describe, expect, it } from 'vitest'
import { assertExists, HexOrientation } from '@tabletop/common'
import { EighteenFortySixTileSet } from '@tabletop/1846'
import { createTileDrawing } from '@tabletop/18xx-ui'
import { TileLayouts1846 } from './mapView.js'

const Orientations = [HexOrientation.Flat, HexOrientation.Pointy]

describe('1846 tiles', () => {
    it('draw every node and path in both board orientations', () => {
        for (const tile of EighteenFortySixTileSet.definitions)
            for (const orientation of Orientations) {
                const drawing = createTileDrawing(
                    tile.face,
                    orientation,
                    0,
                    TileLayouts1846[tile.id]
                )
                expect(drawing.nodes).toHaveLength(tile.face.nodes.length)
                expect(drawing.paths).toHaveLength(tile.face.paths.length)
            }
    })

    it.each(['1846:298', '1846:299', '1846:300'])(
        'keep Chicago’s four cities apart on %s, a station each and one revenue shown',
        (id) => {
            const tile = EighteenFortySixTileSet.definitions.find(
                (definition) => definition.id === id
            )
            assertExists(tile, `${id} is an 1846 tile`)
            for (const orientation of Orientations) {
                const { nodes } = createTileDrawing(tile.face, orientation, 0, TileLayouts1846[id])
                const centres = new Set(nodes.map(({ center }) => `${center.x},${center.y}`))
                expect(centres.size).toBe(4)
                expect(nodes.map(({ slots }) => slots.length)).toEqual([1, 1, 1, 1])
                expect(nodes.filter((node) => !node.revenueHidden)).toHaveLength(1)
            }
        }
    )
})
