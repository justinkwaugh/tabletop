import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { Firestore } from '@google-cloud/firestore'
import { createClient, type RedisClientType } from 'redis'
import {
    ActionSource,
    GameStatus,
    GameStatusCategory,
    PlayerStatus,
    Role,
    UserStatus,
    type ActionReplayContext,
    type Game,
    type GameAction,
    type GameState,
    type PlayerReplayBranch,
    type PlayerReplayUpdate,
    type User
} from '@tabletop/common'
import { cacheFixture } from '../../cache/tests/cacheFixture.js'
import { UpdateValidationResult } from '../stores/validator.js'
import { FirestoreGameStore } from './gameStore.js'
import { isolatedFirestore } from './tests/isolatedFirestore.js'

describe.skipIf(!process.env.CACHE_TEST_REDIS_HOST || !process.env.FIRESTORE_EMULATOR_HOST)(
    'Redo and Replay lists in the game store',
    () => {
        let db: Firestore
        let client: RedisClientType
        let live: ReturnType<typeof cacheFixture>
        let store: FirestoreGameStore
        let gameId: string

        const user = (seat: string): User => ({
            id: `${gameId}-${seat}`,
            status: UserStatus.Active,
            roles: [Role.User],
            externalIds: []
        })

        function startedGame(): Game {
            return {
                id: gameId,
                typeId: 'title',
                ownerId: user('a').id,
                name: 'replay lists',
                isPublic: false,
                deleted: false,
                hotseat: false,
                config: {},
                createdAt: new Date(),
                status: GameStatus.Started,
                winningPlayerIds: [],
                players: ['a', 'b'].map((id) => ({
                    id,
                    userId: user(id).id,
                    name: id,
                    isHuman: true,
                    status: PlayerStatus.Joined
                }))
            }
        }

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

        function action(id: string, playerId: string, index: number): GameAction {
            return { id, gameId, source: ActionSource.User, type: 'step', playerId, index }
        }

        async function current(): Promise<Game> {
            const game = await store.findGameById(gameId, true)
            if (!game) throw Error('Expected the stored game')
            return game
        }

        async function move(id: string, playerId: string, replayContext?: ActionReplayContext) {
            const game = await current()
            const index = game.state?.actionCount ?? 0
            return store.addActionsToGame({
                game,
                state: state(index + 1),
                actions: [action(id, playerId, index)],
                replayContext,
                validator: async () => UpdateValidationResult.Proceed
            })
        }

        async function undo(id: string, playerId: string, mode: 'redo' | 'replay' = 'redo') {
            const game = await current()
            const index = (game.state?.actionCount ?? 0) - 1
            const undone = action(id, playerId, index)
            return store.undoActionsFromGame({
                gameId,
                actions: [undone],
                redoneActions: [],
                state: state(index),
                validator: async () => UpdateValidationResult.Proceed,
                replay: {
                    kind: 'rollback',
                    capture: {
                        mode,
                        entriesByPlayer: new Map([
                            [playerId, [{ recorded: undone, machineState: 'playing' }]]
                        ])
                    },
                    rollback: { firstRemovedIndex: index, postUndoIndex: index }
                }
            })
        }

        const storedGame = async () => (await db.doc(`games/${gameId}`).get()).data() ?? {}
        const replayDocument = async (playerId: string) =>
            (await db.doc(`games/${gameId}/replay/${playerId}`).get()).data()
        const playerReplay = (playerId: string) =>
            store.readGameData(gameId, (reader) => reader.playerReplay(playerId))
        const ids = (branch: PlayerReplayBranch | undefined) =>
            branch?.remaining.map((entry) => entry.recorded.id)
        const replaced = (update: PlayerReplayUpdate | undefined) => {
            if (update?.kind !== 'replace') throw Error('Expected a replaced queue')
            return update.state
        }
        const replayReads = () =>
            vi
                .mocked(live.cache.incrementValue)
                .mock.calls.filter(([key]) => key === 'db-read-replay').length

        beforeEach(async () => {
            gameId = `replay-lists-${randomUUID()}`
            db = isolatedFirestore({ ignoreUndefinedProperties: true })
            client = createClient({
                socket: { host: process.env.CACHE_TEST_REDIS_HOST, reconnectStrategy: false }
            })
            await client.connect()
            live = cacheFixture(client)
            vi.spyOn(live.cache, 'incrementValue')
            store = new FirestoreGameStore(live.cache, db)
            await store.writeFullGameData(startedGame(), state(0), [])
        })

        afterEach(async () => {
            vi.restoreAllMocks()
            try {
                await db.recursiveDelete(db.doc(`games/${gameId}`))
                for await (const keys of client.scanIterator({ MATCH: `*${gameId}*`, COUNT: 100 }))
                    if (keys.length) await client.del(keys)
            } finally {
                live.cache.destroy()
                client.destroy()
                await db.terminate()
            }
        })

        it('keeps an undone move beside the game and its bookkeeping on the game', async () => {
            await move('a1', 'a')

            const { replayUpdates } = await undo('a1', 'a')

            expect(replayUpdates).toEqual([
                {
                    playerId: 'a',
                    userId: user('a').id,
                    update: expect.objectContaining({ kind: 'replace' })
                }
            ])
            expect(ids(replaced(replayUpdates[0].update).redo)).toEqual(['a1'])
            const raw = await storedGame()
            expect(raw.replayEpoch).toBe(1)
            expect(raw.replayHolders).toEqual({
                a: expect.objectContaining({
                    userId: user('a').id,
                    revision: 1,
                    redo: { anchorActionIndex: 0 }
                })
            })
            expect(Object.keys((await replayDocument('a')) ?? {})).toEqual(['replayZstd'])
        })

        it('never returns the bookkeeping on a game, cached or not', async () => {
            await move('a1', 'a')
            const { updatedGame } = await undo('a1', 'a')
            const [renamed] = await store.updateGame({
                game: await current(),
                fields: { name: 'renamed' }
            })

            const games = [
                updatedGame,
                renamed,
                await store.findGameById(gameId),
                await store.findGameById(gameId, true),
                ...(await store.findGamesById([gameId])),
                ...(await store.findGamesById([gameId])),
                ...(await store.findGamesForUser(user('a'), GameStatusCategory.Active)),
                (await store.loadGameData(gameId))?.game
            ]

            expect(games).toHaveLength(8)
            for (const game of games) {
                expect(game).toBeDefined()
                expect(game).not.toHaveProperty('replayHolders')
                expect(game).not.toHaveProperty('replayEpoch')
            }
            expect((await storedGame()).replayHolders).toHaveProperty('a')
        })

        it('reads a list for its player from a cold and from a cached game', async () => {
            await move('a1', 'a')
            await undo('a1', 'a')

            for (const _pass of ['cold', 'cached']) {
                const own = await playerReplay('a')
                expect(own?.revision).toBe(1)
                expect(ids(own?.state?.redo)).toEqual(['a1'])
                expect(await playerReplay('b')).toEqual({ revision: 1 })
            }
        })

        it('uses up a Redo and removes every trace of it', async () => {
            await move('a1', 'a')
            await undo('a1', 'a')

            const { replayUpdates } = await move('a1-again', 'a', {
                kind: 'redo',
                undoneActionId: 'a1'
            })

            expect(replayUpdates.map(({ update }) => update)).toEqual([
                { kind: 'cleared', playerId: 'a', revision: 2 }
            ])
            const raw = await storedGame()
            expect(raw.replayEpoch).toBe(2)
            expect(raw).not.toHaveProperty('replayHolders')
            expect(await replayDocument('a')).toBeUndefined()
            expect(await playerReplay('a')).toEqual({ revision: 2 })
        })

        it('ends a Redo on another player’s move without reading its document', async () => {
            await move('a1', 'a')
            await undo('a1', 'a')
            const readsBefore = replayReads()

            const { replayUpdates } = await move('b1', 'b')

            expect(replayUpdates.map(({ update }) => update)).toEqual([
                { kind: 'cleared', playerId: 'a', revision: 2 }
            ])
            expect(replayReads()).toBe(readsBefore)
            expect(await replayDocument('a')).toBeUndefined()
        })

        it('leaves a Replay queue alone through other moves, with no replay reads', async () => {
            await move('a1', 'a')
            await undo('a1', 'a', 'replay')
            const readsBefore = replayReads()

            const { replayUpdates } = await move('b1', 'b')
            await move('a-other', 'a')

            expect(replayUpdates).toEqual([])
            expect(replayReads()).toBe(readsBefore)
            expect(ids((await playerReplay('a'))?.state?.replay)).toEqual(['a1'])

            const replayed = await move('a1-again', 'a', {
                kind: 'replayStep',
                undoneActionId: 'a1'
            })
            expect(replayed.replayUpdates.map(({ update }) => update)).toEqual([
                { kind: 'cleared', playerId: 'a', revision: 2 }
            ])
        })

        it('edits a queue in a game transaction and changes the game’s ETag', async () => {
            await move('a1', 'a')
            await undo('a1', 'a', 'replay')
            const etag = await store.getGameEtag(gameId)
            const edit = { gameId, playerId: 'a', userId: user('a').id }

            const stale = await store.editPlayerReplay({
                ...edit,
                expectedRevision: 0,
                edit: { kind: 'clear' }
            })
            expect(stale.conflict).toBe(true)
            expect(ids(replaced(stale.replayUpdate).replay)).toEqual(['a1'])

            const notTheirs = await store.editPlayerReplay({
                ...edit,
                userId: user('b').id,
                expectedRevision: 1,
                edit: { kind: 'clear' }
            })
            expect(notTheirs).toEqual({
                replayUpdate: { kind: 'cleared', playerId: 'a', revision: 1 },
                conflict: true
            })
            expect(ids((await playerReplay('a'))?.state?.replay)).toEqual(['a1'])

            const cleared = await store.editPlayerReplay({
                ...edit,
                expectedRevision: 1,
                edit: { kind: 'dismiss', actionId: 'a1' }
            })
            expect(cleared).toEqual({
                replayUpdate: { kind: 'cleared', playerId: 'a', revision: 2 },
                conflict: false
            })
            expect(await replayDocument('a')).toBeUndefined()
            expect(await store.getGameEtag(gameId)).not.toBe(etag)
        })

        it('does not hand a queue to a user who took over the seat', async () => {
            await move('a1', 'a')
            await undo('a1', 'a', 'replay')
            const game = await current()
            await store.updateGame({
                game,
                fields: {
                    players: game.players.map((player) =>
                        player.id === 'a' ? { ...player, userId: user('c').id } : player
                    )
                }
            })

            expect(await playerReplay('a')).toEqual({ revision: 1 })

            const { replayUpdates } = await move('b1', 'b')
            expect(replayUpdates).toEqual([
                {
                    playerId: 'a',
                    userId: user('a').id,
                    update: { kind: 'cleared', playerId: 'a', revision: 2 }
                }
            ])
            expect(await replayDocument('a')).toBeUndefined()
        })

        it('removes the lists with the game', async () => {
            await move('a1', 'a')
            await undo('a1', 'a')

            await store.deleteGame(await current())

            expect(await replayDocument('a')).toBeUndefined()
        })
    }
)
