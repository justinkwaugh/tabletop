// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Build the logic package first: node scripts/build-scenarios.mjs
// Each position is found by playing seeded games with a simple player until one shows what the
// scenario is for, so every one is a position real play reaches.
import { readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
    ActionSource,
    defaultGameConfig,
    GameEngine,
    GameStatus,
    omitGameState,
    PlayerStatus,
    scenarioJson
} from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    ActionType,
    Definition,
    HOUSE_COLORS,
    HOUSES_PER_COLOR,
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

// A finished game photographed on the published board. The photo fixes every house,
// building and line but two lines hidden by stacks of cubes, A3NE and D2W: each player laid two
// lines on each of their fourteen turns. The colours of the houses taken are those of the piles
// beside the board; where each stood, and the order of play, are one legal game that ends so.
const PHOTOGRAPHED_HOUSES = {
    A: 'kkkyykkw',
    B: 'wbwykyy',
    C: 'wbbwky',
    D: 'bbbkw',
    E: 'bkwbw',
    F: 'bybywy',
    G: 'ybbkbky',
    H: 'wkwwwyky'
}
// Each turn's two lines and house, Alice and Bob in turn; Alice opens with lines alone.
const PHOTOGRAPHED_TURNS = [
    'E3NE E3E',
    'C6E C7NW G8',
    'D3NE D4NW E3',
    'B5E B6NW H3',
    'F4E F4NE A4',
    'B5NE C5E H8',
    'G4E G5NW C5',
    'C5NE C5NW H6',
    'E4E E5NW A6',
    'A7NW A6NE E7',
    'G2E G3NW C3',
    'C4NE C4E B7',
    'G5NE G6NW H4',
    'C4NW C3E A2',
    'D4NE D5NW B3',
    'C3NE D2E G6',
    'D5NE D5E A1',
    'D2NE E3W F5',
    'D6NW E6E C7',
    'D2NW D2W D4',
    'E7NW F6E F4',
    'F2SW F2W F2',
    'F6NE F7NW H1',
    'G3E G4NW D3',
    'B2E B2NE B5',
    'F3NW F3NE E6',
    'A3NW A3NE C2',
    'B3NE B3E D5'
]

// The first 18 turns of a game between two highly rated players on Abstract Play, from its public
// records (records.abstractplay.com, streetcar game 84e27940-4b53-4fb6-a6b6-bf25acde1222).
const RECORDED_HOUSES = {
    A: 'ybwywwyk',
    B: 'ykwwkwy',
    C: 'kbbywb',
    D: 'wybyk',
    E: 'kwybw',
    F: 'wkkyky',
    G: 'kwybywb',
    H: 'bbbbbkkk'
}
const RECORDED_TURNS = [
    'G4E F4NE',
    'D4NE D4E C6',
    'E4NW F3E H4',
    'C5NE C5E A7',
    'A6NE A6NW A6',
    'D5NW E5E E7',
    'B5E B6NW C7',
    'B4E B5NW A4',
    'A5SE A5SW G4',
    'A4NW B3E A3',
    'F4NW F3NE G3',
    'E3NW F2E F2',
    'G2E G3NW H2',
    'E6NE E6NW E6',
    'G3NE G3E F4',
    'B4NW B4NE C2',
    'E3E D3NW D2',
    'C3NW C3NE H8'
]

// A game replayed from its houses and turns, with its history.
function replayedGame(slug, name, town, turns) {
    const id = `scenario-${slug}`
    const { startedGame, initialState } = newGame()
    const letters = Object.values(town).join('')
    const placed = new Map(HOUSE_COLORS.map((color) => [color, 0]))
    const houses = [...letters].map((letter, cell) => {
        const index = ['b', 'y', 'k', 'w'].indexOf(letter)
        const nth = placed.get(HOUSE_COLORS[index])
        placed.set(HOUSE_COLORS[index], nth + 1)
        return { id: index * HOUSES_PER_COLOR + nth, cell }
    })
    const game = { ...startedGame, id, name }
    let state = { ...initialState, gameId: id, board: { ...initialState.board, houses } }
    const actions = []
    const act = (playerId, fields) => {
        const action = {
            id: `${slug}-${actions.length}`,
            gameId: id,
            source: ActionSource.User,
            playerId,
            createdAt: game.startedAt,
            ...fields
        }
        const result = engine.executeCanonicalAction({ game, state, action })
        actions.push(...result.processedActions)
        state = result.updatedState
    }
    turns.forEach((turn, index) => {
        const playerId = index % 2 === 0 ? ALICE : BOB
        const [first, second, house] = turn.split(' ')
        for (const line of [first, second]) {
            act(playerId, { type: ActionType.DrawLine, edge: TOWN.edgeNamed(line) })
        }
        if (house !== undefined) {
            act(playerId, { type: ActionType.RemoveHouse, cell: TOWN.cellNamed(house) })
        }
    })
    if (state.machineState !== MachineState.EndOfGame) {
        const { activePlayerIds } = state
        return { game: { ...omitGameState(game), activePlayerIds }, state, actions }
    }
    return {
        game: {
            ...omitGameState(game),
            status: GameStatus.Finished,
            finishedAt: game.startedAt,
            activePlayerIds: [],
            result: state.result,
            winningPlayerIds: state.winningPlayerIds
        },
        state,
        actions
    }
}

for (const [slug, name, town, turns] of [
    ['midgame', 'Midgame', PHOTOGRAPHED_HOUSES, PHOTOGRAPHED_TURNS.slice(0, 18)],
    ['town-underway', 'Town underway', RECORDED_HOUSES, RECORDED_TURNS]
]) {
    writeFileSync(join(OUT, `${slug}.json`), scenarioJson(replayedGame(slug, name, town, turns)))
}
const finished = replayedGame(
    'finished-game',
    'Finished game',
    PHOTOGRAPHED_HOUSES,
    PHOTOGRAPHED_TURNS
)
writeFileSync(join(OUT, 'finished-game.json'), scenarioJson(finished))
{
    const state = new HydratedStreetcarGameState(finished.state)
    const totals = [ALICE, BOB].map((playerId) => state.score(playerId).total)
    const blocks = state.board.buildings.map(
        (building) => `${TOWN.cellName(building.cell)} ${building.color} ${building.height}`
    )
    console.log(
        `Finished game: ${state.machineState}, ${totals.join(' to ')}; ${blocks.join(', ')}`
    )
}

console.log('Scenarios written')
