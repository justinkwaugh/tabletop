// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { assertExists } from '@tabletop/common'
import {
    BUILDINGS,
    BuildingType,
    CITY_COST,
    INN_COST,
    FISHERY_SUPPLY,
    MAX_CITIES,
    ProducerKind,
    Saint,
    costSize,
    houseCost,
    plainCost
} from '@tabletop/antiquity'
import { scenario } from '../../testing/scenarios.js'
import { aidBuilding, aidHouses, aidProducers, aidSettlements } from './buildingAid.js'

const state = scenario('countryside')
const player = state.players.find(({ cities }) => cities.hasBuilt(BuildingType.Granary))

describe('the player aid', () => {
    it('closes a building that stands, and leaves open what does not or can be repeated', () => {
        expect(aidBuilding(state, player, BuildingType.Granary)).toMatchObject({
            built: 1,
            mayBuildAnother: false
        })
        expect(aidBuilding(state, player, BuildingType.Alchemy)).toMatchObject({
            built: 0,
            mayBuildAnother: true,
            cost: { stone: 2 }
        })
        const carts = aidBuilding(state, player, BuildingType.CartShop)
        expect(carts.built).toBeGreaterThan(0)
        expect(carts.mayBuildAnother).toBe(true)
        expect(carts.left).toBe(state.supplyLeft(BuildingType.CartShop))
    })

    it('prices an inn and a city, and closes the city once all four stand', () => {
        const table = scenario('four-cities-countryside')
        const settler = table.players.find(({ cities }) => cities.cityIds.length === MAX_CITIES)
        assertExists(settler, 'The scenario has a player with all their cities')
        const relaxed = settler.cities.works(BuildingType.Philosophy)
        expect(aidSettlements(table, settler)).toEqual([
            {
                kind: 'inn',
                cost: INN_COST,
                built: table.countryside.inns.filter(
                    ({ playerId }) => playerId === settler.playerId
                ).length,
                mayBuildAnother: true
            },
            {
                kind: 'city',
                cost: relaxed ? plainCost(CITY_COST) : CITY_COST,
                built: MAX_CITIES,
                mayBuildAnother: false
            }
        ])
        expect(aidSettlements(state, player)[1].mayBuildAnother).toBe(true)
        expect(aidSettlements(state, undefined)).toEqual([
            { kind: 'inn', cost: INN_COST, built: 0, mayBuildAnother: true },
            { kind: 'city', cost: CITY_COST, built: 0, mayBuildAnother: true }
        ])
    })

    it('prices the producers, and closes the fishery once none are left', () => {
        const table = scenario('countryside')
        const printed = aidProducers(table, undefined)
        expect(printed).toMatchObject([
            { kind: ProducerKind.Woodcutter, cost: { wood: 1 }, seeded: false },
            { kind: ProducerKind.Farm, cost: {}, seeded: true, freeSeedEachRound: false },
            { kind: ProducerKind.Mine, cost: { wood: 1 }, seeded: false },
            { kind: ProducerKind.Fishery, cost: { wood: 1 }, seeded: false, mayBuildAnother: true }
        ])
        const fishery = table.countryside.producers.find(
            ({ kind }) => kind === ProducerKind.Fishery
        )
        assertExists(fishery, 'The scenario has a fishery')
        table.countryside.producers = Array.from({ length: FISHERY_SUPPLY }, () => fishery)
        const closed = aidProducers(table, undefined).filter((entry) => !entry.mayBuildAnother)
        expect(closed).toMatchObject([{ kind: ProducerKind.Fishery, left: 0 }])
    })

    it('says that Biology spares one seed a round, for the farm only', () => {
        const scholar = scenario('countryside').players[0]
        vi.spyOn(scholar.cities, 'works').mockImplementation(
            (type) => type === BuildingType.Biology
        )
        const spared = aidProducers(state, scholar).filter((entry) => entry.freeSeedEachRound)
        expect(spared.map(({ kind }) => kind)).toEqual([ProducerKind.Farm])
    })

    it('marks the houses that stand', () => {
        const built = aidHouses(player).filter((house) => house.built)
        expect(built.map(({ house }) => house)).toEqual(
            player?.cities.houseNumbers().toSorted((a, b) => a - b)
        )
    })

    it('shows the houses San Nicolo gives away as free, once a higher one is paid for', () => {
        const patron = scenario('san-nicolo').players.find(({ cities }) =>
            cities.hasGiftOf(Saint.Nicolo)
        )
        assertExists(patron, 'The scenario has San Nicolo at work')
        const offered = () => aidHouses(patron).filter(({ built }) => !built)
        expect(offered().map(({ cost }) => cost)).toEqual(
            offered().map(({ house }) => houseCost(house))
        )
        const [lowest, limit] = offered().map(({ house }) => house)
        patron.startPlan().freeHousesBelow = [limit]
        const free = offered().filter(({ cost }) => costSize(cost) === 0)
        expect(free.map(({ house }) => house)).toEqual([lowest])
    })

    it('shows a spectator everything open at its printed cost', () => {
        expect(aidBuilding(state, undefined, BuildingType.Granary)).toEqual({
            building: BuildingType.Granary,
            cost: BUILDINGS[BuildingType.Granary].cost,
            built: 0,
            mayBuildAnother: true
        })
        const houses = aidHouses(undefined)
        expect(houses.some(({ built }) => built)).toBe(false)
        expect(houses[19].cost).toEqual(houseCost(20))
    })
})
