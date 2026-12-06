// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Build the logic package first: node scripts/build-scenarios.mjs
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defaultGameConfig, GameEngine, PlayerStatus } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import { BirdColor, birdIdsOf, Definition, VoloInfo, VoloRuntime } from '@tabletop/volo'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const engine = new GameEngine(VoloRuntime)
const FIRST = 'player-1'
const SECOND = 'player-2'

/**
 * A game with only the given birds in the sky, [q, r] each, and Alice (yellow) to move.
 */
function position(yellow, blue) {
    const game = VoloRuntime.initializer.initializeGame(
        {
            id: 'scenario',
            typeId: 'volo',
            ownerId: 'owner',
            config: defaultGameConfig(VoloInfo.configurator?.options ?? []),
            players: [FIRST, SECOND].map((id, index) => ({
                id,
                name: index === 0 ? 'Alice' : 'Bob',
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
    const { startedGame, initialState: state } = engine.startGame(game, {
        startingPositions: { playerIds: [FIRST, SECOND] }
    })
    const birds = (color, points) =>
        points.map(([q, r], index) => ({ id: birdIdsOf(color)[index], coords: { q, r } }))
    state.board.birds = [...birds(BirdColor.Yellow, yellow), ...birds(BirdColor.Blue, blue)]
    return { game: startedGame, state }
}

function write(slug, name, { game, state }) {
    const file = startingPositionFile({ slug, name, game, state })
    writeFileSync(join(OUT, file.fileName), file.contents)
}

// The rules' figure of a line of three: 5 flights, 2 or 3 points up-left side by side, or down-
// left in file to the single bird.
write(
    'line-of-three',
    'Line of three',
    position(
        [
            [-3, 5],
            [-1, -2],
            [3, -5],
            [3, -2],
            [4, -3],
            [5, -4],
            [5, 0]
        ],
        [
            [-5, 1],
            [-4, 1],
            [-3, 1],
            [-2, -3],
            [0, 5],
            [3, 0],
            [5, -5]
        ]
    )
)

// The rules' figure of a flock of four with one flight: two of its birds fly in file to join
// the bird beyond, and the flock is rearranged but stays whole.
write(
    'rearranging',
    'Rearranging',
    position(
        [
            [-6, 3],
            [-1, -2],
            [0, -2],
            [1, -3],
            [2, -3],
            [4, -6],
            [4, -2]
        ],
        [
            [-6, 1],
            [-1, 1],
            [0, 5],
            [5, -5],
            [5, -4]
        ]
    )
)

// A blue bird almost walled in at the top: Alice's bird on D10 flies up-right into the gap at
// E11, leaving blue in two regions, and Alice keeps one.
write(
    'cutting-off',
    'Cutting off',
    position(
        [
            [1, -6],
            [1, -5],
            [0, -4],
            [-1, -4],
            [-3, -3],
            [5, 0]
        ],
        [
            [0, -5],
            [0, 5],
            [-5, 0],
            [3, 2]
        ]
    )
)
