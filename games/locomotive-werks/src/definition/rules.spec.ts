import { describe, expect, it } from 'vitest'
import {
    ActionSource,
    GameEngine,
    GameResult,
    assertExists,
    type GameAction,
    type GameConfig
} from '@tabletop/common'
import { createGame } from '../testing/bot.js'
import { HydratedLwGameState, NoSaleReason, type LwGameState } from '../model/gameState.js'
import { LocomotiveId } from '../model/locomotives.js'
import { OrderTie, TaxGoal, isPayTaxes, taxGoal, taxSummary } from '../actions/payTaxes.js'
import { finalStandings } from '../stateHandlers/endOfGame.js'
import { HydratedDevelop, isDevelop } from '../actions/develop.js'
import { planCapacity } from '../actions/expandCapacity.js'
import { isShip } from '../actions/ship.js'
import { PassOverReason, SellingEnd } from '../actions/flowNotes.js'
import { ActionType } from './actions.js'
import { LwRuntime } from './runtime.js'
import { MachineState } from './states.js'
import { PhaseName } from '../stateHandlers/flow.js'
import { StartingCash } from './gameConfig.js'
import { diceOnSpace } from '../model/market.js'

const engine = new GameEngine(LwRuntime)
const masterSeed = '0123456789abcdef0123456789abcdef'

type Table = { game: ReturnType<typeof createGame>; state: LwGameState; actions: GameAction[] }

// The scenarios below count from $12 each, which Queen Start Money gives every table size but five.
const QUEEN_CASH: GameConfig = { startingCash: StartingCash.Queen }

function start(count: number, config: GameConfig = QUEEN_CASH): Table {
    const game = createGame(count, config)
    const order = game.players.map((player) => player.id)
    const { initialState } = engine.startGame(game, {
        masterSeed,
        startingPositions: { playerIds: order }
    })
    return { game, state: initialState, actions: [] }
}

function hydrate(table: Table): HydratedLwGameState {
    return new HydratedLwGameState(structuredClone(table.state))
}

let step = 0
function run(table: Table, action: Record<string, unknown>): Table {
    const [playerId] = table.state.activePlayerIds
    assertExists(playerId, `Nobody acts in ${table.state.machineState}`)
    const full: GameAction = {
        id: `t${step++}`,
        gameId: table.game.id,
        source: ActionSource.User,
        playerId,
        type: ActionType.PassDevelopment,
        ...action
    }
    const result = engine.executeCanonicalAction({
        game: table.game,
        state: table.state,
        action: full
    })
    return {
        game: table.game,
        state: result.updatedState,
        actions: [...table.actions, ...result.processedActions]
    }
}

// Puts every die not yet on the board into Passenger 1's Customer Base.
function fillDicePool(state: HydratedLwGameState) {
    const onBoard = state.spaces.reduce((sum, space) => sum + diceOnSpace(space), 0)
    const passenger = state.space(LocomotiveId.Passenger1)
    passenger.customerBase.push(...Array.from({ length: 20 - onBoard }, () => 1))
}

function edit(table: Table, change: (state: HydratedLwGameState) => void): Table {
    const state = hydrate(table)
    change(state)
    return { ...table, state: state.dehydrate() }
}

const PASSES: Partial<Record<MachineState, Record<string, unknown>>> = {
    [MachineState.Developing]: { type: ActionType.PassDevelopment },
    [MachineState.ExpandingCapacity]: { type: ActionType.ExpandCapacity, purchases: [] }
}

function passUntil(table: Table, machineState: MachineState): Table {
    return passWhile(table, (state) => state.machineState !== machineState)
}

function passWhile(table: Table, going: (state: LwGameState) => boolean): Table {
    let current = table
    while (going(current.state)) {
        const pass = PASSES[current.state.machineState]
        current = run(current, pass ?? { type: ActionType.Ship, locomotiveIds: [] })
    }
    return current
}

describe('setup', () => {
    it.each([
        [3, 10],
        [4, 12]
    ])('gives %i players $%i and a First Generation Passenger works', (count, cash) => {
        const state = hydrate(start(count, {}))
        for (const player of state.players) {
            expect(player.cash).toBe(cash)
            expect(player.plants).toEqual([
                { locomotiveId: LocomotiveId.Passenger1, units: 1, shipped: 0 }
            ])
        }
        const passenger = state.space(LocomotiveId.Passenger1)
        expect(passenger.cards).toBe(4 - count)
        expect(passenger.existingOrders).toHaveLength(3)
        expect(passenger.initialOrder).toBeUndefined()
        expect(state.space(LocomotiveId.Fast1).initialOrder).toBeDefined()
        expect(state.machineState).toBe(MachineState.Developing)
        expect(state.activePlayerIds).toEqual(['p0'])
    })

    it('gives five players $14, no works and one Initial Orders die', () => {
        const state = hydrate(start(5, {}))
        for (const player of state.players) {
            expect(player.cash).toBe(14)
            expect(player.plants).toEqual([])
        }
        const passenger = state.space(LocomotiveId.Passenger1)
        expect(passenger.cards).toBe(4)
        expect(passenger.existingOrders).toEqual([])
        expect(passenger.initialOrder).toBeDefined()
        expect(state.space(LocomotiveId.Fast1).initialOrder).toBeUndefined()
    })

    it.each([
        [StartingCash.Queen, 3, 12],
        [StartingCash.Queen, 4, 12],
        [StartingCash.Queen, 5, 14],
        [StartingCash.Winsome, 3, 10],
        [StartingCash.Winsome, 4, 10],
        [StartingCash.Winsome, 5, 14]
    ])('%s starting cash gives %i players $%i', (startingCash, count, cash) => {
        const state = hydrate(start(count, { startingCash }))
        expect(state.players.every((player) => player.cash === cash)).toBe(true)
    })
})

