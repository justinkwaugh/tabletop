import { describe, expect, it } from 'vitest'
import {
    GameResult,
    Prng,
    assert,
    assertExists,
    isBooleanConfigOption,
    isListConfigOption,
    validateGameResult,
    type ConfigOption,
    type GameConfig
} from '@tabletop/common'
import { firstRestaurantSites } from '../actions/setup.js'
import { openPositions } from '../actions/structure.js'
import { EmployeeType } from '../components/employees.js'
import { MAX_PLAYERS, MIN_PLAYERS } from '../components/setup.js'
import { Board } from '../model/board.js'
import { deliveriesTo } from '../model/dinner.js'
import { FoodChainGameStateValidator, type FoodChainGameState } from '../model/gameState.js'
import type { RestaurantSite } from '../model/restaurants.js'
import { goods, restaurant, staff } from '../testing/position.js'
import { Table, createGame, engine, masterSeed } from '../testing/table.js'
import { ActionType } from './actions.js'
import { reserveChoices } from './contents.js'
import {
    FoodChainGameConfigOptions,
    GameLength,
    chooseOption,
    lengthOption,
    rulesOf
} from './gameConfig.js'
import { FoodChainRuntime } from './runtime.js'
import { MachineState } from './states.js'

const PLAYER_COUNTS = Array.from(
    { length: MAX_PLAYERS - MIN_PLAYERS + 1 },
    (_, index) => MIN_PLAYERS + index
)

type Setup = { name: string; config: GameConfig }

function chosen(id: string, value: string | boolean): GameConfig {
    const config: GameConfig = {}
    chooseOption(config, { id, value })
    return config
}

function setupsOf(option: ConfigOption): Setup[] {
    if (isListConfigOption(option)) {
        return option.options.map((choice) => ({
            name: `${option.name}: ${choice.name}`,
            config: chosen(option.id, choice.value)
        }))
    }
    assert(isBooleanConfigOption(option), `${option.name} is a switch`)
    return [{ name: `${option.name} alone`, config: chosen(option.id, true) }]
}

const LENGTHS = setupsOf(lengthOption)
const SETUPS = [...LENGTHS, ...FoodChainGameConfigOptions.flatMap(setupsOf)]

function rotations(playerIds: string[]): string[][] {
    return playerIds.map((_, offset) => [...playerIds.slice(offset), ...playerIds.slice(0, offset)])
}

function seatings(roster: string[]): string[][] {
    const [first, second, ...rest] = roster
    const backwards = roster.toReversed()
    const firstTwoExchanged = [second, first, ...rest]
    const orders = [...rotations(roster), backwards, firstTwoExchanged]
    return [...new Map(orders.map((order) => [order.join(), order])).values()]
}

function start(count: number, config: GameConfig, seats?: string[]) {
    return engine.startGame(createGame(count, 11, config), {
        masterSeed,
        ...(seats ? { startingPositions: { playerIds: seats } } : {})
    })
}

function apartFromSeats(state: FoodChainGameState) {
    const { id: _id, turnManager: _turnManager, activePlayerIds: _active, ...rest } = state
    return rest
}

function apartFromId(state: FoodChainGameState) {
    const { id: _id, ...rest } = state
    return rest
}

function actorsWhile(
    table: Table,
    machineState: MachineState,
    act: (playerId: string) => void
): string[] {
    const actors: string[] = []
    while (table.state.machineState === machineState) {
        assert(actors.length < 4 * MAX_PLAYERS, `${machineState} never ends`)
        const playerId = table.active
        actors.push(playerId)
        act(playerId)
    }
    return actors
}

type SiteChoice = (table: Table, playerId: string) => RestaurantSite

function firstSite(table: Table): RestaurantSite {
    const state = table.hydrated
    const [site] = firstRestaurantSites(state, new Board(state))
    assertExists(site, 'A first restaurant fits somewhere')
    return site
}

function firstSiteWithAHouseInReach(table: Table, playerId: string): RestaurantSite {
    const state = table.hydrated
    const board = new Board(state)
    const site = firstRestaurantSites(state, board).find((candidate) => {
        const placed = table.hydrated
        restaurant(placed, playerId, candidate.cell, candidate.entrance)
        return board
            .houses()
            .some((home) =>
                deliveriesTo(placed, home.house).some((delivery) => delivery.playerId === playerId)
            )
    })
    assertExists(site, `No site for ${playerId} has a house in reach`)
    return site
}

function placeFirstRestaurants(table: Table, choose: SiteChoice = firstSite): string[] {
    return actorsWhile(table, MachineState.FirstRestaurants, (playerId) =>
        table.act(playerId, { type: ActionType.PlaceFirstRestaurant, ...choose(table, playerId) })
    )
}

