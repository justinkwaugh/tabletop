// Bot games are played with real actions up to the position, so Undo and the history work.
// Build the logic package first: node scripts/build-scenarios.mjs [slug]
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Prng, scenarioJson } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    Board,
    BonusKind,
    CampaignKind,
    EmployeeType,
    FoodChainRuntime,
    Good,
    MachineState,
    MilestoneId,
    Module,
    WorkStep,
    addRestaurant,
    buyerRange,
    campaignSites,
    campaignTilesLeft,
    cellKey,
    coffeeShopSites,
    coffeeShopsLeft,
    employeeDefinition,
    flightOptions,
    freeMailboxSites,
    giveEmployee,
    marketeerRoads,
    marketingOf,
    mayPlaceCoffeeShop,
    placeCoffeeShop,
    restaurantEntrances,
    restaurantProblem,
    restaurantSites,
    roadRouteOptions,
    routeBuyer,
    rulesOf,
    serveDinner
} from '@tabletop/food-chain-magnate'
import {
    Table,
    botAction,
    createGame,
    engine,
    goods,
    masterSeed,
    strip,
    town
} from '@tabletop/food-chain-magnate/testing'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')

const only = process.argv[2]
const hydrate = (state) => FoodChainRuntime.hydrator.hydrateState(structuredClone(state))

function play(slug, { botSeed = 7, ...options }) {
    if (only && only !== slug) return
    for (let attempt = 0; attempt < 12; attempt++) {
        if (playWith(slug, { ...options, botSeed: botSeed + attempt })) return
    }
    throw Error(`${slug}: position not reached`)
}

// Names as long as real players', so every panel is checked for room.
const PLAYER_NAMES = [
    'MargaretThistlewood',
    'the_railroad_baron_42',
    'Jo',
    'Bartholomew K. Featherstonehaugh',
    'Konstantinos P.',
    'xX_BurgerQueen_Xx'
]

function named(game) {
    return {
        ...game,
        players: game.players.map((player, index) => ({ ...player, name: PLAYER_NAMES[index] }))
    }
}

function playWith(
    slug,
    { count = 4, round = 0, stop, seed = 11, botSeed, config = {}, pastEnd = false }
) {
    const game = named({ ...createGame(count, seed, config), id: `scenario-${slug}` })
    let state = engine.startGame(game, { masterSeed }).initialState
    const rules = rulesOf(game.config)
    const random = new Prng({ seed: botSeed, invocations: 0 })
    const actions = []
    for (let step = 0; step < 8000; step++) {
        if (state.rounds.series.length >= round && stop(state, actions)) break
        if (state.result !== undefined && !pastEnd) return false
        const [playerId] = state.activePlayerIds
        const action = botAction(hydrate(state), playerId, random, rules)
        const result = engine.executeCanonicalAction({ game, state, action })
        state = result.updatedState
        actions.push(...result.processedActions)
    }
    if (state.rounds.series.length < round || !stop(state, actions)) return false
    writeFileSync(join(OUT, `${slug}.json`), scenarioJson({ game, state, actions }))
    console.log(
        slug,
        'round',
        state.rounds.series.length,
        state.machineState,
        actions.length,
        `bot seed ${botSeed}`
    )
    return true
}

const at = (machineState) => (state) => state.machineState === machineState
const freshDay = (state) =>
    state.machineState === MachineState.Working &&
    state.turn?.step === WorkStep.Recruit &&
    hydrate(state).getPlayerState(state.activePlayerIds[0]).hiresMade() === 0
const working = (state, does) =>
    freshDay(state) &&
    hydrate(state)
        .getPlayerState(state.activePlayerIds[0])
        .workers()
        .some((employee) => does(employee.type))