describe('Locomotive Development', () => {
    it('slides the Initial Orders die and rolls one for the next locomotive', () => {
        let table = start(3)
        const face = hydrate(table).space(LocomotiveId.Fast1).initialOrder
        table = run(table, { type: ActionType.Develop, locomotiveId: LocomotiveId.Fast1 })
        const state = hydrate(table)
        const fast = state.space(LocomotiveId.Fast1)
        expect(fast.initialOrder).toBeUndefined()
        expect(fast.existingOrders).toEqual([face])
        expect(fast.cards).toBe(2)
        expect(state.space(LocomotiveId.Freight1).initialOrder).toBeDefined()
        const developer = state.getPlayerState('p0')
        expect(developer.cash).toBe(4)
        expect(developer.plant(LocomotiveId.Fast1)).toEqual({
            locomotiveId: LocomotiveId.Fast1,
            units: 1,
            shipped: 0
        })
        expect(state.activePlayerIds).toEqual(['p1'])
    })

    it('develops only locomotives with orders, cards left and never developed before', () => {
        let table = start(3)
        expect(hydrate(table).developable('p0')).toEqual([LocomotiveId.Fast1])
        table = edit(table, (state) => {
            state.getPlayerState('p0').cash = 100
            state.space(LocomotiveId.Fast1).cards = 0
        })
        expect(hydrate(table).developable('p0')).toEqual([])
    })

    it('removes unbought cards two generations older when a third generation arrives', () => {
        let table = edit(start(3), (state) => {
            state.getPlayerState('p0').cash = 100
            state.space(LocomotiveId.Fast1).initialOrder = undefined
            state.space(LocomotiveId.Passenger3).initialOrder = 4
        })
        table = run(table, { type: ActionType.Develop, locomotiveId: LocomotiveId.Passenger3 })
        const state = hydrate(table)
        expect(state.space(LocomotiveId.Passenger1).cards).toBe(0)
        const develop = table.actions.find(isDevelop)
        expect(develop?.metadata).toMatchObject({
            retiredLocomotiveId: LocomotiveId.Passenger1,
            retiredCards: 1,
            initialOrder: 4,
            nextLocomotiveId: LocomotiveId.Special2
        })
    })

    it('rolls no Initial Orders die for the next locomotive once the pool is empty', () => {
        let table = edit(start(3), fillDicePool)
        table = run(table, { type: ActionType.Develop, locomotiveId: LocomotiveId.Fast1 })
        const state = hydrate(table)
        expect(state.space(LocomotiveId.Fast1).existingOrders).toHaveLength(1)
        expect(state.space(LocomotiveId.Freight1).initialOrder).toBeUndefined()
        const develop = table.actions.find(isDevelop)
        expect(develop?.metadata?.nextLocomotiveId).toBeUndefined()
        expect(develop?.metadata?.nextRoll).toBeUndefined()
        expect(develop?.revealsInfo).toBeFalsy()
    })

    it('develops without the protected dice stream when it rolls nothing', () => {
        const state = hydrate(edit(start(3), fillDicePool))
        state.protectedPrng = undefined
        const develop = new HydratedDevelop({
            id: 'develop',
            gameId: 'lw',
            source: ActionSource.User,
            type: ActionType.Develop,
            playerId: 'p0',
            locomotiveId: LocomotiveId.Fast1
        })
        develop.apply(state)
        expect(develop.revealsInfo).toBeFalsy()
        expect(state.space(LocomotiveId.Fast1).existingOrders).toHaveLength(1)
    })

    it('passes over players who cannot afford any development', () => {
        let table = edit(start(3), (state) => {
            state.getPlayerState('p1').cash = 7
        })
        table = run(table, { type: ActionType.PassDevelopment })
        expect(table.state.activePlayerIds).toEqual(['p2'])
    })
})

