// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Build the logic package first: node scripts/build-scenarios.mjs
import { readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Prng, scenarioJson } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    ActionType,
    Axis,
    BuildStatus,
    Dimension,
    LAST_YEAR,
    MachineState,
    StationType,
    cellsOf,
    floorRect,
    segmentPrices,
    stationRect
} from '@tabletop/horseless-carriage'
import {
    ABOVE,
    FIRST_LINE,
    orderOf,
    station
} from '../../horseless-carriage/esm/testing/position.js'
import { Table } from '../../horseless-carriage/esm/testing/table.js'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const NAMES = [
    'TheMarbledMerchant',
    'Wilhelmina_vdBerg',
    'cartographer_joe',
    'GrainAndGlory77',
    'Maximiliane Ostrowski'
]

// Positions from one game that bots play to its end: each the first in which its condition holds.
function snapshots(count, seed, conditions, { config = {}, tries = 8 } = {}) {
    const table = new Table(count, { seed, config, tries })
    const random = new Prng({ seed, invocations: 0 })
    const open = new Map(Object.entries(conditions))
    const taken = {}
    while (open.size > 0) {
        const { state, hydrated, processed, game } = table
        for (const [slug, isThere] of open) {
            if (!isThere(hydrated)) continue
            taken[slug] = { game, state, processed: [...processed] }
            open.delete(slug)
        }
        if (state.machineState === MachineState.EndOfGame) break
        table.playBot(random)
    }
    if (open.size > 0) throw Error(`The game never came to ${[...open.keys()].join(', ')}`)
    return taken
}

const comesTo = (machineState, year) => (state) =>
    state.machineState === machineState && state.year === year

// The last in order hands in a plan before anybody else has.
function waiting({ game, state, processed }) {
    const table = new Table(game.players.length, { seed: 6 })
    Object.assign(table, { game, state, processed: [...processed] })
    const random = new Prng({ seed: 6, invocations: 0 })
    table.playBot(random, table.state.activePlayerIds.at(-1))
    return table
}

// Lays a station wherever it fits beside what is there.
function fit(player, type, year) {
    const layout = player.layout()
    const id = `${year}-${100 + layout.factory.stations.length}`
    for (const { x, y } of layout.factory.floors.flatMap((floor) => cellsOf(floorRect(floor)))) {
        const placed = station(id, type, x, y)
        const cells = cellsOf(stationRect(placed))
        if (cells.some((cell) => !layout.isOpen(cell) || layout.piecesAt(cell).length > 0)) continue
        player.factory.stations.push(placed)
        return
    }
    throw Error(`There is no room for ${type}`)
}

// The first in order takes the last mainline while the second waits with a plan that needs it.
function returned() {
    const table = new Table(3, { seed: 12 })
    const random = new Prng({ seed: 12, invocations: 0 })
    table.playBotUntil(({ hydrated }) => comesTo(MachineState.Building, 1)(hydrated), random)
    const [first, second, third] = table.hydrated.engineeringOrder
    table.edit((state) => {
        for (const player of state.players) {
            player.factory.stations = [
                station('0-1', StationType.Research, 0, 4),
                station('0-2', StationType.Planning, 3, 4)
            ]
        }
        const greedy = state.getPlayerState(third)
        while (state.supplyLeft(StationType.FamilyLine) > 1) {
            fit(greedy, StationType.FamilyLine, 0)
        }
    })
    const submit = (order) => ({ type: ActionType.SubmitBuild, order })
    table.act(second, submit(orderOf(FIRST_LINE, [], ABOVE)))
    table.act(first, submit(orderOf(FIRST_LINE, [], ABOVE)))
    table.edit((state) => {
        state.getPlayerState(third).building = BuildStatus.Built
        state.activePlayerIds = [second]
    })
    table.arranged = true
    return table
}