play('first-restaurants', { stop: at(MachineState.FirstRestaurants) })
play('bank-reserve', { stop: at(MachineState.ChoosingReserve) })
play('first-day', { stop: freshDay, round: 1 })
play('restructuring', { stop: at(MachineState.Restructuring), round: 5 })
play('order-of-business', { stop: at(MachineState.OrderOfBusiness), round: 5 })
play('mid-game', {
    round: 6,
    stop: (state) =>
        working(state, (type) => type.includes('marketing') || type.includes('campaign'))
})
play('buyers', {
    round: 5,
    stop: (state) => working(state, (type) => type === 'cart-operator' || type === 'truck-driver')
})
play('builders', {
    round: 4,
    count: 3,
    stop: (state) => working(state, (type) => type === 'new-business-developer')
})
play('managers', {
    round: 4,
    stop: (state) =>
        working(state, (type) => type === 'local-manager' || type === 'regional-manager')
})
play('payday', { stop: at(MachineState.Payday), round: 6 })
play('deliveries', {
    round: 8,
    stop: (state, actions) => {
        if (state.machineState !== MachineState.Payday) return false
        const sales = actions.findLast((action) => action.type === 'ServeDinner')?.metadata?.sales
        if (sales === undefined) return false
        const items = (sale) => Object.values(sale.demand).reduce((sum, count) => sum + count, 0)
        const served = sales.filter((sale) => sale.playerId !== undefined)
        return (
            served.length >= 4 &&
            served.some((sale) => sale.offers.length >= 2 && items(sale) >= 2) &&
            served.some((sale) => items(sale) >= 3) &&
            served.some(
                (sale) =>
                    sale.offers.length >= 2 &&
                    sale.offers[0].price + sale.offers[0].distance ===
                        sale.offers[1].price + sale.offers[1].distance
            ) &&
            sales.some((sale) => sale.playerId === undefined)
        )
    }
})
play('price-ranges', {
    botSeed: 21,
    round: 8,
    stop: (state) => {
        if (state.machineState !== MachineState.Restructuring) return false
        const holds = (player, type) => player.employees.some((employee) => employee.type === type)
        const pricing = ['pricing-manager', 'discount-manager', 'luxuries-manager']
        return (
            state.players.filter((player) => pricing.some((type) => holds(player, type))).length >=
                3 &&
            state.players.some((player) => holds(player, 'luxuries-manager')) &&
            state.players.some((player) => holds(player, 'discount-manager'))
        )
    }
})
play('late-game', { count: 5, round: 12, stop: freshDay })
play('two-players', { count: 2, round: 6, stop: freshDay })
play('three-players', { count: 3, round: 6, stop: freshDay })
play('game-end', { stop: (state) => state.result !== undefined, pastEnd: true })

const EVERY_MODULE = Object.fromEntries(
    Object.values(Module)
        .filter((module) => module !== Module.HardChoices)
        .map((module) => [module, true])
)
play('ketchup-first-day', { stop: freshDay, round: 1, config: EVERY_MODULE })
play('ketchup-mid-game', { stop: freshDay, round: 8, config: EVERY_MODULE })
play('six-players', {
    count: 6,
    round: 6,
    stop: freshDay,
    config: { [Module.NewDistricts]: true }
})
play('ketchup-late-game', { count: 5, stop: freshDay, round: 13, config: EVERY_MODULE })

// These are set up by hand, so they come with no history.
function card(step, type, { beach = [] } = {}) {
    const slug = `${step}-${type}`
    if (only && only !== slug) return
    const table = new Table(4, 11)
    table.playBotUntil(MachineState.Working, new Prng({ seed: 3, invocations: 0 }))
    table.edit((state) => {
        const player = state.getPlayerState(table.active)
        const worker = giveEmployee(state, player, type)
        player.working.push(worker.id)
        for (const idle of beach) giveEmployee(state, player, idle)
        player.cash += 15
        state.bank -= 15
    })
    const name = `${step[0].toUpperCase()}${step.slice(1)} ${type}`.replaceAll('-', ' ')
    const file = startingPositionFile({ slug, name, game: named(table.game), state: table.state })
    writeFileSync(join(OUT, file.fileName), file.contents)
    console.log(slug)
}

function routeStarts(state, playerId, type) {
    const route = routeBuyer(employeeDefinition(type).buys)
    const range = buyerRange(state.getPlayerState(playerId), route)
    const board = new Board(state)
    const starts = route.byAir
        ? flightOptions(state, board, playerId, range).map((option) => option.tiles[0])
        : roadRouteOptions(state, board, playerId, range).map((option) => option.from)
    const counts = new Map()
    for (const start of starts) counts.set(cellKey(start), (counts.get(cellKey(start)) ?? 0) + 1)
    return [...counts.values()]
}

