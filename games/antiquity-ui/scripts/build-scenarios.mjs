// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Build the logic package first: node scripts/build-scenarios.mjs
import { readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Prng, scenarioJson } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    BuildingType,
    GOODS,
    Good,
    MachineState,
    QUARTER_TURNS,
    Saint,
    citySites,
    housesToBuild,
    settleCity
} from '@tabletop/antiquity'
import { put } from '../../antiquity/esm/testing/position.js'
import { SEATS, Table } from '../../antiquity/esm/testing/table.js'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const NAMES = ['TheMarbledMerchant', 'Wilhelmina_vdBerg', 'cartographer_joe', 'GrainAndGlory77']
const FIRST = SEATS[0]

const goods = (some) => ({ ...Object.fromEntries(GOODS.map((good) => [good, 0])), ...some })

function playedTo(machineState, round, { seed = 12, count = 4, config = {} } = {}) {
    const table = new Table(count, seed, config)
    const random = new Prng({ seed, invocations: 0 })
    return table.playBotUntil(
        ({ state, hydrated }) =>
            state.machineState === machineState &&
            (round === undefined || hydrated.round() >= round),
        random
    )
}

function playedOn(table, machineState, seed = 12) {
    const random = new Prng({ seed, invocations: 0 })
    return table.playBotUntil(({ state }) => state.machineState === machineState, random)
}

function arrange(table, change) {
    table.edit(change)
    table.arranged = true
    return table
}

// Puts a building in the first place it fits.
function fit(estate, type, traits = {}) {
    for (const { id: cityId, size } of estate.cities) {
        for (let index = 0; index < size * size; index++) {
            for (const turn of QUARTER_TURNS) {
                const placement = { cityId, x: index % size, y: Math.floor(index / size), turn }
                if (estate.placementProblem({ type, size: traits.size }, placement)) continue
                return put(estate, type, placement.x, placement.y, { ...traits, cityId, turn })
            }
        }
    }
    throw Error(`There is no room for ${type}`)
}

function clearCities(estate) {
    estate.buildings = []
    estate.graves = []
}

function addHouses(estate, count) {
    for (const house of housesToBuild(estate).slice(0, count)) {
        fit(estate, BuildingType.House, { house })
    }
}

function foundCities(state, player, count) {
    while (player.estate.cities.length < count) {
        const [center] = citySites(state, player)
        settleCity(state, player, center)
    }
}

// The largest a player's cities get: all four, with nearly every building and most houses.
function fourCities(state, player) {
    const { estate } = player
    clearCities(estate)
    foundCities(state, player, 4)
    const large = [
        BuildingType.Dump,
        BuildingType.Biology,
        BuildingType.University,
        BuildingType.Philosophy,
        BuildingType.Alchemy,
        BuildingType.ForcedLabour,
        BuildingType.Harbour,
        BuildingType.Brewery,
        BuildingType.Hospital,
        BuildingType.Market,
        BuildingType.Explorer,
        BuildingType.Granary
    ]
    for (const type of large) fit(estate, type)
    fit(estate, BuildingType.Cathedral, { saint: Saint.Nicolo })
    fit(estate, BuildingType.Storage, { size: { width: 2, height: 4 } })
    for (let cart = 0; cart < 4; cart++) fit(estate, BuildingType.CartShop)
    for (let fountain = 0; fountain < 2; fountain++) fit(estate, BuildingType.Fountain)
    addHouses(estate, 13)
    estate.bury(estate.emptySquares().slice(-3))
    estate.goods = goods({
        [Good.Wood]: 3,
        [Good.Stone]: 2,
        [Good.Grain]: 2,
        [Good.Olives]: 1,
        [Good.Fish]: 1,
        [Good.Wine]: 2,
        [Good.Pearls]: 1,
        [Good.Gold]: 1
    })
}

// The first player alone has something left to do.
function turnOf(state) {
    state.activePlayerIds = [FIRST]
    state.turnManager.endTurn(state.actionCount)
    state.turnManager.turnOrder = [
        FIRST,
        ...state.turnManager.turnOrder.filter((playerId) => playerId !== FIRST)
    ]
    state.turnManager.startTurn(FIRST, state.actionCount)
}

