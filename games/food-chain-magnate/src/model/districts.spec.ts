import { describe, expect, it } from 'vitest'
import { CampaignKind } from '../components/campaigns.js'
import { EmployeeType } from '../components/employees.js'
import { Good } from '../components/goods.js'
import {
    APARTMENT_NINE_THREE_QUARTERS,
    APARTMENT_PI,
    RURAL_AREA,
    TileSet,
    houseLabel,
    mapTilesOf
} from '../components/map.js'
import { MilestoneId } from '../components/milestones.js'
import { Module } from '../components/modules.js'
import { rulesOf } from '../definition/gameConfig.js'
import { goods, opening, restaurant, staff, town } from '../testing/position.js'
import { Board } from './board.js'
import { serveDinner } from './dinner.js'
import { Axis, Side, type Campaign, type HydratedFoodChainGameState } from './gameState.js'
import { gardenProblem } from './houses.js'
import { campaignRounds, placementProblem, runCampaigns } from './marketing.js'
import { offrampProblem, offrampSites } from './rural.js'

const RULES = rulesOf({ [Module.NewDistricts]: true })

function campaign(
    state: HydratedFoodChainGameState,
    tile: number,
    extra: Partial<Campaign> = {}
): Campaign {
    const [playerId] = state.turnManager.turnOrder
    const placed = { tile, playerId, round: 1, good: Good.Burger, turns: 2, ...extra }
    state.campaigns.push(placed)
    return placed
}

describe('the new districts', () => {
    it('add five tiles, and the tile with the two parks only for lobbyists', () => {
        expect(mapTilesOf([TileSet.NewDistricts]).map((tile) => tile.id)).toEqual([
            21, 22, 23, 24, 25
        ])
        expect(mapTilesOf([TileSet.Parks]).map((tile) => tile.id)).toEqual([26])
    })

    it('print house 25 with its garden, which takes no second one', () => {
        const state = opening()
        town(state, [[21, 3]])
        const board = new Board(state)

        expect(board.house(25).gardenCells).toEqual([
            { x: 0, y: 3 },
            { x: 1, y: 3 }
        ])
        expect(board.demandLimit(board.house(25))).toBe(5)
        expect(gardenProblem(state, board, 25, Side.North)).toBe('That house already has a garden')
    })

    it('print two houses on one tile and three lemonade stands on another', () => {
        const state = opening()
        town(state, [[22, 23]])
        const board = new Board(state)

        expect(board.houses().map((house) => house.house)).toEqual([21, 22])
        expect(board.house(22).cells[0]).toEqual({ x: 2, y: 0 })
        expect(board.house(21).cells[0]).toEqual({ x: 1, y: 3 })
        expect(board.drinkSources.map((source) => source.good)).toEqual([
            Good.Lemonade,
            Good.Lemonade,
            Good.Lemonade
        ])
    })

    it('seat the apartment buildings between the houses their numbers lie between', () => {
        const state = opening()
        town(state, [
            [24, 25, 17],
            [16, 14, 5]
        ])
        const board = new Board(state)

        expect(board.houses().map((house) => houseLabel(house.house))).toEqual([
            '2',
            'π',
            '4',
            '9¾',
            '10',
            '13'
        ])
        expect(board.house(APARTMENT_PI).cells).toHaveLength(9)
        expect(board.house(APARTMENT_PI).apartment).toBe(true)
    })
})

describe('advertising to an apartment building', () => {
    function block() {
        const state = opening()
        town(state, [[24, 5]])
        return state
    }

    it('places two for every one, with no limit', () => {
        const state = block()
        // A billboard in the corner lot beside the building.
        campaign(state, 15, { cell: { x: 0, y: 1 }, turns: undefined })

        for (let turn = 0; turn < 3; turn++) runCampaigns(state, RULES)

        expect(state.demand[String(APARTMENT_PI)]).toEqual(goods({ burger: 6 }))
    })

    it('pays a bankrupt chain nothing for the tokens its campaigns still place', () => {
        const state = block()
        const [owner] = state.turnManager.turnOrder
        campaign(state, 15, { cell: { x: 0, y: 1 }, turns: undefined })
        state.getPlayerState(owner).milestones.push(MilestoneId.FirstMarketeerUsed)

        expect(runCampaigns(state, RULES).runs[0].income).toBe(10)

        state.bankrupt.push(owner)
        const cash = state.getPlayerState(owner).cash

        expect(runCampaigns(state, RULES).runs[0].income).toBe(0)
        expect(state.getPlayerState(owner).cash).toBe(cash)
    })

    it('lets a mailbox campaign through the building to every corner of its block', () => {
        const state = block()
        campaign(state, 9, { cell: { x: 0, y: 0 } })
        const board = new Board(state)

        expect(board.reach(state.campaigns[0]).map((house) => house.house)).toContain(APARTMENT_PI)
        expect(board.block([{ x: 0, y: 0 }]).has('4,4')).toBe(true)
    })

    it('is remembered as the work of the chain whose campaign it was', () => {
        const state = block()
        campaign(state, 15, { cell: { x: 0, y: 1 } })

        runCampaigns(state, RULES)

        expect(state.marketedBy).toEqual({
            [String(APARTMENT_PI)]: [state.turnManager.turnOrder[0]]
        })
    })

    it('keeps the number 9¾ for the other building', () => {
        expect(houseLabel(APARTMENT_NINE_THREE_QUARTERS)).toBe('9¾')
    })
})