// The first to sell has six vehicles, a window of 2×2 and buyers of all kinds round about.
const MANY_BUYERS = [
    [0, 0, { family: 2 }],
    [1, 0, { family: 1 }],
    [3, 0, { truck: 1 }],
    [0, 1, {}],
    [1, 1, { family: 2, truck: 1 }],
    [2, 1, { truck: 2 }],
    [3, 1, { family: 1 }],
    [0, 2, { truck: 2 }],
    [1, 2, { family: 1, truck: 1 }],
    [2, 2, { family: 2, truck: 1 }],
    [3, 2, { family: 2 }],
    [0, 3, { family: 1 }],
    [2, 3, { sports: 1 }],
    [3, 3, { truck: 3 }],
    [6, 5, { sports: 2 }]
]
function manyCars() {
    const table = new Table(4, { seed: 12, tries: 4 })
    const random = new Prng({ seed: 12, invocations: 0 })
    table.playBotUntil(({ hydrated }) => comesTo(MachineState.Selling, 2)(hydrated), random)
    table.edit((state) => {
        const seller = state.getPlayerState(state.activePlayerIds[0])
        seller.assembly = 3
        seller.factory.stations.push(station('2-9', StationType.Marketing, 8, 5))
        // Both specs of the seller count, so that their window has room to move.
        state.tracks[Axis.Bottom] = Dimension.Design
        state.tracks.offBoard = state.tracks.offBoard.map((dimension) =>
            dimension === Dimension.Design ? Dimension.Speed : dimension
        )
        state.minimums[Dimension.Design] = 0
        for (const [x, y, buyers] of MANY_BUYERS) {
            Object.assign(state.openNiche(x, y).buyers, { family: 0, sports: 0, truck: 0 }, buyers)
        }
        state.prices = segmentPrices(state)
    })
    table.arranged = true
    return table
}

const four = snapshots(4, 6, {
    'first-departments': comesTo(MachineState.Building, 0),
    'first-year': comesTo(MachineState.Building, 1),
    'building-year-3': comesTo(MachineState.Building, 3),
    'building-year-5': comesTo(MachineState.Building, 5),
    'research-first': comesTo(MachineState.Researching, 1),
    'research-year-4': comesTo(MachineState.Researching, 4),
    'focus-year-3': comesTo(MachineState.SettingFocus, 3),
    'selling-first': comesTo(MachineState.Selling, 1),
    'selling-year-4': comesTo(MachineState.Selling, 4),
    'selling-with-windows': (state) =>
        state.machineState === MachineState.Selling && state.windows.length >= 3,
    'playing-cards': comesTo(MachineState.PlayingCards, 2),
    'playing-cards-late': (state) =>
        state.machineState === MachineState.PlayingCards &&
        state.cardsInPlay.length === 2 &&
        state.year >= 4,
    'last-year': (state) =>
        state.machineState === MachineState.Selling &&
        (state.timecard.flipped || state.year === LAST_YEAR),
    'end-of-game': (state) => state.machineState === MachineState.EndOfGame
})
const scenarios = {
    ...four,
    ...snapshots(5, 2, {
        'building-five-players': comesTo(MachineState.Building, 5),
        'research-five-players': comesTo(MachineState.Researching, 3),
        'focus-five-players': comesTo(MachineState.SettingFocus, 2),
        'selling-five-players': comesTo(MachineState.Selling, 5)
    }),
    ...snapshots(
        3,
        4,
        {
            'building-introductory': comesTo(MachineState.Building, 2),
            'selling-introductory': comesTo(MachineState.Selling, 3)
        },
        { config: { introductory: true } }
    ),
    'building-waiting': waiting(four['building-year-3']),
    'plan-returned': returned(),
    'selling-many-cars': manyCars()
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
for (const [slug, table] of Object.entries(scenarios)) {
    const game = {
        ...table.game,
        players: table.game.players.map((player, seat) => ({ ...player, name: NAMES[seat] }))
    }
    const name = slug.replaceAll('-', ' ')
    const { state } = table
    const contents = table.arranged
        ? startingPositionFile({ slug, name, game, state }).contents
        : scenarioJson(played(slug, name, game, state, table.processed))
    writeFileSync(join(OUT, `${slug}.json`), contents)
    console.log(slug, `${Math.round(contents.length / 1024)} KB`)
}
