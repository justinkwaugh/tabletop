import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { Firestore } from '@google-cloud/firestore'
import { createClient, type RedisClientType } from 'redis'
import {
    ActionSource,
    GameStatus,
    PlayerStatus,
    type Game,
    type GameAction,
    type GameState
} from '@tabletop/common'
import { cacheFixture } from '../../cache/tests/cacheFixture.js'
import { NotFoundError } from '../stores/errors.js'
import { UpdateValidationResult } from '../stores/validator.js'
import { FirestoreGameStore } from './gameStore.js'
import { isolatedFirestore } from './tests/isolatedFirestore.js'

describe.skipIf(!process.env.CACHE_TEST_REDIS_HOST || !process.env.FIRESTORE_EMULATOR_HOST)(
    'undoing actions in the game store',
    () => {
        let db: Firestore
        let client: RedisClientType
        let live: ReturnType<typeof cacheFixture>
        let store: FirestoreGameStore
        let gameId: string

        function game(): Game {
            const now = new Date()
            return {
                id: gameId,
                typeId: 'title',
                ownerId: 'owner',
                name: 'undo',
                isPublic: false,
                deleted: false,
                hotseat: false,
                config: {},
                createdAt: now,
                updatedAt: now,
                startedAt: now,
                status: GameStatus.Started,
                winningPlayerIds: [],
                players: [
                    {
                        id: 'p1',
                        userId: 'owner',
                        name: 'Owner',
                        isHuman: true,
                        status: PlayerStatus.Joined
                    }
                ]
            }
        }

        function state(actionCount: number): GameState {
            return {
                id: gameId,
                gameId,
                players: [],
                activePlayerIds: ['p1'],
                actionCount,
                actionChecksum: 0,
                prng: { seed: 1, invocations: 0 },
                machineState: 'playing',
                turnManager: { series: [], turnOrder: [], turnCounts: {} },
                winningPlayerIds: []
            }
        }

        function action(index: number): GameAction {
            return {
                id: `action-${index}`,
                gameId,
                source: ActionSource.System,
                type: 'step',
                index
            }
        }

        function undoLast() {
            return store.undoActionsFromGame({
                gameId,
                actions: [action(2)],
                redoneActions: [],
                state: state(2),
                validator: async () => UpdateValidationResult.Proceed
            })
        }

        beforeEach(async () => {
            gameId = `undo-${randomUUID()}`
            db = isolatedFirestore({ ignoreUndefinedProperties: true })
            client = createClient({
                socket: { host: process.env.CACHE_TEST_REDIS_HOST, reconnectStrategy: false }
            })
            await client.connect()
            live = cacheFixture(client)
            store = new FirestoreGameStore(live.cache, db)
        })

        afterEach(async () => {
            try {
                for await (const keys of client.scanIterator({
                    MATCH: `*${gameId}*`,
                    COUNT: 100
                })) {
                    if (keys.length) await client.del(keys)
                }
            } finally {
                live.cache.destroy()
                client.destroy()
                await db.terminate()
            }
        })

        it('reports an action an earlier request already undid as not found', async () => {
            await store.writeFullGameData(game(), state(3), [action(0), action(1), action(2)])
            await undoLast()

            await expect(undoLast()).rejects.toBeInstanceOf(NotFoundError)
            const remaining = await store.readGameData(gameId, async (reader) =>
                (await reader.actions()).map((stored) => stored.id)
            )
            expect(remaining).toEqual(['action-0', 'action-1'])
        })
    }
)