function callHome(state) {
    state.countryside.producers = state.countryside.producers.filter(
        ({ playerId }) => playerId !== FIRST
    )
}

// A middling city, with a cathedral if there is a saint, its building phase just begun.
function middling(change = () => {}, saint = undefined) {
    return arrange(playedTo(MachineState.BuildingCities, 6), (state) => {
        const player = state.getPlayerState(FIRST)
        const { estate } = player
        callHome(state)
        clearCities(estate)
        foundCities(state, player, 2)
        if (saint) fit(estate, BuildingType.Cathedral, { saint })
        for (const type of [BuildingType.Hospital, BuildingType.Market, BuildingType.Explorer]) {
            fit(estate, type)
        }
        for (let cart = 0; cart < 3; cart++) fit(estate, BuildingType.CartShop)
        addHouses(estate, 8)
        estate.bury(estate.emptySquares().slice(-4))
        estate.goods = goods({
            [Good.Wood]: 3,
            [Good.Stone]: 1,
            [Good.Grain]: 2,
            [Good.Sheep]: 1,
            [Good.Pearls]: 2,
            [Good.Dye]: 1,
            [Good.Wine]: 1
        })
        change(state, player)
    })
}

// The position before the action that ends the game. The first player acts after all the others, so
// that it is theirs.
function lastStep(table, seed = 12) {
    const random = new Prng({ seed, invocations: 0 })
    for (let step = 0; step < 3000; step++) {
        const before = table.state
        const other = before.activePlayerIds.find((playerId) => playerId !== FIRST)
        table.playBot(random, other ?? FIRST)
        if (!table.state.result) continue
        table.state = before
        return table
    }
    throw Error('The game never ended')
}

function manAll(player, types) {
    for (const type of types) {
        for (const building of player.estate.ofType(type)) building.manned = true
    }
}