describe('Production Capacity', () => {
    it('buys units at the production cost', () => {
        let table = passUntil(start(3), MachineState.ExpandingCapacity)
        const playerId = table.state.activePlayerIds[0]
        table = run(table, {
            type: ActionType.ExpandCapacity,
            purchases: [{ locomotiveId: LocomotiveId.Passenger1, units: 2 }]
        })
        const player = hydrate(table).getPlayerState(playerId)
        expect(player.cash).toBe(8)
        expect(player.requirePlant(LocomotiveId.Passenger1).units).toBe(3)
    })

    it('upgrades units for the difference in production cost and closes an emptied works', () => {
        let table = edit(passUntil(start(3), MachineState.ExpandingCapacity), (state) => {
            const player = state.getPlayerState(state.activePlayerIds[0])
            player.cash = 50
            player.addPlant(LocomotiveId.Passenger4, 1)
            player.addPlant(LocomotiveId.Freight3, 1)
            player.requirePlant(LocomotiveId.Passenger4).units = 1
        })
        const playerId = table.state.activePlayerIds[0]
        const state = hydrate(table)
        expect(state.canShift(playerId, LocomotiveId.Freight3, LocomotiveId.Passenger4, 1)).toBe(
            false
        )
        table = run(table, {
            type: ActionType.ExpandCapacity,
            purchases: [
                { locomotiveId: LocomotiveId.Freight3, from: LocomotiveId.Passenger4, units: 1 }
            ]
        })
        const player = hydrate(table).getPlayerState(playerId)
        expect(player.cash).toBe(48)
        expect(player.plant(LocomotiveId.Passenger4)).toBeUndefined()
        expect(player.requirePlant(LocomotiveId.Freight3).units).toBe(2)
        expect(player.developed).toContain(LocomotiveId.Passenger4)
        expect(
            hydrate(table)
                .developOptions(playerId)
                .map((option) => option.locomotive.id)
        ).not.toContain(LocomotiveId.Passenger4)
    })

    it('upgrades only to a locomotive the player owns', () => {
        const table = edit(passUntil(start(3), MachineState.ExpandingCapacity), (state) => {
            state.getPlayerState(state.activePlayerIds[0]).cash = 50
        })
        const playerId = table.state.activePlayerIds[0]
        const state = hydrate(table)
        expect(state.canShift(playerId, LocomotiveId.Passenger1, LocomotiveId.Passenger2, 1)).toBe(
            false
        )
        state.getPlayerState(playerId).addPlant(LocomotiveId.Passenger2, 0)
        expect(state.canShift(playerId, LocomotiveId.Passenger1, LocomotiveId.Passenger2, 1)).toBe(
            true
        )
    })

    it('passes over a player with nothing they can afford', () => {
        let table = passUntil(start(3), MachineState.ExpandingCapacity)
        const [first, second, third] = hydrate(table).turnManager.turnOrder
        expect(table.state.activePlayerIds).toEqual([first])
        table = edit(table, (state) => {
            state.getPlayerState(second).cash = 0
        })
        table = run(table, { type: ActionType.ExpandCapacity, purchases: [] })
        expect(table.state.machineState).toBe(MachineState.ExpandingCapacity)
        expect(table.state.activePlayerIds).toEqual([third])
    })

    it('takes the whole plan in one action and ends the turn', () => {
        let table = edit(passUntil(start(3), MachineState.ExpandingCapacity), (state) => {
            const player = state.getPlayerState(state.activePlayerIds[0])
            player.cash = 20
            player.addPlant(LocomotiveId.Passenger2, 0)
        })
        const playerId = table.state.activePlayerIds[0]
        const before = table.actions.length
        table = run(table, {
            type: ActionType.ExpandCapacity,
            purchases: [
                { locomotiveId: LocomotiveId.Passenger1, units: 1 },
                { locomotiveId: LocomotiveId.Passenger2, from: LocomotiveId.Passenger1, units: 2 }
            ]
        })
        expect(table.actions).toHaveLength(before + 1)
        const player = hydrate(table).getPlayerState(playerId)
        expect(player.plant(LocomotiveId.Passenger1)).toBeUndefined()
        expect(player.requirePlant(LocomotiveId.Passenger2).units).toBe(2)
        expect(table.state.activePlayerIds).not.toEqual([playerId])
    })

    it('rejects a plan that overspends, leaving nothing bought', () => {
        const table = passUntil(start(3), MachineState.ExpandingCapacity)
        const playerId = table.state.activePlayerIds[0]
        expect(() =>
            run(table, {
                type: ActionType.ExpandCapacity,
                purchases: [
                    { locomotiveId: LocomotiveId.Passenger1, units: 4 },
                    { locomotiveId: LocomotiveId.Passenger1, units: 4 }
                ]
            })
        ).toThrow()
        expect(hydrate(table).getPlayerState(playerId).cash).toBe(12)
    })

    it('reads a plan on a copy of the state: the cash it leaves, its werks, and what may follow', () => {
        const table = edit(passUntil(start(3), MachineState.ExpandingCapacity), (state) => {
            const player = state.getPlayerState(state.activePlayerIds[0])
            player.cash = 10
            player.requirePlant(LocomotiveId.Passenger1).units = 3
            player.addPlant(LocomotiveId.Fast1, 3)
        })
        const playerId = table.state.activePlayerIds[0]
        const state = hydrate(table)
        const planned = planCapacity(state, playerId, [
            { locomotiveId: LocomotiveId.Passenger1, units: 1 },
            { locomotiveId: LocomotiveId.Fast1, units: 1 },
            { locomotiveId: LocomotiveId.Fast1, from: LocomotiveId.Passenger1, units: 1 }
        ])
        const player = planned.getPlayerState(playerId)
        expect(player.cash).toBe(2)
        expect(player.plants.map((plant) => [plant.locomotiveId, plant.units])).toEqual([
            [LocomotiveId.Passenger1, 3],
            [LocomotiveId.Fast1, 5]
        ])
        expect(planned.canBuyCapacity(playerId, LocomotiveId.Passenger1, 1)).toBe(true)
        expect(planned.canBuyCapacity(playerId, LocomotiveId.Fast1, 1)).toBe(false)
        expect(planned.canShift(playerId, LocomotiveId.Passenger1, LocomotiveId.Fast1, 1)).toBe(
            true
        )
        expect(state.getPlayerState(playerId).cash).toBe(10)
        expect(state.getPlayerState(playerId).requirePlant(LocomotiveId.Fast1).units).toBe(3)
        expect(() =>
            planCapacity(state, playerId, [{ locomotiveId: LocomotiveId.Fast1, units: 3 }])
        ).toThrow()
    })

    it('reads a plan that upgrades every unit out of a werk as closing it', () => {
        const table = edit(passUntil(start(3), MachineState.ExpandingCapacity), (state) => {
            const player = state.getPlayerState(state.activePlayerIds[0])
            player.cash = 20
            player.addPlant(LocomotiveId.Fast1, 1)
        })
        const playerId = table.state.activePlayerIds[0]
        const planned = planCapacity(hydrate(table), playerId, [
            { locomotiveId: LocomotiveId.Fast1, from: LocomotiveId.Passenger1, units: 1 }
        ])
        expect(planned.getPlayerState(playerId).plant(LocomotiveId.Passenger1)).toBeUndefined()
        expect(planned.canBuyCapacity(playerId, LocomotiveId.Passenger1, 1)).toBe(false)
        expect(planned.canBuyCapacity(playerId, LocomotiveId.Fast1, 1)).toBe(true)
    })

    it('knows who still has a turn in Development and in Production Capacity', () => {
        const table = edit(start(3), (state) => {
            state.getPlayerState('p1').cash = 7
            state.getPlayerState('p2').cash = 1
        })
        let state = hydrate(table)
        expect(['p0', 'p1', 'p2'].map((id) => state.hasDevelopmentTurn(id))).toEqual([
            true,
            false,
            false
        ])
        expect(['p0', 'p1', 'p2'].map((id) => state.hasCapacityTurn(id, false))).toEqual([
            true,
            true,
            false
        ])
        state = hydrate(
            edit(table, (edited) => {
                edited.space(LocomotiveId.Passenger1).existingOrders = []
            })
        )
        expect(state.hasCapacityTurn('p2', true)).toBe(false)
        expect(hydrate(table).hasCapacityTurn('p2', true)).toBe(true)
    })
})

