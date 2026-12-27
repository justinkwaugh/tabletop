import { describe, expect, it } from 'vitest'
import { assert } from '@tabletop/common'
import {
    StandardTileCatalog,
    StationPlacement,
    TrackConstruction,
    rotateTileFace,
    tileUpgradeMappings,
    type TileRotation
} from '@tabletop/18xx'
import { exampleGame, playExample } from '@tabletop/18xx/scenarios'
import { Definition } from './definition/gameDefinition.js'
import type { EighteenThirtyState } from './state.js'
import { EighteenThirtyScenarios, completeOpeningAuction } from './scenarios/index.js'
import {
    EighteenThirtyMap,
    EighteenThirtyStationRules,
    EighteenThirtyTileSet,
    EighteenThirtyTrackRules
} from './index.js'

const Rotations: readonly TileRotation[] = [0, 1, 2, 3, 4, 5]

// Plays the opening auction, floats Erie at $100 and passes to Erie's first operating turn,
// optionally changing the map before the stock round ends.
function erieOperates(
    prepareMap: (state: EighteenThirtyState) => EighteenThirtyState = (state) => state
) {
    const play = playExample(EighteenThirtyScenarios, 'opening', 3)
    const player = () => ({ kind: 'player', playerId: play.state.activePlayerIds[0] }) as const
    completeOpeningAuction(play)
    play.act('StartCompany', {
        buyer: player(),
        companyId: 'ERIE',
        marketSpaceId: '0:6',
        expectedPrice: 200
    })
    play.act('FinishStockTurn')
    for (const share of [1, 2, 3, 4]) {
        play.act('BuyShares', {
            buyer: player(),
            certificateId: `ERIE:share:${share}`,
            expectedPrice: 100
        })
        play.act('FinishStockTurn')
    }
    play.replaceState(prepareMap(play.state))
    while (play.state.machineState === 'StockRound') play.act('FinishStockTurn')
    return play
}

