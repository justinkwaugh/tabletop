import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
    addToChecksum,
    GameStatus,
    PlayerStatus,
    REDACTED_CHAT_MESSAGE_TEXT,
    redactionChecksumValue,
    type Player
} from '@tabletop/common'
import { cacheFixture, cacheTestClient } from '../../cache/tests/cacheFixture.js'
import { isolatedFirestore } from './tests/isolatedFirestore.js'
import { FirestoreChatStore } from './chatStore.js'
import { GameCacheKeys } from './gameCacheKeys.js'
import { NotFoundError } from '../stores/errors.js'

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST || !process.env.CACHE_TEST_REDIS_HOST)(
    'Removing a chat message in the Firestore chat store',
    { timeout: 15_000 },
    () => {
        const firestore = isolatedFirestore()
        const client = cacheTestClient()
        const { cache } = cacheFixture(client)
        const store = new FirestoreChatStore(cache, firestore)
        const gameId = `chat-${Date.now()}`
        const message = (id: string, text: string) => ({
            id,
            userId: 'bob',
            playerId: 'seat-bob',
            timestamp: new Date('2026-11-12T12:00:00Z'),
            text
        })

        beforeAll(async () => {
            await client.connect()
            await firestore.collection('games').doc(gameId).set({ id: gameId })
            await store.addGameChatMessage(message('m1', 'rude'), gameId)
            await store.addGameChatMessage(message('m2', 'rematch?'), gameId)
        })
        afterAll(async () => {
            cache.destroy()
            client.destroy()
            await firestore.terminate()
        })

        it('replaces the text, keeps the id, and changes the checksum and chat revision', async () => {
            const before = await store.findGameChat(gameId)
            const etag = await store.getGameChatEtag(gameId)

            const result = await store.redactGameChatMessage(gameId, 'm1')

            expect(result).toMatchObject({
                originalText: 'rude',
                alreadyRedacted: false,
                message: { id: 'm1', text: REDACTED_CHAT_MESSAGE_TEXT, redacted: true }
            })
            const after = await store.findGameChat(gameId)
            expect(after?.checksum).toBe(
                addToChecksum(before?.checksum ?? 0, [redactionChecksumValue('m1')])
            )
            expect(after?.messages.map((m) => m.text)).toEqual([
                REDACTED_CHAT_MESSAGE_TEXT,
                'rematch?'
            ])
            expect(await store.getGameChatEtag(gameId)).not.toBe(etag)
        })

        it('reports a second removal without writing', async () => {
            await expect(store.redactGameChatMessage(gameId, 'm1')).resolves.toMatchObject({
                alreadyRedacted: true,
                originalText: ''
            })
        })

        it('refuses a message that is not in the chat', async () => {
            await expect(store.redactGameChatMessage(gameId, 'missing')).rejects.toBeInstanceOf(
                NotFoundError
            )
        })
    }
)

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST || !process.env.CACHE_TEST_REDIS_HOST)(
    'Unread Chats in the Firestore chat store',
    { timeout: 15_000 },
    () => {
        const run = `unread-${Date.now()}`
        const firestore = isolatedFirestore()
        const client = cacheTestClient()
        const { cache } = cacheFixture(client)
        const store = new FirestoreChatStore(cache, firestore)
        const cacheKeys = new Set<string>()

        beforeAll(async () => {
            await client.connect()
        })

        afterAll(async () => {
            cache.destroy()
            if (cacheKeys.size) await client.del([...cacheKeys])
            client.destroy()
            await firestore.terminate()
        })

        function userId(name: string): string {
            const id = `${run}-user-${name}`
            cacheKeys.add(GameCacheKeys.unreadChats(id))
            return id
        }

        function seat(id: string, user: string, name: string): Player {
            return { id, userId: user, name, status: PlayerStatus.Joined, isHuman: true }
        }

        async function createGame(
            name: string,
            players: Player[],
            status: GameStatus = GameStatus.Started
        ): Promise<string> {
            const id = `${run}-game-${name}`
            for (const key of GameCacheKeys.chatWrite(id)) cacheKeys.add(key)
            for (const player of players) {
                cacheKeys.add(GameCacheKeys.bookmark(id, player.id))
            }
            await firestore.collection('games').doc(id).set({
                id,
                hotseat: false,
                deleted: false,
                status,
                players
            })
            return id
        }

        function sortedGameIds(unread: Record<string, number>): string[] {
            return Object.entries(unread)
                .sort(([, a], [, b]) => b - a)
                .map(([id]) => id)
        }

        it('atomically assigns monotonic server timestamps, marks recipients unread, advances sender bookmark, and caches with TTL', async () => {
            const alice = userId('alice')
            const bob = userId('bob')
            const older = await createGame('older', [
                seat('p-alice', alice, 'Alice'),
                seat('p-bob', bob, 'Bob')
            ])
            const newer = await createGame(
                'newer',
                [seat('p-alice', alice, 'Alice'), seat('p-bob', bob, 'Bob')],
                GameStatus.Finished
            )

            // Client submits an old skewed timestamp; server replaces it with monotonic accepted time.
            const first = await store.addGameChatMessage(
                {
                    id: 'm1',
                    userId: bob,
                    playerId: 'p-bob',
                    timestamp: new Date('2020-01-01T00:00:00Z'),
                    text: 'hello'
                },
                older
            )
            expect(first.message.timestamp.getTime()).toBeGreaterThan(
                new Date('2025-01-01T00:00:00Z').getTime()
            )
            expect(first.unreadMark).toEqual({
                newlyUnreadUserIds: [alice],
                movedToTopUserIds: []
            })
            expect(first.isFinished).toBe(false)
            expect((await store.getGameChatBookmark(older, 'p-bob')).lastReadTimestamp).toEqual(
                first.message.timestamp
            )

            const second = await store.addGameChatMessage(
                {
                    id: 'm2',
                    userId: bob,
                    playerId: 'p-bob',
                    timestamp: new Date('2020-01-01T00:00:00Z'),
                    text: 'gg'
                },
                newer
            )
            expect(second.isFinished).toBe(true)
            expect(second.unreadMark).toEqual({
                newlyUnreadUserIds: [alice],
                movedToTopUserIds: []
            })
            expect(sortedGameIds(await store.findUnreadChats(alice))).toEqual([newer, older])

            // Cached with a finite TTL so volatile-lru can evict cold users.
            await vi.waitFor(async () =>
                expect(await client.ttl(GameCacheKeys.unreadChats(alice))).toBeGreaterThan(0)
            )

            // Sending another message in the older game promotes it to the top and reports movedToTopUserIds.
            const third = await store.addGameChatMessage(
                {
                    id: 'm3',
                    userId: bob,
                    playerId: 'p-bob',
                    timestamp: new Date('2020-01-01T00:00:00Z'),
                    text: 'rematch?'
                },
                older
            )
            expect(third.message.timestamp.getTime()).toBeGreaterThan(
                first.message.timestamp.getTime()
            )
            expect(third.unreadMark).toEqual({
                newlyUnreadUserIds: [],
                movedToTopUserIds: [alice]
            })
            expect(sortedGameIds(await store.findUnreadChats(alice))).toEqual([older, newer])

            // Sending again in the already-top game produces no duplicate notification.
            const fourth = await store.addGameChatMessage(
                {
                    id: 'm4',
                    userId: bob,
                    playerId: 'p-bob',
                    timestamp: new Date('2020-01-01T00:00:00Z'),
                    text: 'ping'
                },
                older
            )
            expect(fourth.unreadMark).toEqual({
                newlyUnreadUserIds: [],
                movedToTopUserIds: []
            })

            // Alice sending a reply atomically clears her unread entry for older and marks bob unread.
            const reply = await store.addGameChatMessage(
                {
                    id: 'm5',
                    userId: alice,
                    playerId: 'p-alice',
                    timestamp: new Date('2020-01-01T00:00:00Z'),
                    text: 'yes!'
                },
                older
            )
            expect(reply.senderBookmark).toEqual({
                userId: alice,
                readAt: reply.message.timestamp,
                unreadCleared: true
            })
            expect(reply.unreadMark).toEqual({
                newlyUnreadUserIds: [bob],
                movedToTopUserIds: []
            })
            expect(sortedGameIds(await store.findUnreadChats(alice))).toEqual([newer])
            expect(sortedGameIds(await store.findUnreadChats(bob))).toEqual([older])
        })

        it('atomically advances bookmarks monotonically, clears unread when caught up, and preserves cache on no-ops', async () => {
            const sender = userId('sender-b')
            const bob = userId('bob-b')
            const single = await createGame('single', [
                seat('p-sender', sender, 'Sender'),
                seat('p-bob', bob, 'Bob')
            ])

            const sent = await store.addGameChatMessage(
                {
                    id: 'm1',
                    userId: sender,
                    playerId: 'p-sender',
                    timestamp: new Date(),
                    text: 'hi'
                },
                single
            )
            const tUnread = sent.message.timestamp
            const tBefore = new Date(tUnread.getTime() - 1000)
            const tAfter = new Date(tUnread.getTime() + 5000)

            expect(
                await store.setGameChatBookmark(
                    single,
                    { id: 'p-bob', lastReadTimestamp: tBefore },
                    bob
                )
            ).toEqual({
                readAt: tBefore,
                unreadCleared: false,
                remainingUnreadAt: tUnread
            })
            expect(sortedGameIds(await store.findUnreadChats(bob))).toEqual([single])

            expect(
                await store.setGameChatBookmark(
                    single,
                    { id: 'p-bob', lastReadTimestamp: tUnread },
                    bob
                )
            ).toEqual({
                readAt: tUnread,
                unreadCleared: true
            })
            expect(sortedGameIds(await store.findUnreadChats(bob))).toEqual([])
            expect((await firestore.collection('unreadChats').doc(bob).get()).exists).toBe(false)

            // Prime Redis caches for both bookmark and empty unreadChats.
            await store.getGameChatBookmark(single, 'p-bob')
            await store.findUnreadChats(bob)
            await vi.waitFor(async () => {
                expect((await cache.cacheGet(GameCacheKeys.bookmark(single, 'p-bob'))).cached).toBe(
                    true
                )
                expect((await cache.cacheGet(GameCacheKeys.unreadChats(bob))).cached).toBe(true)
            })

            // Re-sending an older timestamp is a no-op: bookmark does not regress and neither cache key is evicted.
            expect(
                await store.setGameChatBookmark(
                    single,
                    { id: 'p-bob', lastReadTimestamp: tBefore },
                    bob
                )
            ).toEqual({
                readAt: tUnread,
                unreadCleared: false
            })
            expect((await cache.cacheGet(GameCacheKeys.bookmark(single, 'p-bob'))).cached).toBe(
                true
            )
            expect((await cache.cacheGet(GameCacheKeys.unreadChats(bob))).cached).toBe(true)

            // Advancing bookmark when unread is already empty leaves unreadChats cache intact.
            expect(
                await store.setGameChatBookmark(
                    single,
                    { id: 'p-bob', lastReadTimestamp: tAfter },
                    bob
                )
            ).toEqual({
                readAt: tAfter,
                unreadCleared: false
            })
            expect((await cache.cacheGet(GameCacheKeys.unreadChats(bob))).cached).toBe(true)
            expect((await store.getGameChatBookmark(single, 'p-bob')).lastReadTimestamp).toEqual(
                tAfter
            )
        })

        it('skips seated admin sender on admin messages, skips anonymized deleted seats, and isolates malformed unread docs', async () => {
            const admin = userId('seated-admin')
            const active = userId('active-c')
            const deleted = userId('deleted-c')
            const corrupt = userId('corrupt-c')
            const gameId = await createGame('edge-cases', [
                seat('p-admin', admin, 'Admin'),
                seat('p-active', active, 'Active'),
                seat('p-deleted', deleted, 'Deleted player 1'),
                seat('p-corrupt', corrupt, 'Corrupt')
            ])

            // Corrupt one recipient's unread doc; sending must still succeed for everyone else.
            await firestore.collection('unreadChats').doc(corrupt).set({ broken: true })
            const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

            const result = await store.addGameChatMessage(
                {
                    id: 'm-admin',
                    userId: admin,
                    admin: true,
                    timestamp: new Date(),
                    text: 'Admin notice'
                },
                gameId
            )

            errorSpy.mockRestore()
            expect(result.senderBookmark).toBeUndefined()
            expect(result.unreadMark).toEqual({
                newlyUnreadUserIds: [active],
                movedToTopUserIds: []
            })
            expect(sortedGameIds(await store.findUnreadChats(active))).toEqual([gameId])
            expect(sortedGameIds(await store.findUnreadChats(admin))).toEqual([])
            expect((await firestore.collection('unreadChats').doc(deleted).get()).exists).toBe(
                false
            )
            // Cleanup corrupt doc so afterAll stays tidy.
            await firestore.collection('unreadChats').doc(corrupt).delete()
        })

        it('removes specific games, deletes all unread entries for a deleted game, clears a user, and caps unread games at 50', async () => {
            const sender = userId('sender-d')
            const carol = userId('carol-d')
            const dan = userId('dan-d')
            const gameA = await createGame('a', [
                seat('p-s', sender, 'Sender'),
                seat('p-c', carol, 'Carol'),
                seat('p-d', dan, 'Dan')
            ])
            const gameB = await createGame('b', [
                seat('p-s', sender, 'Sender'),
                seat('p-c', carol, 'Carol'),
                seat('p-d', dan, 'Dan')
            ])
            const gameC = await createGame('c', [
                seat('p-s', sender, 'Sender'),
                seat('p-c', carol, 'Carol')
            ])

            for (const id of [gameA, gameB, gameC]) {
                await store.addGameChatMessage(
                    {
                        id: `m-${id}`,
                        userId: sender,
                        playerId: 'p-s',
                        timestamp: new Date(),
                        text: 'hi'
                    },
                    id
                )
            }

            expect(new Set(sortedGameIds(await store.findUnreadChats(carol)))).toEqual(
                new Set([gameA, gameB, gameC])
            )
            expect(new Set(sortedGameIds(await store.findUnreadChats(dan)))).toEqual(
                new Set([gameA, gameB])
            )

            await store.removeUnreadChatGamesForUser(carol, [gameC])
            expect(new Set(sortedGameIds(await store.findUnreadChats(carol)))).toEqual(
                new Set([gameA, gameB])
            )

            await store.deleteUnreadChatsForGame(gameA)
            expect(sortedGameIds(await store.findUnreadChats(carol))).toEqual([gameB])
            expect(sortedGameIds(await store.findUnreadChats(dan))).toEqual([gameB])

            await store.deleteUnreadChatsForUser(dan)
            expect(sortedGameIds(await store.findUnreadChats(dan))).toEqual([])
            expect((await firestore.collection('unreadChats').doc(dan).get()).exists).toBe(false)

            // Seed 50 older games for dan, then add one newer game; oldest entry is trimmed to cap at 50.
            const seededGames: Record<string, number> = {}
            for (let i = 1; i <= 50; i++) {
                seededGames[`old-${i}`] = 1000 + i
            }
            await firestore
                .collection('unreadChats')
                .doc(dan)
                .set({
                    userId: dan,
                    gameIds: Object.keys(seededGames),
                    games: seededGames
                })
            await client.del(GameCacheKeys.unreadChats(dan))

            await store.addGameChatMessage(
                {
                    id: 'm-cap',
                    userId: sender,
                    playerId: 'p-s',
                    timestamp: new Date(),
                    text: '51st'
                },
                gameB
            )
            const capped = await store.findUnreadChats(dan)
            expect(Object.keys(capped)).toHaveLength(50)
            expect(capped[gameB]).toBeDefined()
            expect(capped['old-1']).toBeUndefined()
            expect(capped['old-2']).toBe(1002)
        })
    }
)
