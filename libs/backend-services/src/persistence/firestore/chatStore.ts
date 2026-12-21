import {
    CollectionReference,
    DocumentReference,
    DocumentSnapshot,
    Firestore,
    PartialWithFieldValue,
    QueryDocumentSnapshot,
    Timestamp,
    Transaction
} from '@google-cloud/firestore'

import { AlreadyExistsError, NotFoundError, UnknownStorageError } from '../stores/errors.js'
import {
    addToChecksum,
    BaseError,
    Bookmark,
    GameChat,
    type GameChatEligibility,
    GameChatMessage,
    GameStatus,
    REDACTED_CHAT_MESSAGE_TEXT,
    gameChatRecipientUserIds,
    gameChatSenderUserId,
    redactionChecksumValue
} from '@tabletop/common'
import { isFirestoreError } from './errors.js'
import {
    type AddGameChatMessageResult,
    type BookmarkUpdateResult,
    ChatStore,
    type RedactedChatMessage
} from '../stores/chatStore.js'
import { RedisCacheService } from '../../cache/cacheService.js'
import { StoredGameChat } from '../model/storedGameChat.js'
import { StoredUnreadChats, type UnreadChatTimestamps } from '../model/storedUnreadChats.js'
import { nanoid } from 'nanoid'
import { StoredBookmark } from '../model/storedBookmark.js'
import * as Value from 'typebox/value'
import { GameCacheKeys } from './gameCacheKeys.js'
import { gameChatDocument, gameChatBookmarks } from './gameChatDocuments.js'

const GAME_CHAT_MESSAGE_LIMIT = 2000
const MAX_UNREAD_CHAT_GAMES = 50
// Production Redis uses volatile-lru, which evicts only expiring keys; give per-user unread
// entries a finite TTL so idle/empty records can be evicted instead of crowding out markers.
const UNREAD_CHATS_CACHE_SECONDS = 7 * 24 * 60 * 60

type BookmarkUpdatePlan = {
    shouldWriteBookmark: boolean
    effectiveReadAt: Date
    nextUnreadGames?: UnreadChatTimestamps
    result: BookmarkUpdateResult
}

function planBookmarkUpdate(
    gameId: string,
    requestedReadAt: Date,
    existingBookmark: Bookmark | undefined,
    existingUnread: UnreadChatTimestamps | undefined
): BookmarkUpdatePlan {
    const existingReadAt = existingBookmark?.lastReadTimestamp
    const shouldWriteBookmark =
        !existingReadAt || requestedReadAt.getTime() > existingReadAt.getTime()
    const effectiveReadAt =
        existingReadAt && existingReadAt.getTime() > requestedReadAt.getTime()
            ? existingReadAt
            : requestedReadAt

    const unreadAtMs = existingUnread?.[gameId]
    if (unreadAtMs === undefined) {
        return {
            shouldWriteBookmark,
            effectiveReadAt,
            result: { readAt: effectiveReadAt, unreadCleared: false }
        }
    }

    if (effectiveReadAt.getTime() >= unreadAtMs) {
        const nextUnreadGames = { ...existingUnread }
        delete nextUnreadGames[gameId]
        return {
            shouldWriteBookmark,
            effectiveReadAt,
            nextUnreadGames,
            result: { readAt: effectiveReadAt, unreadCleared: true }
        }
    }

    return {
        shouldWriteBookmark,
        effectiveReadAt,
        result: {
            readAt: effectiveReadAt,
            unreadCleared: false,
            remainingUnreadAt: new Date(unreadAtMs)
        }
    }
}

function trimUnreadGames(games: UnreadChatTimestamps): UnreadChatTimestamps {
    const entries = Object.entries(games)
    if (entries.length <= MAX_UNREAD_CHAT_GAMES) return games
    entries.sort(([, a], [, b]) => b - a)
    return Object.fromEntries(entries.slice(0, MAX_UNREAD_CHAT_GAMES))
}

function extractGameChatEligibility(data: unknown): GameChatEligibility | undefined {
    if (typeof data !== 'object' || data === null) return undefined
    const candidate = data as Partial<GameChatEligibility>
    if (!Array.isArray(candidate.players) || typeof candidate.status !== 'string') return undefined
    return {
        hotseat: Boolean(candidate.hotseat),
        deleted: Boolean(candidate.deleted),
        storage: candidate.storage,
        category: candidate.category,
        status: candidate.status,
        players: candidate.players
    }
}

