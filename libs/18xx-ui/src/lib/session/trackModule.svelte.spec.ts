import { describe, expect, it } from 'vitest'
import { TrackConstruction, type TrackLayDetails } from '@tabletop/18xx'
import { assertExists } from '@tabletop/common'
import {
    TestCompanyId,
    TestPlayerId,
    TestTrackHomeLocationId,
    minimalPlayState,
    minimalStationRules,
    minimalTrackMap,
    minimalTrackRules,
    minimalTrackTileSet,
    straightOnlyTrackTileSet
} from '@tabletop/18xx/testing'
import { TrackModule, type TrackSession } from './trackModule.svelte.js'
import { testSession } from './moduleTestSession.js'
import { trackLessTwoCityHome, type Board } from './twoCityHomeBoard.js'

const noPrivateTrack = { trackTerms: () => undefined, earlyTrainCompany: () => undefined }
// No home choice interrupts these track steps.
const stationRules = minimalStationRules

type PrivateActions = ConstructorParameters<typeof TrackModule>[2]
const noPrivateAction: PrivateActions = {
    selection: undefined,
    trackPowerSelection: undefined,
    titlePower: undefined
}

function laying(
    tileSet = minimalTrackTileSet,
    valid = ['LayTile', 'FinishTrack'],
    availability = {},
    privateActions = noPrivateAction,
    privatePowerRules: TrackSession['rules']['privatePowerRules'] = noPrivateTrack,
    board: Board = { map: minimalTrackMap, rules: minimalTrackRules(tileSet), homeNodeId: 'city' }
) {
    const base = minimalPlayState()
    const state: TrackSession['state'] = {
        ...base,
        machineState: 'LayingTrack',
        companies: base.companies.map((company) => ({ ...company, floated: true })),
        cash: [...base.cash, { owner: { kind: 'company', companyId: TestCompanyId }, amount: 100 }],
        tileInventory: tileSet.createInventory(),
        trackStep: { companyId: TestCompanyId, lays: [], completed: false },
        usedPrivatePowerIds: [],
        stations: [
            {
                id: `${TestCompanyId}:home`,
                companyId: TestCompanyId,
                status: 'placed',
                position: { locationId: TestTrackHomeLocationId, nodeId: board.homeNodeId, slot: 0 }
            }
        ]
    }
    let locationsChosen = 0
    const decisions = { selectPrivateTile: () => {}, confirm: async () => {} }
    const harness = testSession(
        state,
        { trackRules: board.rules, privatePowerRules, stationRules },
        valid,
        availability
    )
    const module = new TrackModule(
        harness.session,
        () => ({ map: board.map, tileSet }),
        privateActions,
        decisions,
        () => locationsChosen++
    )
    return { ...harness, module, locationsChosen: () => locationsChosen }
}

/** A stock round in which the title asks for one lay at a single hex, such as 1860's home tile. */
function titleLaying() {
    const base = minimalPlayState()
    const trackStep = { companyId: TestCompanyId, lays: [], completed: false }
    const state: TrackSession['state'] = {
        ...base,
        machineState: 'StockRound',
        companies: base.companies.map((company) => ({ ...company, floated: true })),
        cash: [...base.cash, { owner: { kind: 'company', companyId: TestCompanyId }, amount: 100 }],
        tileInventory: minimalTrackTileSet.createInventory(),
        usedPrivatePowerIds: [],
        stations: [
            {
                id: `${TestCompanyId}:home`,
                companyId: TestCompanyId,
                status: 'placed',
                position: { locationId: TestTrackHomeLocationId, nodeId: 'city', slot: 0 }
            }
        ]
    }
    const rules = {
        trackRules: minimalTrackRules(minimalTrackTileSet),
        privatePowerRules: noPrivateTrack,
        stationRules
    }
    const construction = new TrackConstruction({ ...state, trackStep }, rules.trackRules)
    const locationId = minimalTrackMap.definition.locations
        .map((location) => location.id)
        .find((id) => construction.choices(id).length > 0)
    assertExists(locationId, 'The test map offers a lay')
    const committed: TrackLayDetails[] = []
    const harness = testSession(state, rules, ['SellShares'])
    const module = new TrackModule(
        harness.session,
        () => ({ map: minimalTrackMap, tileSet: minimalTrackTileSet }),
        noPrivateAction,
        { selectPrivateTile: () => {}, confirm: async () => {} },
        () => {},
        () => true,
        () => ({
            construction: {
                choices: (id) => (id === locationId ? construction.choices(id) : []),
                hasChoice: (id) => id === locationId && construction.hasChoice(id),
                canReach: (id) => id === locationId,
                evaluate: (request) => construction.evaluate(request),
                inventoryAfter: (details) => construction.inventoryAfter(details),
                stationsAfter: (details) => construction.stationsAfter(details)
            },
            commit: async (details) => {
                committed.push(details)
            }
        })
    )
    return { module, locationId, committed, applied: harness.applied }
}

