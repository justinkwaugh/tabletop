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
