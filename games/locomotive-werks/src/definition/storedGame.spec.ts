import { describe, expect, it } from 'vitest'
import {
    GameEngine,
    assert,
    assertExists,
    type GameAction,
    type GameConfig
} from '@tabletop/common'
import type { LwGameState } from '../model/gameState.js'
import { botAction, createGame } from '../testing/bot.js'
import { LwRuntime } from './runtime.js'
import { StartingCash } from './gameConfig.js'
import recorded from './tests/stored-games-0.5.0.json'

// History's records (the turns passed over, how selling ended, the werks held and the units kept)
// are written into new actions' metadata only. These check that they change no State: a game
// stored by the logic before them replays through every State it reached then, and the seeded
// playthroughs pass through the same States as they did then.

const engine = new GameEngine(LwRuntime)
const masterSeed = '0123456789abcdef0123456789abcdef'

// A State's fingerprint chained onto the ones before it, leaving out the State's own random id.
async function chain(previous: string, state: LwGameState): Promise<string> {
    const text = previous + JSON.stringify({ ...state, id: 'state' })
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

type StoredGame = {
    game: ReturnType<typeof createGame>
    initialState: LwGameState
    actions: GameAction[]
    chain: string
    finalState: LwGameState
}

// Two four-seat games the bot played on the logic before History's records (live 0.5.0), with
// every processed action as it was stored, metadata included, and the chain over the States they
// led through: six rounds of the standard rules and four of Buy and Ship. Read back as the server
// reads a stored game, with its dates as dates.
const stored: Record<'standard' | 'buyAndShip', StoredGame> = JSON.parse(
    JSON.stringify(recorded),
    (key, value) => (key === 'createdAt' ? new Date(value) : value)
)

describe.each(Object.entries(stored))('a %s game stored before History’s records', (_, game) => {
    it('replays its stored actions through every State it reached', async () => {
        let state = game.initialState
        let fingerprint = await chain('', state)
        for (const action of game.actions) {
            state = engine.applyProcessedAction({ game: game.game, state, action })
            fingerprint = await chain(fingerprint, state)
        }
        expect({ ...state, id: game.finalState.id }).toEqual(game.finalState)
        expect(fingerprint).toBe(game.chain)
    })

    it('stored none of the new records, which the same actions now write', () => {
        const fields = (action: GameAction) => Object.keys(Reflect.get(action, 'metadata') ?? {})
        const newFields = ['passedOver', 'sellingEnds', 'held']
        expect(game.actions.flatMap(fields).filter((field) => newFields.includes(field))).toEqual(
            []
        )
        let state = game.initialState
        const written: string[] = []
        for (const action of game.actions) {
            const result = engine.executeSingleAction({ game: game.game, state, action })
            written.push(...result.processedActions.flatMap(fields))
            state = result.updatedState
        }
        expect(newFields.every((field) => written.includes(field))).toBe(true)
    })
})

// The chain over every State of each seeded playthrough, recorded on the logic before History's
// records.
const PLAYTHROUGHS: { name: string; config: GameConfig; chains: Record<number, string> }[] = [
    {
        name: 'standard rules',
        config: {},
        chains: {
            3: '59b4d6547ed846cd7135aaf0965fc754de38a48b4fc974c675e4b2a772646699',
            4: '1f7effa366ed007928cff32671be0e185732e53e4a1fb056a0a16eb7704907ce',
            5: '6b68d92324495f872d4468cd946b5994317b205400d9ee1247e78cf832450ca8'
        }
    },
    {
        name: 'Queen Start Money',
        config: { startingCash: StartingCash.Queen },
        chains: {
            3: '9dafc07670ac9c767814d33e320c7029d7fbe960d2edc57bee5120f38131a7de',
            4: '1f7effa366ed007928cff32671be0e185732e53e4a1fb056a0a16eb7704907ce',
            5: '6b68d92324495f872d4468cd946b5994317b205400d9ee1247e78cf832450ca8'
        }
    },
    {
        name: 'Winsome Starting Cash',
        config: { startingCash: StartingCash.Winsome },
        chains: {
            3: '59b4d6547ed846cd7135aaf0965fc754de38a48b4fc974c675e4b2a772646699',
            4: 'b14a6454dd2ebc8db067c2ea93e61f063feb81d9e90e483c30612a23ec7c31f5',
            5: '6b68d92324495f872d4468cd946b5994317b205400d9ee1247e78cf832450ca8'
        }
    },
    {
        name: 'Buy and Ship',
        config: { buyAndShip: true },
        chains: {
            3: 'c10032dc586b6dac8fd7b549dce9c86ba96c0d36ede57af3d1fd934710061c05',
            4: '6314ec4b27d94d33dc92060791c71fad6ce8f09bb98af7f2be6122ed97058eb5',
            5: 'f42464aa5da373ed0dfe0d85d6d9b4135b3fef5869008b9cba41020317bf4d7c'
        }
    }
]

describe.each(
    PLAYTHROUGHS.flatMap(({ name, config, chains }) =>
        [3, 4, 5].map((count) => ({ name, config, count, expected: chains[count] }))
    )
)('the seeded $count player playthrough with $name', ({ config, count, expected }) => {
    it('passes through the same States as before History’s records', async () => {
        const game = createGame(count, config)
        let state = engine.startGame(game, { masterSeed }).initialState
        let fingerprint = await chain('', state)
        for (let step = 0; state.result === undefined; step++) {
            assert(step < 20000, 'Playthrough did not finish')
            const [playerId] = state.activePlayerIds
            assertExists(playerId, `No active player in ${state.machineState}`)
            const action = botAction(LwRuntime.hydrator.hydrateState(state), playerId, step)
            state = engine.executeCanonicalAction({ game, state, action }).updatedState
            fingerprint = await chain(fingerprint, state)
        }
        expect(fingerprint).toBe(expected)
    })
})
