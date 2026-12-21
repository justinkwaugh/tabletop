import { describe, expect, it } from 'vitest'
import { Market1839, TileSet1839 } from '@tabletop/1839'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1839 } from './mapView.js'
import { Presentation1839 } from './presentation.js'

describe('1839 board', () => {
    it('draws both markets’ cells and the depot clear of the map and each other', () => {
        expectBoardAreasClear({
            map: MapView1839.map,
            areas: MapView1839.boardAreas,
            chart: Market1839,
            presentation: Presentation1839
        })
    })

    it('places the two stops of every tile and hex that prints two cities', () => {
        const pairs = [
            ...TileSet1839.definitions.map(({ id, face }) => ({ id, face })),
            ...MapView1839.map.definition.locations.map((location) => ({
                id: location.id,
                face: location.preprintedTile
            }))
        ].filter(({ face }) => face.nodes.filter(({ kind }) => kind === 'city').length > 1)
        expect(pairs.length).toBeGreaterThan(20)
        for (const { id, face } of pairs)
            for (const node of face.nodes)
                expect(
                    MapView1839.layouts?.[id]?.nodePositions?.[node.id],
                    `${id} ${node.id}`
                ).toBeDefined()
    })
})