describe('Pay Taxes', () => {
    it('takes ten percent rounded down and seats the poorest first, ties keeping their order', () => {
        let table = edit(start(4), (state) => {
            state.getPlayerState('p0').cash = 47
            state.getPlayerState('p1').cash = 19
            state.getPlayerState('p2').cash = 47
            state.getPlayerState('p3').cash = 5
        })
        table = passWhile(table, (state) => state.roundManager.series.length < 2)
        const taxes = table.actions.find(isPayTaxes)
        expect(taxes?.metadata?.payments.map((payment) => payment.tax)).toEqual([4, 1, 4, 0])
        expect(hydrate(table).turnManager.turnOrder).toEqual(['p3', 'p1', 'p0', 'p2'])
        expect(hydrate(table).round()).toBe(2)
    })

    it('sums up the taxes and the next Player Order: cash before and after, each move and the tied runs', () => {
        let table = edit(start(4), (state) => {
            state.getPlayerState('p0').cash = 23
            state.getPlayerState('p1').cash = 25
            state.getPlayerState('p2').cash = 27
            state.getPlayerState('p3').cash = 23
        })
        table = passWhile(table, (state) => state.roundManager.series.length < 2)
        const metadata = table.actions.find(isPayTaxes)?.metadata
        assertExists(metadata, 'Taxes were paid')
        const summary = taxSummary(metadata)
        expect(summary.lines).toEqual([
            { playerId: 'p0', cash: 23, tax: 2, after: 21 },
            { playerId: 'p1', cash: 25, tax: 2, after: 23 },
            { playerId: 'p2', cash: 27, tax: 2, after: 25 },
            { playerId: 'p3', cash: 23, tax: 2, after: 21 }
        ])
        expect(summary.toBank).toBe(8)
        expect(summary.previousOrder).toEqual(['p0', 'p1', 'p2', 'p3'])
        expect(summary.order).toEqual([
            { playerId: 'p0', cash: 21, moved: 0, tie: OrderTie.First },
            { playerId: 'p3', cash: 21, moved: 2, tie: OrderTie.Last },
            { playerId: 'p1', cash: 23, moved: -1, tie: OrderTie.None },
            { playerId: 'p2', cash: 25, moved: -1, tie: OrderTie.None }
        ])
        expect(summary.order.map((place) => place.playerId)).toEqual(
            hydrate(table).turnManager.turnOrder
        )
    })

    it('joins every player of a tied run, however long, and leaves a lone player untied', () => {
        const summary = taxSummary({
            payments: [
                { playerId: 'a', tax: 1, cash: 10 },
                { playerId: 'b', tax: 0, cash: 5 },
                { playerId: 'c', tax: 0, cash: 5 },
                { playerId: 'd', tax: 0, cash: 5 }
            ],
            gameOver: false,
            playerOrder: ['b', 'c', 'd', 'a']
        })
        expect(summary.order.map(({ playerId, moved, tie }) => [playerId, moved, tie])).toEqual([
            ['b', 1, OrderTie.First],
            ['c', 1, OrderTie.Middle],
            ['d', 1, OrderTie.Last],
            ['a', -3, OrderTie.None]
        ])
        expect(summary.toBank).toBe(1)
    })

    it('ends the game when someone has $300 after taxes', () => {
        let table = edit(start(3), (state) => {
            state.getPlayerState('p1').cash = 334
            state.getPlayerState('p2').cash = 320
        })
        table = passUntil(run(table, {}), MachineState.EndOfGame)
        const state = hydrate(table)
        expect(state.getPlayerState('p1').cash).toBe(301)
        expect(state.winningPlayerIds).toEqual(['p1'])
    })
})