// The second restaurant stands where the fewer of the two doors' route counts is highest, so
// each door has routes of its own to choose.
function twoRestaurants(type) {
    const slug = `kitchen-${type}-two-restaurants`
    if (only && only !== slug) return
    const table = new Table(4, 11)
    table.playBotUntil(MachineState.Working, new Prng({ seed: 3, invocations: 0 }))
    table.edit((state) => {
        const player = state.getPlayerState(table.active)
        const worker = giveEmployee(state, player, type)
        player.working.push(worker.id)
        player.cash += 15
        state.bank -= 15
        const board = new Board(state)
        let best
        for (const site of restaurantSites(board)) {
            if (restaurantProblem(board, site.cell, site.entrance)) continue
            addRestaurant(state, player.playerId, site.cell, site.entrance, true)
            const counts = routeStarts(state, player.playerId, type)
            state.restaurants.pop()
            if (counts.length < 2) continue
            const score = Math.min(...counts) * 100 + counts.reduce((sum, count) => sum + count, 0)
            if (!best || score > best.score) best = { site, score }
        }
        if (!best) throw Error(`${slug}: no second restaurant gives routes from both`)
        addRestaurant(state, player.playerId, best.site.cell, best.site.entrance, true)
    })
    const name = `Kitchen ${type}, two restaurants`.replaceAll('-', ' ')
    const file = startingPositionFile({ slug, name, game: named(table.game), state: table.state })
    writeFileSync(join(OUT, file.fileName), file.contents)
    console.log(slug)
}

const T = EmployeeType
const TRAINEES = [T.ErrandBoy, T.KitchenTrainee, T.MarketingTrainee, T.ManagementTrainee]

for (const type of [T.RecruitingGirl, T.RecruitingManager, T.HrDirector]) card('hire', type)
for (const type of [T.Trainer, T.Coach, T.Guru]) card('train', type, { beach: TRAINEES })
for (const type of [T.MarketingTrainee, T.CampaignManager, T.BrandManager, T.BrandDirector]) {
    card('advertise', type)
}
for (const type of [
    T.KitchenTrainee,
    T.BurgerCook,
    T.BurgerChef,
    T.PizzaCook,
    T.PizzaChef,
    T.ErrandBoy,
    T.CartOperator,
    T.TruckDriver,
    T.ZeppelinPilot
]) {
    card('kitchen', type)
}
for (const type of [T.CartOperator, T.TruckDriver, T.ZeppelinPilot]) twoRestaurants(type)
card('build', T.NewBusinessDeveloper)
for (const type of [T.LocalManager, T.RegionalManager]) card('expand', type)

function freezer(slug, name, stock) {
    if (only && only !== slug) return
    const table = new Table(4, 11)
    const random = new Prng({ seed: 3, invocations: 0 })
    table.playBotUntil(MachineState.Working, random)
    table.edit((state) => {
        const player = state.getPlayerState(table.active)
        player.milestones.push(MilestoneId.FirstToThrowAway)
        state.milestonesClosed.push(MilestoneId.FirstToThrowAway)
        player.goods = { ...player.goods, ...stock }
    })
    table.playBotUntil(MachineState.CleanUp, random)
    const file = startingPositionFile({
        slug,
        name,
        game: named(table.game),
        state: table.state
    })
    writeFileSync(join(OUT, file.fileName), file.contents)
    console.log(slug)
}
freezer('freezer', 'Freezer', {
    [Good.Burger]: 5,
    [Good.Pizza]: 3,
    [Good.Soda]: 3,
    [Good.Beer]: 2,
    [Good.Lemonade]: 1
})
freezer('freezer-with-room', 'Freezer with room', { [Good.Burger]: 3, [Good.Soda]: 2 })

