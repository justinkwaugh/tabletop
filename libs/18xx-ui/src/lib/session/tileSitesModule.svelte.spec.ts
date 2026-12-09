import { describe, expect, it } from 'vitest'
import type { TileInventory, TrackRules } from '@tabletop/18xx'
import {
    TestTrackHomeLocationId,
    minimalPlayState,
    minimalTrackMap,
    minimalTrackRules,
    minimalTrackTileSet
} from '@tabletop/18xx/testing'
import { TileSitesModule } from './tileSitesModule.svelte.js'
import type { TilePlanSession } from './tilePlanModule.svelte.js'
import { testSession } from './moduleTestSession.js'

// A corner hex of the radius-2 test map meets three neighbours, on edges side by side.
const Corner = '2,-2'
const BesideHome = '0,-1'
const Gentle = '18xx:8'
const Straight = '18xx:9'

function sites(
    rules: TrackRules = minimalTrackRules(),
    options: { tileGroups?: string[][]; publishing?: boolean; inventory?: TileInventory } = {}
) {
    const state: TilePlanSession['state'] = {
        ...minimalPlayState(),
        tileInventory: options.inventory ?? minimalTrackTileSet.createInventory()
    }
    const harness = testSession(state, { trackRules: rules }, [], {
        publishing: options.publishing ?? false
    })
    let enabled = $state(true)
    const module = new TileSitesModule(
        harness.session,
        () => ({ map: minimalTrackMap, tileGroups: options.tileGroups }),
        () => enabled
    )
    return {
        module,
        setEnabled(value: boolean) {
            enabled = value
        }
    }
}

describe('TileSitesModule', () => {
    it('shows no hexes until a tile is pointed at, and none once it is not', () => {
        const { module } = sites()
        expect(module.definitionId).toBeUndefined()
        expect(module.locationIds).toEqual([])
        module.point(Straight)
        expect(module.locationIds.length).toBeGreaterThan(0)
        module.point(undefined)
        expect(module.locationIds).toEqual([])
    })

    it('shows every hex the tile may be laid on next, whether or not track has reached it', () => {
        const { module } = sites()
        module.point(Straight)
        expect(module.locationIds).toContain(BesideHome)
        // Track runs off no edge, and no tile of the set replaces the home's green city.
        expect(module.locationIds).not.toContain(Corner)
        expect(module.locationIds).not.toContain(TestTrackHomeLocationId)

        module.point(Gentle)
        expect(module.locationIds).toContain(Corner)
    })

    it('leaves out hexes the title forbids the tile for good', () => {
        const { module } = sites({
            ...minimalTrackRules(),
            placementRestriction: (placement) =>
                placement.locationId === BesideHome ? 'No track here' : undefined
        })
        module.point(Straight)
        expect(module.locationIds).not.toContain(BesideHome)
    })

    it('shows every hex of a piece the tile fits', () => {
        const Partner = '1,-1'
        const { module } = sites(
            {
                ...minimalTrackRules(),
                placementRestriction: (placement) =>
                    placement.locationId === Partner
                        ? 'The piece is laid from its first hex'
                        : undefined
            },
            { tileGroups: [[BesideHome, Partner]] }
        )
        module.point(Straight)
        expect(module.locationIds).toContain(Partner)
    })

    it('shows a tile the supply has run out of where it would fit', () => {
        const inventory = minimalTrackTileSet.createInventory()
        for (const [locationId, pieceId] of [
            ['2,0', 'test-track/straight/1'],
            ['-2,0', 'test-track/straight/2']
        ])
            inventory.placements[locationId] = { pieceId, definitionId: Straight, rotation: 0 }
        const { module } = sites(undefined, { inventory })
        module.point(Straight)
        expect(module.locationIds).toContain(BesideHome)
    })

    it('shows nothing while publishing', () => {
        const { module } = sites(undefined, { publishing: true })
        module.point(Straight)
        expect(module.definitionId).toBeUndefined()
        expect(module.locationIds).toEqual([])
    })

    it('gives way while another look ahead holds the map, and shows again after', () => {
        const { module, setEnabled } = sites()
        module.point(Straight)
        setEnabled(false)
        expect(module.locationIds).toEqual([])
        setEnabled(true)
        expect(module.locationIds).toContain(BesideHome)
    })
})