describe('Production', () => {
    it('runs another selling round while somebody shipped in the last', () => {
        let table = edit(start(3), (state) => {
            state.space(LocomotiveId.Passenger1).existingOrders = [1, 1, 3]
            for (const player of state.players) {
                player.requirePlant(LocomotiveId.Passenger1).units = 2
            }
        })
        table = passUntil(table, MachineState.Shipping)
        const ship = (current: Table) =>
            run(current, { type: ActionType.Ship, locomotiveIds: [LocomotiveId.Passenger1] })
        // p0 lowers the 3 to 1; p1 and p2 each fill a 1. In the second round only p1 can fill
        // the last 1.
        table = ship(ship(ship(table)))
        expect(table.state.sellingRound?.number).toBe(2)
        expect(table.state.activePlayerIds).toEqual(['p1'])
        table = ship(table)
        const state = hydrate(table)
        expect(state.machineState).toBe(MachineState.Developing)
        expect(state.players.map((player) => player.cash)).toEqual([13, 13, 12])
        expect(state.space(LocomotiveId.Passenger1).existingOrders).toHaveLength(3)
    })

    it('says how many units each sale sells and how many its werk keeps', () => {
        const state = hydrate(
            edit(start(3), (draft) => {
                draft.space(LocomotiveId.Passenger1).existingOrders = [1, 2, 3]
                draft.getPlayerState('p0').requirePlant(LocomotiveId.Passenger1).units = 6
                draft.getPlayerState('p0').requirePlant(LocomotiveId.Passenger1).shipped = 1
            })
        )
        expect(state.shipments('p0')).toMatchObject([
            { locomotiveId: LocomotiveId.Passenger1, available: 5, kept: 2, income: 3 }
        ])
        expect(state.shipments('p1')).toMatchObject([{ available: 1, kept: 0 }])
    })

    it('gives the reason each werk cannot sell', () => {
        const state = hydrate(
            edit(start(3), (draft) => {
                draft.space(LocomotiveId.Passenger1).existingOrders = [2]
                draft.space(LocomotiveId.Fast1).existingOrders = []
                const player = draft.getPlayerState('p0')
                player.addPlant(LocomotiveId.Fast1, 2)
                player.requirePlant(LocomotiveId.Passenger1).shipped = 1
                draft.getPlayerState('p1').addPlant(LocomotiveId.Fast1, 1)
                draft.getPlayerState('p1').requirePlant(LocomotiveId.Fast1).shipped = 1
            })
        )
        expect(state.unsellable('p0')).toEqual([
            { locomotiveId: LocomotiveId.Passenger1, reason: NoSaleReason.AllSold },
            { locomotiveId: LocomotiveId.Fast1, reason: NoSaleReason.NoOrders }
        ])
        // A werk with nothing left to sell says so, whatever its orders.
        expect(state.unsellable('p1')).toEqual([
            { locomotiveId: LocomotiveId.Fast1, reason: NoSaleReason.AllSold }
        ])
        expect(state.unsellable('p2')).toEqual([])
    })

    it('knows who is still to take a turn in the selling round', () => {
        let table = edit(start(3), (state) => {
            state.space(LocomotiveId.Passenger1).existingOrders = [1, 1, 3]
            state.getPlayerState('p2').requirePlant(LocomotiveId.Passenger1).shipped = 1
        })
        table = passUntil(table, MachineState.Shipping)
        let state = hydrate(table)
        expect(state.activePlayerIds).toEqual(['p0'])
        expect(['p0', 'p1', 'p2'].map((id) => state.hasSellingTurn(id, false))).toEqual([
            true,
            true,
            false
        ])
        table = run(table, { type: ActionType.Ship, locomotiveIds: [LocomotiveId.Passenger1] })
        state = hydrate(table)
        expect(state.activePlayerIds).toEqual(['p1'])
        expect(['p0', 'p1', 'p2'].map((id) => state.hasSellingTurn(id, false))).toEqual([
            false,
            true,
            false
        ])
    })
})

describe('Automatic shipping', () => {
    function expandAutomatically(table: Table, autoShip: (playerId: string) => boolean): Table {
        let current = passUntil(table, MachineState.ExpandingCapacity)
        while (current.state.machineState === MachineState.ExpandingCapacity) {
            const [playerId] = current.state.activePlayerIds
            current = run(current, {
                type: ActionType.ExpandCapacity,
                purchases: [],
                autoShip: autoShip(playerId)
            })
        }
        return current
    }

    it('ships everything for a player who asked, in every selling round, then forgets it', () => {
        let table = edit(start(3), (state) => {
            state.space(LocomotiveId.Passenger1).existingOrders = [1, 1, 3]
            for (const player of state.players) {
                player.requirePlant(LocomotiveId.Passenger1).units = 2
            }
            state.getPlayerState('p0').requirePlant(LocomotiveId.Passenger1).units = 4
        })
        const autoShips = (current: Table) =>
            current.actions.filter(
                (action) => isShip(action) && action.source === ActionSource.System
            )
        table = expandAutomatically(table, (playerId) => playerId === 'p0')
        // p0 ships 3 of 4 against the 3 on their own, and p1 is asked.
        expect(autoShips(table)).toMatchObject([{ playerId: 'p0', metadata: { income: 3 } }])
        expect(table.state.activePlayerIds).toEqual(['p1'])
        // p1 and p2 hold, so p0's last unit fills a 1 in the second selling round.
        table = passWhile(table, (state) => state.machineState === MachineState.Shipping)
        expect(autoShips(table)).toMatchObject([
            { playerId: 'p0', metadata: { income: 3, sellingRound: 1 } },
            { playerId: 'p0', metadata: { income: 1, sellingRound: 2 } }
        ])
        const state = hydrate(table)
        expect(state.machineState).toBe(MachineState.Developing)
        expect(state.players.every((player) => player.autoShip === undefined)).toBe(true)
    })

    it('ships everything for a player who asks in a selling turn, from their next one', () => {
        let table = edit(start(3), (state) => {
            state.space(LocomotiveId.Passenger1).existingOrders = [1, 1, 3]
            for (const player of state.players) {
                player.requirePlant(LocomotiveId.Passenger1).units = 2
            }
            state.getPlayerState('p0').requirePlant(LocomotiveId.Passenger1).units = 4
        })
        table = passUntil(table, MachineState.Shipping)
        expect(table.state.activePlayerIds).toEqual(['p0'])
        table = run(table, {
            type: ActionType.Ship,
            locomotiveIds: [LocomotiveId.Passenger1],
            autoShip: true
        })
        expect(hydrate(table).getPlayerState('p0').autoShip).toBe(true)
        table = passWhile(table, (state) => state.machineState === MachineState.Shipping)
        expect(
            table.actions.filter(
                (action) => isShip(action) && action.source === ActionSource.System
            )
        ).toMatchObject([{ playerId: 'p0', metadata: { income: 1, sellingRound: 2 } }])
        expect(hydrate(table).players.every((player) => player.autoShip === undefined)).toBe(true)
    })

    it('ships straight after buying under Buy and Ship', () => {
        let table = start(3, { buyAndShip: true })
        table = passUntil(table, MachineState.ExpandingCapacity)
        const [first] = table.state.activePlayerIds
        table = run(table, { type: ActionType.ExpandCapacity, purchases: [], autoShip: true })
        expect(table.actions.at(-1)).toMatchObject({
            type: ActionType.Ship,
            playerId: first,
            source: ActionSource.System,
            locomotiveIds: [LocomotiveId.Passenger1]
        })
        expect(table.state.machineState).toBe(MachineState.ExpandingCapacity)
        expect(table.state.activePlayerIds).not.toEqual([first])
    })
})

