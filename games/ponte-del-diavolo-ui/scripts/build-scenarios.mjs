// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Each is played to through real turns, so it is a position the rules can reach. Build the logic
// package first: node scripts/build-scenarios.mjs
import { readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ActionSource, defaultGameConfig, GameEngine, PlayerStatus } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    ActionType,
    BoardSize,
    Definition,
    HydratedPonteGameState,
    LIGHT,
    MachineState,
    PonteInfo,
    PonteRuntime
} from '@tabletop/ponte-del-diavolo'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const engine = new GameEngine(PonteRuntime)
const FIRST = 'player-1'
const SECOND = 'player-2'

// Alice plays first, so white, and Bob red. Each turn is two squares for two tiles, or a bridge
// written 'A2-A4'; the turns alternate from Alice's.
function position(turns, { size = BoardSize.Ten } = {}) {
    const game = PonteRuntime.initializer.initializeGame(
        {
            id: 'scenario',
            typeId: 'ponte-del-diavolo',
            ownerId: 'owner',
            config: { ...defaultGameConfig(PonteInfo.configurator?.options ?? []), size },
            players: [FIRST, SECOND].map((id, index) => ({
                id,
                name: index === 0 ? 'Alice' : 'Bob',
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
    const started = engine.startGame(game, {
        startingPositions: { playerIds: [FIRST, SECOND] }
    })
    let state = started.initialState
    let count = 0
    const play = (playerId, fields) => {
        count += 1
        const action = {
            id: `setup-${count}`,
            gameId: started.startedGame.id,
            source: ActionSource.User,
            playerId,
            ...fields
        }
        state = engine.executeCanonicalAction({
            game: started.startedGame,
            state,
            action
        }).updatedState
    }
    turns.forEach((turn, index) => {
        const playerId = index % 2 === 0 ? FIRST : SECOND
        if (typeof turn === 'string') {
            const [from, to] = turn.split('-')
            play(playerId, { type: ActionType.BuildBridge, from, to })
        } else {
            for (const square of turn) play(playerId, { type: ActionType.PlaceTile, square })
        }
    })
    if (state.machineState !== MachineState.Building) throw Error('The setup ends mid-turn')
    return { game: started.startedGame, state }
}

function write(slug, name, scenario) {
    const file = startingPositionFile({ slug, name, ...scenario })
    writeFileSync(join(OUT, file.fileName), file.contents)
}

for (const old of readdirSync(OUT).filter((file) => file.endsWith('.json'))) {
    rmSync(join(OUT, old))
}

// Each side has, at its turn, a tile finishing an island alone (+1), a bridge joining an island
// to a network of two (+2), and a tile finishing a sandbank bridged to that network (+3). Bob's
// layout is Alice's turned half round.
const ALICE = [
    ['A1', 'B1'],
    ['A2', 'B2'],
    ['A4', 'B4'],
    ['A5', 'B5'],
    ['D1', 'E1'],
    ['D2', 'D4'],
    ['E4', 'D5'],
    ['E5', 'A7'],
    ['B7', 'A8'],
    'A2-A4',
    'A5-A7'
]
const COLUMNS = 'ABCDEFGHIJ'
const turned = (square) =>
    `${COLUMNS[COLUMNS.length - 1 - COLUMNS.indexOf(square[0])]}${11 - Number(square.slice(1))}`
const BOB = ALICE.map((turn) =>
    typeof turn === 'string' ? turn.split('-').map(turned).join('-') : turn.map(turned)
)
const scoring = position(ALICE.flatMap((turn, index) => [turn, BOB[index]]))
const shown = new HydratedPonteGameState(scoring.state)
for (const playerId of [FIRST, SECOND]) {
    if (shown.standing(playerId).points !== 4) throw Error(`${playerId} should start on 4 points`)
}
write('scoring-chances', 'Scoring chances', scoring)

// Near the end of a close game, played by a simple bot: Alice (white) can no longer place two
// tiles, so she may build a bridge or pass; her pass leaves Bob (red) one last turn.
const LAST_TURNS = [
    ['B6', 'C6'],
    ['C5', 'D5'],
    ['A6', 'B5'],
    ['B4', 'C4'],
    ['G3', 'G4'],
    ['B7', 'B8'],
    ['G2', 'G5'],
    ['D8', 'C8'],
    ['C1', 'D1'],
    ['J5', 'J6'],
    ['E2', 'D2'],
    ['I6', 'H6'],
    'E2-G4',
    ['H3', 'H2'],
    ['J9', 'J10'],
    ['I2', 'H4'],
    ['I9', 'I8'],
    'H3-J5',
    ['D9', 'C9'],
    ['B1', 'A1'],
    ['E9', 'D10'],
    ['B2', 'A2'],
    ['E5', 'E4'],
    'B2-B4',
    ['E7', 'E6'],
    ['F9', 'F10'],
    'G5-E7',
    ['F8', 'F7'],
    'C6-E6',
    'H6-F7',
    ['J2', 'J1'],
    'D8-F8',
    ['J3', 'J4'],
    ['F4', 'F5'],
    ['A9', 'A8'],
    ['F2', 'F1'],
    ['G8', 'A10'],
    ['B10', 'E1'],
    ['G10', 'G9'],
    ['C10', 'E3']
]
const last = position(LAST_TURNS)
const lastShown = new HydratedPonteGameState(last.state)
if (lastShown.activePlayerIds[0] !== FIRST || lastShown.canPlaceTwo(FIRST)) {
    throw Error('Alice should be to move, unable to place two tiles')
}
write('last-turns', 'Last turns', last)

// Alice has opened with two white tiles; Bob may place two red tiles or swap and take white.
const swap = position([['E5', 'F6']])
if (!new HydratedPonteGameState(swap.state).swapIsOpen()) throw Error('The swap should be open')
write('swap', 'Swap', swap)

// Alice has a white sandbank of three at C3, D3 and C4 and a lone tile at F2. E3 would finish an
// island touching F2 at a corner, so it is closed; D4 finishes one that touches nothing, and the
// squares round it then close for her second tile.
const second = position([
    ['C3', 'D3'],
    ['H7', 'H8'],
    ['C4', 'F2'],
    ['G8', 'J9']
])
const secondBoard = new HydratedPonteGameState(second.state).board
if (secondBoard.canPlace('E3', LIGHT) || !secondBoard.canPlace('D4', LIGHT)) {
    throw Error('E3 should be closed to white and D4 open')
}
write('second-tile', 'Second tile', second)

// Bridges in all eight directions: white's five in rows 1-5, red's five mirrored top to bottom,
// so between them two straight, two diagonal and four knight's moves.
const WHITE_ENDS = [
    ['B1', 'B3'],
    ['D1', 'F1'],
    ['H1', 'J3'],
    ['D3', 'E5'],
    ['F3', 'H4']
]
const flipped = (square) => `${square[0]}${11 - Number(square.slice(1))}`
const RED_ENDS = WHITE_ENDS.map((ends) => ends.map(flipped))
const directions = position([
    ...WHITE_ENDS.flatMap((ends, index) => [ends, RED_ENDS[index]]),
    ...WHITE_ENDS.flatMap((ends, index) => [ends.join('-'), RED_ENDS[index].join('-')])
])
if (directions.state.board.bridges.length !== 10) throw Error('There should be ten bridges')
write('bridge-directions', 'Bridge directions', directions)

// Alice has bridged D3 to E5. E3 may bridge to F5 beside it, both spanning E4, but not to D5,
// which would cross it.
const parallel = position([
    ['D3', 'E5'],
    ['G8', 'G9'],
    'D3-E5',
    ['I7', 'J7'],
    ['E3', 'F5'],
    ['B8', 'B9'],
    ['D5', 'H2'],
    ['I9', 'I10']
])
const parallelBoard = new HydratedPonteGameState(parallel.state).board
if (!parallelBoard.canBridge('E3', 'F5') || parallelBoard.canBridge('E3', 'D5')) {
    throw Error('E3 should bridge to F5 and not to D5')
}
write('parallel-bridges', 'Parallel bridges', parallel)