describe('TrackModule', () => {
    it('offers a lay the title asks for outside the track step, committed through the title', async () => {
        const { module, locationId, committed, applied } = titleLaying()
        expect(module.showChoices).toBe(true)
        expect(module.canBuild).toBe(true)
        expect(module.locationIds).toEqual([locationId])
        expect(module.reachableLocationIds).toEqual([])
        module.selectLocation(locationId)
        module.previewTile(module.tiles[0].id)
        expect(module.preview?.locationId).toBe(locationId)
        expect(module.consentersToAsk).toEqual([])
        await module.confirm()
        expect(committed.map((details) => details.locationId)).toEqual([locationId])
        expect(applied).toEqual([])
        expect(module.selection).toEqual({})
    })

    it('offers only locations with a legal lay and none outside the track step', () => {
        const { module } = laying()
        expect(module.locationIds.length).toBeGreaterThan(0)
        expect(module.locationIds).not.toContain(TestTrackHomeLocationId)
        expect(
            laying(minimalTrackTileSet, ['FinishTrack'], { selectionsVisible: false }).module
                .selection
        ).toEqual({})
    })

    it('stages location then tile, and leaves the rotation manual when several are legal', () => {
        const { module, locationsChosen } = laying()
        module.selectLocation(module.locationIds[0])
        expect(locationsChosen()).toBe(1)
        expect(module.selection.locationId?.source).toBe('manual')
        expect(module.tiles.map((tile) => tile.id).sort()).toEqual(['18xx:8', '18xx:9'])
        expect(module.selection.definitionId).toBeUndefined()
        module.selectTile('18xx:8')
        expect(module.placements.length).toBeGreaterThan(1)
        expect(module.preview).toBeUndefined()
        module.selectPlacement(module.placements[0])
        expect(module.preview?.definitionId).toBe('18xx:8')
    })

    it('selects a lone tile and its lone rotation automatically, so Back returns to no selection', () => {
        const { module } = laying(straightOnlyTrackTileSet)
        module.selectLocation(module.locationIds[0])
        expect(module.selection.definitionId?.source).toBe('auto')
        expect(module.selection.placement?.source).toBe('auto')
        expect(module.tileInFlight).toBe(true)
        expect(module.preview?.definitionId).toBe('18xx:9')
        module.back()
        expect(module.selection).toEqual({})
        expect(module.tileInFlight).toBe(false)
    })

    it('Back unwinds rotation, tile and location one at a time, and Undo clears the whole selection', () => {
        const { module } = laying()
        module.selectLocation(module.locationIds[0])
        module.selectTile('18xx:8')
        module.selectPlacement(module.placements[0])
        module.back()
        expect(module.selection.placement).toBeUndefined()
        expect(module.selection.definitionId?.value).toBe('18xx:8')
        module.back()
        expect(module.selection.definitionId).toBeUndefined()
        module.selectTile('18xx:8')
        expect(module.stages.undo()).toBe(true)
        expect(module.selection).toEqual({})
        expect(module.stages.undo()).toBe(false)
    })

    it('previews the first rotation of a tile and rotates through the others', () => {
        const { module } = laying()
        module.selectLocation(module.locationIds[0])
        module.previewTile('18xx:8')
        const first = module.preview?.rotation
        expect(first).toBeDefined()
        module.rotatePreview()
        expect(module.preview?.rotation).not.toBe(first)
    })

    it('turns the tile on each tap and keeps the home station on the city it was on', () => {
        const { tileSet, board } = trackLessTwoCityHome()
        const { module } = laying(tileSet, undefined, undefined, undefined, undefined, board)
        module.selectLocation(TestTrackHomeLocationId)
        expect(module.preview?.definitionId).toBe('18xx:59')
        const rotations = [...new Set(module.placements.map((placement) => placement.rotation))]
        expect(rotations.length).toBeGreaterThan(1)
        module.moveStationsTo('city-1')
        const seen: number[] = []
        for (const _ of rotations) {
            assertExists(module.preview, 'A placement is previewed')
            seen.push(module.preview.rotation)
            expect(module.preview.nodeMapping['city-0']).toBe('city-1')
            module.rotatePreview()
        }
        expect(seen).toEqual(rotations)
        expect(module.preview?.rotation).toBe(rotations[0])
    })

    it('moves the home station to the tapped city without turning the tile', () => {
        const { tileSet, board } = trackLessTwoCityHome()
        const { module } = laying(tileSet, undefined, undefined, undefined, undefined, board)
        module.selectLocation(TestTrackHomeLocationId)
        const rotation = module.preview?.rotation
        expect(module.preview?.nodeMapping['city-0']).toBe('city-0')
        expect(module.stationCityChoice).toEqual({
            nodeIds: ['city-0', 'city-1'],
            companyIds: [TestCompanyId]
        })
        module.moveStationsTo('city-1')
        expect(module.preview?.rotation).toBe(rotation)
        expect(module.preview?.nodeMapping['city-0']).toBe('city-1')
        module.moveStationsTo('city-0')
        expect(module.preview?.nodeMapping['city-0']).toBe('city-0')
    })

    it('offers no city choice where the stations have one place on the tile', () => {
        const { module } = laying()
        module.selectLocation(module.locationIds[0])
        module.previewTile('18xx:8')
        expect(module.stationCityChoice).toBeUndefined()
    })

    it('choosing another location restarts the selection', () => {
        const { module } = laying()
        const [first, second] = module.locationIds
        module.selectLocation(first)
        module.selectTile('18xx:8')
        module.selectLocation(second)
        expect(module.selection.locationId?.value).toBe(second)
        expect(module.selection.definitionId).toBeUndefined()
    })

    it('commits one tile lay with the previewed cost', async () => {
        const { module, applied } = laying(straightOnlyTrackTileSet)
        const locationId = module.locationIds[0]
        module.selectLocation(locationId)
        await module.confirm()
        expect(applied).toHaveLength(1)
        expect(applied[0]).toMatchObject({
            type: 'LayTile',
            companyId: TestCompanyId,
            locationId,
            definitionId: '18xx:9',
            expectedCost: 0
        })
    })

    it('refuses to finish the step while a location is selected', async () => {
        const { module, applied } = laying()
        module.selectLocation(module.locationIds[0])
        await expect(module.finish()).rejects.toThrow()
        module.cancel()
        await module.finish()
        expect(applied.map((action) => action.type)).toEqual(['FinishTrack'])
    })

    it('hides choices while a private purchase source is open', () => {
        expect(laying().module.showChoices).toBe(true)
        const { module } = laying(
            minimalTrackTileSet,
            ['LayTile', 'FinishTrack'],
            {},
            {
                selection: 'mine',
                trackPowerSelection: undefined,
                titlePower: undefined
            }
        )
        expect(module.showChoices).toBe(false)
        expect(module.canBuild).toBe(false)
        expect(module.locationIds).toEqual([])
    })

    it('marks only a private power’s own locations, even when it needs no connection', () => {
        const locationId = laying().module.locationIds[0]
        const power = { privateCompanyId: 'P', playerId: TestPlayerId }
        const { module } = laying(
            minimalTrackTileSet,
            ['LayTile', 'FinishTrack'],
            {},
            { ...noPrivateAction, trackPowerSelection: { value: power, source: 'manual' } },
            {
                ...noPrivateTrack,
                trackTerms: () => ({
                    companyId: TestCompanyId,
                    locationIds: [locationId],
                    definitionIds: ['18xx:8', '18xx:9'],
                    payer: { kind: 'company', companyId: TestCompanyId },
                    connected: false
                })
            }
        )
        expect(module.locationIds).toEqual([locationId])
        expect(module.reachableLocationIds).toEqual([])
    })

    it('prices the next lay of the company’s own step, not a private’s or a purchase’s', () => {
        const charged: Board = {
            map: minimalTrackMap,
            rules: {
                ...minimalTrackRules(minimalTrackTileSet),
                availableColors: () => ['yellow'],
                allowance: () => ({ cost: 40 })
            },
            homeNodeId: 'city'
        }
        const charges = (privateActions: PrivateActions) =>
            laying(
                minimalTrackTileSet,
                ['LayTile', 'FinishTrack'],
                {},
                privateActions,
                noPrivateTrack,
                charged
            ).module.layCharges
        const power = { privateCompanyId: 'P', playerId: TestPlayerId }
        expect(charges(noPrivateAction)).toEqual([{ cost: 40, colors: ['yellow'] }])
        expect(charges({ ...noPrivateAction, selection: 'mine' })).toEqual([])
        expect(
            charges({
                ...noPrivateAction,
                trackPowerSelection: { value: power, source: 'manual' }
            })
        ).toEqual([])
    })

    it('cannot build while the session is not interactive', () => {
        const { module } = laying(minimalTrackTileSet, ['LayTile', 'FinishTrack'], {
            interactive: false
        })
        expect(module.canBuild).toBe(false)
        expect(() => module.selectLocation(module.locationIds[0])).toThrow()
    })
})

it('relinquishes track selection when the title selects another construction mode', () => {
    const harness = laying()
    const module = new TrackModule(
        harness.session,
        () => ({ map: minimalTrackMap, tileSet: minimalTrackTileSet }),
        noPrivateAction,
        { selectPrivateTile: () => {}, confirm: async () => {} },
        () => {},
        () => false
    )
    expect(module.canBuild).toBe(false)
    expect(module.selection).toEqual({})
    expect(module.locationIds).toEqual([])
})