describe('Buy and Ship', () => {
    it('lets each player buy capacity and then ship before the next player', () => {
        let table = start(3, { buyAndShip: true })
        table = passUntil(table, MachineState.ExpandingCapacity)
        const state = hydrate(table)
        expect(state.phaseManager.currentPhase?.name).toBe(PhaseName.CapacityAndFirstShipment)
        const first = state.activePlayerIds[0]
        table = run(table, { type: ActionType.ExpandCapacity, purchases: [] })
        expect(table.state.machineState).toBe(MachineState.Shipping)
        expect(table.state.activePlayerIds).toEqual([first])
        table = run(table, { type: ActionType.Ship, locomotiveIds: [LocomotiveId.Passenger1] })
        expect(table.state.machineState).toBe(MachineState.ExpandingCapacity)
        expect(table.state.activePlayerIds).not.toEqual([first])
    })

    it('sends a player who can buy nothing straight to shipping', () => {
        let table = edit(start(3, { buyAndShip: true }), (state) => {
            state.getPlayerState('p0').cash = 1
        })
        table = passUntil(run(table, {}), MachineState.Shipping)
        expect(table.state.activePlayerIds).toEqual(['p0'])
        expect(hydrate(table).phaseManager.currentPhase?.name).toBe(
            PhaseName.CapacityAndFirstShipment
        )
        table = run(table, { type: ActionType.Ship, locomotiveIds: [LocomotiveId.Passenger1] })
        expect(table.state.machineState).toBe(MachineState.ExpandingCapacity)
        expect(table.state.activePlayerIds).toEqual(['p1'])
    })

    it('counts a player who can still buy capacity as still to sell in the first selling round', () => {
        let table = edit(start(3, { buyAndShip: true }), (state) => {
            state.space(LocomotiveId.Passenger1).existingOrders = []
        })
        table = passUntil(table, MachineState.ExpandingCapacity)
        const state = hydrate(table)
        expect(state.activePlayerIds).toEqual(['p0'])
        expect(state.canShip('p1')).toBe(false)
        expect(state.hasSellingTurn('p1', true)).toBe(true)
        expect(state.hasSellingTurn('p1', false)).toBe(false)
    })

    it('keeps the standard phases without it', () => {
        let table = passUntil(start(3), MachineState.ExpandingCapacity)
        table = run(table, { type: ActionType.ExpandCapacity, purchases: [] })
        expect(table.state.machineState).toBe(MachineState.ExpandingCapacity)
    })
})

