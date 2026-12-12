// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Build the logic package first: node scripts/build-scenarios.mjs
import { readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ActionSource, defaultGameConfig, GameEngine, PlayerStatus } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    ActionType,
    Definition,
    geometryOf,
    HydratedKingsValleyGameState,
    KingsValleyInfo,
    KingsValleyRuntime,
    Layout,
    MachineState
} from '@tabletop/kings-valley'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const engine = new GameEngine(KingsValleyRuntime)
const ALICE = 'player-1'
const BOB = 'player-2'
const MASTER_SEED = '0123456789abcdef0123456789abcdef'

// Alice plays the Stag and moves first; Bob plays the Dragon.
function newGame(config = {}) {
    const game = KingsValleyRuntime.initializer.initializeGame(
        {
            id: 'scenario',
            typeId: 'kings-valley',
            ownerId: 'owner',
            config: {
                ...defaultGameConfig(KingsValleyInfo.configurator?.options ?? []),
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

// A position set down by hand, by cell names: the Stag's pieces on `stag` and the Dragon's on
// `dragon`, each king first; the Moon Labyrinth's pillars on `pillars`; `toMove` to play, a few
// moves into the game so either king may move.
function position({ stag, dragon, pillars, toMove = ALICE, config = {} }) {
    const { startedGame, initialState: state } = newGame(config)
    const geometry = geometryOf(state.board.layout)
    state.board.pieces = [...stag, ...dragon].map((name, id) => ({
        id,
        cell: geometry.cellNamed(name)
    }))
    if (pillars) {
        state.board.pillars = pillars.map((name, id) => ({ id, cell: geometry.cellNamed(name) }))
    }
    state.turnManager.turnCounts = { [ALICE]: 3, [BOB]: toMove === ALICE ? 3 : 2 }
    state.activePlayerIds = [toMove]
    state.turnManager.series = [{ ...state.turnManager.series[0], playerId: toMove }]
    new HydratedKingsValleyGameState(state)
    return { game: startedGame, state }
}

// Seeded random moves from the start, for judging a busy board.
function playout(config, moves, seed) {
    const { startedGame: game, initialState } = newGame(config)
    let state = initialState
    let value = seed
    const choose = (options) => {
        value = (value * 1103515245 + 12345) % 2147483648
        return options[value % options.length]
    }
    for (let k = 0; k < moves && state.machineState !== MachineState.EndOfGame; k++) {
        const hydrated = new HydratedKingsValleyGameState(state)
        const playerId = state.activePlayerIds[0]
        const valley = hydrated.board.geometry.valley
        const options = [...hydrated.movesFor(playerId)].flatMap(([pieceId, slides]) =>
            slides
                .filter((slide) => slide.to !== valley)
                .map((slide) => ({ pieceId, to: slide.to }))
        )
        const next = play(game, state, playerId, { type: ActionType.MovePiece, ...choose(options) })
        // A playout that would end the game stops short of it.
        if (next.machineState === MachineState.EndOfGame) break
        state = next
    }
    return { game, state }
}

function write(slug, name, scenario) {
    const file = startingPositionFile({ slug, name, ...scenario })
    writeFileSync(join(OUT, file.fileName), file.contents)
}

for (const old of readdirSync(OUT).filter((file) => file.endsWith('.json'))) {
    rmSync(join(OUT, old))
}

// Alice's king on C1 slides up its file to rest in the valley, stopped by her soldier on C4. Its
// diagonal runs on past.
write(
    'into-the-valley',
    'Into the valley',
    position({
        stag: ['C1', 'A1', 'B1', 'D1', 'C4'],
        dragon: ['C5', 'A5', 'B5', 'D5', 'E5']
    })
)

// The Dragon's king in the A5 corner, A4 and B4 taken: Alice's soldier on E5 slides along the row
// to B5 and shuts it in. A soldier sliding anywhere else leaves it a way out.
write(
    'trap-the-king',
    'Trap the king',
    position({
        stag: ['C1', 'A4', 'B4', 'D1', 'E5'],
        dragon: ['A5', 'E2', 'E3', 'D3', 'A2']
    })
)

// Alice's king on A1 beside her soldiers on B1 and B2. Sliding A3 down to A2 boxes her own king
// in, and nothing Bob can move frees it: whatever he plays, she loses as her turn begins.
write(
    'boxed-in',
    'Boxed in',
    position({
        stag: ['A1', 'B1', 'B2', 'A3', 'E1'],
        dragon: ['C5', 'A5', 'B5', 'D5', 'E5']
    })
)

// The Moon Labyrinth: the Dragon's king in the A7 corner beside its soldiers on A6 and B7. Alice
// spends a moon to push the pillar on C6 to B6, shutting it in.
write(
    'moon-push',
    'Moon push',
    position({
        stag: ['D1', 'A1', 'B1', 'C1', 'E1', 'F1', 'G1'],
        dragon: ['A7', 'A6', 'B7', 'C7', 'E7', 'F7', 'G7'],
        pillars: ['C6', 'F2', 'B2', 'F6'],
        config: { board: Layout.MoonLabyrinth }
    })
)

// King's Valley Hex: Alice's king on C1 runs up its slant across C2 to rest in the valley, stopped
// by the Dragon's soldier on C4. Its other slant runs on to E3.
write(
    'hex-valley',
    'Hex valley',
    position({
        stag: ['C1', 'A1', 'B1', 'D1', 'E1'],
        dragon: ['C5', 'A5', 'B5', 'D5', 'C4'],
        config: { board: Layout.Hex }
    })
)

write('labyrinth-midgame', 'Labyrinth midgame', playout({ board: Layout.Labyrinth }, 14, 7))
write('midgame', 'Midgame', playout({}, 12, 23))

console.log('Scenarios written')
