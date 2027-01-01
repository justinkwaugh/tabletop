import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { Firestore } from '@google-cloud/firestore'
import { createClient, type RedisClientType } from 'redis'
import {
    ActionSource,
    assertExists,
    GameStatus,
    PlayerStatus,
    type Game,
    type GameAction,
    type GameState
} from '@tabletop/common'
import { cacheFixture } from '../../cache/tests/cacheFixture.js'
import { UpdateValidationResult } from '../stores/validator.js'
import { FirestoreGameStore } from './gameStore.js'
import { isolatedFirestore } from './tests/isolatedFirestore.js'

describe.skipIf(!process.env.CACHE_TEST_REDIS_HOST || !process.env.FIRESTORE_EMULATOR_HOST)(
    'the last move time in the game store',
    () => {
        let db: Firestore
        let client: RedisClientType
        let live: ReturnType<typeof cacheFixture>
        let store: FirestoreGameStore
        let gameId: string

        function state(actionCount: number): GameState {
            return {
                id: gameId,
                gameId,
                players: [],
                activePlayerIds: ['a'],
                actionCount,
                actionChecksum: 0,
                prng: { seed: 1, invocations: 0 },
                machineState: 'playing',
                turnManager: { series: [], turnOrder: [], turnCounts: {} },
                winningPlayerIds: []
            }
        }

        function step(): GameAction {
            return { id: randomUUID(), gameId, source: ActionSource.System, type: 'step' }
        }

        function declaration(playerId: string): GameAction {
            return {
                id: randomUUID(),
                gameId,
                source: ActionSource.User,
                type: 'declare',
                playerId,
                outOfTurn: true
            }
        }

        async function add(actions: GameAction[]): Promise<Game> {
            const current = await store.findGameById(gameId, true)
            assertExists(current?.state, 'The game under test has state')
            const index = current.state.actionCount
            actions.forEach((action, offset) => (action.index = index + offset))
            const { updatedGame } = await store.addActionsToGame({
                game: current,
                state: state(index + actions.length),
                actions,
                validator: async () => UpdateValidationResult.Proceed
            })
            return updatedGame
        }

        async function readUncached(): Promise<Game | undefined> {
            for await (const keys of client.scanIterator({ MATCH: `*${gameId}*`, COUNT: 100 }))
                if (keys.length) await client.del(keys)
            return store.findGameById(gameId)
        }

        beforeEach(async () => {
            gameId = `last-move-${randomUUID()}`
            db = isolatedFirestore({ ignoreUndefinedProperties: true })
            client = createClient({
                socket: { host: process.env.CACHE_TEST_REDIS_HOST, reconnectStrategy: false }
            })
            await client.connect()
            live = cacheFixture(client)
            store = new FirestoreGameStore(live.cache, db)
            await store.createGame({
                id: gameId,
                typeId: 'title',
                ownerId: 'a-user',
                name: 'last move',
                isPublic: false,
                deleted: false,
                hotseat: false,
                config: {},
                createdAt: new Date(),
                status: GameStatus.Started,
                activePlayerIds: ['a'],
                state: state(0),
                winningPlayerIds: [],
                players: ['a', 'b'].map((id) => ({
                    id,
                    userId: `${id}-user`,
                    name: id,
                    isHuman: true,
                    status: PlayerStatus.Joined
                }))
            })
        })

        afterEach(async () => {
            try {
                await db.recursiveDelete(db.doc(`games/${gameId}`))
            } finally {
                live.cache.destroy()
                client.destroy()
                await db.terminate()
            }
        })

        it('keeps the last move time when a waiting player only declares', async () => {
            const moved = await add([step()])
            expect(moved.lastActionAt).toBeInstanceOf(Date)

            const declared = await add([declaration('b')])
            expect(declared.lastActionAt).toEqual(moved.lastActionAt)
            expect((await readUncached())?.lastActionAt).toEqual(moved.lastActionAt)
        })

        it('keeps the last move time when a waiting player replaces their declaration', async () => {
            await add([step()])
            const declared = declaration('b')
            await add([declared])
            const later = step()
            const moved = await add([later])

            const index = declared.index
            assertExists(index, 'The declaration was stored')
            const current = await store.findGameById(gameId, true)
            assertExists(current, 'The game under test exists')
            const replacement = { ...declaration('b'), index: index + 1 }
            const redone = { ...later, index }
            const { updatedGame } = await store.addActionsToGame({
                game: current,
                actions: [replacement],
                state: state(index + 2),
                validator: async () => UpdateValidationResult.Proceed,
                replacing: { undone: [declared, later], redone: [redone] }
            })
            expect(updatedGame.lastActionAt).toEqual(moved.lastActionAt)
            const stored = await readUncached()
            expect(stored?.lastActionAt).toEqual(moved.lastActionAt)
            assertExists(stored, 'The game under test exists')
            const actions = await store.findActionsForGame(stored)
            expect(actions.slice(index).map(({ id }) => id)).toEqual([later.id, replacement.id])
        })

        it('moves the last move time when a declaration plays at once', async () => {
            const moved = await add([step()])
            const played = await add([declaration('a'), step()])
            expect(played.lastActionAt?.getTime()).toBeGreaterThan(
                moved.lastActionAt?.getTime() ?? 0
            )
        })
    }
)
