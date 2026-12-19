// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Build the logic package first: node scripts/build-scenarios.mjs
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Color, defaultGameConfig, GameEngine, PlayerStatus } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    Definition,
    HydratedTakGameState,
    PieceKind,
    TakInfo,
    TakRuntime,
    pieceIdsOf,
    spaceFromName
} from '@tabletop/tak'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const engine = new GameEngine(TakRuntime)
const FIRST = 'player-1'
const SECOND = 'player-2'

/**
 * A game past the opening with Alice (White) to move. Stacks are square names to TPS-style
 * stacks read bottom to top: 1 a white stone, 2 a black one, ending in S for a wall or C for a
 * capstone on top. `left` takes stones out of a reserve without putting them on the board.
 */
function position(size, stacks, { komi, takWarning } = {}) {
    const game = TakRuntime.initializer.initializeGame(
        {
            id: 'scenario',
            typeId: 'tak',
            ownerId: 'owner',
            config: {
                ...defaultGameConfig(TakInfo.configurator?.options ?? []),
                size: String(size),
                ...(komi === undefined ? {} : { komi: String(komi) }),
                ...(takWarning === undefined ? {} : { takWarning })
            },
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
    const next = { white: { stone: 0, capstone: 0 }, black: { stone: 0, capstone: 0 } }
    const take = (color, kind) => {
        const key = kind === PieceKind.Stone ? 'stone' : 'capstone'
        const side = color === Color.White ? 'white' : 'black'
        const id = pieceIdsOf(size, color, kind)[next[side][key]++]
        if (id === undefined) throw Error(`Not enough ${side} ${key}s`)
        return id
    }
    state.board.stacks = Object.entries(stacks).map(([name, spec]) => {
        const top = spec.at(-1)
        const digits = top === 'S' || top === 'C' ? spec.slice(0, -1) : spec
        const pieces = [...digits].map((digit, index) => {
            const color = digit === '1' ? Color.White : Color.Black
            const capstone = top === 'C' && index === digits.length - 1
            return take(color, capstone ? PieceKind.Capstone : PieceKind.Stone)
        })
        return { coords: spaceFromName(name), pieces, ...(top === 'S' ? { wall: true } : {}) }
    })
    const hydrated = new HydratedTakGameState(state)
    if (hydrated.isOpening()) throw Error('A scenario starts after the opening')
    for (const color of [Color.White, Color.Black]) {
        if (hydrated.board.hasRoad(color)) throw Error(`${color} already has a road`)
    }
    return { game: startedGame, state }
}

function write(slug, name, scenario) {
    const file = startingPositionFile({ slug, name, ...scenario })
    writeFileSync(join(OUT, file.fileName), file.contents)
}

write(
    'midgame',
    'Midgame',
    position(6, {
        A1: '2',
        B2: '12',
        C2: '1',
        C3: '2121',
        D3: '1S',
        D4: '122',
        E4: '211C',
        B4: '2S',
        C5: '12121',
        D5: '1',
        E5: '2',
        F6: '2C',
        A6: '1',
        E2: '2',
        F2: '12'
    })
)

write(
    'tall-stacks',
    'Tall stacks',
    position(6, {
        C3: '121212112121',
        D3: '2121221121212',
        C4: '1',
        D4: '2',
        B3: '22',
        E3: '1111S',
        C2: '2121212121C',
        D2: '1',
        B4: '2',
        E4: '1S',
        F1: '2'
    })
)

// A tower one row from the back: carrying its top six onto D6 stands a tall stack on the far row,
// and the frame rises to keep it in view.
write(
    'tower-at-the-back',
    'Tower at the back',
    position(6, {
        D5: '21212121211',
        D6: '2',
        C3: '1',
        E2: '2',
        B1: '1',
        F4: '2'
    })
)

// Bob has a road one placement away along row 3 (F3 is open), so in a game set to warn of Tak
// the warning shows on Alice's turn; she can block it by placing a wall on F3.
write(
    'tak-warning',
    'Tak warning',
    position(
        6,
        {
            A3: '2',
            B3: '2',
            C3: '2',
            D3: '12',
            E3: '2',
            A1: '1',
            B1: '1',
            C5: '1',
            D4: '1'
        },
        { takWarning: true }
    )
)

// Alice's capstone on C3 can flatten Bob's wall on D3, alone or at the end of a longer move from
// the stack under it.
write(
    'capstone-and-walls',
    'Capstone and walls',
    position(5, {
        C3: '221C',
        D3: '2S',
        B3: '1S',
        C4: '2',
        C2: '1',
        A5: '2'
    })
)

// Alice can win by carrying 4 of her 5 white stones off A3 and dropping one on each of B3 to E3
// (4A3>1111), which makes a road along row 3.
write(
    'spread-to-win',
    'Spread to win',
    position(5, {
        A3: '211111',
        B3: '2',
        C3: '2',
        D3: '2',
        E3: '2',
        A1: '1',
        E5: '2'
    })
)

// Alice wins by placing a flat on E3, which ends a road that bends its way from A1.
write(
    'winding-road',
    'Winding road',
    position(5, {
        A1: '1',
        B1: '1',
        B2: '1',
        C2: '21',
        C3: '1',
        D3: '1',
        A2: '2',
        C1: '2',
        D2: '2',
        B3: '2',
        D4: '2S',
        E2: '2'
    })
)

// Alice has one stone left in reserve; placing it ends the game on flats.
const lastPiece = position(5, {
    A1: '1',
    B1: '2',
    C1: '1',
    D1: '2',
    E1: '1',
    A2: '2',
    B2: '1',
    C2: '2',
    D2: '1',
    E2: '2',
    A3: '1',
    B3: '2',
    C3: '1',
    D3: '2',
    E3: '1S',
    A4: '2',
    B4: '1',
    C4: '2',
    D4: '1',
    E4: '2',
    A5: '1C',
    B5: '2',
    C5: '11111111112'
})
write('last-piece', 'Last piece', lastPiece)
console.log('wrote scenarios')