function chooseReserves(table: Table): string[] {
    const [amount] = reserveChoices(rulesOf(table.game.config))
    return actorsWhile(table, MachineState.ChoosingReserve, (playerId) =>
        table.act(playerId, { type: ActionType.ChooseReserve, amount })
    )
}

function takeFirstOpenPlaces(table: Table): string[] {
    return actorsWhile(table, MachineState.OrderOfBusiness, (playerId) => {
        const [position] = openPositions(table.hydrated)
        table.act(playerId, { type: ActionType.ChooseOrder, position })
    })
}

function endWorkTurns(table: Table): string[] {
    return actorsWhile(table, MachineState.Working, (playerId) =>
        table.act(playerId, { type: ActionType.EndTurn })
    )
}

function atWork(count: number, seats: string[], config: GameConfig = {}): Table {
    const table = new Table(count, 11, seats, config)
    placeFirstRestaurants(table, firstSiteWithAHouseInReach)
    chooseReserves(table)
    takeFirstOpenPlaces(table)
    assert(table.state.machineState === MachineState.Working, 'The first turn is under way')
    return table
}

function burgersWantedEverywhere(table: Table, sellers: string[]) {
    table.edit((state) => {
        for (const house of new Board(state).houses()) {
            state.demand[String(house.house)] = goods({ burger: 1 })
        }
        for (const seller of sellers) state.getPlayerState(seller).goods = goods({ burger: 1 })
    })
}

// docs/rulings.md, "What if a chain cannot pay for such a sale?": a chain still owing when
// dinnertime ends is bankrupt. Four discount managers put a burger at $2 below nothing.
function sellAtALoss(table: Table, chains: string[]) {
    burgersWantedEverywhere(table, chains)
    table.edit((state) => {
        for (const chain of chains) {
            state.getPlayerState(chain).cash = 0
            staff(state, chain, ...Array<EmployeeType>(4).fill(EmployeeType.DiscountManager))
        }
    })
}

function finished(table: Table): FoodChainGameState {
    const final = table.state
    assert(FoodChainGameStateValidator.Check(final), 'The finished state is canonical')
    expect(final.machineState).toBe(MachineState.EndOfGame)
    expect(final.activePlayerIds).toEqual([])
    expect(() => validateGameResult(final)).not.toThrow()
    expect(FoodChainRuntime.scoring.finalScores(final)).toEqual(
        Object.fromEntries(final.players.map((player) => [player.playerId, player.cash]))
    )
    return final
}

// Seat one is first on the turn order track. Rulebook, Setup: the first restaurants are placed
// starting with the player who is last on the turn order, and those who passed then place in
// turn order. Rulebook, Phase 2: chains with equally many open slots choose their place in the
// order of the turn before, which in the first turn is the order of the seats.
describe.each(PLAYER_COUNTS)('assigned seats at a table of %i', (count) => {
    const roster = createGame(count).players.map((player) => player.id)

    it.each(SETUPS)('change nothing else about the setup with $name', ({ config }) => {
        const ordinary = start(count, config)
        expect(ordinary.startedGame.protectedInformation).toBe(true)
        expect(rulesOf(ordinary.startedGame.config)).toEqual(rulesOf(config))
        const drawn = ordinary.initialState.turnManager.turnOrder
        expect(apartFromId(start(count, config, drawn).initialState)).toEqual(
            apartFromId(ordinary.initialState)
        )
        for (const seats of seatings(roster)) {
            const assigned = start(count, config, seats).initialState
            expect(assigned.turnManager.turnOrder).toEqual(seats)
            expect(assigned.machineState).toBe(MachineState.FirstRestaurants)
            expect(assigned.activePlayerIds).toEqual([seats[count - 1]])
            expect(apartFromSeats(assigned)).toEqual(apartFromSeats(ordinary.initialState))
            expect(apartFromId(start(count, config, seats).initialState)).toEqual(
                apartFromId(assigned)
            )
            assert(FoodChainGameStateValidator.Check(assigned), 'The setup is canonical')
        }
    })

    it.each(LENGTHS)(
        'place first restaurants from the last seat back and give seat one the first choice and the first turn with $name',
        ({ config }) => {
            for (const seats of seatings(roster)) {
                const table = new Table(count, 11, seats, config)

                expect(placeFirstRestaurants(table)).toEqual(seats.toReversed())

                const choosing = rulesOf(config).reserve
                expect(table.state.machineState).toBe(
                    choosing ? MachineState.ChoosingReserve : MachineState.OrderOfBusiness
                )
                if (choosing) {
                    expect(table.state.activePlayerIds.toSorted()).toEqual(seats.toSorted())
                }
                chooseReserves(table)

                expect(table.state.machineState).toBe(MachineState.OrderOfBusiness)
                expect(table.active).toBe(seats[0])
                takeFirstOpenPlaces(table)
                expect(
                    table.processed
                        .filter((action) => action.type === ActionType.ChooseOrder)
                        .map((action) => action.playerId)
                ).toEqual(seats)

                expect(table.state.turnManager.turnOrder).toEqual(seats)
                expect(endWorkTurns(table)).toEqual(seats)
            }
        }
    )

    it('place from seat one on once every chain has passed', () => {
        for (const seats of seatings(roster)) {
            const table = new Table(count, 11, seats)
            const passing = seats.map(() => {
                const playerId = table.active
                table.act(playerId, { type: ActionType.PassFirstRestaurant })
                return playerId
            })

            expect(passing).toEqual(seats.toReversed())
            expect(placeFirstRestaurants(table)).toEqual(seats)
        }
    })
})

