import { describe, expect, it } from 'vitest'
import { Prng, defaultGameConfig, shuffle, type GameConfig } from '@tabletop/common'
import { trainerSeats } from '../model/shifts.js'
import { trainingProblem } from '../actions/staff.js'
import { CampaignKind } from '../components/campaigns.js'
import { EmployeeType } from '../components/employees.js'
import { Good } from '../components/goods.js'
import { ParkShape, RoadShape } from '../components/lobbying.js'
import { TileSet, mapTilesOf } from '../components/map.js'
import { MilestoneId, removedAfterRound } from '../components/milestones.js'
import { Module } from '../components/modules.js'
import { openReserve } from '../model/bank.js'
import { Board } from '../model/board.js'
import { serveDinner, unitPrice } from '../model/dinner.js'
import { cleanUp, freezerProblem } from '../model/flow.js'
import { BonusKind, type HydratedFoodChainGameState } from '../model/gameState.js'
import { mapTileProblem, mapTileSlots, parkProblem, roadProblem } from '../model/lobbying.js'
import { hiringCapacity, orderOfChoosing } from '../model/structure.js'
import { goods, opening, restaurant, staff, town } from '../testing/position.js'
import { Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { FoodChainConfigurator } from './configurator.js'
import { startingStock, tileSetsFor, tilesWantedInCity, withTilesInCity } from './contents.js'
import {
    GameLength,
    MODULES,
    SCENARIO_OPTION_ID,
    Scenario,
    lengthOption,
    moduleProblem,
    modulesOf,
    rulesOf,
    scenarioOf
} from './gameConfig.js'
import { MachineState } from './states.js'

function workday(config: GameConfig, count = 2) {
    const table = new Table(count, 11, undefined, config)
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

function hire(table: Table, playerId: string, ...types: EmployeeType[]): string[] {
    let ids: string[] = []
    table.edit((state) => {
        ids = staff(state, playerId, ...types).map((employee) => employee.id)
    })
    return ids
}

describe('choosing modules', () => {
    it('keeps them to the full game, and hard choices to the old milestones', () => {
        expect(moduleProblem({ game: GameLength.Introductory }, Module.Coffee)).toBe(
            'Modules can be used only in the full game'
        )
        expect(moduleProblem({ [Module.NewMilestones]: true }, Module.HardChoices)).toBe(
            'Hard choices cannot be combined with New milestones'
        )
        expect(moduleProblem({ [Module.NewMilestones]: true }, Module.Coffee)).toBeUndefined()
    })

    it('adds one luxuries manager however many of the new foods are played', () => {
        const plain = startingStock(rulesOf({}), 4)
        const fancy = startingStock(rulesOf({ [Module.Coffee]: true, [Module.Sushi]: true }), 4)

        expect(fancy[EmployeeType.LuxuriesManager]).toBe(plain[EmployeeType.LuxuriesManager] + 1)
        expect(plain[EmployeeType.Barista]).toBeUndefined()
        expect(fancy[EmployeeType.LeadBarista]).toBe(2)
    })

    it('brings one movie star for up to three players, two for four and three for more', () => {
        const stars = (count: number) =>
            Object.keys(startingStock(rulesOf({ [Module.MovieStars]: true }), count)).filter(
                (type) => type.endsWith('movie-star')
            )

        expect(stars(3)).toEqual([EmployeeType.BMovieStar])
        expect(stars(4)).toEqual([EmployeeType.BMovieStar, EmployeeType.CMovieStar])
        expect(stars(6)).toHaveLength(3)
    })

    it('lays six players a map of the old and the new tiles', () => {
        const state = opening(6)

        expect(tileSetsFor(rulesOf({}), 6)).toEqual([TileSet.Base, TileSet.NewDistricts])
        expect(state.tiles).toHaveLength(24)
        expect(state.players).toHaveLength(6)
        expect(startingStock(rulesOf({}), 6)[EmployeeType.Cfo]).toBe(3)
    })
})

describe('choosing a scenario', () => {
    const configurator = new FoodChainConfigurator()
    const choose = (config: GameConfig, id: string, value: string | boolean) => {
        configurator.updateConfig(config, { id, value })
        configurator.validateConfig(config)
        return config
    }

    it('offers the scenarios and the modules, and no longer the introductory games', () => {
        const ids = configurator.options.map((option) => option.id)

        expect(ids).toEqual([SCENARIO_OPTION_ID, ...MODULES])
        expect(ids).not.toContain(lengthOption.id)
        expect(rulesOf({ game: GameLength.Introductory }).salaries).toBe(false)
    })

    it('starts as the base game, and is the base game again once every module is off', () => {
        const config = defaultGameConfig(configurator.options)

        expect(config[SCENARIO_OPTION_ID]).toBe(Scenario.Base)
        expect(choose(config, Module.Coffee, true)[SCENARIO_OPTION_ID]).toBe(Scenario.Custom)
        expect(choose(config, Module.Coffee, false)[SCENARIO_OPTION_ID]).toBe(Scenario.Base)
        expect(rulesOf({}).scenario).toBe(Scenario.Base)
        expect(rulesOf({ scenario: Scenario.Custom }).scenario).toBe(Scenario.Base)
        expect(rulesOf({ [Module.Coffee]: true }).scenario).toBe(Scenario.Custom)
    })

    it('switches every module off for the base game', () => {
        const config = choose({}, SCENARIO_OPTION_ID, Scenario.HenriLoMenu)

        expect(modulesOf(choose(config, SCENARIO_OPTION_ID, Scenario.Base))).toEqual([])
    })

    it('switches on the modules of the scenario and switches the others off', () => {
        const config = choose({ [Module.Coffee]: true }, SCENARIO_OPTION_ID, Scenario.FirstMover)

        expect(modulesOf(config)).toEqual([
            Module.HardChoices,
            Module.Lobbyists,
            Module.Ketchup,
            Module.MovieStars,
            Module.ReservePrices
        ])
        expect(rulesOf(config).scenario).toBe(Scenario.FirstMover)
        expect(modulesOf(choose({}, SCENARIO_OPTION_ID, Scenario.HenriLoMenu))).toEqual(
            MODULES.filter((module) => module !== Module.HardChoices)
        )
    })

    it('becomes your own choice when a module is changed by hand', () => {
        const config = choose({}, SCENARIO_OPTION_ID, Scenario.Nightlife)
        choose(config, Module.Sushi, true)

        expect(config[SCENARIO_OPTION_ID]).toBe(Scenario.Custom)
        expect(modulesOf(config)).toEqual([Module.NewMilestones, Module.Sushi, Module.NightShift])
    })

    it('keeps the first cup of coffee with or without the new milestones', () => {
        const config = choose({}, SCENARIO_OPTION_ID, Scenario.FirstCoffee)

        expect(choose(config, Module.NewMilestones, true)[SCENARIO_OPTION_ID]).toBe(
            Scenario.FirstCoffee
        )
        expect(choose(config, Module.NewMilestones, false)[SCENARIO_OPTION_ID]).toBe(
            Scenario.FirstCoffee
        )
        choose(config, Module.Sushi, true)
        expect(choose(config, Module.Coffee, false)[SCENARIO_OPTION_ID]).toBe(Scenario.Custom)
    })

    it('leaves the modules alone when your own choice is chosen', () => {
        const config = choose({}, SCENARIO_OPTION_ID, Scenario.Sustenance)

        expect(modulesOf(choose(config, SCENARIO_OPTION_ID, Scenario.Custom))).toEqual([
            Module.Coffee,
            Module.FryChefs
        ])
    })

    it('turns hard choices off when the new milestones are turned on', () => {
        const config = choose({}, Module.HardChoices, true)
        choose(config, Module.NewMilestones, true)

        expect(config[Module.HardChoices]).toBe(false)
        expect(choose(config, Module.NewMilestones, false)[Module.HardChoices]).toBe(false)
    })

    it('is not played when the modules sent with it are not its own', () => {
        expect(scenarioOf({ scenario: Scenario.KoreanCity, [Module.Kimchi]: true })).toBe(
            Scenario.Custom
        )
        expect(
            scenarioOf({
                scenario: Scenario.KoreanCity,
                [Module.Kimchi]: true,
                [Module.NewDistricts]: true
            })
        ).toBe(Scenario.KoreanCity)
    })

    it('deals an apartment building into the Korean city', () => {
        const config = choose({}, SCENARIO_OPTION_ID, Scenario.KoreanCity)
        const rules = rulesOf(config)
        const apartments = [24, 25]
        const inPlay = mapTilesOf(tileSetsFor(rules, 2)).map((tile) => tile.id)

        expect(tilesWantedInCity(rules)).toEqual([apartments])
        expect(tilesWantedInCity(rulesOf({}))).toEqual([])
        for (let seed = 1; seed <= 40; seed++) {
            const prng = new Prng({ seed, invocations: 0 })
            const shuffled = [...inPlay]
            shuffle(shuffled, prng.random)
            const city = withTilesInCity(shuffled, 9, [apartments], prng.randInt).slice(0, 9)
            expect(city.some((id) => apartments.includes(id))).toBe(true)
            expect(new Set(city).size).toBe(9)
        }
        const dealt = new Table(2, 11, undefined, config).hydrated.tiles
        expect(dealt.some((tile) => apartments.includes(tile.tileId))).toBe(true)
    })

    it('deals the two parks into the upmarket area, where they raise prices without lobbyists', () => {
        const config = choose({}, SCENARIO_OPTION_ID, Scenario.UpmarketArea)
        const rules = rulesOf(config)
        const state = new Table(3, 11, undefined, config).hydrated

        expect(tileSetsFor(rules, 3)).toEqual([TileSet.Base, TileSet.Parks])
        expect(tileSetsFor(rulesOf({ ...config, scenario: Scenario.Custom }), 3)).toEqual([
            TileSet.Base
        ])
        expect(tilesWantedInCity(rules)).toEqual([[26]])
        expect(state.tiles.map((tile) => tile.tileId)).toContain(26)
        expect(state.spareTiles).toEqual([])
    })

    it('moves a wanted tile into the city only when the shuffle left it out', () => {
        const pick = () => 1

        expect(withTilesInCity([1, 2, 3, 4, 5], 3, [[5]], pick)).toEqual([1, 5, 3, 4, 2])
        expect(withTilesInCity([1, 2, 3, 4, 5], 3, [[2, 5]], pick)).toEqual([1, 2, 3, 4, 5])
        expect(withTilesInCity([1, 2, 3, 4, 5], 3, [[5], [4]], pick)).toEqual([1, 5, 4, 3, 2])
        expect(withTilesInCity([1, 2, 3, 4, 5], 3, [], pick)).toEqual([1, 2, 3, 4, 5])
    })
})

describe('reserve prices', () => {
    it('add two hundred dollars a player and set the price most players chose', () => {
        const state = opening(3, { [Module.ReservePrices]: true })
        const rules = rulesOf({ [Module.ReservePrices]: true })
        state.bank = 0
        state.players.forEach((player, index) => (player.reserve = [20, 5, 5][index]))

        expect(openReserve(state, rules)).toEqual({
            cards: [5, 5, 20],
            ceoSlots: 3,
            unitPrice: 5,
            added: 600,
            setsPrice: true
        })
        expect(state.bank).toBe(600)
        expect(unitPrice(state, state.players[0])).toBe(5)
    })
})

describe('hard choices', () => {
    it('takes the marked milestones nobody reached out of the game after the second turn', () => {
        const modules = [Module.HardChoices]

        expect(removedAfterRound(MilestoneId.FirstBurgerMarketed, modules)).toBe(2)
        expect(removedAfterRound(MilestoneId.FirstToHireThree, modules)).toBe(3)
        expect(removedAfterRound(MilestoneId.FirstBurgerMarketed, [])).toBeUndefined()
        expect(removedAfterRound(MilestoneId.FirstTrainerUsed, [Module.NewMilestones])).toBe(2)
    })
})

describe('movie stars', () => {
    it('choose their place in the order first, the better billing before the other', () => {
        const state = opening(4, { [Module.MovieStars]: true })
        const [first, second, third, fourth] = state.turnManager.turnOrder
        staff(state, fourth, EmployeeType.CMovieStar)
        staff(state, third, EmployeeType.BMovieStar)
        staff(state, first, EmployeeType.Waitress)

        expect(orderOfChoosing(state).slice(0, 2)).toEqual([third, fourth])
        expect(orderOfChoosing(state)).toContain(second)
    })
})

describe('kimchi in the freezer', () => {
    it('keeps only by itself', () => {
        const held = goods({ kimchi: 1, burger: 2, coffee: 1 })

        expect(freezerProblem(held, goods({ kimchi: 1, burger: 1 }))).toBeDefined()
        expect(freezerProblem(held, goods({ kimchi: 1 }))).toBeUndefined()
        expect(freezerProblem(held, goods({ burger: 2 }))).toBeUndefined()
        expect(freezerProblem(held, goods({ coffee: 1 }))).toBeDefined()
    })

    it('is put up by a kimchi master after everything unsold has gone', () => {
        const state = opening(2, { [Module.Kimchi]: true })
        const [playerId] = state.turnManager.turnOrder
        staff(state, playerId, EmployeeType.KimchiMaster)
        state.getPlayerState(playerId).goods = goods({ kimchi: 1, burger: 1 })

        const report = cleanUp(state, rulesOf({ [Module.Kimchi]: true }))

        expect(report.thrownAway).toEqual([
            { playerId, thrownAway: 2, goods: goods({ kimchi: 1, burger: 1 }) }
        ])
        expect(state.getPlayerState(playerId).goods).toEqual(goods({ kimchi: 1 }))
    })
})

describe('the night shift', () => {
    const NIGHTS = { [Module.NightShift]: true }

    it('has everyone without a salary work twice, and nobody on one', () => {
        const { table, playerId } = workday(NIGHTS)
        const [, trainee, cook] = hire(
            table,
            playerId,
            EmployeeType.NightShiftManager,
            EmployeeType.KitchenTrainee,
            EmployeeType.BurgerCook
        )
        const make = (employeeId: string) =>
            table.act(playerId, {
                type: ActionType.Produce,
                orders: [{ employeeId, good: Good.Burger }]
            })
        make(trainee)
        make(trainee)

        expect(() => make(trainee)).toThrow('That employee has already worked this turn')
        make(cook)
        expect(table.hydrated.getPlayerState(playerId).goods.burger).toBe(5)
        expect(table.active).not.toBe(playerId)
    })

    it('doubles the hires of a recruiting girl and the cut of a pricing manager', () => {
        const state = opening(2, NIGHTS)
        const [playerId] = state.turnManager.turnOrder
        const player = state.getPlayerState(playerId)
        staff(state, playerId, EmployeeType.RecruitingGirl, EmployeeType.PricingManager)
        const before = { hires: hiringCapacity(player), price: unitPrice(state, player) }
        staff(state, playerId, EmployeeType.NightShiftManager)

        expect(hiringCapacity(player)).toBe(before.hires + 1)
        expect(unitPrice(state, player)).toBe(before.price - 1)
    })

    it('brings a trainer back as a second trainer, who trains someone else', () => {
        const { table, playerId } = workday(NIGHTS)
        hire(table, playerId, EmployeeType.NightShiftManager, EmployeeType.Trainer)
        const state = table.hydrated
        const player = state.getPlayerState(playerId)
        const beach = { id: 'beach', type: EmployeeType.KitchenTrainee }
        player.employees.push(beach)
        const [day, night] = trainerSeats(player)
        const twice = [
            { to: EmployeeType.BurgerCook, trainerId: day.id },
            { to: EmployeeType.BurgerChef, trainerId: night.id }
        ]

        expect(trainerSeats(player)).toHaveLength(2)
        expect(trainingProblem(state, player, state.workTurn(), beach.id, twice)).toBe(
            'Only one trainer can train the same person in a turn'
        )
        expect(
            trainingProblem(state, player, state.workTurn(), beach.id, twice.slice(0, 1))
        ).toBeUndefined()
    })

    it('lets a marketing trainee place two billboards', () => {
        const { table, playerId } = workday(NIGHTS)
        const [, employeeId] = hire(
            table,
            playerId,
            EmployeeType.NightShiftManager,
            EmployeeType.MarketingTrainee
        )
        const billboard = {
            type: ActionType.PlaceCampaign,
            employeeId,
            good: Good.Burger,
            turned: false
        }
        table.act(playerId, { ...billboard, tile: 14, duration: 1, cell: { x: 8, y: 3 } })
        table.act(playerId, { ...billboard, tile: 13, duration: 2, cell: { x: 10, y: 3 } })

        expect(table.hydrated.campaignsOf(employeeId)).toHaveLength(2)
    })
})

describe('lobbyists', () => {
    const LOBBY = { [Module.Lobbyists]: true }

    function lobby() {
        const { table, playerId } = workday(LOBBY)
        const [employeeId] = hire(table, playerId, EmployeeType.Lobbyist)
        return { table, playerId, employeeId }
    }

    it('have a road laid whose arrow points at a road within their range', () => {
        const { table, playerId } = lobby()
        const state = table.hydrated
        const board = new Board(state)
        const short = (x: number, y: number, rotation: 0 | 1) => ({
            shape: RoadShape.Short,
            cell: { x, y },
            rotation
        })

        expect(roadProblem(state, board, playerId, 2, short(5, 3, 0))).toBeUndefined()
        expect(roadProblem(state, board, playerId, 2, short(3, 4, 0))).toBe(
            'A new road must point at a road within your lobbyist’s range, or at one of your entrances'
        )
        expect(roadProblem(state, board, playerId, 2, short(6, 2, 0))).toBe(
            'A road must be laid on empty squares'
        )
    })

    it('hold up the traffic to dinner for a turn, and open the road at clean-up', () => {
        const { table, playerId, employeeId } = lobby()
        table.act(playerId, {
            type: ActionType.LayRoad,
            employeeId,
            shape: RoadShape.Short,
            cell: { x: 5, y: 3 },
            rotation: 0
        })
        const state = table.hydrated
        table.edit((edited) => {
            edited.workTurn().bonus = undefined
        })

        expect(state.roads).toEqual([
            { shape: RoadShape.Short, cell: { x: 5, y: 3 }, rotation: 0, underConstruction: true }
        ])
        expect(state.roadworks).toEqual([{ x: 7, y: 3 }])
        expect(new Board(state).isRoad({ x: 5, y: 3 })).toBe(false)
        expect(new Board(state).isFree({ x: 5, y: 3 })).toBe(false)
        expect(state.getPlayerState(playerId).milestones).toEqual([MilestoneId.FirstLobbyistUsed])
        cleanUp(state, rulesOf(LOBBY))
        expect(state.roadworks).toEqual([])
        expect(new Board(state).isRoad({ x: 5, y: 3 })).toBe(true)
    })

    it('count each roadworks marker driven past as a step further at dinnertime', () => {
        const state = opening(2, LOBBY)
        town(state, [[5, 3, 4]])
        const [near, far] = state.turnManager.turnOrder
        restaurant(state, near, { x: 8, y: 0 }, { x: 8, y: 1 })
        restaurant(state, far, { x: 10, y: 0 }, { x: 11, y: 1 })
        state.demand['13'] = goods({ burger: 1 })
        state.getPlayerState(near).goods = goods({ burger: 1 })
        state.getPlayerState(far).goods = goods({ burger: 1 })
        state.roadworks = [{ x: 5, y: 2 }]

        const [sale] = serveDinner(state, rulesOf(LOBBY)).sales

        expect(sale.offers.map((offer) => [offer.playerId, offer.distance])).toEqual([
            [near, 2],
            [far, 3]
        ])
    })

    it('have a park laid beside a road within their range', () => {
        const { table, playerId } = lobby()
        const state = table.hydrated
        const board = new Board(state)
        const strip = (x: number, y: number) => ({
            shape: ParkShape.Strip,
            cell: { x, y },
            rotation: 0 as const,
            flipped: false
        })

        expect(parkProblem(state, board, playerId, 2, strip(3, 3))).toBeUndefined()
        expect(parkProblem(state, board, playerId, 2, strip(0, 4))).toBe(
            'A park must be laid on empty squares'
        )
        const tee = { ...strip(10, 3), shape: ParkShape.Tee }
        expect(parkProblem(state, board, playerId, 2, tee)).toBeUndefined()
        expect(parkProblem(state, board, playerId, 0, tee)).toBe(
            'A park must lie beside a road within your lobbyist’s range'
        )
    })

    it('add a map tile to the town for the first of them to be used', () => {
        const { table, playerId, employeeId } = lobby()
        table.edit((state) => {
            state.spareTiles = [16]
            state.offramps = [
                {
                    cells: [
                        { x: 2, y: -1 },
                        { x: 2, y: -2 },
                        { x: 2, y: -3 }
                    ],
                    playerId
                }
            ]
        })
        table.act(playerId, {
            type: ActionType.LayPark,
            employeeId,
            shape: ParkShape.Strip,
            cell: { x: 3, y: 3 },
            rotation: 0,
            flipped: false
        })
        const state = table.hydrated
        const board = new Board(state)
        const tile = (column: number, row: number) => ({
            tileId: 16,
            rotation: 0 as const,
            column,
            row
        })

        expect(state.workTurn().bonus).toEqual({ kind: BonusKind.MapTile })
        expect(mapTileProblem(state, board, tile(0, -1))).toBe(
            'An airplane or an offramp is already on that side'
        )
        expect(mapTileProblem(state, board, tile(1, 1))).toBeUndefined()
        expect(mapTileProblem(state, board, tile(3, 1))).toBe('The new tile must touch the map')
        expect(mapTileSlots(state, board)).toHaveLength(7)
        table.act(playerId, { type: ActionType.PlaceMapTile, ...tile(-1, 0) })

        const grown = new Board(table.hydrated)
        expect(grown.left).toBe(-5)
        expect(grown.house(2).cells[0]).toEqual({ x: -5, y: 3 })
        expect(table.hydrated.spareTiles).toEqual([])
        expect(grown.contains({ x: -1, y: 5 })).toBe(false)
    })
})

describe('more of the new milestones', () => {
    const NEW = { [Module.NewMilestones]: true }

    it('give the first chain to use a recruiting girl a vice president who is never paid', () => {
        const { table, playerId } = workday(NEW)
        hire(table, playerId, EmployeeType.RecruitingGirl, EmployeeType.KitchenTrainee)
        table.act(playerId, { type: ActionType.Hire, employee: EmployeeType.Waitress })
        table.act(playerId, { type: ActionType.Hire, employee: EmployeeType.Waitress })

        const player = table.hydrated.getPlayerState(playerId)
        expect(player.milestones).toEqual([MilestoneId.FirstRecruitingGirlUsed])
        expect(player.employees).toContainEqual(
            expect.objectContaining({ type: EmployeeType.ExecutiveVicePresident, unpaid: true })
        )
    })

    it('train someone at work along their own line once the first lemonade is sold', () => {
        const { table, playerId } = workday(NEW)
        const [trainer, cook, trainee] = hire(
            table,
            playerId,
            EmployeeType.Guru,
            EmployeeType.KitchenTrainee,
            EmployeeType.ManagementTrainee
        )
        const state = table.hydrated
        const player = state.getPlayerState(playerId)
        const to = (type: EmployeeType) => [{ to: type, trainerId: trainer }]
        const turn = state.workTurn()

        expect(trainingProblem(state, player, turn, cook, to(EmployeeType.BurgerCook))).toBe(
            'Only employees on the beach can be trained'
        )
        player.milestones.push(MilestoneId.FirstLemonadeSold)
        expect(
            trainingProblem(state, player, turn, cook, to(EmployeeType.BurgerCook))
        ).toBeUndefined()
        expect(
            trainingProblem(state, player, turn, trainee, to(EmployeeType.NewBusinessDeveloper))
        ).toBe('Someone at work can only train into a card of the same color')
        expect(
            trainingProblem(state, player, turn, trainee, to(EmployeeType.JuniorVicePresident))
        ).toBeUndefined()
    })

    // Two chains open their structures, one of them with a discount manager used for the first
    // time.
    function discounting(prepare: (state: HydratedFoodChainGameState) => void) {
        const table = new Table(2, 11, undefined, NEW)
        const random = new Prng({ seed: 3, invocations: 0 })
        table.playBotUntil(MachineState.Working, random)
        table.playBotUntil(MachineState.Restructuring, random)
        const [first, second] = table.state.activePlayerIds
        let discounter = ''
        table.edit((state) => {
            prepare(state)
            for (const player of state.players) {
                player.employees = []
                player.working = []
                player.milestones = []
            }
            ;[{ id: discounter }] = staff(state, first, EmployeeType.DiscountManager)
            state.getPlayerState(first).working = []
        })
        table.act(first, { type: ActionType.SubmitStructure, working: [discounter] })
        table.act(second, { type: ActionType.SubmitStructure, working: [] })
        return { table, first }
    }

    it('take a hundred dollars out of the game for a discount of three', () => {
        const { table, first } = discounting((state) => {
            state.bank = 150
        })

        expect(table.hydrated.getPlayerState(first).milestones).toEqual([
            MilestoneId.FirstDiscountManagerUsed
        ])
        expect(table.state.bank).toBe(50)
        expect(table.hydrated.campaigns.map((campaign) => campaign.tile)).not.toContain(
            CampaignKind.Radio
        )
    })

    it('break the bank for the last time without ending the game before dinnertime', () => {
        const { table } = discounting((state) => {
            state.bank = 50
            state.bankBreaks = 1
        })

        expect(table.state.bank).toBe(0)
        expect(table.state.bankBreaks).toBe(2)
        expect(table.state.result).toBeUndefined()
        expect(table.state.machineState).toBe(MachineState.OrderOfBusiness)
    })
})
