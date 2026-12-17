import { describe, expect, it } from 'vitest'
import { Prng, assertExists, type GameConfig } from '@tabletop/common'
import { CampaignKind } from '../components/campaigns.js'
import { EmployeeType } from '../components/employees.js'
import { Good } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import { Module } from '../components/modules.js'
import { Axis, BonusKind, type HydratedFoodChainGameState } from '../model/gameState.js'
import { campaignTilesLeft, runCampaigns } from '../model/marketing.js'
import { paydayProblem, salariesPaid, salaryBill } from '../model/payday.js'
import { goods, restaurant, staff, town } from '../testing/position.js'
import { Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { rulesOf } from './gameConfig.js'
import { MachineState } from './states.js'

const NEW: GameConfig = { [Module.NewMilestones]: true }
const RULES = rulesOf(NEW)

// The first working day of two chains on three tiles in a row: house 13, a crossroads, house
// 15. The chain at work has its restaurant on the crossroads.
function workday(config: GameConfig = NEW) {
    const table = new Table(2, 11, undefined, config)
    table.playBotUntil(MachineState.Working, new Prng({ seed: 3, invocations: 0 }))
    const playerId = table.active
    table.edit((state) => {
        town(state, [[5, 3, 4]])
        restaurant(state, playerId, { x: 8, y: 0 }, { x: 8, y: 1 })
        for (const player of state.players) {
            player.employees = []
            player.working = []
            player.milestones = []
            player.goods = goods({})
            player.cash = 0
        }
        state.bank = 1000
    })
    return { table, playerId }
}

function tileOf(state: HydratedFoodChainGameState, kind: CampaignKind): number {
    const [tile] = campaignTilesLeft(state)
        .filter((left) => left.kind === kind)
        .sort((a, b) => a.width * a.height - b.width * b.height)
    assertExists(tile, `No ${kind} tile is left`)
    return tile.number
}

function hire(table: Table, playerId: string, ...types: EmployeeType[]): string[] {
    let ids: string[] = []
    table.edit((state) => {
        ids = staff(state, playerId, ...types).map((employee) => employee.id)
    })
    return ids
}

describe('the marketeers of the new milestones', () => {
    it('bring a marketing trainee two milestones and two cards for placing a billboard', () => {
        const { table, playerId } = workday()
        const [employeeId] = hire(table, playerId, EmployeeType.MarketingTrainee)

        table.act(playerId, {
            type: ActionType.PlaceCampaign,
            employeeId,
            tile: tileOf(table.hydrated, CampaignKind.Billboard),
            good: Good.Burger,
            duration: 2,
            cell: { x: 8, y: 3 },
            turned: false
        })

        const player = table.hydrated.getPlayerState(playerId)
        expect(player.milestones).toEqual([
            MilestoneId.FirstMarketeerUsed,
            MilestoneId.FirstMarketingTraineeUsed
        ])
        expect(player.employees.map((employee) => employee.type)).toEqual([
            EmployeeType.MarketingTrainee,
            EmployeeType.KitchenTrainee,
            EmployeeType.ErrandBoy
        ])
        expect(table.hydrated.campaigns[0].turns).toBe(2)
    })

    it('give the first campaign manager a second tile like the first, at once or never', () => {
        const { table, playerId } = workday()
        const [employeeId] = hire(table, playerId, EmployeeType.CampaignManager)
        const first = {
            type: ActionType.PlaceCampaign,
            employeeId,
            good: Good.Pizza,
            duration: 3,
            turned: false
        }
        table.act(playerId, {
            ...first,
            tile: tileOf(table.hydrated, CampaignKind.Billboard),
            cell: { x: 8, y: 3 }
        })

        const [placed] = table.hydrated.campaigns
        expect(table.hydrated.workTurn().bonus).toEqual({
            kind: BonusKind.Campaign,
            firstCampaignTile: placed.tile,
            turns: 3
        })
        const second = {
            tile: tileOf(table.hydrated, CampaignKind.Billboard),
            cell: { x: 10, y: 3 }
        }
        expect(() => table.act(playerId, { type: ActionType.EndTurn })).toThrow(
            'First place what your milestone gives you, or skip it'
        )
        expect(() => table.act(playerId, { ...first, ...second, good: Good.Beer })).toThrow(
            'The second campaign must match the first in kind, item and length'
        )
        table.act(playerId, { ...first, ...second })

        const state = table.hydrated
        expect(state.campaignsOf(employeeId)).toHaveLength(2)
        expect(state.workTurn().bonus).toBeUndefined()
    })

    it('let that second tile be skipped', () => {
        const { table, playerId } = workday()
        const [employeeId] = hire(
            table,
            playerId,
            EmployeeType.CampaignManager,
            EmployeeType.KitchenTrainee
        )
        table.act(playerId, {
            type: ActionType.PlaceCampaign,
            employeeId,
            tile: tileOf(table.hydrated, CampaignKind.Billboard),
            good: Good.Pizza,
            duration: 1,
            cell: { x: 8, y: 3 },
            turned: false
        })
        table.act(playerId, { type: ActionType.SkipBonus })

        expect(table.hydrated.workTurn().bonus).toBeUndefined()
        expect(table.hydrated.campaigns).toHaveLength(1)
    })

    it('put two different goods on the airplane of the first brand manager', () => {
        const { table, playerId } = workday()
        const [employeeId] = hire(table, playerId, EmployeeType.BrandManager)
        const flight = { axis: Axis.Column, start: 1, fromEnd: false }
        const airplane = {
            type: ActionType.PlaceCampaign,
            employeeId,
            tile: tileOf(table.hydrated, CampaignKind.Airplane),
            good: Good.Burger,
            duration: 2,
            flight
        }

        expect(() => table.act(playerId, { ...airplane, secondGood: Good.Burger })).toThrow(
            'An airplane with two items must advertise two different ones'
        )
        table.act(playerId, { ...airplane, secondGood: Good.Beer })
        const state = table.hydrated
        runCampaigns(state, RULES)

        expect(state.demand['13']).toEqual(goods({ burger: 1, beer: 1 }))
        // The milestone of the first marketeer pays for each of them.
        expect(state.getPlayerState(playerId).cash).toBe(10)
    })

    it('make the radios of the first brand director to be used last for ever', () => {
        const { table, playerId } = workday()
        const [employeeId] = hire(table, playerId, EmployeeType.BrandDirector)

        table.act(playerId, {
            type: ActionType.PlaceCampaign,
            employeeId,
            tile: tileOf(table.hydrated, CampaignKind.Radio),
            good: Good.Soda,
            duration: 1,
            cell: { x: 8, y: 3 },
            turned: false
        })

        expect(table.hydrated.campaigns[0].turns).toBeUndefined()
    })
})

describe('the first new restaurant', () => {
    it('comes with a mailbox for good in its own block', () => {
        const { table, playerId } = workday()
        const [employeeId] = hire(table, playerId, EmployeeType.LocalManager)
        table.act(playerId, {
            type: ActionType.PlaceRestaurant,
            employeeId,
            cell: { x: 5, y: 3 },
            entrance: { x: 6, y: 3 }
        })
        const pending = table.hydrated.workTurn().bonus
        expect(pending).toMatchObject({ kind: BonusKind.Mailbox })
        const mailbox = {
            type: ActionType.PlaceFreeMailbox,
            tile: tileOf(table.hydrated, CampaignKind.Mailbox),
            good: Good.Lemonade,
            turned: false
        }

        expect(() => table.act(playerId, { ...mailbox, cell: { x: 8, y: 3 } })).toThrow(
            'The mailbox must go in the block of your new restaurant'
        )
        table.act(playerId, { ...mailbox, cell: { x: 3, y: 3 } })

        const [placed] = table.hydrated.campaigns
        expect(placed).toMatchObject({ free: true, good: Good.Lemonade })
        expect(placed.turns).toBeUndefined()
        expect(placed.marketeerId).toBeUndefined()
    })
})

describe('payday with the new milestones', () => {
    function payroll() {
        const { table, playerId } = workday()
        hire(table, playerId, EmployeeType.BurgerCook, EmployeeType.PizzaCook)
        const state = table.hydrated
        return { state, player: state.getPlayerState(playerId) }
    }

    it('costs three dollars a head for the chain of the first waitress used', () => {
        const { player } = payroll()
        player.milestones.push(MilestoneId.FirstWaitressUsed)

        expect(salaryBill(player, [])).toMatchObject({ salaried: 2, due: 6 })
    })

    it('takes a food or a drink for a salary from the chain that sold the first beer', () => {
        const { state, player } = payroll()
        player.goods = goods({ burger: 1, coffee: 3 })
        const burger = goods({ burger: 1 })

        expect(paydayProblem(state, player, [], burger)).toBe(
            'Only the “First beer sold” milestone lets you pay a salary with food or drink'
        )
        player.milestones.push(MilestoneId.FirstBeerSold)
        expect(salaryBill(player, [], burger)).toMatchObject({ inKind: 1, due: 5 })
        expect(paydayProblem(state, player, [], goods({ coffee: 1 }))).toBe(
            'You do not have that food or drink'
        )
    })

    it('lets the chain of the first trainer used keep staff it cannot pay', () => {
        const { state, player } = payroll()
        player.cash = 3

        expect(paydayProblem(state, player, [])).toBe(
            'You cannot pay these salaries: let more employees go'
        )
        player.milestones.push(MilestoneId.FirstTrainerUsed)
        expect(paydayProblem(state, player, [])).toBeUndefined()
        expect(salariesPaid(player, salaryBill(player, []))).toBe(3)
        player.milestones.push(MilestoneId.FirstBeerSold)
        player.goods = goods({ pizza: 1 })
        expect(paydayProblem(state, player, [])).toBe(
            'You are still short: pay more salaries with food or drink'
        )
        expect(paydayProblem(state, player, [], goods({ pizza: 1 }))).toBeUndefined()
    })
})

describe('the first of each good sold', () => {
    it('has the seller place a pizza radio on the tile of each of the first houses', () => {
        const { table, playerId } = workday()
        table.edit((state) => {
            state.demand['13'] = goods({ pizza: 1 })
            state.demand['15'] = goods({ burger: 1 })
            state.getPlayerState(playerId).goods = goods({ pizza: 1, burger: 1 })
        })
        const other = table.state.players.find((player) => player.playerId !== playerId)
        table.act(playerId, { type: ActionType.EndTurn })
        if (other && table.state.machineState === MachineState.Working) {
            table.act(other.playerId, { type: ActionType.EndTurn })
        }

        expect(table.state.machineState).toBe(MachineState.PizzaRadios)
        expect(table.hydrated.pizzaRadios).toEqual([{ playerId, house: 13 }])
        const player = table.hydrated.getPlayerState(playerId)
        expect(player.milestones).toContain(MilestoneId.FirstPizzaSold)
        expect(player.milestones).toContain(MilestoneId.FirstBurgerSold)
        expect(table.hydrated.ceoSlotsOf(player)).toBe(4)
        const radio = {
            type: ActionType.PlacePizzaRadio,
            tile: tileOf(table.hydrated, CampaignKind.Radio)
        }
        expect(() => table.act(playerId, { ...radio, cell: { x: 8, y: 3 } })).toThrow(
            'The radio must go on the map tile of the house'
        )
        table.act(playerId, { ...radio, cell: { x: 3, y: 3 } })

        // The radio has run once by the time anyone is asked anything again.
        expect(table.hydrated.campaigns[0]).toMatchObject({
            good: Good.Pizza,
            free: true,
            turns: 1
        })
        expect(table.state.machineState).not.toBe(MachineState.PizzaRadios)
        expect(table.hydrated.demand['13']).toEqual(goods({ pizza: 1 }))
        expect(table.hydrated.marketedBy).toEqual({})
    })
})
