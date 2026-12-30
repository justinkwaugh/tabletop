import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { Firestore } from '@google-cloud/firestore'
import { createClient, type RedisClientType } from 'redis'
import {
    GameEngine,
    assertExists,
    undoneReplayEntries,
    type Game,
    type GameAction
} from '@tabletop/common'
import {
    createPavingGame,
    done,
    isPavingGameState,
    pave,
    pavingGameInfo,
    pavingGameRuntime
} from '@tabletop/common/test-fixtures/paving-game'
import { cacheFixture } from '../../cache/tests/cacheFixture.js'
import { GameUpdateCollisionError } from '../../games/errors.js'
import { PLAN_DELAY_MS, PlanKeeper, type PlanWrites } from '../../games/gamePlans.js'
import { UpdateValidationResult } from '../stores/validator.js'
import { GameCacheKeys } from './gameCacheKeys.js'
import { FirestoreGameStore } from './gameStore.js'
import { isolatedFirestore } from './tests/isolatedFirestore.js'

const planKeeper = PlanKeeper.forTitle({ info: pavingGameInfo, runtime: pavingGameRuntime })
assertExists(planKeeper)
const keeper = planKeeper

describe.skipIf(!process.env.CACHE_TEST_REDIS_HOST || !process.env.FIRESTORE_EMULATOR_HOST)(
    'Plans in the game store',
    () => {
        const engine = new GameEngine(pavingGameRuntime)
        let db: Firestore
        let client: RedisClientType
        let live: ReturnType<typeof cacheFixture>
        let store: FirestoreGameStore
        let gameId: string

        async function current(): Promise<Game> {
            const game = await store.findGameById(gameId, true)
            if (!game) throw Error('Expected the stored game')
            return game
        }

        async function play(action: GameAction, writes: PlanWrites = new Map()) {
            const game = await current()
            if (!game.state || !isPavingGameState(game.state)) throw Error('Expected its state')
            const { processedActions, updatedState } = engine.executeCanonicalAction({
                action: { ...action, gameId, index: game.state.actionCount },
                state: game.state,
                game
            })
            return store.addActionsToGame({
                game,
                state: updatedState,
                actions: processedActions,
                plans: { keeper, writes },
                validator: async () => UpdateValidationResult.Proceed
            })
        }

        const startPlan = (...steps: GameAction[]) =>
            play({ ...done('p2'), id: 'plan', type: 'planAhead' }, new Map([['p2', { steps }]]))

        const editAs = (userId: string, expectedRevision: number, ...steps: GameAction[]) =>
            store.editPlan({ gameId, playerId: 'p2', userId, keeper, expectedRevision, steps })
        const edit = (expectedRevision: number, ...steps: GameAction[]) =>
            editAs('p2', expectedRevision, ...steps)

        const endPlan = () =>
            play({ ...done('p2'), id: 'end', type: 'endPlan' }, new Map([['p2', { steps: [] }]]))

        async function undo(action: GameAction) {
            const { state } = await current()
            if (!state || !isPavingGameState(state)) throw Error('Expected its state')
            const restored = engine.undoProcessedAction({ state, action })
            const firstRemovedIndex = restored.actionCount
            await store.undoActionsFromGame({
                gameId,
                actions: [action],
                redoneActions: [],
                state: restored,
                validator: async () => UpdateValidationResult.Proceed,
                replay: {
                    kind: 'rollback',
                    capture: undoneReplayEntries({
                        kind: 'undo',
                        undone: [action],
                        reappliedIds: new Set()
                    }),
                    rollback: { firstRemovedIndex, postUndoIndex: firstRemovedIndex }
                }
            })
        }

        const kept = () =>
            store.readGameData(gameId, async (reader) => ({
                game: reader.game,
                waiting: reader.waitingPlans,
                plan: (await reader.plans(['p2'])).get('p2')
            }))

        beforeEach(async () => {
            gameId = `plans-${randomUUID()}`
            db = isolatedFirestore({ ignoreUndefinedProperties: true })
            client = createClient({
                socket: { host: process.env.CACHE_TEST_REDIS_HOST, reconnectStrategy: false }
            })
            await client.connect()
            live = cacheFixture(client)
            store = new FirestoreGameStore(live.cache, db)
            const { game, state } = createPavingGame()
            await store.writeFullGameData({ ...game, id: gameId }, { ...state, gameId }, [])
        })

        afterEach(async () => {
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

        it('keeps a plan beside the game, in what it knows but never as part of the Game', async () => {
            const { planChange } = await startPlan(pave('a', 'p2'))

            expect(planChange).toMatchObject({
                waiting: { p2: {} },
                updates: [{ userId: 'p2', plan: { revision: 1, steps: [{ id: 'p2-a' }] } }]
            })
            for (const read of [await kept(), await kept()]) {
                expect(read?.waiting).toEqual({ p2: {} })
                expect(read?.plan).toMatchObject({ userId: 'p2', revision: 1 })
                expect(read?.game).not.toHaveProperty('waitingPlans')
            }
            const [renamed] = await store.updateGame({
                game: await current(),
                fields: { name: 'renamed' }
            })
            const games = [
                renamed,
                await current(),
                ...(await store.findGamesById([gameId])),
                ...(await store.findGamesById([gameId]))
            ]
            expect(games).toHaveLength(4)
            for (const game of games) expect(game).not.toHaveProperty('waitingPlans')
            expect((await kept())?.waiting).toEqual({ p2: {} })
        })

        it('saves when a plan is due along with the move that lets it go on', async () => {
            await startPlan(pave('a', 'p2'))
            const from = Date.now()

            const { planChange } = await play(done('p1'))

            const dueAt = planChange?.newlyDueAt
            expect(dueAt).toBeGreaterThanOrEqual(from + PLAN_DELAY_MS)
            expect((await kept())?.waiting).toEqual({ p2: { dueAt } })
            const document = await db.collection('games').doc(gameId).get()
            expect(document.data()?.waitingPlans).toEqual({ p2: { dueAt } })
        })

        it('changes a plan alone while its next Action stays', async () => {
            await startPlan(pave('a', 'p2'))
            const before = await db.collection('games').doc(gameId).get()
            const etag = await store.getGameEtag(gameId)
            const isCached = () => client.exists(GameCacheKeys.game(gameId))
            await current()

            const result = await edit(1, pave('a', 'p2'), pave('d', 'p2'))
            expect(await isCached()).toBe(1)
            expect(await store.getGameEtag(gameId)).not.toBe(etag)

            expect(result).toMatchObject({ conflict: false, plan: { revision: 2 } })
            expect((await kept())?.plan?.steps.map(({ id }) => id)).toEqual(['p2-a', 'p2-d'])
            const after = await db.collection('games').doc(gameId).get()
            expect(after.updateTime).toEqual(before.updateTime)
        })

        it('writes nothing to the Game when a new next Action has to wait as well', async () => {
            await startPlan(pave('a', 'p2'))
            const before = await db.collection('games').doc(gameId).get()

            const { newlyDueAt } = await edit(1, pave('b', 'p2'))

            expect(newlyDueAt).toBeUndefined()
            expect((await kept())?.plan?.steps.map(({ id }) => id)).toEqual(['p2-b'])
            const after = await db.collection('games').doc(gameId).get()
            expect(after.updateTime).toEqual(before.updateTime)
        })

        it('saves a new time when a changed plan can go on, and refuses an old revision', async () => {
            await startPlan(pave('a', 'p2'))

            const { newlyDueAt } = await edit(1, pave('d', 'p2'))
            expect((await kept())?.waiting).toEqual({ p2: { dueAt: newlyDueAt } })

            expect(await edit(1)).toMatchObject({ conflict: true, plan: { revision: 2 } })
            expect((await kept())?.plan?.steps).toHaveLength(1)
        })

        it('saves a new time when its Player wants to be asked about the next Action', async () => {
            await startPlan(pave('a', 'p2'))
            await play(pave('e', 'p3'))
            await play(done('p1'))

            const asking = { ...pave('a', 'p2'), after: 0 }
            const { newlyDueAt } = await edit(1, asking)

            expect(newlyDueAt).toBeTypeOf('number')
            expect((await kept())?.waiting).toEqual({ p2: { dueAt: newlyDueAt, fails: true } })
        })

        it('is empty for whoever takes over the seat, who can plan on from there', async () => {
            await startPlan(pave('a', 'p2'))
            const game = await current()
            await store.updateGame({
                game,
                fields: {
                    players: game.players.map((player) =>
                        player.id === 'p2' ? { ...player, userId: 'successor' } : player
                    )
                }
            })

            const refused = await editAs('successor', 0, pave('d', 'p2'))
            expect(refused).toEqual({
                conflict: true,
                plan: { playerId: 'p2', revision: 1, steps: [] }
            })
            await expect(edit(1, pave('d', 'p2'))).rejects.toBeInstanceOf(GameUpdateCollisionError)
            await editAs('successor', 1, pave('d', 'p2'))

            expect((await kept())?.plan).toMatchObject({ userId: 'successor', revision: 2 })
        })

        it('leaves the Redo of its Player alone when the host ends it', async () => {
            await startPlan()
            const {
                storedActions: [paved]
            } = await play(pave('e', 'p2'))
            await undo(paved)

            await endPlan()

            const held = await store.readGameData(gameId, (reader) => reader.playerReplay('p2'))
            expect(held?.state?.redo?.remaining).toMatchObject([{ recorded: { id: 'p2-e' } }])
        })

        it('lets go of its bookkeeping with the last plan that waits', async () => {
            await startPlan()
            await endPlan()

            const document = await db.collection('games').doc(gameId).get()
            expect(document.data()).not.toHaveProperty('waitingPlans')
            expect((await kept())?.waiting).toEqual({})
        })
    }
)
