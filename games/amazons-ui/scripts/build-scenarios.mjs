// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Build the logic package first: node scripts/build-scenarios.mjs
import { readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ActionSource, defaultGameConfig, GameEngine, PlayerStatus } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    ActionType,
    AmazonsInfo,
    AmazonsRuntime,
    columnOf,
    Definition,
    facingInwards,
    HydratedAmazonsGameState,
    MachineState,
    parseSquare,
    QUEEN_STEPS,
    rowOf
} from '@tabletop/amazons'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const engine = new GameEngine(AmazonsRuntime)
const ALICE = 'player-1'
const BOB = 'player-2'
const MASTER_SEED = '0123456789abcdef0123456789abcdef'

// Alice plays White and Bob Black.
function newGame(config = {}) {
    const game = AmazonsRuntime.initializer.initializeGame(
        {
            id: 'scenario',
            typeId: 'amazons',
            ownerId: 'owner',
            config: { ...defaultGameConfig(AmazonsInfo.configurator?.options ?? []), ...config },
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

function amazonOn(state, name) {
    const amazon = state.board.amazons.find((candidate) => candidate.square === parseSquare(name))
    if (!amazon) throw Error(`No amazon on ${name}`)
    return amazon.id
}

// One turn, by square names: the amazon on `from` moves to `to` and shoots `arrow`.
function turn(game, state, from, to, arrow) {
    const playerId = state.activePlayerIds[0]
    let next = play(game, state, playerId, {
        type: ActionType.MoveAmazon,
        amazonId: amazonOn(state, from),
        to: parseSquare(to)
    })
    if (arrow)
        next = play(game, next, playerId, { type: ActionType.ShootArrow, to: parseSquare(arrow) })
    return next
}

// A position set down by hand: White's amazons on `white`, Black's on `black`, arrows on `arrows`
// as [square, a square it was shot from the way of], `toMove` to play.
function position({ white, black, arrows, toMove = ALICE, config = {} }) {
    const { startedGame, initialState: state } = newGame(config)
    state.board.amazons = [...white, ...black].map((name, id) => ({
        id,
        square: parseSquare(name),
        facing: facingInwards(parseSquare(name))
    }))
    state.board.arrows = arrows.map(([square, from], id) => ({
        id,
        square: parseSquare(square),
        facing: facingTowards(parseSquare(from), parseSquare(square))
    }))
    state.activePlayerIds = [toMove]
    state.turnManager.series = [{ ...state.turnManager.series[0], playerId: toMove }]
    new HydratedAmazonsGameState(state)
    return { game: startedGame, state }
}

// The way nearest to the line from one square to another, which need not be a queen's.
function facingTowards(from, to) {
    const angle = Math.atan2(rowOf(to) - rowOf(from), columnOf(to) - columnOf(from))
    return (Math.round(angle / (Math.PI / 4)) + QUEEN_STEPS.length) % QUEEN_STEPS.length
}

function write(slug, name, scenario) {
    const file = startingPositionFile({ slug, name, ...scenario })
    writeFileSync(join(OUT, file.fileName), file.contents)
}

for (const old of readdirSync(OUT).filter((file) => file.endsWith('.json'))) {
    rmSync(join(OUT, old))
}

// White's opening turn played; Bob, Black, may move or take it over.
{
    const { startedGame: game, initialState } = newGame()
    write('swap-or-move', 'Swap or move', {
        game,
        state: turn(game, initialState, 'D1', 'D7', 'G7')
    })
}

// Seeded random turns from the Default setup, for judging a busy board.
{
    const { startedGame: game, initialState } = newGame({ opening: 'Unbalanced' })
    let state = initialState
    let seed = 23
    const choose = (options) => {
        seed = (seed * 1103515245 + 12345) % 2147483648
        return options[seed % options.length]
    }
    for (let turns = 0; turns < 30 && state.machineState !== MachineState.EndOfGame; turns++) {
        const hydrated = new HydratedAmazonsGameState(state)
        const color = hydrated.colorOf(state.activePlayerIds[0])
        const amazon = choose(hydrated.board.movableAmazons(color))
        const to = choose(hydrated.board.reachFrom(amazon.square))
        const playerId = state.activePlayerIds[0]
        state = play(game, state, playerId, {
            type: ActionType.MoveAmazon,
            amazonId: amazon.id,
            to
        })
        const shooter = new HydratedAmazonsGameState(state).board.amazon(amazon.id)
        const target = choose(new HydratedAmazonsGameState(state).board.reachFrom(shooter.square))
        state = play(game, state, playerId, { type: ActionType.ShootArrow, to: target })
    }
    write('midgame', 'Midgame', { game, state })
}

// Black's amazons are boxed in along the top edge but for E10. Alice moves G1 to G8 and shoots
// E10 to win; any other shot leaves Black that last square.
write(
    'one-move-left',
    'One move left',
    position({
        white: ['D1', 'G1', 'A4', 'J4'],
        black: ['A10', 'B10', 'C10', 'D10'],
        arrows: [
            ['A9', 'A4'],
            ['B9', 'D7'],
            ['C9', 'C2'],
            ['D9', 'D4'],
            ['E9', 'H6'],
            ['F10', 'F3']
        ]
    })
)

// A wall of arrows along rank 6 parts the two sides but for J6. J4 steps to J5 and shoots J6 to
// seal the board, with White 46 squares to Black's 36: under End when sealed off, White wins
// at once. Any other turn plays on.
const wall = 'ABCDEFGHI'
    .split('')
    .map((letter, index) => [`${letter}6`, `${letter}${index % 2 ? 1 : 10}`])
write(
    'seal-to-win',
    'Seal to win',
    position({
        white: ['D1', 'G1', 'A4', 'J4'],
        black: ['A7', 'J7', 'D10', 'G10'],
        arrows: wall,
        config: { endWhenSealed: true }
    })
)

// The board broken into regions, most of them sealed: territory and room badges to read.
write(
    'sealed-regions',
    'Sealed regions',
    position({
        white: ['B2', 'H2', 'C8', 'J5'],
        black: ['E9', 'H9', 'A5', 'F4'],
        arrows: [
            ...['A4', 'B4', 'C4', 'D4', 'D3', 'D2', 'D1'].map((square) => [square, 'B2']),
            ...['F1', 'F2', 'F3', 'G3', 'H3', 'I3', 'J3'].map((square) => [square, 'H2']),
            ...['A7', 'B7', 'C7', 'D7', 'D8', 'D9', 'D10'].map((square) => [square, 'C8']),
            ...['G6', 'G7', 'G8', 'F8', 'E8', 'E7', 'E6'].map((square) => [square, 'E9']),
            ...['H5', 'I5', 'I6', 'J6'].map((square) => [square, 'J5'])
        ],
        toMove: BOB
    })
)

console.log('Scenarios written')