// Positions of The Ketchup Mechanism, with every module in play.
function ketchup(slug, name, setUp, until) {
    if (only && only !== slug) return
    const table = new Table(4, 11, undefined, EVERY_MODULE)
    const random = new Prng({ seed: 3, invocations: 0 })
    table.playBotUntil(MachineState.Working, random)
    table.edit((state) => {
        const player = state.getPlayerState(table.active)
        player.cash += 15
        state.bank -= 15
        setUp(state, player)
    })
    if (until) table.playBotUntil(until, random)
    const file = startingPositionFile({ slug, name, game: named(table.game), state: table.state })
    writeFileSync(join(OUT, file.fileName), file.contents)
    console.log(slug)
}

function atWork(state, player, type) {
    const worker = giveEmployee(state, player, type)
    player.working.push(worker.id)
    return worker
}

ketchup('ketchup-lobbyist', 'Ketchup: lobbyist', (state, player) => {
    atWork(state, player, T.Lobbyist)
})
ketchup('ketchup-rural-marketeer', 'Ketchup: rural marketeer', (state, player) => {
    atWork(state, player, T.RuralMarketeer)
})
ketchup('ketchup-gourmet-critic', 'Ketchup: gourmet food critic', (state, player) => {
    atWork(state, player, T.GourmetFoodCritic)
})
ketchup('ketchup-two-good-airplane', 'Ketchup: airplane for two goods', (state, player) => {
    atWork(state, player, T.BrandManager)
})
ketchup('ketchup-coffee-shop', 'Ketchup: coffee shop for a barista', (state, player) => {
    atWork(state, player, T.Trainer)
    giveEmployee(state, player, T.Barista)
    giveEmployee(state, player, T.KitchenTrainee)
    state.workTurn().step = WorkStep.Train
    state.workTurn().coffeeShopsDue = { ranged: 1, anywhere: 0 }
})
// With its three shops on the map, the chain moves one of them to open the barista's.
ketchup('ketchup-coffee-shop-to-move', 'Ketchup: coffee shop to move', (state, player) => {
    atWork(state, player, T.Trainer)
    giveEmployee(state, player, T.Barista)
    giveEmployee(state, player, T.KitchenTrainee)
    while (coffeeShopsLeft(state, player.playerId) > 0) {
        const [cell] = coffeeShopSites(state, new Board(state), player.playerId, true)
        if (!cell) throw Error('ketchup-coffee-shop-to-move: no room for three coffee shops')
        placeCoffeeShop(state, player.playerId, { cell, ranged: true })
    }
    if (!mayPlaceCoffeeShop(state, new Board(state), player.playerId, true)) {
        throw Error('ketchup-coffee-shop-to-move: no shop can move')
    }
    state.workTurn().step = WorkStep.Train
    state.workTurn().coffeeShopsDue = { ranged: 1, anywhere: 0 }
})
// The chain's coffee shop stands as far from its restaurant as the map allows, so what its
// staff reach from the shop is plain to see.
ketchup('ketchup-coffee-shop-range', 'Ketchup: range from a coffee shop', (state, player) => {
    const board = new Board(state)
    const fromRestaurants = board.roadDistances(
        restaurantEntrances(state, board, player.playerId, true)
    )
    const far = (cell) => board.distanceTo([cell], fromRestaurants) ?? -1
    const [cell] = coffeeShopSites(state, board, player.playerId, false).toSorted(
        (a, b) => far(b) - far(a)
    )
    placeCoffeeShop(state, player.playerId, { cell, ranged: false })
    for (const type of [T.CampaignManager, T.CartOperator, T.LocalManager]) {
        atWork(state, player, type)
    }
})
ketchup('ketchup-offramp', 'Ketchup: offramp', (state) => {
    state.workTurn().bonus = { kind: BonusKind.Offramp }
})
ketchup('ketchup-map-tile', 'Ketchup: new map tile', (state) => {
    state.workTurn().bonus = { kind: BonusKind.MapTile }
})
// The second campaign takes its marketeer, kind and item from the first, so the manager has
// placed a mailbox.
ketchup('ketchup-second-campaign', 'Ketchup: second campaign', (state, player) => {
    const manager = atWork(state, player, T.CampaignManager)
    const board = new Board(state)
    const marketing = marketingOf(state, player.playerId, manager.id)
    const roads = marketeerRoads(state, board, player.playerId)
    const mailbox = campaignTilesLeft(state).find((tile) => tile.kind === CampaignKind.Mailbox)
    const [cell] = campaignSites(state, board, marketing, roads, mailbox.number, false)
    if (!cell) throw Error('ketchup-second-campaign: no room for the first campaign')
    state.campaigns.push({
        tile: mailbox.number,
        playerId: player.playerId,
        round: state.round(),
        marketeerId: manager.id,
        good: Good.Burger,
        turns: 3,
        cell,
        turned: false
    })
    const turn = state.workTurn()
    turn.step = WorkStep.Marketing
    turn.acted.push(manager.id)
    turn.bonus = { kind: BonusKind.Campaign, firstCampaignTile: mailbox.number, turns: 3 }
})
// The bonus is the new restaurant's, so one is opened where a mailbox fits beside it.
ketchup('ketchup-free-mailbox', 'Ketchup: free mailbox', (state, player) => {
    const board = new Board(state)
    for (const site of restaurantSites(board)) {
        if (restaurantProblem(board, site.cell, site.entrance)) continue
        const built = addRestaurant(state, player.playerId, site.cell, site.entrance, true)
        const tiles = new Set(
            freeMailboxSites(state, new Board(state), built.id).map((place) => place.tile)
        )
        if (tiles.size > 1) {
            state.workTurn().bonus = { kind: BonusKind.Mailbox, restaurantId: built.id }
            return
        }
        state.restaurants.pop()
    }
    throw Error('ketchup-free-mailbox: no restaurant leaves room for a mailbox')
})
ketchup('ketchup-pizza-radio', 'Ketchup: pizza radio', (state, player) => {
    const [house] = new Board(state).houses()
    state.pizzaRadios = [{ playerId: player.playerId, house: house.house }]
    state.machineState = MachineState.PizzaRadios
    state.activePlayerIds = [player.playerId]
})
ketchup(
    'ketchup-payday-in-kind',
    'Ketchup: salaries in food and drink',
    (state, player) => {
        player.milestones.push(MilestoneId.FirstBeerSold)
        state.milestonesClosed.push(MilestoneId.FirstBeerSold)
        for (const type of [T.BurgerCook, T.CampaignManager, T.CartOperator]) {
            giveEmployee(state, player, type)
        }
        player.goods = { ...player.goods, [Good.Beer]: 2, [Good.Burger]: 1, [Good.Kimchi]: 1 }
    },
    MachineState.Payday
)
ketchup(
    'ketchup-payday-short',
    'Ketchup: salaries it cannot pay',
    (state, player) => {
        player.milestones.push(MilestoneId.FirstTrainerUsed)
        for (const type of [T.Trainer, T.BurgerCook, T.CampaignManager, T.CartOperator]) {
            giveEmployee(state, player, type)
        }
        state.bank += player.cash - 12
        player.cash = 12
    },
    MachineState.Payday
)
ketchup(
    'ketchup-kimchi-freezer',
    'Ketchup: kimchi in the freezer',
    (state, player) => {
        player.milestones.push(MilestoneId.FirstCokeSold)
        state.milestonesClosed.push(MilestoneId.FirstCokeSold)
        player.goods = { ...player.goods, [Good.Kimchi]: 2, [Good.Soda]: 3, [Good.Burger]: 2 }
    },
    MachineState.CleanUp
)
play('ketchup-bank-reserve', { stop: at(MachineState.ChoosingReserve), config: EVERY_MODULE })
play('ketchup-coffee-on-the-way', {
    round: 6,
    count: 5,
    config: EVERY_MODULE,
    stop: (state, actions) => {
        if (state.machineState !== MachineState.Payday) return false
        const sales = actions.findLast((action) => action.type === 'ServeDinner')?.metadata?.sales
        return sales?.some((sale) => sale.coffees.length > 0) ?? false
    }
})