// Turns the engine passes over leave no action of their own, so the action whose processing passed
// them over names them, in order, with why and in which phase; a sale names the werks it held.
describe('what History is told', () => {
    function metadataField(action: GameAction | undefined, field: string): unknown {
        const metadata: unknown = action ? Reflect.get(action, 'metadata') : undefined
        return typeof metadata === 'object' && metadata !== null
            ? Reflect.get(metadata, field)
            : undefined
    }
    const passedOver = (action: GameAction | undefined) => metadataField(action, 'passedOver')
    const sellingEnds = (action: GameAction | undefined) => metadataField(action, 'sellingEnds')
    const developmentSkip = (playerId: string) => ({
        playerId,
        reason: PassOverReason.CantAfford,
        phase: PhaseName.Development
    })

    it('names the players a development passes over because they cannot afford one', () => {
        let table = edit(start(3), (state) => {
            state.getPlayerState('p1').cash = 7
        })
        table = run(table, { type: ActionType.PassDevelopment })
        expect(table.actions.at(-1)).toMatchObject({
            type: ActionType.PassDevelopment,
            metadata: { passedOver: [developmentSkip('p1')] }
        })
    })

    it('names a player a development passes over with nothing to develop, not for want of cash', () => {
        let table = edit(start(3), (state) => {
            const rich = state.getPlayerState('p1')
            rich.developed.push(...state.developOptions('p1').map((option) => option.locomotive.id))
            rich.cash = 100
            state.getPlayerState('p2').cash = 7
        })
        const state = hydrate(table)
        expect(state.developOptions('p1')).toEqual([])
        expect(state.developOptions('p2').length).toBeGreaterThan(0)
        table = run(table, { type: ActionType.PassDevelopment })
        expect(passedOver(table.actions.at(-1))).toEqual([
            {
                playerId: 'p1',
                reason: PassOverReason.NothingToDevelop,
                phase: PhaseName.Development
            },
            developmentSkip('p2')
        ])
    })

    it('names every player passed over in order, on into Production Capacity', () => {
        let table = edit(start(3), (state) => {
            for (const player of state.players) player.cash = 0
        })
        table = run(table, { type: ActionType.PassDevelopment })
        const capacitySkip = (playerId: string) => ({
            playerId,
            reason: PassOverReason.CantAfford,
            phase: PhaseName.ProductionCapacity
        })
        expect(passedOver(table.actions.at(-1))).toEqual([
            developmentSkip('p1'),
            developmentSkip('p2'),
            capacitySkip('p0'),
            capacitySkip('p1'),
            capacitySkip('p2')
        ])
        expect(table.state.machineState).toBe(MachineState.Shipping)
    })

    it('names a player a capacity turn passes over because they can buy nothing', () => {
        let table = passUntil(start(3), MachineState.ExpandingCapacity)
        const [, second] = hydrate(table).turnManager.turnOrder
        table = edit(table, (state) => {
            state.getPlayerState(second).cash = 0
        })
        table = run(table, { type: ActionType.ExpandCapacity, purchases: [] })
        expect(passedOver(table.actions.at(-1))).toEqual([
            {
                playerId: second,
                reason: PassOverReason.CantAfford,
                phase: PhaseName.ProductionCapacity
            }
        ])
    })

    it('names a player a capacity turn passes over because they own no werk, not for want of cash', () => {
        let table = start(5, {})
        table = run(table, { type: ActionType.Develop, locomotiveId: LocomotiveId.Passenger1 })
        table = passUntil(table, MachineState.Shipping)
        const capacitySkips = table.actions
            .flatMap((action): unknown[] => {
                const list = passedOver(action)
                return Array.isArray(list) ? [...list] : []
            })
            .filter(
                (skip) =>
                    typeof skip === 'object' &&
                    skip !== null &&
                    Reflect.get(skip, 'phase') === PhaseName.ProductionCapacity
            )
        expect(hydrate(table).getPlayerState('p1').plants).toEqual([])
        expect(capacitySkips).toHaveLength(4)
        expect(capacitySkips).toEqual(
            expect.arrayContaining(
                ['p1', 'p2', 'p3', 'p4'].map((playerId) => ({
                    playerId,
                    reason: PassOverReason.NoWerk,
                    phase: PhaseName.ProductionCapacity
                }))
            )
        )
    })

    it('names a player a new round passes over on its Market Demands record', () => {
        let table = passUntil(start(3), MachineState.Shipping)
        table = edit(table, (state) => {
            state.getPlayerState('p2').cash = 0
        })
        table = passUntil(table, MachineState.Developing)
        const market = table.actions.findLast((action) => action.type === ActionType.AdjustMarket)
        expect(hydrate(table).turnManager.turnOrder[0]).toBe('p2')
        expect(passedOver(market)).toEqual([developmentSkip('p2')])
        expect(table.state.activePlayerIds).not.toEqual(['p2'])
    })

    it('names the players a sale leaves with nothing to sell, and says selling ends with nothing left', () => {
        let table = edit(start(3), (state) => {
            state.space(LocomotiveId.Passenger1).existingOrders = [1]
        })
        table = passUntil(table, MachineState.Shipping)
        const [first, second, third] = hydrate(table).turnManager.turnOrder
        table = run(table, { type: ActionType.Ship, locomotiveIds: [LocomotiveId.Passenger1] })
        const sale = table.actions.find(isShip)
        expect(sale?.playerId).toBe(first)
        const nothing = (playerId: string) => ({
            playerId,
            reason: PassOverReason.NothingToSell,
            phase: PhaseName.Production
        })
        expect(passedOver(sale)).toEqual([nothing(second), nothing(third)])
        expect(sellingEnds(sale)).toBe(SellingEnd.NothingLeft)
    })

    it('says selling ends because nobody sold when every player held', () => {
        let table = passUntil(start(3), MachineState.Shipping)
        table = passUntil(table, MachineState.Developing)
        const sales = table.actions.filter(isShip)
        expect(sales).toHaveLength(3)
        expect(sales.map(sellingEnds)).toEqual([undefined, undefined, SellingEnd.NobodySold])
        expect(sales.map(passedOver)).toEqual([undefined, undefined, undefined])
    })

    it('names each werk a sale held back, with its unsold units, and the units each sale kept', () => {
        let table = edit(start(3), (state) => {
            state.space(LocomotiveId.Passenger1).existingOrders = [2, 2, 2]
            state.space(LocomotiveId.Fast1).existingOrders = [3]
            const werks = state.getPlayerState('p0')
            werks.requirePlant(LocomotiveId.Passenger1).units = 5
            werks.plants.push({ locomotiveId: LocomotiveId.Fast1, units: 4, shipped: 0 })
        })
        table = passUntil(table, MachineState.Shipping)
        expect(table.state.activePlayerIds).toEqual(['p0'])
        table = run(table, { type: ActionType.Ship, locomotiveIds: [LocomotiveId.Passenger1] })
        expect(table.actions.find(isShip)?.metadata).toMatchObject({
            shipments: [{ locomotiveId: LocomotiveId.Passenger1, units: 2, kept: 3 }],
            held: [{ locomotiveId: LocomotiveId.Fast1, units: 4 }]
        })
    })

    it('names every werk a turn that sold nothing held back, and none on a sale of everything', () => {
        let table = passUntil(start(3), MachineState.Shipping)
        table = run(table, { type: ActionType.Ship, locomotiveIds: [] })
        table = run(table, { type: ActionType.Ship, locomotiveIds: [LocomotiveId.Passenger1] })
        const [held, sold] = table.actions.filter(isShip)
        expect(held.metadata?.held).toEqual([{ locomotiveId: LocomotiveId.Passenger1, units: 1 }])
        expect(sold.metadata).toMatchObject({ held: [], shipments: [{ kept: 0 }] })
    })

    it('under Buy and Ship, names a player who can buy nothing before their first sale', () => {
        let table = edit(start(3, { buyAndShip: true }), (state) => {
            state.getPlayerState('p0').cash = 1
        })
        table = passUntil(run(table, {}), MachineState.Shipping)
        expect(table.state.activePlayerIds).toEqual(['p0'])
        expect(passedOver(table.actions.at(-1))).toEqual([
            {
                playerId: 'p0',
                reason: PassOverReason.CantAfford,
                phase: PhaseName.CapacityAndFirstShipment
            }
        ])
    })

    it('under Buy and Ship, names a player who can neither buy nor sell, and one who bought with nothing to sell', () => {
        let table = edit(start(3, { buyAndShip: true }), (state) => {
            state.getPlayerState('p0').cash = 1
            state.space(LocomotiveId.Passenger1).existingOrders = []
        })
        table = passUntil(run(table, {}), MachineState.ExpandingCapacity)
        const phase = PhaseName.CapacityAndFirstShipment
        expect(passedOver(table.actions.at(-1))).toEqual([
            { playerId: 'p0', reason: PassOverReason.CantAfford, phase },
            { playerId: 'p0', reason: PassOverReason.NothingToSell, phase }
        ])
        expect(table.state.activePlayerIds).toEqual(['p1'])
        table = run(table, { type: ActionType.ExpandCapacity, purchases: [] })
        expect(passedOver(table.actions.at(-1))).toEqual([
            { playerId: 'p1', reason: PassOverReason.NothingToSell, phase }
        ])
    })

    it('adds nothing to an action that passed nobody over', () => {
        const table = run(start(3), { type: ActionType.PassDevelopment })
        expect(table.actions.at(-1)).not.toHaveProperty('metadata')
    })
})