const scenarios = {
    'first-city': () => playedTo(MachineState.PlacingCities),
    'city-building': () => playedTo(MachineState.BuildingCities, 5),
    'city-building-two-players': () =>
        playedTo(MachineState.BuildingCities, 4, { seed: 5, count: 2 }),
    'city-building-introductory': () =>
        playedTo(MachineState.BuildingCities, 4, { count: 3, config: { introductory: true } }),
    countryside: () => playedTo(MachineState.WorkingCountryside, 5),
    'countryside-three-players': () =>
        playedTo(MachineState.WorkingCountryside, 7, { seed: 9, count: 3 }),
    'storing-goods': () =>
        playedOn(
            arrange(playedTo(MachineState.WorkingCountryside, 6), (state) => {
                const { estate } = state.getPlayerState(FIRST)
                fit(estate, BuildingType.Storage, {
                    size: { width: 2, height: 3 },
                    manned: true
                })
                estate.goods = goods({
                    [Good.Wood]: 5,
                    [Good.Stone]: 2,
                    [Good.Grain]: 3,
                    [Good.Fish]: 2,
                    [Good.Pearls]: 1,
                    [Good.Gold]: 2
                })
                turnOf(state)
            }),
            MachineState.StoringGoods
        ),
    exploring: () => playedTo(MachineState.Exploring),
    'famine-graves': () => playedTo(MachineState.BuryingFamine),
    pollution: () => playedTo(MachineState.Polluting, 4),
    'market-offers': () =>
        middling((state, { estate }) => {
            for (const building of estate.ofType(BuildingType.Market)) building.manned = true
            const [, second, third] = SEATS
            const offer = (id, fromId, give, take, market) => ({
                id,
                fromId,
                toId: FIRST,
                give: goods(give),
                take: goods(take),
                market
            })
            state.offers = [
                offer('offer-1', second, { [Good.Gold]: 1, [Good.Wood]: 1 }, { [Good.Pearls]: 1 }),
                offer('offer-2', third, { [Good.Stone]: 2 }, { [Good.Olives]: 1 }, true)
            ].map((made) => ({ ...made, market: made.market ?? false }))
            state.offersMade = 2
        }, Saint.Christofori),
    'cathedral-choice': () =>
        middling((_state, { estate }) => {
            estate.goods = goods({ [Good.Wood]: 2, [Good.Stone]: 4, [Good.Gold]: 1 })
        }),
    'hospital-graves': () =>
        middling((_state, { estate }) => {
            const cart = estate.ofType(BuildingType.CartShop)[0]
            const market = estate.ofType(BuildingType.Market)[0]
            estate.bury([cart, market].map(({ cityId, x, y }) => ({ cityId, x, y })))
        }),
    'theology-raze': () =>
        middling((_state, { estate }) => {
            fit(estate, BuildingType.Theology)
            estate.goods = goods({ [Good.Wood]: 2, [Good.Stone]: 4, [Good.Gold]: 1 })
        }, Saint.Giorgio),
    'graves-on-buildings': () =>
        playedOn(
            arrange(playedTo(MachineState.WorkingCountryside, 6), (state) => {
                const player = state.getPlayerState(FIRST)
                const { estate } = player
                estate.goods = goods({})
                estate.bury(estate.emptySquares().slice(0, -1))
                state.famine = 5
                turnOf(state)
            }),
            MachineState.BuryingFamine
        ),
    'alchemy-clean': () =>
        arrange(playedTo(MachineState.WorkingCountryside, 8), (state) => {
            const player = state.getPlayerState(FIRST)
            callHome(state)
            clearCities(player.estate)
            foundCities(state, player, 2)
            fit(player.estate, BuildingType.Alchemy, { manned: true })
            fit(player.estate, BuildingType.Stables, { manned: true })
            for (let cart = 0; cart < 3; cart++) {
                fit(player.estate, BuildingType.CartShop, { manned: true })
            }
            addHouses(player.estate, 8)
            turnOf(state)
        }),
    'san-nicolo': () => middling(undefined, Saint.Nicolo),
    'santa-barbara': () => middling(undefined, Saint.Barbara),
    'santa-maria': () => middling(undefined, Saint.Maria),
    'four-cities': () =>
        arrange(playedTo(MachineState.BuildingCities, 7), (state) => {
            callHome(state)
            fourCities(state, state.getPlayerState(FIRST))
        }),
    'four-cities-countryside': () =>
        arrange(playedTo(MachineState.WorkingCountryside, 7), (state) => {
            const player = state.getPlayerState(FIRST)
            callHome(state)
            fourCities(state, player)
            manAll(player, [BuildingType.CartShop, BuildingType.Harbour, BuildingType.Biology])
            turnOf(state)
        }),
    'last-step': () =>
        lastStep(
            arrange(playedTo(MachineState.WorkingCountryside, 7), (state) => {
                const player = state.getPlayerState(FIRST)
                callHome(state)
                fourCities(state, player)
                addHouses(player.estate, 7)
                turnOf(state)
            })
        )
}

// A position set up by hand has no actions behind it, but keeps the number of its round.
function arranged(slug, name, game, state) {
    const { contents } = startingPositionFile({ slug, name, game, state })
    const scenario = JSON.parse(contents)
    const past = state.rounds.series.slice(0, -1).map((round) => ({ ...round, start: 0, end: 0 }))
    scenario.state.rounds.series.unshift(...past)
    return scenario
}

// A game played from its start keeps its history.
function played(slug, name, game, state, actions) {
    const id = `scenario-${slug}`
    return {
        game: { ...game, id, name, activePlayerIds: [...state.activePlayerIds] },
        state: { ...state, gameId: id },
        actions: actions.map((action) => ({ ...action, gameId: id }))
    }
}

for (const file of readdirSync(OUT)) if (file.endsWith('.json')) rmSync(join(OUT, file))
for (const [slug, build] of Object.entries(scenarios)) {
    const table = build()
    const game = {
        ...table.game,
        players: table.game.players.map((player, seat) => ({ ...player, name: NAMES[seat] }))
    }
    const name = slug.replaceAll('-', ' ')
    const scenario = table.arranged
        ? arranged(slug, name, game, table.state)
        : played(slug, name, game, table.state, table.processed)
    const contents = scenarioJson(scenario)
    writeFileSync(join(OUT, `${slug}.json`), contents)
    console.log(slug, `${Math.round(contents.length / 1024)} KB`)
}