// Dinner in a small town laid out for one house's drive, with three chains: the cook serves the
// house, the barista and the rival sell coffee. The position is the last chain's working day,
// so ending it serves dinner. The stops the rules give are checked before the file is written.
function coffeeDrive(slug, name, rows, house, setUp, stops) {
    if (only && only !== slug) return
    const table = new Table(3, 11, undefined, EVERY_MODULE)
    const random = new Prng({ seed: 3, invocations: 0 })
    table.playBotUntil(MachineState.Working, random)
    while (table.active !== table.state.turnManager.turnOrder.at(-1)) table.playBot(random)
    if (table.state.machineState !== MachineState.Working) throw Error(`${slug}: not a working day`)
    table.edit((state) => {
        strip(state)
        town(state, rows)
        const [cook, barista, rival] = state.turnManager.turnOrder
        setUp(state, { cook, barista, rival })
        state.demand[String(house)] = goods({ [Good.Burger]: 1 })
        state.getPlayerState(cook).goods[Good.Burger] = 1
        for (const playerId of [barista, rival])
            state.getPlayerState(playerId).goods[Good.Coffee] = 3
        for (const player of state.players) {
            player.cash = 20
            state.bank -= 20
        }
        const [sale] = serveDinner(hydrate(state.dehydrate()), rulesOf(table.game.config)).sales
        const stopped = sale.coffees.map((coffee) => coffee.placeId).sort()
        const expected = stops({ cook, barista, rival }).sort()
        if (sale.playerId !== cook || stopped.join() !== expected.join()) {
            throw Error(`${slug}: the house stops at ${stopped.join(', ') || 'no place'}`)
        }
    })
    const file = startingPositionFile({ slug, name, game: named(table.game), state: table.state })
    writeFileSync(join(OUT, file.fileName), file.contents)
    console.log(slug)
}