describe("Erie's whole-hex home", () => {
    it('keeps other companies out of both Buffalo cities until Erie places its home', () => {
        const { state } = exampleGame(EighteenThirtyScenarios, 'opening', 3)
        const placement = new StationPlacement(state, EighteenThirtyStationRules)
        expect(placement.openSlots('PRR', 'E11', 'city-0')).toEqual([])
        expect(placement.openSlots('PRR', 'E11', 'city-1')).toEqual([])
        expect(placement.openSlots('ERIE', 'E11', 'city-1')).toEqual([0])
    })

    it('places Erie in the first Buffalo city while Buffalo has no track', () => {
        const game = erieOperates()
        expect(game.state.stations.find((station) => station.id === 'ERIE:home')).toMatchObject({
            status: 'placed',
            position: { locationId: 'E11', nodeId: 'city-0' }
        })
        expect(
            game.state.stationReservations.filter((reservation) => reservation.companyId === 'ERIE')
        ).toEqual([])
        expect(game.state.machineState).toBe('LayingTrack')
        expect(game.state.trackStep?.companyId).toBe('ERIE')
    })

    it("lets Erie's president choose a Buffalo city once Buffalo has track", () => {
        const game = erieOperates((state) => ({
            ...state,
            tileInventory: EighteenThirtyTileSet.createInventory([
                { locationId: 'E11', definitionId: '18xx:59', rotation: 0 }
            ])
        }))
        const president = game.state.activePlayerIds[0]
        expect(game.state.machineState).toBe('OperatingSet')
        expect(game.valid(president)).toEqual(['ChooseHomeStation', 'SetRunInstruction'])
        game.act('ChooseHomeStation', { companyId: 'ERIE', locationId: 'E11', nodeId: 'city-1' })
        expect(game.state.stations.find((station) => station.id === 'ERIE:home')).toMatchObject({
            status: 'placed',
            position: { locationId: 'E11', nodeId: 'city-1' }
        })
        expect(
            game.state.stationReservations.filter((reservation) => reservation.companyId === 'ERIE')
        ).toEqual([])
        expect(game.state.machineState).toBe('LayingTrack')
    })

    it("upgrades Buffalo to #59 with Erie's station in either city, for every rotation", () => {
        const game = erieOperates()
        const construction = new TrackConstruction(
            { ...game.state, phaseId: '3' },
            EighteenThirtyTrackRules
        )
        const choices = construction.choices('E11')
        const rotations = [...new Set(choices.map((choice) => choice.rotation))]
        expect(rotations.length).toBeGreaterThan(0)
        for (const rotation of rotations) {
            const erieCities = choices
                .filter((choice) => choice.rotation === rotation)
                .map((choice) => {
                    expect(choice.definitionId).toBe('18xx:59')
                    const erie = construction
                        .stationsAfter(choice)
                        .stations.find((station) => station.id === 'ERIE:home')
                    assert(erie?.status === 'placed', "Erie's home station stays placed")
                    return erie.position
                })
            expect(erieCities).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({ locationId: 'E11', nodeId: 'city-0' }),
                    expect.objectContaining({ locationId: 'E11', nodeId: 'city-1' })
                ])
            )
            expect(erieCities).toHaveLength(2)
        }
    })

    it("offers each rotation once while both Buffalo cities only hold Erie's reservation", () => {
        const { state } = erieOperates()
        const choices = new TrackConstruction(
            {
                ...state,
                phaseId: '3',
                stations: state.stations.map((station) =>
                    station.id === 'ERIE:home'
                        ? { id: station.id, companyId: 'ERIE', status: 'available' }
                        : station
                ),
                stationReservations: [
                    ...state.stationReservations,
                    { companyId: 'ERIE', locationId: 'E11', nodeId: 'city-0' },
                    { companyId: 'ERIE', locationId: 'E11', nodeId: 'city-1' }
                ]
            },
            EighteenThirtyTrackRules
        ).choices('E11')
        expect(choices.length).toBeGreaterThan(0)
        const rotations = choices.map((choice) => choice.rotation)
        expect(new Set(rotations).size).toBe(rotations.length)
    })
})

describe('two-city upgrades', () => {
    it("keeps NYNH's New York reservation on the city joined to its printed track", () => {
        const before = EighteenThirtyMap.location('G19').preprintedTile
        const after = StandardTileCatalog.get('18xx:54').face
        const mappings = Rotations.flatMap((rotation) =>
            tileUpgradeMappings(before, rotateTileFace(after, rotation)).map((mapping) => ({
                rotation,
                mapping
            }))
        )
        expect(mappings.length).toBeGreaterThan(0)
        for (const { rotation, mapping } of mappings) {
            const target = rotateTileFace(after, rotation).paths.filter((path) =>
                path.endpoints.some(
                    (end) => end.kind === 'node' && end.nodeId === mapping['city-0']
                )
            )
            expect(
                target.some((path) =>
                    path.endpoints.some((end) => end.kind === 'edge' && end.edge === 3)
                )
            ).toBe(true)
        }
    })

    it('offers each rotation of a tile on an empty two-town hex once', () => {
        const { state } = exampleGame(EighteenThirtyScenarios, 'construction', 3)
        const choices = new TrackConstruction(
            {
                ...state,
                stations: state.stations.map((station) =>
                    station.id === 'PRR:station:1'
                        ? {
                              id: station.id,
                              companyId: 'PRR',
                              status: 'placed',
                              position: { locationId: 'F6', nodeId: 'city', slot: 0 }
                          }
                        : station
                )
            },
            EighteenThirtyTrackRules
        ).choices('G7')
        expect(choices.length).toBeGreaterThan(0)
        const placements = choices.map((choice) => `${choice.definitionId}/${choice.rotation}`)
        expect(new Set(placements).size).toBe(placements.length)
    })
})

it('registers the home choice only for titles that offer it', () => {
    expect(Object.keys(Definition.runtime.apiActions)).toContain('ChooseHomeStation')
})
