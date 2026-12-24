// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Build the logic package first: node scripts/build-scenarios.mjs
// Each position is found by playing seeded games with a simple player until one shows what the
// scenario is for, so every one is a position real play reaches.
import { readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ActionSource, defaultGameConfig, GameEngine, PlayerStatus } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    ActionType,
    Definition,
    HydratedStreetcarBoard,
    HydratedStreetcarGameState,
    MachineState,
    StreetcarInfo,
    StreetcarRuntime,
    TOWN
} from '@tabletop/streetcar-suburb'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const engine = new GameEngine(StreetcarRuntime)
const ALICE = 'player-1'
const BOB = 'player-2'
const MASTER_SEED = '0123456789abcdef0123456789abcdef'

function newGame(config = {}) {
    const game = StreetcarRuntime.initializer.initializeGame(
        {
            id: 'scenario',
            typeId: 'streetcar-suburb',
            ownerId: 'owner',
            config: {
                ...defaultGameConfig(StreetcarInfo.configurator?.options ?? []),
                ...config
            },
            players: [ALICE, BOB].map((id, index) => ({
                id,
                name: index === 0 ? 'Alice' : 'Bob',
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
    return engine.startGame(game, {
        masterSeed: MASTER_SEED,
        startingPositions: { playerIds: [ALICE, BOB] }
    })
}

let counter = 0
function play(game, state, playerId, fields) {
    counter += 1
    const action = {
        id: `s${counter}`,
        gameId: game.id,
        source: ActionSource.User,
        playerId,
        ...fields
    }
    return engine.executeCanonicalAction({ game, state, action }).updatedState
}

function builtBy(state, cell) {
    const board = new HydratedStreetcarBoard(structuredClone(state.board.dehydrate()))
    return board.removeHouse(cell).built
}

// A player who keeps their lines together where they can, and takes a house at random.
function playUntil(seed, found, most = 200) {
    const { startedGame: game, initialState } = newGame()
    let state = initialState
    let value = seed
    const choose = (options) => {
        value = (value * 1103515245 + 12345) % 2147483648
        return options[value % options.length]
    }
    for (let k = 0; k < most && state.machineState !== MachineState.EndOfGame; k++) {
        const hydrated = new HydratedStreetcarGameState(state)
        const playerId = state.activePlayerIds[0]
        const atTurnStart = hydrated.drawn.length === 0 && !hydrated.removed
        if (atTurnStart && found(hydrated, playerId)) return { game, state }
        const edges = hydrated.drawableEdges(playerId)
        const reach = hydrated.cornersOf(playerId)
        const near = edges.filter((edge) => TOWN.edgeCorners(edge).some((c) => reach.has(c)))
        let next
        if (!hydrated.linesDone(playerId) && edges.length > 0) {
            const edge = choose(near.length > 0 && value % 4 !== 0 ? near : edges)
            next = play(game, state, playerId, { type: ActionType.DrawLine, edge })
        } else {
            const cell = choose(hydrated.board.removableHouses()).cell
            next = play(game, state, playerId, { type: ActionType.RemoveHouse, cell })
        }
        if (next.machineState === MachineState.EndOfGame) return undefined
        state = next
    }
    return undefined
}

function search(name, found) {
    for (let seed = 1; seed < 400; seed++) {
        const scenario = playUntil(seed, found)
        if (scenario) return scenario
    }
    throw Error(`No game reached ${name}`)
}

function write(slug, name, scenario, note) {
    const file = startingPositionFile({ slug, name, ...scenario })
    writeFileSync(join(OUT, file.fileName), file.contents)
    const state = new HydratedStreetcarGameState(scenario.state)
    console.log(`${name}: ${note(state)}`)
}

for (const old of readdirSync(OUT).filter((file) => file.endsWith('.json'))) {
    rmSync(join(OUT, old))
}

const names = (cells) => cells.map((cell) => TOWN.cellName(cell)).join(', ')
const removable = (state) => state.board.removableHouses().map((house) => house.cell)

write(
    'midgame',
    'Midgame',
    search('a midgame', (state) => state.turnsPlayed() >= 12 && state.board.buildings.length >= 6),
    (state) => `${state.board.buildings.length} buildings, ${state.board.houses.length} houses`
)

write(
    'building-boom',
    'Building boom',
    search('a house that raises three buildings', (state) =>
        removable(state).some((cell) => builtBy(state, cell).length >= 3)
    ),
    (state) =>
        `taking ${names(removable(state).filter((cell) => builtBy(state, cell).length >= 3))} raises three or more`
)

write(
    'last-house',
    'Last house',
    search('one house left to take', (state) => removable(state).length === 1),
    (state) => `only ${names(removable(state))} may be taken; taking it ends the game`
)

// Two houses left: taking one settles the other and ends the game, taking the other plays on.
write(
    'one-ends-it',
    'One ends it',
    search('two houses, one of which ends the game', (state) => {
        const cells = removable(state)
        if (cells.length !== 2) return false
        const ends = cells.map((cell) => {
            const board = new HydratedStreetcarBoard(structuredClone(state.board.dehydrate()))
            board.removeHouse(cell)
            return board.removableHouses().length === 0
        })
        return ends[0] !== ends[1]
    }),
    (state) => `houses ${names(removable(state))}`
)

// Three-storey blocks standing among the streets, and a house whose taking raises another: for
// judging how the tallest pieces sit over the lines behind them.
const tall = (buildings) => buildings.filter((building) => building.height === 3)
write(
    'tall-blocks',
    'Tall blocks',
    search('three-storey blocks, and a house that raises another', (state) => {
        if (tall(state.board.buildings).length < 2) return false
        return removable(state).some((cell) => tall(builtBy(state, cell)).length > 0)
    }),
    (state) => {
        const raising = removable(state).filter((cell) => tall(builtBy(state, cell)).length > 0)
        return `three-storey blocks on ${names(tall(state.board.buildings).map((b) => b.cell))}; taking ${names(raising)} raises another`
    }
)

// A line whose ends no second line can leave from: the turn moves on to the house.
write(
    'dead-end',
    'Dead end',
    search('a line with nowhere to go on', (state, playerId) => {
        const ownCorners = state.cornersOf(playerId)
        return state
            .drawableEdges(playerId)
            .some(
                (edge) =>
                    TOWN.edgeCorners(edge).some((corner) => ownCorners.has(corner)) &&
                    TOWN.edgesTouching(edge).every((other) => !state.mayDraw(playerId, other))
            )
    }),
    (state) => {
        const playerId = state.activePlayerIds[0]
        const dead = state
            .drawableEdges(playerId)
            .filter((edge) =>
                TOWN.edgesTouching(edge).every((other) => !state.mayDraw(playerId, other))
            )
        return `dead ends ${dead.map((edge) => TOWN.edgeName(edge)).join(', ')}`
    }
)

console.log('Scenarios written')