function open(state, playerId, cell, entrance) {
    const problem = restaurantProblem(new Board(state), cell, entrance)
    if (problem) throw Error(`No restaurant at ${cellKey(cell)}: ${problem}`)
    addRestaurant(state, playerId, cell, entrance, true)
}

function brew(state, playerId, cell) {
    return placeCoffeeShop(state, playerId, { cell, ranged: false }).id
}

// House 2 has two ways of two tiles to the cook's: east and then south past two of the
// barista's coffee shops, or south and then east past one of the rival's. A way round to the
// east passes three places, and is longer.
coffeeDrive(
    'ketchup-coffee-most-on-the-way',
    'Ketchup: coffee, the most on the shortest way',
    [
        [16, 3, 15, 13],
        [7, 1, 19, 20],
        [5, 4, 14, 17]
    ],
    2,
    (state, { cook, barista, rival }) => {
        open(state, cook, { x: 5, y: 5 }, { x: 6, y: 6 })
        open(state, barista, { x: 5, y: 13 }, { x: 5, y: 13 })
        open(state, rival, { x: 13, y: 13 }, { x: 13, y: 13 })
        brew(state, barista, { x: 8, y: 3 })
        brew(state, barista, { x: 8, y: 5 })
        brew(state, rival, { x: 3, y: 6 })
        brew(state, rival, { x: 13, y: 3 })
        brew(state, rival, { x: 11, y: 8 })
    },
    ({ barista }) => [`${barista}/coffee/1`, `${barista}/coffee/2`]
)
// House 13 can only set out east, past the cook's own coffee shop. From there two ways of the
// same length lead to the cook's restaurant, one past the barista's shop and one past the
// rival's: it buys at the shop both ways pass and at neither of the other two.
coffeeDrive(
    'ketchup-coffee-undecided-ways',
    'Ketchup: coffee, two ways as good',
    [
        [5, 3, 15, 13],
        [16, 7, 1, 20],
        [4, 14, 17, 19]
    ],
    13,
    (state, { cook, barista, rival }) => {
        open(state, cook, { x: 10, y: 5 }, { x: 11, y: 6 })
        open(state, barista, { x: 5, y: 13 }, { x: 5, y: 13 })
        open(state, rival, { x: 18, y: 13 }, { x: 18, y: 13 })
        state.getPlayerState(cook).goods[Good.Coffee] = 3
        brew(state, cook, { x: 6, y: 3 })
        brew(state, barista, { x: 13, y: 3 })
        brew(state, rival, { x: 8, y: 6 })
    },
    ({ cook }) => [`${cook}/coffee/1`]
)