describe('what the game end tells the table', () => {
    // Plays one round from the given cash, seat by seat, to its taxes.
    function taxed(cash: number[]): Table {
        const table = edit(start(cash.length), (state) => {
            cash.forEach((amount, index) => (state.getPlayerState(`p${index}`).cash = amount))
        })
        return passWhile(table, (state) => state.roundManager.series.length < 2 && !state.result)
    }

    function lastTaxes(table: Table) {
        const metadata = table.actions.findLast(isPayTaxes)?.metadata
        assertExists(metadata, 'Taxes were paid')
        return metadata
    }

    it('tags a line at $300 or more after taxes, and one that was at $300 before taxes and fell under', () => {
        const metadata = lastTaxes(taxed([334, 320, 299, 333]))
        expect(metadata.gameOver).toBe(true)
        expect(
            taxSummary(metadata).lines.map((line) => [line.cash, line.after, taxGoal(line)])
        ).toEqual([
            [334, 301, TaxGoal.Reached],
            [320, 288, TaxGoal.Missed],
            [299, 270, TaxGoal.None],
            [333, 300, TaxGoal.Reached]
        ])
    })

    it('tags a near miss in a round the game goes on from', () => {
        const metadata = lastTaxes(taxed([300, 12, 12]))
        expect(metadata.gameOver).toBe(false)
        expect(taxSummary(metadata).lines.map((line) => taxGoal(line))).toEqual([
            TaxGoal.Missed,
            TaxGoal.None,
            TaxGoal.None
        ])
    })

    it('ranks the final standings by cash: the winner first, the others in their places', () => {
        const state = hydrate(taxed([289, 277, 352, 295]))
        expect(state.result).toBe(GameResult.Win)
        expect(finalStandings(state)).toEqual([
            { playerId: 'p2', cash: 317, place: 1, winner: true, tie: OrderTie.None },
            { playerId: 'p3', cash: 266, place: 2, winner: false, tie: OrderTie.None },
            { playerId: 'p0', cash: 261, place: 3, winner: false, tie: OrderTie.None },
            { playerId: 'p1', cash: 250, place: 4, winner: false, tie: OrderTie.None }
        ])
    })

    it('marks every tied winner, gives them one place, and counts them both for the next', () => {
        const state = hydrate(taxed([53, 231, 359, 360]))
        expect(state.result).toBe(GameResult.Draw)
        expect(finalStandings(state)).toEqual([
            { playerId: 'p2', cash: 324, place: 1, winner: true, tie: OrderTie.First },
            { playerId: 'p3', cash: 324, place: 1, winner: true, tie: OrderTie.Last },
            { playerId: 'p1', cash: 208, place: 3, winner: false, tie: OrderTie.None },
            { playerId: 'p0', cash: 48, place: 4, winner: false, tie: OrderTie.None }
        ])
    })
})
