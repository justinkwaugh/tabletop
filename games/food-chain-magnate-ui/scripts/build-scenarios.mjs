// Bot games are played with real actions up to the position, so Undo and the history work.
// Build the logic package first: node scripts/build-scenarios.mjs [slug]
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Prng, scenarioJson } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    Board,
    EmployeeType,
    FoodChainRuntime,
    Good,
    MachineState,
    MilestoneId,
    WorkStep,
    addRestaurant,
    buyerRange,
    cellKey,
    employeeDefinition,
    flightOptions,
    giveEmployee,
    restaurantProblem,
    restaurantSites,
    roadRouteOptions,
    routeBuyer
} from '@tabletop/food-chain-magnate'
import {
    Table,
    botAction,
    createGame,
    engine,
    masterSeed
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

function playWith(
    slug,
    { count = 4, round = 0, stop, seed = 11, botSeed, config = {}, pastEnd = false }
) {
    const game = { ...createGame(count, seed, config), id: `scenario-${slug}` }
    let state = engine.startGame(game, { masterSeed }).initialState
    const random = new Prng({ seed: botSeed, invocations: 0 })
    const actions = []
    for (let step = 0; step < 8000; step++) {
        if (state.rounds.series.length >= round && stop(state, actions)) break
        if (state.result !== undefined && !pastEnd) return false
        const [playerId] = state.activePlayerIds
        const action = botAction(hydrate(state), playerId, random)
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
    const file = startingPositionFile({ slug, name, game: table.game, state: table.state })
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
    const file = startingPositionFile({ slug, name, game: table.game, state: table.state })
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
        game: table.game,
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
