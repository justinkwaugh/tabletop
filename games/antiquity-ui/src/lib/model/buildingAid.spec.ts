// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { BUILDINGS, BuildingType, Saint, costSize, houseCost } from '@tabletop/antiquity'
import { scenario } from '../../testing/scenarios.js'
import { aidBuilding, aidHouses } from './buildingAid.js'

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