describe('mass marketeers', () => {
    it('run every campaign once more each, and take a turn off only at the end', () => {
        const state = opening()
        town(state, [[5, 3]])
        const [first, second] = state.turnManager.turnOrder
        staff(state, first, EmployeeType.MassMarketeer)
        staff(state, second, EmployeeType.MassMarketeer)
        // Billboards beside house 13, which takes three goods.
        campaign(state, 15, { cell: { x: 0, y: 3 }, turns: 1 })
        campaign(state, 16, { cell: { x: 3, y: 3 }, good: Good.Pizza, turns: 2 })

        expect(campaignRounds(state)).toBe(3)
        const report = runCampaigns(state, rulesOf({ [Module.MassMarketeers]: true }))

        expect(report.rounds).toBe(3)
        expect(report.runs.map((run) => [run.tile, run.ended])).toEqual([
            [15, false],
            [16, false],
            [15, false],
            [16, false],
            [15, true],
            [16, false]
        ])
        expect(state.demand['13']).toEqual(goods({ burger: 2, pizza: 1 }))
        expect(state.campaigns.map((placed) => [placed.tile, placed.turns])).toEqual([[16, 1]])
    })
})

describe('gourmet guides', () => {
    it('lie beside the map and reach every house with a garden, but no apartment building', () => {
        const state = opening(2, { [Module.GourmetCritics]: true })
        town(state, [[21, 24, 5]])
        const board = new Board(state)
        const critic = { kinds: [CampaignKind.GourmetGuide], maxDuration: 3 }

        expect(placementProblem(state, board, critic, new Map(), { tile: 17 })).toBeUndefined()
        expect(
            placementProblem(state, board, critic, new Map(), { tile: 17, cell: { x: 0, y: 0 } })
        ).toBe('That campaign is placed beside the map, not on it')
        campaign(state, 17, { good: Good.Beer })
        runCampaigns(state, RULES)

        expect(state.demand).toEqual({ '25': goods({ beer: 1 }) })
    })
})

describe('the rural area', () => {
    function countryside() {
        const state = opening(2, { [Module.RuralMarketeers]: true })
        town(state, [[5, 3, 4]])
        const [near, far] = state.turnManager.turnOrder
        restaurant(state, near, { x: 8, y: 0 }, { x: 8, y: 1 })
        restaurant(state, far, { x: 10, y: 0 }, { x: 11, y: 1 })
        return { state, near, far }
    }

    it('takes two of a good from each giant billboard, without end', () => {
        const { state } = countryside()
        campaign(state, 21, { turns: undefined })
        campaign(state, 22, { good: Good.Soda, turns: undefined })

        runCampaigns(state, RULES)
        runCampaigns(state, RULES)

        expect(state.demand[String(RURAL_AREA)]).toEqual(goods({ burger: 4, soda: 4 }))
        expect(state.campaigns).toHaveLength(2)
    })

    it('is reached by an offramp where a road runs off the map, clear of any airplane', () => {
        const { state } = countryside()
        campaign(state, 4, { flight: { axis: Axis.Column, start: 12, fromEnd: false } })
        const board = new Board(state)

        const out = (x: number, y: number, step: number) => [
            { x, y },
            { x, y: y + step },
            { x, y: y + 2 * step }
        ]
        const along = (x: number, y: number) => [
            { x, y },
            { x: x + 1, y },
            { x: x + 2, y }
        ]
        const sites = offrampSites(state, board)

        expect(sites).toContainEqual(out(2, -1, -1))
        expect(sites).toContainEqual(along(0, -1))
        expect(sites).toContainEqual(along(2, -1))
        expect(sites).toContainEqual(out(7, 5, 1))
        expect(sites).toContainEqual([
            { x: -1, y: 2 },
            { x: -2, y: 2 },
            { x: -3, y: 2 }
        ])
        expect(offrampProblem(state, board, out(12, -1, -1))).toBe(
            'There is already an airplane there'
        )
        expect(offrampProblem(state, board, along(10, -1))).toBe(
            'There is already an airplane there'
        )
        expect(offrampProblem(state, board, out(3, -1, -1))).toBe(
            'An offramp must join a road at the edge of the map'
        )
        expect(offrampProblem(state, board, out(2, -2, -1))).toBe(
            'An offramp must lie along the edge of the map or straight out from it'
        )
    })

    it('eats last, at the chain nearest to an offramp that has all it wants', () => {
        const { state, near, far } = countryside()
        state.offramps.push({
            cells: [
                { x: 15, y: 2 },
                { x: 16, y: 2 },
                { x: 17, y: 2 }
            ],
            playerId: far
        })
        state.demand[String(RURAL_AREA)] = goods({ burger: 3 })
        state.demand['13'] = goods({ burger: 1 })
        state.getPlayerState(near).goods = goods({ burger: 4 })
        state.getPlayerState(far).goods = goods({ burger: 3 })

        const report = serveDinner(state, RULES)

        expect(report.sales.map((sale) => sale.house)).toEqual([13, RURAL_AREA])
        expect(report.sales[1]).toMatchObject({ playerId: far, income: 30 })
        expect(report.sales[1].offers.map((offer) => offer.distance)).toEqual([1, 2])
    })

    it('goes hungry while no offramp leads to it', () => {
        const { state, near } = countryside()
        state.demand[String(RURAL_AREA)] = goods({ burger: 1 })
        state.getPlayerState(near).goods = goods({ burger: 1 })

        expect(serveDinner(state, RULES).sales).toEqual([])
        expect(state.demand[String(RURAL_AREA)]).toEqual(goods({ burger: 1 }))
    })

    it('pays the first marketeer milestone for each token placed there', () => {
        const { state, near } = countryside()
        state.getPlayerState(near).milestones.push(MilestoneId.FirstMarketeerUsed)
        campaign(state, 21, { turns: undefined })

        const report = runCampaigns(state, RULES)

        expect(report.runs[0].income).toBe(10)
        expect(state.getPlayerState(near).cash).toBe(10)
    })
})
