import { describe, expect, it } from 'vitest'
import { BOARD_LOOKS } from '@tabletop/prairie-railroads'
import { GRID_LINE, nameHalo } from './boardLook.js'
import { LAND_EDGES, landHalo } from './ground.js'
import groundLayerSource from '../components/board/GroundLayer.svelte?raw'

describe('the board looks', () => {
    it('stands a place’s name on a halo of the land under it: the atlas’s wash, or classic’s flat land', () => {
        for (const x of [LAND_EDGES.west, 400, LAND_EDGES.east]) {
            expect(nameHalo('atlas', x)).toBe(landHalo(x))
            expect(nameHalo('classic', x)).toBe('var(--pr-land)')
        }
    })

    it('draws the grid as a faint ink wash on the atlas and a pale line on classic', () => {
        expect(GRID_LINE).toEqual({
            atlas: { stroke: 'var(--pr-ink)', opacity: 0.12 },
            classic: { stroke: 'var(--pr-ground-grid-line)', opacity: 1 }
        })
    })

    it('draws both grounds from the one ground layer, under one switch on the look', () => {
        expect(BOARD_LOOKS).toEqual(['atlas', 'classic'])
        expect(groundLayerSource).toContain('data-board-look={look}')
        expect(groundLayerSource.match(/\{#if look === 'classic'\}/g)).toHaveLength(1)
        expect(groundLayerSource).toContain('fill="url(#{seaId})"')
        expect(groundLayerSource).toContain('fill="url(#{washId})"')
    })
})