export class FirestoreChatStore implements ChatStore {
    private readonly unreadChats: CollectionReference

    constructor(
        private readonly cacheService: RedisCacheService,
        private readonly firestore: Firestore
    ) {
        this.unreadChats = firestore.collection('unreadChats')
    }

    async findGameChat(gameId: string): Promise<GameChat | undefined> {
        const doc = this.getGameChatDocument(gameId)
        try {
            return (await doc.get()).data()
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    async addGameChatMessage(
        message: GameChatMessage,
        gameId: string
    ): Promise<AddGameChatMessageResult> {
        const chatDoc = this.getGameChatDocument(gameId)
        const gameDoc = this.gameDocument(gameId)
        const bookmarks = this.getGameChatBookmarkCollection(gameId)

        try {
            return await this.cacheService.lockWhileWriting(
                GameCacheKeys.chatWrite(gameId),
                async (locks) =>
                    chatDoc.firestore.runTransaction(async (transaction) => {
                        const [gameSnapshot, chatSnapshot] = await Promise.all([
                            transaction.get(gameDoc),
                            transaction.get(chatDoc)
                        ])
                        if (!gameSnapshot.exists) {
                            throw new NotFoundError({ type: 'Game', id: gameId })
                        }

                        const existingChat = chatSnapshot.data()
                        const chatToUpdate = existingChat ?? {
                            id: gameId,
                            gameId,
                            messages: [],
                            checksum: 0
                        }
                        if (chatToUpdate.messages.length >= GAME_CHAT_MESSAGE_LIMIT) {
                            throw new Error('Chat message limit reached')
                        }

                        const latestExistingMs = chatToUpdate.messages.reduce(
                            (max, existing) => Math.max(max, existing.timestamp.getTime()),
                            0
                        )
                        const acceptedTimestamp = new Date(
                            latestExistingMs > 0
                                ? Math.max(Date.now(), latestExistingMs + 1)
                                : Date.now()
                        )
                        const acceptedMessage: GameChatMessage = {
                            ...message,
                            timestamp: acceptedTimestamp
                        }

                        const txGame = extractGameChatEligibility(gameSnapshot.data())
                        const senderSeatUserId = txGame
                            ? gameChatSenderUserId(txGame, acceptedMessage.playerId)
                            : undefined
                        const excludedUserId = acceptedMessage.playerId
                            ? senderSeatUserId
                            : acceptedMessage.userId
                        const recipientUserIds = txGame
                            ? gameChatRecipientUserIds(txGame, excludedUserId)
                            : []

                        const senderBookmarkDoc = acceptedMessage.playerId
                            ? bookmarks.doc(acceptedMessage.playerId)
                            : undefined
                        const unreadRefsToRead = [
                            ...(senderSeatUserId ? [this.unreadChats.doc(senderSeatUserId)] : []),
                            ...recipientUserIds.map((userId) => this.unreadChats.doc(userId))
                        ]
                        const [senderBookmarkSnapshot, unreadSnapshots] = await Promise.all([
                            senderBookmarkDoc
                                ? transaction.get(senderBookmarkDoc)
                                : Promise.resolve(undefined),
                            unreadRefsToRead.length > 0
                                ? transaction.getAll(...unreadRefsToRead)
                                : Promise.resolve([] as DocumentSnapshot[])
                        ])

                        const senderUnreadSnapshot = senderSeatUserId
                            ? unreadSnapshots[0]
                            : undefined
                        const recipientUnreadSnapshots = senderSeatUserId
                            ? unreadSnapshots.slice(1)
                            : unreadSnapshots

                        const senderUnreadGames =
                            senderSeatUserId && senderUnreadSnapshot
                                ? this.tryReadUnreadGames(senderUnreadSnapshot, senderSeatUserId)
                                : undefined
                        const senderPlan = senderBookmarkDoc
                            ? planBookmarkUpdate(
                                  gameId,
                                  acceptedTimestamp,
                                  senderBookmarkSnapshot?.data(),
                                  senderUnreadGames
                              )
                            : undefined

                        const timestampMs = acceptedTimestamp.getTime()
                        const recipientUpdates: {
                            userId: string
                            games: UnreadChatTimestamps
                        }[] = []
                        const newlyUnreadUserIds: string[] = []
                        const movedToTopUserIds: string[] = []

                        recipientUserIds.forEach((userId, index) => {
                            const existing = this.tryReadUnreadGames(
                                recipientUnreadSnapshots[index],
                                userId
                            )
                            if (existing === undefined) return
                            const previousAt = existing[gameId]
                            const nextTimestamp = Math.max(previousAt ?? 0, timestampMs)
                            if (previousAt === nextTimestamp) return

                            const previousMax = Math.max(0, ...Object.values(existing))
                            const nextGames = trimUnreadGames({
                                ...existing,
                                [gameId]: nextTimestamp
                            })
                            if (!(gameId in nextGames)) return

                            if (previousAt === undefined) {
                                newlyUnreadUserIds.push(userId)
                            } else if (previousAt < previousMax && nextTimestamp >= previousMax) {
                                movedToTopUserIds.push(userId)
                            }
                            recipientUpdates.push({ userId, games: nextGames })
                        })

                        const extraKeys: string[] = []
                        if (senderPlan?.shouldWriteBookmark && acceptedMessage.playerId) {
                            extraKeys.push(GameCacheKeys.bookmark(gameId, acceptedMessage.playerId))
                        }
                        if (senderPlan?.nextUnreadGames && senderSeatUserId) {
                            extraKeys.push(GameCacheKeys.unreadChats(senderSeatUserId))
                        }
                        for (const { userId } of recipientUpdates) {
                            extraKeys.push(GameCacheKeys.unreadChats(userId))
                        }
                        if (extraKeys.length > 0) {
                            await locks.addKeys(extraKeys)
                        }

                        chatToUpdate.messages.push(acceptedMessage)
                        chatToUpdate.checksum = addToChecksum(chatToUpdate.checksum, [
                            acceptedMessage.id
                        ])
                        transaction.set(chatDoc, chatToUpdate)

                        if (
                            senderPlan?.shouldWriteBookmark &&
                            senderBookmarkDoc &&
                            acceptedMessage.playerId
                        ) {
                            transaction.set(senderBookmarkDoc, {
                                id: acceptedMessage.playerId,
                                lastReadTimestamp: senderPlan.effectiveReadAt
                            })
                        }
                        if (senderPlan?.nextUnreadGames && senderSeatUserId) {
                            this.writeUnreadChats(
                                transaction,
                                senderSeatUserId,
                                senderPlan.nextUnreadGames
                            )
                        }
                        for (const { userId, games } of recipientUpdates) {
                            this.writeUnreadChats(transaction, userId, games)
                        }

                        return {
                            chat: chatToUpdate,
                            message: acceptedMessage,
                            isFinished: txGame?.status === GameStatus.Finished,
                            senderBookmark:
                                senderSeatUserId && senderPlan
                                    ? { userId: senderSeatUserId, ...senderPlan.result }
                                    : undefined,
                            unreadMark: { newlyUnreadUserIds, movedToTopUserIds }
                        }
                    })
            )
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    async redactGameChatMessage(gameId: string, messageId: string): Promise<RedactedChatMessage> {
        const chat = this.getGameChatDocument(gameId)
        const transactionBody = async (transaction: Transaction): Promise<RedactedChatMessage> => {
            const existingChat = (await transaction.get(chat)).data()
            const message: GameChatMessage | undefined = existingChat?.messages.find(
                (candidate) => candidate.id === messageId
            )
            if (!existingChat || !message) {
                throw new NotFoundError({ type: 'GameChatMessage', id: messageId })
            }
            if (message.redacted) {
                return { chat: existingChat, message, originalText: '', alreadyRedacted: true }
            }
            const originalText = message.text
            message.text = REDACTED_CHAT_MESSAGE_TEXT
            message.redacted = true
            existingChat.checksum = addToChecksum(existingChat.checksum, [
                redactionChecksumValue(messageId)
            ])
            transaction.set(chat, existingChat)
            return { chat: existingChat, message, originalText, alreadyRedacted: false }
        }

        try {
            return await this.cacheService.lockWhileWriting(
                GameCacheKeys.chatWrite(gameId),
                async () => chat.firestore.runTransaction(transactionBody)
            )
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    async getGameChatEtag(gameId: string): Promise<string | undefined> {
        const cacheKey = GameCacheKeys.chatRevision(gameId)

        const generateEtag = async (): Promise<string> => {
            return nanoid()
        }

        return await this.cacheService.cachingGet(cacheKey, generateEtag)
    }

    async getGameChatBookmark(gameId: string, playerId: string): Promise<Bookmark> {
        const cacheKey = GameCacheKeys.bookmark(gameId, playerId)

        const getBookmark = async (): Promise<unknown> => {
            const collection = this.getGameChatBookmarkCollection(gameId)
            const doc = collection.doc(playerId)
            try {
                const bookmark = (await doc.get()).data() ?? {
                    id: playerId,
                    lastReadTimestamp: new Date(0)
                }
                return bookmark
            } catch (error) {
                this.handleError(error, gameId)
            }
        }

        const cachedBookmark = await this.cacheService.cachingGet(cacheKey, getBookmark)
        if (!cachedBookmark) {
            throw new Error('Bookmark not found')
        }
        return Value.Convert(Bookmark, cachedBookmark) as Bookmark
    }

    async setGameChatBookmark(
        gameId: string,
        bookmark: Bookmark,
        userId?: string
    ): Promise<BookmarkUpdateResult> {
        const bookmarks = this.getGameChatBookmarkCollection(gameId)
        const bookmarkDoc = bookmarks.doc(bookmark.id)
        const gameDoc = this.gameDocument(gameId)
        const unreadDoc = userId ? this.unreadChats.doc(userId) : undefined

        try {
            return await this.cacheService.lockWhileWriting([], (locks) =>
                bookmarks.firestore.runTransaction(async (transaction) => {
                    const [gameSnapshot, bookmarkSnapshot, unreadSnapshot] = await Promise.all([
                        transaction.get(gameDoc),
                        transaction.get(bookmarkDoc),
                        unreadDoc ? transaction.get(unreadDoc) : Promise.resolve(undefined)
                    ])
                    if (!gameSnapshot.exists) {
                        throw new NotFoundError({ type: 'Game', id: gameId })
                    }

                    const existingUnread = unreadSnapshot
                        ? this.readUnreadGames(unreadSnapshot)
                        : undefined
                    const plan = planBookmarkUpdate(
                        gameId,
                        bookmark.lastReadTimestamp,
                        bookmarkSnapshot.data(),
                        existingUnread
                    )

                    const keysToLock: string[] = []
                    if (plan.shouldWriteBookmark) {
                        keysToLock.push(GameCacheKeys.bookmark(gameId, bookmark.id))
                    }
                    if (plan.nextUnreadGames && userId) {
                        keysToLock.push(GameCacheKeys.unreadChats(userId))
                    }
                    if (keysToLock.length > 0) {
                        await locks.addKeys(keysToLock)
                    }

                    if (plan.shouldWriteBookmark) {
                        transaction.set(bookmarkDoc, {
                            id: bookmark.id,
                            lastReadTimestamp: plan.effectiveReadAt
                        })
                    }
                    if (plan.nextUnreadGames && userId) {
                        this.writeUnreadChats(transaction, userId, plan.nextUnreadGames)
                    }
                    return plan.result
                })
            )
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    async findUnreadChats(userId: string): Promise<UnreadChatTimestamps> {
        try {
            return (
                (await this.cacheService.cachingGet<UnreadChatTimestamps>(
                    GameCacheKeys.unreadChats(userId),
                    async () => this.readUnreadGames(await this.unreadChats.doc(userId).get()),
                    UNREAD_CHATS_CACHE_SECONDS
                )) ?? {}
            )
        } catch (error) {
            this.handleError(error, userId)
        }
    }

    async removeUnreadChatGamesForUser(userId: string, gameIds: string[]): Promise<void> {
        const toRemove = new Set(gameIds)
        if (toRemove.size === 0) return
        await this.updateUnreadChats(userId, (existing) => {
            let changed = false
            const next = { ...existing }
            for (const gameId of toRemove) {
                if (gameId in next) {
                    delete next[gameId]
                    changed = true
                }
            }
            return changed ? next : undefined
        })
    }

    async deleteUnreadChatsForGame(gameId: string): Promise<void> {
        try {
            await this.cacheService.lockWhileWriting([], (locks) =>
                this.firestore.runTransaction(async (transaction) => {
                    const snapshot = await transaction.get(
                        this.unreadChats.where('gameIds', 'array-contains', gameId)
                    )
                    const records = snapshot.docs.map((document) =>
                        this.readStoredUnreadChats(document)
                    )
                    if (records.length === 0) return
                    await locks.addKeys(
                        records.map(({ userId }) => GameCacheKeys.unreadChats(userId))
                    )
                    for (const { userId, games } of records) {
                        const next = { ...games }
                        delete next[gameId]
                        this.writeUnreadChats(transaction, userId, next)
                    }
                })
            )
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    async deleteUnreadChatsForUser(userId: string): Promise<void> {
        await this.updateUnreadChats(userId, () => ({}))
    }

    private async updateUnreadChats(
        userId: string,
        mutate: (existing: UnreadChatTimestamps) => UnreadChatTimestamps | undefined
    ): Promise<void> {
        try {
            await this.cacheService.lockWhileWriting([], (locks) =>
                this.firestore.runTransaction(async (transaction) => {
                    const snapshot = await transaction.get(this.unreadChats.doc(userId))
                    const existing = this.readUnreadGames(snapshot)
                    const next = mutate(existing)
                    if (next !== undefined && (snapshot.exists || Object.keys(next).length > 0)) {
                        await locks.addKeys([GameCacheKeys.unreadChats(userId)])
                        this.writeUnreadChats(transaction, userId, next)
                    }
                })
            )
        } catch (error) {
            this.handleError(error, userId)
        }
    }

    private writeUnreadChats(
        transaction: Transaction,
        userId: string,
        games: UnreadChatTimestamps
    ) {
        const ref = this.unreadChats.doc(userId)
        const gameIds = Object.keys(games)
        if (gameIds.length === 0) transaction.delete(ref)
        else transaction.set(ref, { userId, gameIds, games })
    }

    private readUnreadGames(snapshot: DocumentSnapshot): UnreadChatTimestamps {
        return snapshot.exists ? this.readStoredUnreadChats(snapshot).games : {}
    }

    private tryReadUnreadGames(
        snapshot: DocumentSnapshot,
        userId: string
    ): UnreadChatTimestamps | undefined {
        try {
            return this.readUnreadGames(snapshot)
        } catch (error) {
            console.error('Ignoring malformed unread chats record', { userId, error })
            return undefined
        }
    }

    private readStoredUnreadChats(snapshot: DocumentSnapshot): StoredUnreadChats {
        const stored = snapshot.data()
        Value.Assert(StoredUnreadChats, stored)
        return stored
    }

    private gameDocument(gameId: string): DocumentReference {
        return this.firestore.collection('games').doc(gameId)
    }

    private getGameChatDocument(gameId: string): DocumentReference<GameChat> {
        return gameChatDocument(this.firestore, gameId).withConverter(gameChatConverter)
    }

    private getGameChatBookmarkCollection(gameId: string): CollectionReference<Bookmark> {
        return gameChatBookmarks(this.firestore, gameId).withConverter(bookmarkConverter)
    }

    private handleError(error: unknown, id: string): never {
        console.log(error)
        if (error instanceof BaseError) {
            throw error
        } else if (isFirestoreError(error) && error.code === 6) {
            // Extract the field from the error message
            const field = 'id'
            throw new AlreadyExistsError({
                type: 'DataToken',
                id,
                field,
                cause: error instanceof Error ? error : undefined
            })
        } else {
            throw new UnknownStorageError({
                type: 'DataToken',
                id,
                cause: error instanceof Error ? error : undefined
            })
        }
    }
}

const gameChatConverter = {
    toFirestore(gameChat: GameChat): PartialWithFieldValue<GameChat> {
        return gameChat
    },
    fromFirestore(snapshot: QueryDocumentSnapshot): GameChat {
        const data = snapshot.data() as StoredGameChat

        for (const message of data.messages) {
            message.timestamp = (message.timestamp as Timestamp).toDate()
        }

        return data
    }
}

const bookmarkConverter = {
    toFirestore(bookmark: Bookmark): PartialWithFieldValue<Bookmark> {
        return bookmark
    },
    fromFirestore(snapshot: QueryDocumentSnapshot): Bookmark {
        const data = snapshot.data() as StoredBookmark
        data.lastReadTimestamp = (data.lastReadTimestamp as Timestamp).toDate()
        return data
    }
}
