import { describe, expect, it } from 'vitest'
import { Prng } from '@tabletop/common'
import { firstRestaurantSites } from '../actions/setup.js'
import { stillToChoose } from '../actions/structure.js'
import { isStoreGoods } from '../actions/rounds.js'
import { goodsTotal } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import { Board } from '../model/board.js'
import { goods } from '../testing/position.js'
import { Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

function placeFirstRestaurant(table: Table, playerId: string) {
    const state = table.hydrated
    const [site] = firstRestaurantSites(state, new Board(state))
    table.act(playerId, { type: ActionType.PlaceFirstRestaurant, ...site })
}

describe('placing the first restaurants', () => {
    it('goes in reverse turn order, and those who passed then place in turn order', () => {
        const table = new Table(3, 11)
        const [first, second, third] = table.state.turnManager.turnOrder
        expect(table.active).toBe(third)
        table.act(third, { type: ActionType.PassFirstRestaurant })
        expect(table.active).toBe(second)
        placeFirstRestaurant(table, second)
        expect(table.active).toBe(first)
        table.act(first, { type: ActionType.PassFirstRestaurant })

        expect(table.active).toBe(first)
        expect(() => table.act(first, { type: ActionType.PassFirstRestaurant })).toThrow(
            'You must place your restaurant now'
        )
        placeFirstRestaurant(table, first)
        expect(table.active).toBe(third)
        placeFirstRestaurant(table, third)
        expect(table.state.machineState).toBe(MachineState.ChoosingReserve)
        expect(table.state.restaurants.map((restaurant) => restaurant.playerId)).toEqual([
            second,
            first,
            third
        ])
    })
})

describe('choosing the order of business', () => {
    it('asks each chain in the order of choosing and makes the track the turn order', () => {
        const table = new Table(3, 11)
        const random = new Prng({ seed: 5, invocations: 0 })
        table.playBotUntil(MachineState.OrderOfBusiness, random)
        const choosing = stillToChoose(table.hydrated)
        expect(choosing).toHaveLength(3)
        expect(table.active).toBe(choosing[0])
        table.act(choosing[0], { type: ActionType.ChooseOrder, position: 2 })
        expect(table.active).toBe(choosing[1])
        expect(stillToChoose(table.hydrated)).toEqual(choosing.slice(1))
        table.act(choosing[1], { type: ActionType.ChooseOrder, position: 0 })
        expect(table.state.machineState).toBe(MachineState.Working)
        expect(table.state.turnManager.turnOrder).toEqual([choosing[1], choosing[2], choosing[0]])
        expect(table.active).toBe(choosing[1])
    })
})

describe('the freezer at clean up', () => {
    function withFreezer(stock: Parameters<typeof goods>[0]) {
        const table = new Table(2, 11)
        const random = new Prng({ seed: 3, invocations: 0 })
        table.playBotUntil(MachineState.Working, random)
        const holder = table.active
        table.edit((state) => {
            const player = state.getPlayerState(holder)
            player.milestones.push(MilestoneId.FirstToThrowAway)
            player.goods = goods(stock)
        })
        return { table, holder, random }
    }

    it('lets its owner throw food away when everything would fit', () => {
        const { table, holder, random } = withFreezer({ burger: 2, soda: 1 })
        table.edit((state) => {
            for (const player of state.players) player.working = []
        })
        table.playBotUntil(MachineState.CleanUp, random)
        expect(table.state.activePlayerIds).toEqual([holder])
        const held = table.hydrated.getPlayerState(holder).goods
        const [stored] = table.act(holder, {
            type: ActionType.StoreGoods,
            keep: goods({ burger: 1 })
        })
        expect(table.state.machineState).toBe(MachineState.Restructuring)
        expect(table.hydrated.getPlayerState(holder).goods).toEqual(goods({ burger: 1 }))
        // The history shows what did not fit; coffee is poured away and never counted.
        expect(isStoreGoods(stored) && stored.metadata).toEqual({
            thrownAway: goods({ burger: held.burger - 1, soda: held.soda })
        })
    })

    it('asks nobody whose freezer is empty', () => {
        const { table, random } = withFreezer({})
        table.edit((state) => {
            for (const player of state.players) {
                player.working = []
                player.milestones = [MilestoneId.FirstToThrowAway]
            }
        })
        table.playBotUntil(MachineState.Restructuring, random)
        expect(table.state.players.map((player) => goodsTotal(player.goods))).toEqual([0, 0])
    })
})