describe.each(PLAYER_COUNTS)('the end of a game of %i played from assigned seats', (count) => {
    const seats = createGame(count)
        .players.map((player) => player.id)
        .toReversed()
    const firstSeat = seats[0]
    const lastSeat = seats[count - 1]
    const introductory = { game: GameLength.Introductory }

    it('goes to the richest chain when the bank runs dry', () => {
        const table = atWork(count, seats, introductory)
        burgersWantedEverywhere(table, [firstSeat])
        table.edit((state) => {
            state.bank = 0
            for (const [index, seat] of seats.entries()) {
                state.getPlayerState(seat).cash = 20 * index
            }
        })
        endWorkTurns(table)

        const final = finished(table)
        expect(final.bankBreaks).toBe(1)
        expect(final.result).toBe(GameResult.Win)
        expect(final.winningPlayerIds).toEqual([lastSeat])
        expect(FoodChainRuntime.scoring.finalScores(final)).toEqual(
            Object.fromEntries(seats.map((seat, index) => [seat, index === 0 ? 10 : 20 * index]))
        )
    })

    it('goes to the earlier seat among equally rich chains', () => {
        const table = atWork(count, seats, introductory)
        burgersWantedEverywhere(table, [lastSeat])
        table.edit((state) => {
            state.bank = 0
            for (const seat of seats) state.getPlayerState(seat).cash = seat === lastSeat ? 40 : 50
        })
        endWorkTurns(table)

        const final = finished(table)
        expect(final.result).toBe(GameResult.Win)
        expect(final.winningPlayerIds).toEqual([firstSeat])
        expect(FoodChainRuntime.scoring.finalScores(final)).toEqual(
            Object.fromEntries(seats.map((seat) => [seat, 50]))
        )
    })

    it('is a draw between all the chains when every one of them is bankrupt', () => {
        const table = atWork(count, seats)
        sellAtALoss(table, seats)
        endWorkTurns(table)

        const final = finished(table)
        expect(final.bankrupt.toSorted()).toEqual(seats.toSorted())
        expect(final.result).toBe(GameResult.Draw)
        expect(final.winningPlayerIds.toSorted()).toEqual(seats.toSorted())
    })

    it('goes to the last chain in business', () => {
        const table = atWork(count, seats)
        const closing = seats.slice(0, -1)
        sellAtALoss(table, closing)
        endWorkTurns(table)

        const final = finished(table)
        expect(final.bankrupt.toSorted()).toEqual(closing.toSorted())
        expect(final.result).toBe(GameResult.Win)
        expect(final.winningPlayerIds).toEqual([lastSeat])
    })
})

const STEPS = 2000

// Players, the game played, and a bot seed whose game from these seats ends within a few hundred
// actions.
const BOT_GAMES: [number, GameLength, number][] = [
    [2, GameLength.Introductory, 3],
    [3, GameLength.Full, 5]
]

describe.each(BOT_GAMES)('a bot game of %i from assigned seats, %s', (count, length, seed) => {
    it('ends with a result a tournament can score', { timeout: 10_000 }, () => {
        const seats = createGame(count)
            .players.map((player) => player.id)
            .toReversed()
        const table = new Table(count, 11, seats, { game: length })
        const random = new Prng({ seed, invocations: 0 })
        for (let step = 0; step < STEPS && table.state.result === undefined; step++) {
            table.playBot(random)
        }

        const final = finished(table)
        const scores = FoodChainRuntime.scoring.finalScores(final)
        expect(Object.keys(scores).toSorted()).toEqual(seats.toSorted())
        expect(final.result).toBe(GameResult.Win)
        expect(final.winningPlayerIds).toHaveLength(1)
        expect(scores[final.winningPlayerIds[0]]).toBe(Math.max(...Object.values(scores)))
    })
})
