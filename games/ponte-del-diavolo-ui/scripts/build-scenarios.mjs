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
    emptyBoard,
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
// written 'A2-A4'; the turns alternate from Alice's. New games are always 10 × 10; another size
// lays that empty board at the start, as in a game begun on it before only 10 × 10 was offered.
function position(turns, { size = BoardSize.Ten } = {}) {
    const game = PonteRuntime.initializer.initializeGame(
        {
            id: 'scenario',
            typeId: 'ponte-del-diavolo',
            ownerId: 'owner',
            config: defaultGameConfig(PonteInfo.configurator?.options ?? []),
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
    let state = { ...started.initialState, board: emptyBoard(size) }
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

// Played by a greedy bot that grows islands, a one-off search kept outside the repo: Alice
// (white) can no longer place two tiles, on the small board at 7-7 and on the large one crowded
// with 90 tiles.
const END_EIGHT = [
    ['A1', 'A2'],
    ['E4', 'E5'],
    ['C4', 'A3'],
    ['E3', 'E2'],
    ['B1', 'C3'],
    ['A6', 'A5'],
    ['D3', 'D4'],
    ['A8', 'A7'],
    'A3-C3',
    ['C8', 'C7'],
    ['H5', 'G5'],
    ['D8', 'D7'],
    ['F5', 'F4'],
    'A8-C8',
    ['G2', 'H2'],
    'E5-C7',
    ['G1', 'F1'],
    ['C5', 'C1'],
    'G2-F4',
    'C5-A7',
    'B1-D3',
    'C1-E2',
    ['E8', 'E7'],
    ['H6', 'G6'],
    ['C6', 'F7'],
    ['G7', 'H7'],
    ['F8', 'B7'],
    ['G4', 'H1']
]
const END_TWELVE = [
    ['A1', 'B1'],
    ['K10', 'K9'],
    ['A2', 'A3'],
    ['L9', 'L10'],
    ['H2', 'L8'],
    ['F6', 'K3'],
    ['H1', 'H3'],
    ['K4', 'L4'],
    ['H4', 'J3'],
    ['K2', 'B4'],
    'H1-J3',
    ['B3', 'A4'],
    ['J4', 'J2'],
    ['B5', 'G7'],
    ['J1', 'C7'],
    ['G6', 'E6'],
    ['C8', 'D7'],
    ['D11', 'D10'],
    ['B8', 'L7'],
    ['I6', 'D9'],
    ['K7', 'K6'],
    ['D8', 'F3'],
    'J4-K6',
    'F6-D8',
    ['E11', 'E10'],
    ['I7', 'I4'],
    ['E9', 'F9'],
    ['I5', 'F2'],
    ['L2', 'L1'],
    'I5-G6',
    'J1-L1',
    'I7-K9',
    ['L3', 'B12'],
    'I6-G7',
    ['B11', 'A10'],
    ['F1', 'G3'],
    ['B10', 'A6'],
    ['C1', 'D1'],
    'B8-A10',
    ['D2', 'D3'],
    'A6-C8',
    'C1-B3',
    ['A5', 'C4'],
    'D1-F2',
    ['D4', 'C3'],
    ['A12', 'A11'],
    ['E4', 'J12'],
    ['L6', 'I1'],
    'A5-C7',
    ['A8', 'A7'],
    ['I12', 'I11'],
    ['G9', 'H9'],
    ['K12', 'H8'],
    ['G10', 'I9'],
    ['I8', 'F7'],
    'I9-K10',
    ['G11', 'G12'],
    ['L12', 'F12']
]
for (const [slug, name, turns, size] of [
    ['small-board-end', 'Small board end', END_EIGHT, BoardSize.Eight],
    ['large-board-end', 'Large board end', END_TWELVE, BoardSize.Twelve]
]) {
    const end = position(turns, { size })
    const endShown = new HydratedPonteGameState(end.state)
    if (endShown.activePlayerIds[0] !== FIRST || endShown.canPlaceTwo(FIRST)) {
        throw Error(`${name}: Alice should be to move, unable to place two tiles`)
    }
    write(slug, name, end)
}

// Bob (red) to move, where every move he has leaves Alice (white) none: she passes at once, and
// Bob plays one last turn.
const FORCED = [
    ['I1', 'I2'],
    ['I10', 'I9'],
    ['J1', 'H1'],
    ['G3', 'J9'],
    ['B2', 'D4'],
    ['H9', 'F3'],
    ['B1', 'B4'],
    ['F2', 'F1'],
    ['B3', 'G8'],
    ['E9', 'B5'],
    ['D3', 'E8'],
    ['B6', 'B7'],
    ['F8', 'G7'],
    ['A6', 'D2'],
    ['E4', 'E3'],
    ['F7', 'D1'],
    'D3-B4',
    'D1-F2',
    ['F10', 'E10'],
    ['C1', 'C2'],
    'G8-F10',
    ['D5', 'D6'],
    ['I5', 'D10'],
    'B5-D5',
    ['C10', 'I4'],
    ['E6', 'D9'],
    ['J4', 'H4'],
    'B6-D6',
    'I5-G7',
    'B7-D9',
    'I2-H4',
    ['D8', 'C9'],
    ['A9', 'A8'],
    ['A3', 'A2'],
    ['B8', 'A7'],
    'E6-D8',
    'A8-C10',
    ['A1', 'J7'],
    ['I8', 'I7'],
    ['H5', 'G5'],
    ['J8', 'H10']
]
const forced = position(FORCED)
if (new HydratedPonteGameState(forced.state).activePlayerIds[0] !== SECOND) {
    throw Error('Bob should be to move')
}
write('forced-pass', 'Forced pass', forced)

// Near the end of a random bot's game on the small board, Alice (white) to move and unable to
// place two tiles. Once she passes, Bob's last turn C4 then A8 makes an island (+1) and ends the
// game, so the last "+N" and the networks' points show together.
const SCORING_END = [
    ['G2', 'E4'],
    ['A1', 'B7'],
    ['C3', 'E3'],
    ['A4', 'B1'],
    ['H6', 'H7'],
    ['H3', 'F7'],
    ['C2', 'E7'],
    ['D6', 'G1'],
    ['D1', 'G6'],
    ['F6', 'F1'],
    ['E5', 'B2'],
    ['G8', 'G5'],
    ['E8', 'G4'],
    ['F4', 'E1'],
    ['D5', 'H1'],
    ['H4', 'B8'],
    ['G7', 'A5'],
    ['B5', 'C1'],
    'G2-E3',
    'B5-B7',
    'C3-E4',
    ['A7', 'A2'],
    ['A3', 'H2'],
    ['E2', 'G3'],
    ['B4', 'A6'],
    'D6-B8',
    ['D7', 'C8'],
    'F4-F6'
]
const scoringEnd = position(SCORING_END, { size: BoardSize.Eight })
const scoringEndShown = new HydratedPonteGameState(scoringEnd.state)
if (scoringEndShown.activePlayerIds[0] !== FIRST || scoringEndShown.canPlaceTwo(FIRST)) {
    throw Error('Scoring end: Alice should be to move, unable to place two tiles')
}
write('scoring-end', 'Scoring end', scoringEnd)
