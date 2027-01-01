import {
    applyTournamentGameScore,
    createTournamentStandings,
    finalizeTournament
} from '../../competitions/tournamentScoring.js'
import { Timed, measure, countTiming } from '../../diagnostics/requestTimings.js'
import {
    CollectionReference,
    DocumentReference,
    Query,
    Firestore,
    Timestamp,
    QueryDocumentSnapshot,
    PartialWithFieldValue,
    Transaction,
    Filter,
    FieldValue,
    FieldPath,
    DocumentData,
    type DocumentSnapshot,
    type FirestoreDataConverter,
    type ReadOnlyTransactionOptions,
    type ReadWriteTransactionOptions
} from '@google-cloud/firestore'
import {
    GameContinuation,
    MasterSeed,
    turnStartsAfter,
    ActionSource,
    type ActionReplayContext,
    GameAction,
    Game,
    GameState,
    User,
    BaseError,
    PlayerStatus,
    everySeatJoined,
    GameStatus,
    GameResult,
    validateGameResult,
    generateSeed,
    GameStatusCategory,
    gameUserIds,
    isListedPublicGame,
    getGameStatusesForCategory,
    GameStorage,
    Tournament,
    tournamentEntrantIndex,
    tournamentSeatAccounts,
    tournamentTableConfig,
    tournamentTableSettled,
    type TournamentGameReference,
    UserStatus,
    assert,
    assertExists,
    type GameHistoryPage,
    type GameHistoryCursor,
    type UserGameStats,
    type TimeWindow,
    type TitleActivity,
    type SeriesActivity,
    type LobbyList,
    type LobbyScope,
    summarizeUserGames,
    sameGameProgress,
    movesPlay,
    playersWithDeletedAccount,
    playersWithRenamedSeat,
    type PlanEdit,
    type ReplayEdit,
    type ReplayEditResult
} from '@tabletop/common'
import {
    AlreadyExistsError,
    MissingRequiredFieldError,
    NotFoundError,
    UnknownStorageError
} from '../stores/errors.js'
import { StoredAction } from '../model/storedAction.js'
import { StoredGame } from '../model/storedGame.js'
import { isFirestoreError } from './errors.js'
import { UpdateValidationResult, UpdateValidator } from '../stores/validator.js'
import {
    ActionUndoValidator,
    ActionUpdateValidator,
    GameStore,
    GameData,
    GameInitialization,
    GameDataReader,
    PlanCommit,
    PlayerReplayRead,
    ReplacedActions,
    ReplayReversal,
    UndoActionWindow
} from '../stores/gameStore.js'
import {
    RedisCacheService,
    type CacheWriteLocks,
    type ValueWriter
} from '../../cache/cacheService.js'
import { GameCacheKeys } from './gameCacheKeys.js'
import { gameChatBookmarks } from './gameChatDocuments.js'
import { nanoid } from 'nanoid'
import { ActionChunk } from '../model/storedActionChunk.js'
import { NO_WAITING_PLANS, type WaitingPlans } from '../model/storedPlan.js'
import {
    GAME_STORAGE_ENCODING,
    storedActions,
    storedPlan,
    storedReplay,
    storedState,
    type StoredJsonEncoding
} from './storedJson.js'
import {
    detachHostFields,
    replayMetadataOf,
    waitingPlansOf,
    withHostFields
} from './gameHostFields.js'
import {
    playerReplayState,
    replayPlanForActions,
    replayPlanForEdit,
    replayPlanForReplacement,
    replayPlanForUndo,
    validHolder,
    type ReplayDocuments,
    type ReplayLedgerChange,
    type ReplayLedgerPlan,
    type ReplayPlayerUpdate,
    type UserIdByPlayerId
} from '../../games/replayLedger.js'
import type { GameReplayMetadata, StoredPlayerReplay } from '../model/storedReplay.js'
import {
    planChange,
    planDocumentsNeeded,
    planOfUser,
    type PlanChange,
    type PlanDocuments,
    type PlanEditOutcome,
    type PlanKeeper
} from '../../games/gamePlans.js'
import * as Value from 'typebox/value'
import {
    assertUndoActionStorageSupported,
    scanUndoActionPrefix,
    undoScansPrefix
} from '../stores/undoActionWindow.js'

import {
    assertOrdinaryGame,
    assertTournamentUndoAllowed,
    tournamentGameId,
    TournamentEntrantUnavailableError,
    TournamentGameError,
    type TournamentSeatHandover,
    type TournamentTableRelease
} from '../../games/tournamentGames.js'
import { TournamentCacheKeys } from './tournamentCacheKeys.js'
import type {
    GameTimestampField,
    PlayActions,
    SiteStatsGameSource
} from '../stores/siteStatsStore.js'
import { gameAutoStartChange } from '../../games/gameAutoStart.js'
import {
    ActivityUnavailableError,
    SITE_ACTIVITY_ID,
    type ActivityRevision,
    type LobbyListings,
    type LobbyListingsRequest,
    type ActivityCache,
    type ActivityScope,
    type ActivitySource
} from '../../games/activityCache.js'
import {
    StoredTournamentSchedule,
    loadTournamentSchedule
} from '../model/storedTournamentSchedule.js'
import type { GameChangeListener } from '../../games/gameChangeListener.js'
import {
    normalizeStoredConfig,
    type ConfigNormalizerLookup
} from '../../games/normalizeStoredConfig.js'

const ACTION_CHUNK_SIZE = 200
// Production Redis uses volatile-lru, which evicts only expiring keys; without an expiry, large
// States would crowd out the protocol's short-lived markers instead of being evicted themselves.
const STATE_CACHE_SECONDS = 7 * 24 * 60 * 60
const HISTORY_PAGE_CACHE_SECONDS = 24 * 60 * 60
const GAME_STATS_CACHE_SECONDS = 7 * 24 * 60 * 60
const LEGACY_EARLIER_ACTIONS = 20

export class FirestoreGameStore implements GameStore, SiteStatsGameSource {
    readonly games: CollectionReference<Game>
    private readonly tournamentCacheKeys: TournamentCacheKeys
    private readonly stateConverter: FirestoreDataConverter<GameState>
    private readonly actionChunkConverter: FirestoreDataConverter<ActionChunk>
    private readonly encoding: StoredJsonEncoding
    // Without them, as in most specs, no Game Title's, Series' or site activity is listed or maintained.
    private readonly titleActivity: ActivityCache | undefined
    private readonly seriesActivity: ActivityCache | undefined
    private readonly siteActivity: ActivityCache | undefined
    private readonly gameChanges: GameChangeListener | undefined
    private readonly configNormalizer: ConfigNormalizerLookup | undefined

    constructor(
        private readonly cacheService: RedisCacheService,
        private firestore: Firestore,
        {
            tournamentCachePrefix = 'tournaments:v1',
            encoding = GAME_STORAGE_ENCODING,
            titleActivity,
            seriesActivity,
            siteActivity,
            gameChanges,
            configNormalizer
        }: {
            tournamentCachePrefix?: string
            encoding?: StoredJsonEncoding
            titleActivity?: ActivityCache
            seriesActivity?: ActivityCache
            siteActivity?: ActivityCache
            gameChanges?: GameChangeListener
            configNormalizer?: ConfigNormalizerLookup
        } = {}
    ) {
        this.games = firestore.collection('games').withConverter(gameConverter)
        this.titleActivity = titleActivity
        this.seriesActivity = seriesActivity
        this.siteActivity = siteActivity
        this.gameChanges = gameChanges
        this.configNormalizer = configNormalizer
        this.tournamentCacheKeys = new TournamentCacheKeys(tournamentCachePrefix)
        this.stateConverter = stateConverter(encoding)
        this.actionChunkConverter = actionChunkConverter(encoding)
        this.encoding = encoding
    }

    async createGame(game: Game, initialization?: GameInitialization): Promise<Game> {
        const date = new Date()
        const storedGame = {
            ...structuredClone(game),
            actionChunkSize: ACTION_CHUNK_SIZE,
            createdAt: date,
            updatedAt: date
        }
        this.recordTurnStarts(undefined, storedGame, date)
        const state = storedGame.state
        delete storedGame.state
        const tournamentKeys = this.tournamentCacheKeys
        const cacheKeys = [
            ...GameCacheKeys.gameWrite(game.id),
            ...GameCacheKeys.changedLists(undefined, storedGame),
            ...(game.tournament
                ? [
                      tournamentKeys.key('event', game.tournament.tournamentId),
                      tournamentKeys.key('games', game.tournament.tournamentId)
                  ]
                : [])
        ]
        try {
            const created = await this.writeGame(game.id, cacheKeys, async (locks) =>
                this.runTransaction(async (transaction) => {
                    if (game.tournament) {
                        const tournament = await this.readTournament(
                            transaction,
                            game.tournament.tournamentId
                        )
                        assert(
                            game.id === tournamentGameId(tournament, game.tournament),
                            'Tournament game identity does not match its table'
                        )
                        const existing = (
                            await this.readDocument(this.games.doc(game.id), transaction)
                        ).data()
                        if (existing) {
                            assert(
                                Value.Equal(existing.tournament, game.tournament),
                                'Game identity belongs to a different tournament table'
                            )
                            await this.recordTournamentGame(
                                transaction,
                                locks,
                                existing,
                                tournament,
                                date.getTime()
                            )
                            return existing
                        }
                        await this.validateTournamentGame(transaction, game, tournament)
                        assertExists(state, 'Tournament game must be initialized before creation')
                        assert(
                            game.status === GameStatus.Started && state.gameId === game.id,
                            'Tournament game must start atomically'
                        )
                        await this.recordTournamentGame(
                            transaction,
                            locks,
                            game,
                            tournament,
                            date.getTime()
                        )
                    }
                    transaction.create(this.games.doc(game.id), structuredClone(storedGame))
                    if (state)
                        transaction.create(this.getStateCollection(game.id).doc(game.id), state)
                    if (initialization?.masterSeed !== undefined) {
                        Value.Assert(MasterSeed, initialization.masterSeed)
                        transaction.create(
                            this.games.doc(game.id).collection('private').doc('initialization'),
                            { masterSeed: initialization.masterSeed }
                        )
                    }
                    if (initialization?.continuation !== undefined) {
                        transaction.create(this.getContinuationDocument(game.id), {
                            data: JSON.stringify(initialization.continuation)
                        })
                    }
                    return state ? { ...storedGame, state } : storedGame
                })
            )
            this.normalizeStoredGameConfig(created)
            await this.recordActivity(undefined, created)
            return created
        } catch (error) {
            this.handleError(error, game.id)
        }
    }

    private async readTournament(transaction: Transaction, id: string): Promise<Tournament> {
        const data = (
            await transaction.get(this.firestore.collection('tournaments').doc(id))
        ).data()
        assertExists(data, 'Tournament not found')
        delete data.entrantIds
        Value.Assert(Tournament, data)
        return data
    }

    private async recordTournamentGame(
        transaction: Transaction,
        locks: CacheWriteLocks,
        game: Game,
        tournament: Tournament,
        now: number
    ): Promise<void> {
        const reference = game.tournament
        assertExists(reference, 'Tournament reference is required')
        const stage = tournament.stages.find((stage) => stage.id === reference.stageId)
        assert(stage?.scheduleId === reference.scheduleId, 'Tournament schedule changed')
        const dispatch = (stage.dispatch ??= { reserved: [], active: [], finished: [] })
        if (tournamentTableSettled(dispatch, reference.tableId)) return
        dispatch.reserved = dispatch.reserved.filter((id) => id !== reference.tableId)
        if (game.status === GameStatus.Finished && game.result === GameResult.Abandoned)
            (dispatch.voided ??= []).push(reference.tableId)
        else if (game.status === GameStatus.Finished && game.result)
            dispatch.finished.push(reference.tableId)
        else dispatch.active.push(reference.tableId)
        if (!dispatch.reserved.length) delete tournament.schedulingError
        if (tournament.status === 'locked') tournament.status = 'inProgress'
        tournament.revision++
        tournament.updatedAt = now
        await locks.addKeys(this.tournamentCacheKeys.lists(tournament))
        transaction.update(this.firestore.collection('tournaments').doc(tournament.id), {
            status: tournament.status,
            stages: tournament.stages,
            revision: tournament.revision,
            updatedAt: now,
            ...(!dispatch.reserved.length
                ? { nextTaskAt: FieldValue.delete(), schedulingError: FieldValue.delete() }
                : {})
        })
    }

    private async validateTournamentGame(
        transaction: Transaction,
        game: Game,
        tournament: Tournament
    ) {
        const reference = game.tournament
        assertExists(reference, 'Tournament reference is required')
        const stage = tournament.stages.find((stage) => stage.id === reference.stageId)
        if (
            (tournament.status !== 'locked' && tournament.status !== 'inProgress') ||
            stage?.status !== 'scheduled' ||
            stage.scheduleId !== reference.scheduleId
        )
            throw new TournamentGameError('The tournament is not available to start this table.')
        if (
            tournament.paused ||
            (stage.dispatch && !stage.dispatch.reserved.includes(reference.tableId))
        )
            throw new TournamentGameError(
                'This table reservation is unavailable or the tournament is paused.'
            )
        const stored = (
            await transaction.get(
                this.firestore
                    .collection('tournaments')
                    .doc(reference.tournamentId)
                    .collection('schedules')
                    .doc(reference.stageId)
            )
        ).data()
        Value.Assert(StoredTournamentSchedule, stored)
        const schedule = loadTournamentSchedule(stored)
        const table = schedule.tables.find((table) => table.id === reference.tableId)
        assertExists(table, 'Scheduled table not found')
        assert(
            schedule.id === reference.scheduleId &&
                schedule.rosterRevision === stage.rosterRevision,
            'Schedule changed before game creation'
        )
        assert(
            reference.attempt === stage.dispatch?.attempts?.[reference.tableId],
            'Game belongs to another attempt at this table'
        )
        const seated = tournamentSeatAccounts(tournament, table.entrantIds)
        const expectedConfig = normalizeStoredConfig(
            tournament.rules.titleId,
            tournamentTableConfig(tournament, table),
            this.configNormalizer,
            `tournament ${tournament.id} table ${table.id}`
        )
        assert(
            game.typeId === tournament.rules.titleId &&
                game.ownerId === tournament.organizerId &&
                Value.Equal(game.config, expectedConfig),
            'Game does not match tournament configuration'
        )
        assert(
            game.players.length === tournament.rules.tableSize &&
                Value.Equal(
                    game.players.map((player) => player.userId),
                    seated
                ),
            'Game players do not match assigned positions'
        )
        assert(
            !game.hotseat &&
                !game.parentId &&
                !game.deleted &&
                game.isPublic &&
                game.storage === GameStorage.Remote,
            'Invalid tournament game setup'
        )
        assert(
            game.players.every((player) => player.isHuman && player.status === PlayerStatus.Joined),
            'Tournament players must already be joined'
        )
        const accounts = await transaction.getAll(
            ...seated.map((id) => this.firestore.collection('users').doc(id))
        )
        if (accounts.some((account) => account.data()?.status !== UserStatus.Active))
            throw new TournamentEntrantUnavailableError()
    }

    async getMasterSeed(gameId: string): Promise<string | undefined> {
        const snapshot = await this.games
            .doc(gameId)
            .collection('private')
            .doc('initialization')
            .get()
        if (!snapshot.exists) return undefined
        const seed: unknown = snapshot.get('masterSeed')
        Value.Assert(MasterSeed, seed)
        return seed
    }

    async getContinuation(gameId: string): Promise<GameContinuation | undefined> {
        const snapshot = await this.getContinuationDocument(gameId).get()
        if (!snapshot.exists) return undefined
        const data: unknown = snapshot.get('data')
        assert(typeof data === 'string', 'Stored continuation is malformed')
        const continuation: unknown = JSON.parse(data)
        Value.Assert(GameContinuation, continuation)
        return continuation
    }

    private getContinuationDocument(gameId: string): DocumentReference {
        return this.games.doc(gameId).collection('private').doc('continuation')
    }

    async deleteGame(game: Game, authorize?: (existingGame: Game) => void): Promise<void> {
        const gameId = game.id

        try {
            const deleted = await this.cacheService.lockWhileWriting(
                [...GameCacheKeys.gameWrite(gameId), ...GameCacheKeys.chatWrite(gameId)],
                async (locks) => {
                    const existing = await this.runTransaction(async (transaction) => {
                        const existingGame: Game | undefined = (
                            await this.readDocument(this.games.doc(gameId), transaction)
                        ).data()
                        this.recordRead('game')
                        if (existingGame) {
                            assertOrdinaryGame(existingGame)
                            authorize?.(existingGame)
                        }
                        await this.protectChangedLists(locks, existingGame, undefined)
                        transaction.delete(this.games.doc(gameId))
                        return existingGame
                    })
                    const bookmarks = await gameChatBookmarks(this.games.firestore, gameId)
                        .select()
                        .get()
                    if (bookmarks.size) {
                        await locks.addKeys(
                            bookmarks.docs.map((doc) => GameCacheKeys.bookmark(gameId, doc.id))
                        )
                    }
                    await this.games.firestore.recursiveDelete(this.games.doc(gameId))
                    return existing
                }
            )
            await this.recordActivity(deleted, undefined)
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    async writeFullGameData(
        game: Game,
        state: GameState,
        actions: GameAction[]
    ): Promise<{
        storedGame: Game
        storedGameState: GameState
        storedActions: GameAction[]
    }> {
        assertOrdinaryGame(game)
        const storedGame = structuredClone(game) as StoredGame
        storedGame.actionChunkSize = ACTION_CHUNK_SIZE
        const date = new Date()
        storedGame.createdAt = date
        storedGame.updatedAt = date

        const gameId = storedGame.id

        const stateCollection = this.getStateCollection(gameId)
        const stateToUpdate = state

        delete storedGame.state

        const actionChunkCollection = this.getActionChunkCollection(gameId)
        const storedActions = actions.map((action) => structuredClone(action)) as StoredAction[]

        const chunks: ActionChunk[] = []
        this.addActionsToChunks(storedActions, chunks, storedGame.actionChunkSize)

        try {
            const written = await this.writeGame(
                gameId,
                [
                    ...GameCacheKeys.gameWrite(gameId),
                    ...GameCacheKeys.changedLists(undefined, storedGame)
                ],
                async () =>
                    this.runTransaction(async (transaction: Transaction) => {
                        // Write Game
                        transaction.create(this.games.doc(game.id), storedGame)

                        // Write GameState
                        transaction.create(stateCollection.doc(gameId), stateToUpdate)

                        // Write Actions
                        for (const chunk of chunks) {
                            chunk.updatedAt = date
                            chunk.createdAt = date
                            transaction.create(actionChunkCollection.doc(chunk.id), chunk)
                        }

                        return { storedGame, storedGameState: stateToUpdate, storedActions }
                    })
            )
            this.normalizeStoredGameConfig(written.storedGame)
            await this.recordActivity(undefined, written.storedGame)
            return written
        } catch (error) {
            this.handleError(error, game.id)
        }
    }

    async updateGame({
        game,
        fields,
        validator
    }: {
        game: Game
        fields: Partial<Game>
        validator?: UpdateValidator<Game>
    }): Promise<[Game, string[], Game]> {
        const gameId = game.id

        const stateCollection = this.getStateCollection(gameId)
        const transactionBody = async (
            transaction: Transaction,
            locks: CacheWriteLocks
        ): Promise<{ updatedGame: Game; updatedFields: string[]; existingGame: Game }> => {
            const fieldsToUpdate = structuredClone(fields) as Partial<StoredGame>

            const existingGame = (
                await this.readDocument(this.games.doc(gameId), transaction)
            ).data() as StoredGame

            this.recordRead('game')

            if (!existingGame) {
                throw new NotFoundError({ type: 'Game', id: gameId })
            }

            assertOrdinaryGame(existingGame)
            if (validator) {
                switch (validator(existingGame, fieldsToUpdate)) {
                    case UpdateValidationResult.Cancel:
                        return { updatedGame: existingGame, updatedFields: [], existingGame }
                }
            }
            this.recordTurnStarts(existingGame, fieldsToUpdate, new Date())

            const updatedFields = Object.keys(fieldsToUpdate)
            let stateToUpdate: GameState | undefined
            const updatedGame = structuredClone(existingGame)
            Object.assign(updatedGame, fieldsToUpdate)

            if (fieldsToUpdate.state !== undefined) {
                stateToUpdate = fieldsToUpdate.state
                delete fieldsToUpdate.state
            }

            // Should this be in the game service instead?  I think maybe
            if (
                fieldsToUpdate.status === undefined &&
                updatedGame.status === GameStatus.WaitingForPlayers &&
                everySeatJoined(updatedGame)
            ) {
                updatedGame.status = GameStatus.WaitingToStart
                fieldsToUpdate.status = updatedGame.status
                updatedFields.push('status')
            }

            // Should this be in the game service instead?  I think maybe
            if (
                fieldsToUpdate.status === undefined &&
                updatedGame.status === GameStatus.WaitingToStart &&
                !everySeatJoined(updatedGame)
            ) {
                updatedGame.status = GameStatus.WaitingForPlayers
                fieldsToUpdate.status = updatedGame.status
                updatedFields.push('status')
            }

            const autoStart = gameAutoStartChange(existingGame, updatedGame, Date.now())
            if (autoStart) {
                Object.assign(updatedGame, autoStart)
                Object.assign(fieldsToUpdate, autoStart)
                updatedFields.push('autoStartAt')
            }

            if (updatedFields.length > 0 || stateToUpdate) {
                await this.protectChangedLists(locks, existingGame, updatedGame)
            }

            if (updatedFields.length > 0) {
                fieldsToUpdate.updatedAt = new Date()
                updatedGame.updatedAt = fieldsToUpdate.updatedAt
                updatedFields.push('updatedAt')

                transaction.update(
                    this.games.doc(updatedGame.id),
                    this.createGameUpdateDocument(fieldsToUpdate, updatedGame)
                )
            }

            if (stateToUpdate) {
                transaction.set(stateCollection.doc(updatedGame.id), stateToUpdate)
            }

            return { updatedGame, updatedFields, existingGame }
        }

        try {
            const { updatedGame, updatedFields, existingGame } = await this.writeGame(
                gameId,
                GameCacheKeys.gameWrite(gameId),
                async (locks) =>
                    this.runTransaction((transaction) => transactionBody(transaction, locks))
            )
            this.normalizeStoredGameConfig(updatedGame)
            this.normalizeStoredGameConfig(existingGame)
            if (updatedFields.length) await this.recordActivity(existingGame, updatedGame)

            return [updatedGame, updatedFields, existingGame]
        } catch (error) {
            console.log(error)
            this.handleError(error, gameId)
        }
    }

    async getGameEtag(gameId: string): Promise<string | undefined> {
        const cacheKey = GameCacheKeys.revision(gameId)

        const generateEtag = async (): Promise<string> => {
            return nanoid()
        }

        return await this.cacheService.cachingGet(cacheKey, generateEtag)
    }

    async loadGameData(gameId: string): Promise<GameData | undefined> {
        return this.readGameData(gameId, async (reader) => ({
            game: reader.game,
            actions: await reader.actions()
        }))
    }

    @Timed('store.readGameData')
    async readGameData<T>(
        gameId: string,
        read: (reader: GameDataReader) => Promise<T>
    ): Promise<T | undefined> {
        const readData = async (transaction?: Transaction): Promise<T | undefined> => {
            const [game, state] = transaction
                ? await this.readGameAndState(gameId, transaction)
                : await Promise.all([this.findGameById(gameId, false), this.findGameState(gameId)])
            if (!game) return undefined
            if (transaction) this.normalizeGame(game)
            if (state) game.state = state
            return read({
                game,
                waitingPlans: waitingPlansOf(game),
                plans: (playerIds) => this.readPlanDocuments(gameId, playerIds, transaction),
                playerReplay: (playerId, knownRevision) =>
                    this.readPlayerReplay(
                        game,
                        playerId,
                        { actionCount: state?.actionCount ?? 0, knownRevision },
                        transaction
                    ),
                actions: () => this.findActionsForGame(game, transaction),
                actionRange: (startIndex, endIndex) =>
                    this.findActionRangeForGame({ game, startIndex, endIndex }, transaction),
                undoWindow: (actionId) =>
                    this.findUndoActionWindow(
                        { game, actionId, endIndex: state?.actionCount ?? 0 },
                        transaction
                    )
            })
        }
        try {
            return await this.cacheService.readConsistently({
                keys: [GameCacheKeys.revision(gameId)],
                read: () => readData(),
                fallback: () => this.runTransaction(readData, { readOnly: true })
            })
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    @Timed('store.findGameById')
    async findGameById(gameId: string, includeState: boolean = false): Promise<Game | undefined> {
        if (includeState) return this.readGameData(gameId, async (reader) => reader.game)
        const cacheKey = GameCacheKeys.game(gameId)

        const getGame = async () => {
            const doc = this.games.doc(gameId)
            try {
                const game = (await this.readDocument(doc)).data()
                this.recordRead('game')
                return game && withHostFields(game)
            } catch (error) {
                this.handleError(error, gameId)
            }
        }

        const cachedGame = await this.cacheService.cachingGet<Game>(cacheKey, getGame)
        if (!cachedGame) {
            return undefined
        }

        return this.normalizeGame(cachedGame)
    }

    async findGamesById(ids: string[]): Promise<Game[]> {
        const cacheKeys = ids.map((id) => GameCacheKeys.game(id))

        // Store the key -> id relationship for later use
        const idsForKeys = new Map<string, string>()
        ids.forEach((id, index) => {
            idsForKeys.set(cacheKeys[index], id)
        })

        const getGames = async (cacheKeys: string[]): Promise<(Game | undefined)[]> => {
            try {
                const docIds = cacheKeys.map((key) => this.games.doc(idsForKeys.get(key)!))
                const querySnapshot = await this.readAll(docIds)
                this.recordRead('game', querySnapshot.length)

                return querySnapshot.map((doc) => {
                    const game = doc.data()
                    return game && withHostFields(game)
                })
            } catch (error) {
                this.handleError(error, ids.join(','))
            }
        }

        const games = await this.cacheService.cachingGetMulti<Game>(cacheKeys, getGames)

        return games.filter((game) => game !== undefined).map((game) => this.normalizeGame(game))
    }
    async hasCachedActiveGames(user: User): Promise<boolean> {
        const category = GameStatusCategory.Active
        const cacheKey = GameCacheKeys.userList(user.id, category)
        const { value, cached } = await this.cacheService.cacheGet(cacheKey)
        return cached && (value as string[]).length > 0
    }

    async findGameHistory(user: User, before?: GameHistoryCursor): Promise<GameHistoryPage> {
        return this.readFinishedGamesView({
            guard: GameCacheKeys.finishedGamesGeneration(user.id, before !== undefined),
            key: GameCacheKeys.historyPage(user.id, JSON.stringify(before ?? null)),
            forSeconds: HISTORY_PAGE_CACHE_SECONDS,
            query: () => this.queryGameHistory(user, before),
            restore: (page) => ({
                ...page,
                games: page.games.map((game) => this.normalizeGame(game))
            })
        })
    }

    async findGameStats(user: User): Promise<UserGameStats> {
        return this.readFinishedGamesView({
            guard: GameCacheKeys.finishedGamesGeneration(user.id),
            key: GameCacheKeys.stats(user.id),
            forSeconds: GAME_STATS_CACHE_SECONDS,
            query: async () => {
                const snapshot = await this.readQuery(this.finishedGames(user))
                this.recordRead('game', Math.max(1, snapshot.size))
                return summarizeUserGames(
                    snapshot.docs.map((document) => this.normalizeGame(document.data())),
                    user.id
                )
            }
        })
    }

    private async readFinishedGamesView<T>({
        guard,
        key,
        forSeconds,
        query,
        restore
    }: {
        guard: string
        key: string
        forSeconds: number
        query: () => Promise<T>
        restore?: (cached: T) => T
    }): Promise<T> {
        const generation = await this.currentGeneration(guard)
        return this.cacheService.readConsistently({
            keys: [guard],
            read: async () => {
                const current = await this.cacheService.get<string>(guard)
                if (!current.cached || current.value !== generation) return query()
                const cached = await this.cacheService.get<{ generation: string; value: T }>(key)
                if (cached.cached && cached.value?.generation === generation)
                    return restore ? restore(cached.value.value) : cached.value.value
                const value = await query()
                await this.cacheService
                    .set(key, { generation, value }, forSeconds)
                    .catch((error) => {
                        console.error('Finished games view cache fill failed', error)
                    })
                return value
            },
            fallback: query
        })
    }

    private async currentGeneration(key: string): Promise<string> {
        const cached = await this.cacheService.get<string>(key)
        if (cached.cached && cached.value) return cached.value
        const lock = await this.cacheService.acquireReadLock({ key, value: cached.value })
        const generation = nanoid()
        await this.cacheService.cacheSet(key, generation, lock)
        return generation
    }

    private finishedGames(user: User) {
        return this.games
            .where('userIds', 'array-contains', user.id)
            .where('status', '==', GameStatus.Finished)
            .orderBy('finishedAt', 'desc')
            .orderBy(FieldPath.documentId(), 'desc')
    }

    private async queryGameHistory(
        user: User,
        before?: GameHistoryCursor
    ): Promise<GameHistoryPage> {
        let query = this.finishedGames(user)
        if (before) query = query.startAfter(new Date(before.time), before.id)
        const snapshot = await this.readQuery(query.limit(26))
        this.recordRead('game', Math.max(1, snapshot.size))
        const games = snapshot.docs
            .slice(0, 25)
            .map((document) => this.normalizeGame(document.data()))
        const last = games.at(-1)
        if (snapshot.size <= 25 || !last) return { games }
        assertExists(last.finishedAt, 'Finished games require a completion timestamp')
        return {
            games,
            nextCursor: JSON.stringify({ time: last.finishedAt.getTime(), id: last.id })
        }
    }

    // It would be nice to make the caching a little less manual here
    async findGamesForUser(user: User, category: GameStatusCategory): Promise<Game[]> {
        const cacheKey = GameCacheKeys.userList(user.id, category)
        const { value, cached } = await this.cacheService.cacheGet(cacheKey)
        if (cached) {
            return this.findGamesById(value as string[])
        }

        const lockValue = await this.cacheService.acquireReadLock({
            key: cacheKey,
            value: value
        })

        let query = this.games.where('userIds', 'array-contains', user.id)
        if (category) {
            const statuses = getGameStatusesForCategory(category)
            if (statuses.length === 1) {
                query = query.where('status', '==', statuses[0])
            } else {
                query = query.where('status', 'in', statuses)
            }
        }

        try {
            const querySnapshot = await this.readQuery(query)
            const games = querySnapshot.docs.map((doc) => this.normalizeGame(doc.data()))
            this.recordRead('game', games.length)

            const ids = games.map((game) => game.id)
            this.cacheService.cacheSet(cacheKey, ids, lockValue).catch((error) => {
                console.error('Failed to update cache', error)
            })

            return games
        } catch (error) {
            this.handleError(error, user.id)
        }
    }

    async findOpenGamesForTitle(titleId: string): Promise<Game[]> {
        const cacheKey = GameCacheKeys.publicList(titleId)
        const { value, cached } = await this.cacheService.cacheGet(cacheKey)
        if (cached) {
            return this.findGamesById(value as string[])
        }

        const lockValue = await this.cacheService.acquireReadLock({
            key: cacheKey,
            value: value
        })

        const query = this.games
            .where('typeId', '==', titleId)
            .where('isPublic', '==', true)
            .where('status', '==', GameStatus.WaitingForPlayers)

        try {
            const querySnapshot = await this.readQuery(query)
            const found = querySnapshot.docs.map((doc) => this.normalizeGame(doc.data()))
            this.recordRead('game', found.length)
            const games = found.filter(isListedPublicGame)

            const ids = games.map((game) => game.id)
            this.cacheService.cacheSet(cacheKey, ids, lockValue).catch((error) => {
                console.error('Failed to update cache', error)
            })

            return games
        } catch (error) {
            this.handleError(error, titleId)
        }
    }

    async findActiveGamesForTitle(titleId: string): Promise<Game[]> {
        const query = this.games
            .where('typeId', '==', titleId)
            .where('status', 'in', getGameStatusesForCategory(GameStatusCategory.Active))

        try {
            const querySnapshot = await this.readQuery(query)
            const games = querySnapshot.docs.map((doc) => this.normalizeGame(doc.data()))
            this.recordRead('game', games.length)
            return games
        } catch (error) {
            this.handleError(error, titleId)
        }
    }

    async findTitleActivity(titleId: string): Promise<TitleActivity> {
        if (!this.titleActivity) throw new ActivityUnavailableError(titleId)
        const { inProgress, recentlyFinished } = await this.titleActivity.read(
            titleId,
            this.activitySource(this.titleActivity.scope)
        )
        return {
            inProgress: inProgress.map((game) => this.normalizeStoredGameConfig(game)),
            recentlyFinished: recentlyFinished.map((game) => this.normalizeStoredGameConfig(game))
        }
    }

    async findSeriesActivity(seriesId: string): Promise<SeriesActivity> {
        if (!this.seriesActivity) throw new ActivityUnavailableError(seriesId)
        const activity = await this.seriesActivity.read(
            seriesId,
            this.activitySource(this.seriesActivity.scope)
        )
        return {
            open: activity.open.map((game) => this.normalizeStoredGameConfig(game)),
            inProgress: activity.inProgress.map((game) => this.normalizeStoredGameConfig(game)),
            recentlyFinished: activity.recentlyFinished.map((game) =>
                this.normalizeStoredGameConfig(game)
            )
        }
    }

    async findLobbyRevision(scope: LobbyScope): Promise<ActivityRevision> {
        const { cache, scopeId, source } = this.lobbyCache(scope)
        return cache.revision(scopeId, source)
    }

    async findLobbyListings(
        scope: LobbyScope,
        options: LobbyListingsRequest
    ): Promise<LobbyListings> {
        const { cache, scopeId, source } = this.lobbyCache(scope)
        const { listings, open } = await cache.listings(scopeId, source, options)
        return { listings, open: open.map((game) => this.normalizeStoredGameConfig(game)) }
    }

    async findLobbyCards(
        scope: LobbyScope,
        list: LobbyList,
        gameIds: string[],
        build: string
    ): Promise<Game[]> {
        const { cache, scopeId, source } = this.lobbyCache(scope)
        const games = await cache.cards(scopeId, source, list, gameIds, build)
        return games.map((game) => this.normalizeStoredGameConfig(game))
    }

    private lobbyCache(scope: LobbyScope) {
        const cache = scope.kind === 'site' ? this.siteActivity : this.seriesActivity
        const scopeId = scope.kind === 'site' ? SITE_ACTIVITY_ID : scope.seriesId
        if (!cache) throw new ActivityUnavailableError(scopeId)
        return { cache, scopeId, source: this.activitySource(cache.scope) }
    }

    private activitySource({ name: label, gameField }: ActivityScope): ActivitySource {
        const publicGames = (value: string, status: GameStatus) =>
            (gameField ? this.games.where(gameField, '==', value) : this.games)
                .where('isPublic', '==', true)
                .where('status', '==', status)
        return {
            findOpenCandidates: (value) =>
                this.readGames(publicGames(value, GameStatus.WaitingForPlayers), `${label}Open`),
            findInProgressCandidates: (value) =>
                this.readGames(publicGames(value, GameStatus.Started), `${label}InProgress`),
            findFinishedCandidates: (value, after, limit) => {
                let query = publicGames(value, GameStatus.Finished)
                    .orderBy('finishedAt', 'desc')
                    .orderBy(FieldPath.documentId(), 'desc')
                if (after) {
                    assertExists(after.finishedAt, 'Finished games require a completion timestamp')
                    query = query.startAfter(after.finishedAt, after.id)
                }
                return this.readGames(query.limit(limit), `${label}Finished`)
            }
        }
    }

    async findTitleGames(
        titleId: string,
        afterGameId: string | undefined,
        limit: number
    ): Promise<Game[]> {
        return this.readPageById(
            this.games.where('typeId', '==', titleId),
            afterGameId,
            limit,
            'titleGames'
        )
    }

    private readPageById(
        query: Query<Game>,
        afterGameId: string | undefined,
        limit: number,
        label: string
    ): Promise<Game[]> {
        let page = query.orderBy(FieldPath.documentId())
        if (afterGameId) page = page.startAfter(afterGameId)
        return this.readGames(page.limit(limit), label)
    }

    async hasGamesForUser(userId: string): Promise<boolean> {
        const snapshot = await this.readQuery(
            this.games.where('userIds', 'array-contains', userId).limit(1)
        )
        this.recordRead('game')
        return !snapshot.empty
    }

    // Every Game in play: a Game nobody has moved in has no lastActionAt to query a range on.
    async findStartedGames(): Promise<Game[]> {
        return this.readGames(this.games.where('status', '==', GameStatus.Started), 'started')
    }

    async findFinishedGames(afterGameId: string | undefined, limit: number): Promise<Game[]> {
        return this.readPageById(
            this.games.where('status', '==', GameStatus.Finished),
            afterGameId,
            limit,
            afterGameId ?? 'finished'
        )
    }

    async findGamesWithTimestampIn(field: GameTimestampField, window: TimeWindow): Promise<Game[]> {
        return this.readGames(
            this.games.where(field, '>=', window.start).where(field, '<', window.end),
            field
        )
    }

    async findGamesInPlayDuring(window: TimeWindow): Promise<Game[]> {
        return this.readGames(
            this.games
                .where('lastActionAt', '>=', window.start)
                .where('startedAt', '<', window.end),
            'inPlay'
        )
    }

    async findEarliestGameCreatedAt(): Promise<Date | undefined> {
        const [earliest] = await this.readGames(
            this.games.orderBy('createdAt').limit(1),
            'earliest'
        )
        return earliest?.createdAt
    }

    async countGamesWithStatus(status: GameStatus): Promise<number> {
        return this.countQuery(this.games.where('status', '==', status), status)
    }

    async countStartedGamesQuietSince(lastActionBefore: Date): Promise<number> {
        return this.countQuery(
            this.games
                .where('status', '==', GameStatus.Started)
                .where('lastActionAt', '<', lastActionBefore),
            'quiet'
        )
    }

    async findPlayActionsDuring(game: Game, window: TimeWindow): Promise<PlayActions> {
        const actionChunkSize: unknown = Reflect.get(game, 'actionChunkSize')
        assert(typeof actionChunkSize === 'number', 'Stored games record their action chunk size')
        try {
            return actionChunkSize
                ? await this.findChunkedPlayActions(game.id, actionChunkSize, window.start)
                : await this.findLegacyPlayActions(game.id, window)
        } catch (error) {
            this.handleError(error, game.id)
        }
    }

    private async findChunkedPlayActions(
        gameId: string,
        actionChunkSize: number,
        start: Date
    ): Promise<PlayActions> {
        const collection = this.getActionChunkCollection(gameId)
        const snapshot = await this.readQuery(collection.where('updatedAt', '>=', start))
        this.recordRead('actionChunk', Math.max(1, snapshot.size))
        const chunks = snapshot.docs
            .map((document) => this.convertActionChunk(document.data()))
            .sort((a, b) => a.startIndex - b.startIndex)
        let actions = chunks.flatMap((chunk) => chunk.actions)
        let firstChunk = chunks.length ? Math.floor(chunks[0].startIndex / actionChunkSize) : 0
        while (firstChunk > 0 && this.lacksTurnStartBefore(actions, start)) {
            firstChunk -= 1
            const [earlier] = await this.getActionChunksById({
                actionChunkCollection: collection,
                chunkIds: [this.chunkIdForChunkNumber(firstChunk, gameId)]
            })
            assertExists(earlier, `Action chunk ${firstChunk} of game ${gameId} is missing`)
            actions = [...earlier.actions, ...actions]
        }
        return { actions, includesFirstAction: actions[0]?.index === 0 }
    }

    private async findLegacyPlayActions(gameId: string, window: TimeWindow): Promise<PlayActions> {
        const collection = this.getActionCollection(gameId)
        const during = await this.readQuery(
            collection.where('createdAt', '>=', window.start).where('createdAt', '<', window.end)
        )
        const actions = during.docs
            .map((document) => this.convertGameAction(document.data()))
            .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
        const firstIndex = actions[0]?.index ?? 0
        const earlier = await this.readQuery(
            collection
                .where('index', '<', firstIndex)
                .orderBy('index', 'desc')
                .limit(LEGACY_EARLIER_ACTIONS)
        )
        this.recordRead('action', Math.max(1, during.size) + Math.max(1, earlier.size))
        const earlierActions = earlier.docs
            .map((document) => this.convertGameAction(document.data()))
            .reverse()
        return {
            actions: [...earlierActions, ...actions],
            includesFirstAction: earlier.size < LEGACY_EARLIER_ACTIONS
        }
    }

    private lacksTurnStartBefore(actions: GameAction[], start: Date): boolean {
        const firstDuring = actions.findIndex(
            (action) => action.createdAt !== undefined && action.createdAt >= start
        )
        if (firstDuring === -1) return false
        return !actions.slice(0, firstDuring).some((action) => action.source === ActionSource.User)
    }

    private async readGames(query: Query<Game>, label: string): Promise<Game[]> {
        try {
            const snapshot = await this.readQuery(query)
            this.recordRead('game', Math.max(1, snapshot.size))
            return snapshot.docs.map((document) => this.normalizeGame(document.data()))
        } catch (error) {
            this.handleError(error, label)
        }
    }

    private async countQuery(query: Query<Game>, label: string): Promise<number> {
        try {
            const snapshot = await query.count().get()
            this.recordRead('gameCount')
            return snapshot.data().count
        } catch (error) {
            this.handleError(error, label)
        }
    }

    async readStateFromStorage(gameId: string): Promise<GameState | undefined> {
        try {
            return await this.getGameState(gameId)
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    async recordFinalScores({
        gameId,
        finishedAt,
        finalScores
    }: {
        gameId: string
        finishedAt: Date
        finalScores: Record<string, number>
    }): Promise<boolean> {
        return this.updateGameFieldsIf(gameId, (existing) =>
            existing.status === GameStatus.Finished &&
            existing.finalScores === undefined &&
            existing.finishedAt?.getTime() === finishedAt.getTime()
                ? { finalScores }
                : undefined
        )
    }

    async recordGameSeries(gameId: string, series: string): Promise<boolean> {
        return this.updateGameFieldsIf(gameId, (existing) =>
            existing.series === series ? undefined : { series }
        )
    }

    private async updateGameFieldsIf(
        gameId: string,
        fieldsFor: (existing: Game) => Pick<Partial<Game>, 'finalScores' | 'series'> | undefined
    ): Promise<boolean> {
        try {
            const updated = await this.cacheService.lockWhileWriting(
                [GameCacheKeys.game(gameId), GameCacheKeys.revision(gameId)],
                async (locks) =>
                    this.runTransaction(async (transaction) => {
                        const existingGame = (
                            await this.readDocument(this.games.doc(gameId), transaction)
                        ).data()
                        this.recordRead('game')
                        const fields = existingGame && fieldsFor(existingGame)
                        if (!existingGame || !fields) return undefined
                        const updatedGame = { ...existingGame, ...fields }
                        await this.protectChangedLists(locks, existingGame, updatedGame)
                        transaction.update(this.games.doc(gameId), fields)
                        return { existingGame, updatedGame }
                    })
            )
            if (!updated) return false
            await this.recordActivity(updated.existingGame, updated.updatedGame)
            return true
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    @Timed('store.addActionsToGame')
    async addActionsToGame({
        game,
        actions,
        state,
        validator,
        replayContext,
        plans,
        replacing
    }: {
        game: Game
        actions: GameAction[]
        state: GameState
        validator: ActionUpdateValidator
        replayContext?: ActionReplayContext
        plans?: PlanCommit
        replacing?: ReplacedActions
    }): Promise<{
        storedActions: GameAction[]
        updatedGame: Game
        relatedActions: GameAction[]
        priorState: GameState
        replayUpdates: ReplayPlayerUpdate[]
        planChange?: PlanChange
    }> {
        const gameId = game.id

        const actionCollection = this.getActionCollection(gameId)
        const actionChunkCollection = this.getActionChunkCollection(gameId)

        const transactionBody = async (
            transaction: Transaction,
            locks: CacheWriteLocks
        ): Promise<{
            storedActions: GameAction[]
            updatedGame: Game
            relatedActions: GameAction[]
            priorState: GameState
            replayUpdates: ReplayPlayerUpdate[]
            planChange?: PlanChange
            existingGame: Game
        }> => {
            const storedActions = actions.map((action) => structuredClone(action)) as StoredAction[]

            const [storedGame, existingState] = await this.readGameAndState(gameId, transaction)
            const existingGame = storedGame as StoredGame

            if (!existingGame) {
                throw new NotFoundError({ type: 'Game', id: gameId })
            }

            if (!existingState) {
                throw new NotFoundError({ type: 'GameState', id: gameId })
            }

            const gameUpdates = <Partial<Game>>{}
            const relatedActions: GameAction[] = []
            if (validator) {
                switch (
                    await validator(
                        existingGame,
                        existingState,
                        state,
                        storedActions,
                        gameUpdates,
                        relatedActions
                    )
                ) {
                    case UpdateValidationResult.Cancel:
                        return {
                            storedActions: [],
                            updatedGame: existingGame,
                            relatedActions,
                            priorState: existingState,
                            replayUpdates: [],
                            existingGame
                        }
                }
            }

            let existingChunks = undefined
            if (replacing) {
                assertTournamentUndoAllowed(existingGame)
                assertUndoActionStorageSupported(existingGame.actionChunkSize)
            }
            if (existingGame.actionChunkSize) {
                const undone = (replacing?.undone ?? []).map((action) => structuredClone(action))
                const redone = (replacing?.redone ?? []).map((action) => structuredClone(action))
                existingChunks = await this.getChunksForActions(
                    [...undone, ...redone, ...storedActions],
                    actionChunkCollection,
                    transaction,
                    existingGame.actionChunkSize
                )
                this.takeActionsFromChunks(undone, existingChunks, existingGame)
                this.addActionsToChunks(
                    [...redone, ...storedActions],
                    existingChunks,
                    existingGame.actionChunkSize
                )
            }

            const updateDate = new Date()
            const replayChange = await this.planReplayChange(
                existingGame,
                transaction,
                (metadata, seats) => {
                    const added = {
                        metadata,
                        seats,
                        actions: plans
                            ? plans.keeper.withoutHostPlanning(storedActions)
                            : storedActions,
                        context: replayContext,
                        midTurnStepIds: plans?.midTurnStepIds,
                        gameEnded: state.result !== undefined,
                        moment: { actionCount: state.actionCount, now: updateDate }
                    }
                    return replacing
                        ? replayPlanForReplacement({ ...added, replacing })
                        : replayPlanForActions(added)
                }
            )
            const planChange = await this.changePlans(transaction, {
                game: existingGame,
                state,
                plans,
                now: updateDate
            })

            const updatedGame = structuredClone(existingGame)
            gameUpdates.updatedAt = updateDate
            if (movesPlay(storedActions)) gameUpdates.lastActionAt = gameUpdates.updatedAt
            this.recordTurnStarts(existingGame, gameUpdates, updateDate)

            if (existingState.result !== state.result) {
                if (state.result) {
                    gameUpdates.status = GameStatus.Finished
                    gameUpdates.finishedAt = new Date()
                    gameUpdates.result = state.result
                    gameUpdates.canContinue = state.canContinue
                    gameUpdates.winningPlayerIds = state.winningPlayerIds
                    gameUpdates.everFinished = true
                } else {
                    Object.assign(gameUpdates, this.reopenedGameFields())
                }
            }

            Object.assign(updatedGame, gameUpdates)
            updatedGame.state = state
            if (!existingState.result && state.result && existingGame.tournament) {
                validateGameResult(state)
                if (state.result === GameResult.Abandoned)
                    await this.releaseTournamentTable(
                        transaction,
                        locks,
                        existingGame.tournament,
                        'void',
                        updateDate.getTime()
                    )
                else
                    await this.finishTournamentTable(
                        transaction,
                        locks,
                        updatedGame,
                        updateDate.getTime()
                    )
            }

            await this.protectChangedLists(locks, existingGame, updatedGame)

            storedActions.forEach((action) => {
                action.createdAt = updateDate
                action.updatedAt = updateDate
            })

            if (!existingGame.actionChunkSize) {
                storedActions.forEach((action) => {
                    transaction.create(actionCollection.doc(action.id), action)
                })
            } else if (existingChunks) {
                for (const chunk of existingChunks) {
                    chunk.updatedAt = updateDate
                    if (!chunk.createdAt) {
                        chunk.createdAt = updateDate
                        transaction.create(actionChunkCollection.doc(chunk.id), chunk)
                    } else {
                        transaction.set(actionChunkCollection.doc(chunk.id), chunk)
                    }
                }
            }

            const replayUpdates = this.writeGameAndState(transaction, {
                gameUpdates,
                updatedGame,
                replayChange,
                planChange,
                state
            })

            return {
                storedActions,
                updatedGame,
                relatedActions,
                priorState: existingState,
                replayUpdates,
                planChange,
                existingGame
            }
        }

        try {
            const { existingGame, ...added } = await this.writeGame(
                gameId,
                GameCacheKeys.gameWrite(gameId),
                async (locks) =>
                    this.runTransaction((transaction) => transactionBody(transaction, locks))
            )
            this.normalizeStoredGameConfig(added.updatedGame)
            if (added.storedActions.length)
                await this.recordActivity(existingGame, added.updatedGame)
            return added
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    private async finishTournamentTable(
        transaction: Transaction,
        locks: CacheWriteLocks,
        game: Game,
        now: number
    ): Promise<void> {
        const reference = game.tournament
        assertExists(reference, 'Tournament reference is required')
        await this.updateTournamentTable(transaction, locks, reference, now, (data, stage) => {
            const dispatch = stage.dispatch
            assertExists(dispatch, 'Finished table has no dispatch')
            const removed = game.players.some(
                (player) =>
                    player.userId &&
                    data.entrants[tournamentEntrantIndex(data, player.userId)]?.withdrawn
            )
            if (removed) {
                // A withdrawn player's Game never counts, even if it was finished afterwards.
                ;(dispatch.voided ??= []).push(reference.tableId)
                return
            }
            stage.standings ??= createTournamentStandings(data)
            applyTournamentGameScore(data, stage.standings, game, { finalScores: game.finalScores })
            dispatch.finished.push(reference.tableId)
        })
    }

    /**
     * Ends a Tournament Game that will never count, with an Abandoned result and no winners, and
     * either voids its Table or returns the Table to dispatch for a fresh attempt.
     */
    async voidTournamentGame(gameId: string, outcome: TournamentTableRelease): Promise<Game> {
        const found = await this.findGameById(gameId, false)
        assertExists(found?.tournament, 'Tournament game not found')
        const reference = found.tournament
        try {
            const voided: { game: Game; updated?: Game } = await this.writeGame(
                gameId,
                [
                    ...GameCacheKeys.gameWrite(gameId),
                    this.tournamentCacheKeys.key('event', reference.tournamentId),
                    this.tournamentCacheKeys.key('games', reference.tournamentId)
                ],
                async (locks) =>
                    this.runTransaction(async (transaction) => {
                        const [game, state] = await this.readGameAndState(gameId, transaction)
                        assertExists(game, 'Tournament game not found')
                        assertExists(state, 'Tournament game state not found')
                        if (game.status !== GameStatus.Started) return { game }
                        const now = new Date()
                        const updates: Partial<Game> = {
                            status: GameStatus.Finished,
                            result: GameResult.Abandoned,
                            winningPlayerIds: [],
                            activePlayerIds: [],
                            finishedAt: now,
                            updatedAt: now,
                            // A finished Tournament Game is final, so no open vote could pass.
                            vote: undefined
                        }
                        this.recordTurnStarts(game, updates, now)
                        const updated = { ...structuredClone(game), ...updates }
                        await this.releaseTournamentTable(
                            transaction,
                            locks,
                            reference,
                            outcome,
                            now.getTime()
                        )
                        await this.protectChangedLists(locks, game, updated)
                        transaction.update(
                            this.games.doc(gameId),
                            this.createGameUpdateDocument(updates, updated)
                        )
                        transaction.set(this.getStateCollection(gameId).doc(gameId), {
                            ...state,
                            result: GameResult.Abandoned,
                            winningPlayerIds: [],
                            activePlayerIds: []
                        })
                        return { game, updated }
                    })
            )
            if (!voided.updated) return this.normalizeStoredGameConfig(voided.game)
            this.normalizeStoredGameConfig(voided.updated)
            await this.recordActivity(voided.game, voided.updated)
            return voided.updated
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    async renamePlayer({
        gameId,
        userId,
        name
    }: {
        gameId: string
        userId: string
        name: string
    }): Promise<Game> {
        return this.rewriteSeats(gameId, (game) =>
            playersWithRenamedSeat(game.players, userId, name)
        )
    }

    async anonymizePlayer({ gameId, userId }: { gameId: string; userId: string }): Promise<Game> {
        return this.rewriteSeats(gameId, (game) => playersWithDeletedAccount(game.players, userId))
    }

    /** Seats a Substitute's account in place of any earlier account of their place. */
    async replaceTournamentSeat({
        gameId,
        fromUserIds,
        toUserId,
        toName
    }: TournamentSeatHandover): Promise<Game> {
        return this.rewriteSeats(gameId, (game) => {
            assertExists(game.tournament, 'Tournament game not found')
            if (game.players.some((player) => player.userId === toUserId)) return undefined
            const players = game.players.map((player) =>
                player.userId && fromUserIds.includes(player.userId)
                    ? { ...player, userId: toUserId, name: toName }
                    : player
            )
            assert(
                players.some((player) => player.userId === toUserId),
                'The replaced place has no seat in this game'
            )
            return players
        })
    }

    private async rewriteSeats(
        gameId: string,
        rewrite: (game: Game) => Game['players'] | undefined
    ): Promise<Game> {
        const found = await this.findGameById(gameId, false)
        assertExists(found, 'Game not found')
        const cacheKeys = [
            ...GameCacheKeys.gameWrite(gameId),
            // Game links list the accounts seated at each Game.
            ...(found.tournament
                ? [this.tournamentCacheKeys.key('games', found.tournament.tournamentId)]
                : [])
        ]
        try {
            const rewritten: { game: Game; updated?: Game } = await this.writeGame(
                gameId,
                cacheKeys,
                async (locks) =>
                    this.runTransaction(async (transaction) => {
                        const game = (
                            await this.readDocument(this.games.doc(gameId), transaction)
                        ).data()
                        assertExists(game, 'Game not found')
                        const players = rewrite(game)
                        if (!players) return { game }
                        const updates: Partial<Game> = { players, updatedAt: new Date() }
                        const updated = { ...structuredClone(game), ...updates }
                        await this.protectChangedLists(locks, game, updated)
                        transaction.update(
                            this.games.doc(gameId),
                            this.createGameUpdateDocument(updates, updated)
                        )
                        return { game, updated }
                    })
            )
            if (!rewritten.updated) return this.normalizeStoredGameConfig(rewritten.game)
            this.normalizeStoredGameConfig(rewritten.updated)
            await this.recordActivity(rewritten.game, rewritten.updated)
            return rewritten.updated
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    private async releaseTournamentTable(
        transaction: Transaction,
        locks: CacheWriteLocks,
        reference: TournamentGameReference,
        outcome: TournamentTableRelease,
        now: number
    ): Promise<void> {
        await this.updateTournamentTable(transaction, locks, reference, now, (_data, stage) => {
            const dispatch = stage.dispatch
            assertExists(dispatch, 'Released table has no dispatch')
            if (outcome === 'void') (dispatch.voided ??= []).push(reference.tableId)
            else
                dispatch.attempts = {
                    ...dispatch.attempts,
                    [reference.tableId]: (reference.attempt ?? 1) + 1
                }
        })
    }

    /**
     * Settles the Table of a Game that has ended, in the same transaction: takes it out of
     * dispatch, applies the outcome, finishes the Tournament when nothing is left and wakes
     * dispatch otherwise. A Table already settled, or a Game from an earlier attempt, is ignored.
     */
    private async updateTournamentTable(
        transaction: Transaction,
        locks: CacheWriteLocks,
        reference: TournamentGameReference,
        now: number,
        settle: (tournament: Tournament, stage: Tournament['stages'][number]) => void
    ): Promise<void> {
        const data = await this.readTournament(transaction, reference.tournamentId)
        const stage = data.stages.find((stage) => stage.id === reference.stageId)
        assert(stage?.scheduleId === reference.scheduleId, 'Tournament schedule changed')
        const dispatch = stage.dispatch
        if (
            !dispatch ||
            reference.attempt !== dispatch.attempts?.[reference.tableId] ||
            dispatch.finished.includes(reference.tableId) ||
            dispatch.voided?.includes(reference.tableId)
        )
            return
        const listKeys = this.tournamentCacheKeys.lists(data)
        dispatch.active = dispatch.active.filter((id) => id !== reference.tableId)
        dispatch.reserved = dispatch.reserved.filter((id) => id !== reference.tableId)
        settle(data, stage)
        finalizeTournament(data, now)
        data.revision++
        data.updatedAt = now
        await locks.addKeys([
            this.tournamentCacheKeys.key('event', data.id),
            this.tournamentCacheKeys.key('games', data.id),
            ...listKeys,
            ...this.tournamentCacheKeys.lists(data)
        ])
        transaction.update(this.firestore.collection('tournaments').doc(data.id), {
            stages: data.stages,
            revision: data.revision,
            updatedAt: now,
            status: data.status,
            ...(data.finishedAt !== undefined ? { finishedAt: data.finishedAt } : {}),
            ...(data.status === 'finished'
                ? { nextTaskAt: FieldValue.delete(), paused: FieldValue.delete() }
                : !data.paused
                  ? { nextTaskAt: now }
                  : {})
        })
    }

    private chunkIdForChunkNumber(chunkNumber: number, gameId: string): string {
        return `chunk-${gameId}-${chunkNumber}`
    }

    private chunkIdForActionIndex(index: number, gameId: string, chunkSize: number): string {
        return this.chunkIdForChunkNumber(Math.floor(index / chunkSize), gameId)
    }

    private getChunkIdsForRange(
        startIndex: number,
        endIndex: number,
        gameId: string,
        chunkSize: number
    ): string[] {
        if (startIndex >= endIndex) {
            return []
        }

        const firstChunkNumber = Math.floor(startIndex / chunkSize)
        const lastChunkNumber = Math.floor((endIndex - 1) / chunkSize)
        const chunkIds: string[] = []
        for (let chunkNumber = firstChunkNumber; chunkNumber <= lastChunkNumber; chunkNumber++) {
            chunkIds.push(this.chunkIdForChunkNumber(chunkNumber, gameId))
        }
        return chunkIds
    }

    private async getChunksForActions(
        actions: GameAction[],
        collection: CollectionReference,
        transaction: Transaction,
        chunkSize: number
    ): Promise<ActionChunk[]> {
        const chunkIds = new Set<string>()
        for (const action of actions) {
            if (action.index === undefined) {
                throw new MissingRequiredFieldError({
                    type: 'GameAction',
                    id: action.id,
                    field: 'index'
                })
            }
            const chunkId = this.chunkIdForActionIndex(action.index, action.gameId, chunkSize)
            chunkIds.add(chunkId)
        }

        const chunkRefs = Array.from(chunkIds).map((chunkId) => collection.doc(chunkId))
        this.recordRead('actionChunk', chunkRefs.length)
        return (await this.readAll(chunkRefs, transaction))
            .map((doc) => doc.data())
            .filter((data) => data !== undefined) as ActionChunk[]
    }

    private takeActionsFromChunks(
        actions: GameAction[],
        chunks: ActionChunk[],
        { id, actionChunkSize }: StoredGame
    ): StoredAction[] {
        assertUndoActionStorageSupported(actionChunkSize)
        const taken = this.removeActionsFromChunks(actions, chunks, actionChunkSize)
        if (taken.length !== actions.length) {
            console.log('Some actions were not found when trying to undo')
            throw new NotFoundError({ type: 'GameAction', id })
        }
        return taken
    }

    private removeActionsFromChunks(
        actions: GameAction[],
        chunks: ActionChunk[],
        chunkSize: number
    ): StoredAction[] {
        const chunkMap = new Map<string, ActionChunk>()
        chunks.forEach((chunk) => chunkMap.set(chunk.id, chunk))

        const sortedActions = actions.toSorted((a, b) => (b.index ?? 0) - (a.index ?? 0))
        const result: StoredAction[] = []

        for (const action of sortedActions) {
            if (action.index === undefined) {
                throw new MissingRequiredFieldError({
                    type: 'GameAction',
                    id: action.id,
                    field: 'index'
                })
            }

            const chunkId = this.chunkIdForActionIndex(action.index, action.gameId, chunkSize)
            const chunk = chunkMap.get(chunkId)

            if (!chunk) {
                throw new NotFoundError({ type: 'ActionChunk', id: chunkId })
            }

            const chunkIndex = action.index % chunkSize
            const chunkAction = chunk.actions[chunkIndex]
            if (chunkAction?.id === action.id) {
                chunk.actions.splice(chunkIndex, 1)
                result.push(chunkAction as StoredAction)
                chunk.endIndex -= 1
            }
        }

        return result
    }

    private addActionsToChunks(actions: GameAction[], chunks: ActionChunk[], chunkSize: number) {
        const sortedActions = actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0))
        const chunkMap = new Map<string, ActionChunk>()
        chunks.forEach((chunk) => chunkMap.set(chunk.id, chunk))

        for (const action of sortedActions) {
            if (action.index === undefined) {
                throw new MissingRequiredFieldError({
                    type: 'GameAction',
                    id: action.id,
                    field: 'index'
                })
            }

            const chunkId = this.chunkIdForActionIndex(action.index!, action.gameId, chunkSize)
            const chunk = chunkMap.get(chunkId)

            if (chunk) {
                if (chunk.endIndex !== action.index) {
                    throw new Error('Action index is not contiguous')
                }
                chunk.actions.push(action)
                chunk.endIndex += 1
            } else {
                const newChunk: ActionChunk = {
                    id: chunkId,
                    gameId: action.gameId,
                    startIndex: action.index,
                    endIndex: action.index + 1,
                    actions: [action]
                }
                chunks.push(newChunk)
                chunkMap.set(chunkId, newChunk)
            }
        }
    }

    @Timed('store.undoActionsFromGame')
    async undoActionsFromGame({
        gameId,
        actions,
        redoneActions,
        state,
        validator,
        replay,
        plans
    }: {
        gameId: string
        actions: GameAction[]
        redoneActions: GameAction[]
        state: GameState
        validator: ActionUndoValidator
        replay?: ReplayReversal
        plans?: PlanCommit
    }): Promise<{
        undoneActions: GameAction[]
        updatedGame: Game
        redoneActions: GameAction[]
        priorState: GameState
        replayUpdates: ReplayPlayerUpdate[]
        planChange?: PlanChange
    }> {
        const storedActions = actions.map((action) => structuredClone(action)) as StoredAction[]
        const storedRedoneActions = redoneActions.map((action) =>
            structuredClone(action)
        ) as StoredAction[]

        const actionChunkCollection = this.getActionChunkCollection(gameId)

        const transactionBody = async (
            transaction: Transaction,
            locks: CacheWriteLocks
        ): Promise<{
            undoneActions: GameAction[]
            updatedGame: Game
            redoneActions: GameAction[]
            priorState: GameState
            replayUpdates: ReplayPlayerUpdate[]
            planChange?: PlanChange
            existingGame: Game
        }> => {
            const [storedGame, existingState] = await this.readGameAndState(gameId, transaction)
            const existingGame = storedGame as StoredGame
            if (!existingGame) {
                throw new NotFoundError({ type: 'Game', id: gameId })
            }
            assertTournamentUndoAllowed(existingGame)
            assertUndoActionStorageSupported(existingGame.actionChunkSize)

            if (!existingState) {
                throw new NotFoundError({ type: 'GameState', id: gameId })
            }

            const existingChunks = await this.getChunksForActions(
                storedActions,
                actionChunkCollection,
                transaction,
                existingGame.actionChunkSize
            )
            const existingActions = this.takeActionsFromChunks(
                storedActions,
                existingChunks,
                existingGame
            )

            const gameUpdates = <Partial<Game>>{}
            if (validator) {
                switch (
                    await validator(
                        existingGame,
                        existingState,
                        existingActions,
                        state,
                        gameUpdates
                    )
                ) {
                    case UpdateValidationResult.Cancel:
                        return {
                            undoneActions: [],
                            updatedGame: existingGame,
                            redoneActions: [],
                            priorState: existingState,
                            replayUpdates: [],
                            existingGame
                        }
                }
            }

            const moment = { actionCount: state.actionCount, now: new Date() }
            const replayChange =
                replay &&
                (await this.planReplayChange(existingGame, transaction, (metadata, seats) =>
                    replayPlanForUndo({ metadata, seats, ...replay, moment })
                ))
            const planChange = await this.changePlans(transaction, {
                game: existingGame,
                state,
                plans,
                now: moment.now
            })

            const updatedGame = structuredClone(existingGame) as Game
            gameUpdates.updatedAt = new Date()
            gameUpdates.lastActionAt = gameUpdates.updatedAt
            this.recordTurnStarts(existingGame, gameUpdates, gameUpdates.updatedAt)

            if (existingState.result !== state.result && !state.result) {
                Object.assign(gameUpdates, this.reopenedGameFields())
            }

            Object.assign(updatedGame, gameUpdates)
            updatedGame.state = state
            await this.protectChangedLists(locks, existingGame, updatedGame)

            this.addActionsToChunks(
                storedRedoneActions,
                existingChunks,
                existingGame.actionChunkSize
            )
            // Update chunks
            const updateDate = new Date()
            for (const chunk of existingChunks) {
                chunk.updatedAt = updateDate
                if (!chunk.createdAt) {
                    chunk.createdAt = updateDate
                    transaction.create(actionChunkCollection.doc(chunk.id), chunk)
                } else {
                    transaction.set(actionChunkCollection.doc(chunk.id), chunk)
                }
            }

            const replayUpdates = this.writeGameAndState(transaction, {
                gameUpdates,
                updatedGame,
                replayChange,
                planChange,
                state
            })

            return {
                undoneActions: existingActions,
                updatedGame,
                redoneActions,
                priorState: existingState,
                replayUpdates,
                planChange,
                existingGame
            }
        }

        try {
            const { existingGame, ...undone } = await this.writeGame(
                gameId,
                GameCacheKeys.gameWrite(gameId),
                async (locks) =>
                    this.runTransaction((transaction) => transactionBody(transaction, locks))
            )
            this.normalizeStoredGameConfig(undone.updatedGame)
            if (undone.undoneActions.length)
                await this.recordActivity(existingGame, undone.updatedGame)
            return undone
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    @Timed('store.editPlayerReplay')
    async editPlayerReplay({
        gameId,
        playerId,
        userId,
        expectedRevision,
        edit
    }: {
        gameId: string
        playerId: string
        userId: string
        expectedRevision: number
        edit: ReplayEdit
    }): Promise<ReplayEditResult> {
        try {
            return await this.writeGame(
                gameId,
                [GameCacheKeys.game(gameId), GameCacheKeys.revision(gameId)],
                async () =>
                    this.runTransaction(async (transaction) => {
                        const existingGame = (
                            await this.readDocument(this.games.doc(gameId), transaction)
                        ).data()
                        this.recordRead('game')
                        if (!existingGame) throw new NotFoundError({ type: 'Game', id: gameId })
                        const plan = replayPlanForEdit({
                            metadata: replayMetadataOf(existingGame),
                            seats: this.replaySeats(existingGame),
                            playerId,
                            userId,
                            expectedRevision,
                            edit,
                            now: new Date()
                        })
                        const { change, ...result } = plan.finish(
                            await this.readReplayDocuments(gameId, plan.reads, transaction)
                        )
                        if (change) {
                            const gameDocument: DocumentData = {}
                            this.writeReplayChange(transaction, gameId, change, gameDocument)
                            transaction.update(this.games.doc(gameId), gameDocument)
                        }
                        return result
                    })
            )
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    private async readPlayerReplay(
        game: Game,
        playerId: string,
        known: { actionCount: number; knownRevision?: number },
        transaction?: Transaction
    ): Promise<PlayerReplayRead> {
        const metadata = replayMetadataOf(game)
        const holder = game.hotseat
            ? undefined
            : validHolder(metadata, this.replaySeats(game), playerId, {
                  actionCount: known.actionCount,
                  now: new Date()
              })
        if (!holder) return { revision: metadata.epoch }
        if (known.knownRevision !== undefined && holder.revision <= known.knownRevision) {
            return { revision: holder.revision }
        }
        const document = (await this.readReplayDocuments(game.id, [playerId], transaction)).get(
            playerId
        )
        const state = playerReplayState(playerId, holder, document)
        if (state && document && document.revision <= holder.revision) {
            return { state, revision: holder.revision }
        }
        if (transaction) return { revision: holder.revision }
        // The cached game and the replay document were read either side of a write.
        return this.runTransaction(
            async (consistent) => {
                const current = (
                    await this.readDocument(this.games.doc(game.id), consistent)
                ).data()
                this.recordRead('game')
                if (!current) return { revision: metadata.epoch }
                return this.readPlayerReplay(current, playerId, known, consistent)
            },
            { readOnly: true }
        )
    }

    private async planReplayChange(
        game: Game,
        transaction: Transaction,
        plan: (
            metadata: GameReplayMetadata,
            seats: UserIdByPlayerId
        ) => ReplayLedgerPlan | undefined
    ): Promise<ReplayLedgerChange | undefined> {
        if (game.hotseat) return undefined
        const planned = plan(replayMetadataOf(game), this.replaySeats(game))
        if (!planned) return undefined
        return planned.finish(await this.readReplayDocuments(game.id, planned.reads, transaction))
    }

    private async readReplayDocuments(
        gameId: string,
        playerIds: readonly string[],
        transaction?: Transaction
    ): Promise<ReplayDocuments> {
        const documents = new Map<string, StoredPlayerReplay | undefined>()
        if (playerIds.length === 0) return documents
        const replays = this.getReplayCollection(gameId)
        const snapshots = await this.readAll(
            playerIds.map((playerId) => replays.doc(playerId)),
            transaction
        )
        this.recordRead('replay', snapshots.length)
        snapshots.forEach((snapshot, position) => {
            const data = snapshot.data()
            documents.set(playerIds[position], data ? storedReplay.decode(data) : undefined)
        })
        return documents
    }

    private writeGameAndState(
        transaction: Transaction,
        {
            gameUpdates,
            updatedGame,
            replayChange,
            planChange,
            state
        }: {
            gameUpdates: Partial<Game>
            updatedGame: Game
            replayChange: ReplayLedgerChange | undefined
            planChange: PlanChange | undefined
            state: GameState
        }
    ): ReplayPlayerUpdate[] {
        const gameId = updatedGame.id
        const gameDocument = this.createGameUpdateDocument(gameUpdates, updatedGame)
        const replayUpdates = this.writeReplayChange(
            transaction,
            gameId,
            replayChange,
            gameDocument
        )
        if (planChange) this.writePlanChange(transaction, gameId, planChange, gameDocument)
        transaction.update(this.games.doc(gameId), gameDocument)
        transaction.set(this.getStateCollection(gameId).doc(gameId), state)
        return replayUpdates
    }

    private writeReplayChange(
        transaction: Transaction,
        gameId: string,
        change: ReplayLedgerChange | undefined,
        gameDocument: DocumentData
    ): ReplayPlayerUpdate[] {
        if (!change) return []
        const replays = this.getReplayCollection(gameId)
        for (const [playerId, stored] of change.documents) {
            if (stored === null) transaction.delete(replays.doc(playerId))
            else transaction.set(replays.doc(playerId), storedReplay.encode(stored, this.encoding))
        }
        gameDocument.replayEpoch = change.metadata.epoch
        gameDocument.replayHolders =
            Object.keys(change.metadata.holders).length > 0
                ? structuredClone(change.metadata.holders)
                : FieldValue.delete()
        return change.updates
    }

    async findWaitingPlans(gameId: string): Promise<WaitingPlans> {
        const game = await this.findGameById(gameId)
        return game ? waitingPlansOf(game) : NO_WAITING_PLANS
    }

    /**
     * An edit that leaves the next planned Action as it is cannot change when the plan goes on. It
     * leaves the Game alone, and what is cached of it.
     */
    @Timed('store.editPlan')
    async editPlan({
        gameId,
        playerId,
        userId,
        keeper,
        expectedRevision,
        steps
    }: PlanEdit & {
        gameId: string
        playerId: string
        userId: string
        keeper: PlanKeeper
    }): Promise<PlanEditOutcome> {
        const edited = { userId, revision: expectedRevision + 1, steps: [...steps] }
        const plan = planOfUser(playerId, edited, userId)
        const editAlone = async (transaction: Transaction) => {
            const documents = await this.readPlanDocuments(gameId, [playerId], transaction)
            const current = planOfUser(playerId, documents.get(playerId), userId)
            if (current.revision !== expectedRevision) return { plan: current, conflict: true }
            const isNextUnchanged = steps.length > 0 && Value.Equal(steps[0], current.steps.at(0))
            if (!isNextUnchanged) return undefined
            const reference = this.getPlanCollection(gameId).doc(playerId)
            transaction.set(reference, storedPlan.encode(edited, this.encoding))
            return { plan, conflict: false }
        }
        const editWithGame = async (transaction: Transaction) => {
            const [game, state] = await this.readGameAndState(gameId, transaction)
            if (!game || !state) throw new NotFoundError({ type: 'Game', id: gameId })
            const basis = { userId, revision: expectedRevision }
            const change = await this.changePlans(transaction, {
                game,
                state,
                plans: { keeper, writes: new Map([[playerId, { steps, basis }]]) },
                now: new Date()
            })
            assertExists(change, 'An edit changes a plan')
            const gameDocument: DocumentData = {}
            this.writePlanChange(transaction, gameId, change, gameDocument)
            if (!Value.Equal(change.waiting, waitingPlansOf(game))) {
                transaction.update(this.games.doc(gameId), gameDocument)
            }
            return { plan, conflict: false, newlyDueAt: change.newlyDueAt }
        }
        const revisionKey = GameCacheKeys.revision(gameId)
        try {
            const outcome = await this.writeGame(gameId, [revisionKey], async () =>
                this.runTransaction(editAlone)
            )
            if (outcome) return outcome
            return await this.writeGame(
                gameId,
                [GameCacheKeys.game(gameId), revisionKey],
                async () => this.runTransaction(editWithGame)
            )
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    private async changePlans(
        transaction: Transaction,
        {
            game,
            state,
            plans,
            now
        }: { game: Game; state: GameState; plans: PlanCommit | undefined; now: Date }
    ): Promise<PlanChange | undefined> {
        if (!plans) return undefined
        const { keeper, writes } = plans
        const waiting = waitingPlansOf(game)
        const concerned = [...writes.keys(), ...keeper.waitingIn(state), ...Object.keys(waiting)]
        if (concerned.length === 0) return undefined
        const needed = planDocumentsNeeded(keeper, state, writes)
        const documents = await this.readPlanDocuments(game.id, needed, transaction)
        return planChange({ keeper, game, state, waiting, documents, writes, now })
    }

    private async readPlanDocuments(
        gameId: string,
        playerIds: readonly string[],
        transaction?: Transaction
    ): Promise<PlanDocuments> {
        if (playerIds.length === 0) return new Map()
        const plans = this.getPlanCollection(gameId)
        const snapshots = await this.readAll(
            playerIds.map((playerId) => plans.doc(playerId)),
            transaction
        )
        this.recordRead('plan', snapshots.length)
        return new Map(
            snapshots.map((snapshot) => {
                const data = snapshot.data()
                return [snapshot.id, data ? storedPlan.decode(data) : undefined]
            })
        )
    }

    private writePlanChange(
        transaction: Transaction,
        gameId: string,
        { waiting, documents }: PlanChange,
        gameDocument: DocumentData
    ) {
        const plans = this.getPlanCollection(gameId)
        for (const [playerId, plan] of documents) {
            transaction.set(plans.doc(playerId), storedPlan.encode(plan, this.encoding))
        }
        gameDocument.waitingPlans =
            Object.keys(waiting).length > 0 ? structuredClone(waiting) : FieldValue.delete()
    }

    private getPlanCollection(gameId: string): CollectionReference {
        return this.firestore.collection('games').doc(gameId).collection('plans')
    }

    private replaySeats(game: Pick<Game, 'players'>): UserIdByPlayerId {
        const seats = new Map<string, string>()
        for (const player of game.players) {
            if (player.userId !== undefined) seats.set(player.id, player.userId)
        }
        return seats
    }

    private getReplayCollection(gameId: string): CollectionReference {
        return this.firestore.collection('games').doc(gameId).collection('replay')
    }

    // Needs game to know if chunks or not
    async findActionsForGame(game: Game, transaction?: Transaction): Promise<GameAction[]> {
        const storedGame = game as StoredGame
        if (storedGame.actionChunkSize === undefined) {
            throw new Error('Game does not have action chunks')
        }
        if (storedGame.actionChunkSize) {
            const actionChunkCollection = this.getActionChunkCollection(game.id)
            try {
                const querySnapshot = await this.readQuery(actionChunkCollection, transaction)
                const results = querySnapshot.docs.map((doc) => doc.data()) as ActionChunk[]
                this.recordRead('actionChunk', results.length)
                const actions = results
                    .flatMap((chunk) => chunk.actions)
                    .map((action) => Value.Convert(GameAction, action) as GameAction)
                actions.sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
                return actions
            } catch (error) {
                this.handleError(error, game.id)
            }
        } else {
            const actionCollection = this.getActionCollection(game.id)
            try {
                const querySnapshot = await this.readQuery(actionCollection, transaction)
                this.recordRead('action', querySnapshot.size)
                return querySnapshot.docs.map((doc) => doc.data()) as GameAction[]
            } catch (error) {
                this.handleError(error, game.id)
            }
        }
    }

    @Timed('store.findUndoActionWindow')
    async findUndoActionWindow(
        {
            game,
            actionId,
            endIndex
        }: {
            game: Game
            actionId: string
            endIndex: number
        },
        transaction?: Transaction
    ): Promise<UndoActionWindow | undefined> {
        const actionChunkSize = Reflect.get(game, 'actionChunkSize')
        assertUndoActionStorageSupported(actionChunkSize)

        try {
            return await this.findChunkedUndoActionWindow(
                {
                    game,
                    actionId,
                    endIndex,
                    actionChunkSize
                },
                transaction
            )
        } catch (error) {
            this.handleError(error, game.id)
        }
    }

    private async findChunkedUndoActionWindow(
        {
            game,
            actionId,
            endIndex,
            actionChunkSize
        }: {
            game: Game
            actionId: string
            endIndex: number
            actionChunkSize: number
        },
        transaction?: Transaction
    ): Promise<UndoActionWindow | undefined> {
        const actionChunkCollection = this.getActionChunkCollection(game.id)
        const querySnapshot = await this.readQuery(
            actionChunkCollection.where('actionIds', 'array-contains', actionId),
            transaction
        )
        this.recordRead('actionChunk', querySnapshot.size)

        const targetChunks = querySnapshot.docs.map((doc) => this.convertActionChunk(doc.data()))
        if (targetChunks.length > 1) {
            throw Error('Action was found in multiple chunks')
        }

        const targetChunk = targetChunks[0]
        if (!targetChunk) {
            return undefined
        }

        const targetAction = targetChunk.actions
            .map((action) => this.convertGameAction(action))
            .find((action) => action.id === actionId)
        if (!targetAction || targetAction.index === undefined) {
            return undefined
        }

        const loadedChunks = new Map<string, ActionChunk>([[targetChunk.id, targetChunk]])
        let startIndex = targetAction.index
        if (undoScansPrefix(targetAction)) {
            let scanChunk = targetChunk
            let upperIndex = targetAction.index
            let followingAction = targetAction
            let foundBoundary = false

            while (!foundBoundary) {
                const precedingActions = scanChunk.actions
                    .map((action) => this.convertGameAction(action))
                    .filter((action) => action.index !== undefined && action.index < upperIndex)
                    .toSorted((left, right) => (right.index ?? 0) - (left.index ?? 0))

                const scan = scanUndoActionPrefix({
                    targetAction,
                    precedingActions,
                    followingAction,
                    startIndex
                })
                startIndex = scan.startIndex
                foundBoundary = scan.boundaryFound

                if (foundBoundary || scanChunk.startIndex <= 0) {
                    break
                }

                const precedingChunkId = this.chunkIdForActionIndex(
                    scanChunk.startIndex - 1,
                    game.id,
                    actionChunkSize
                )
                const precedingChunks = await this.getActionChunksById(
                    {
                        actionChunkCollection,
                        chunkIds: [precedingChunkId]
                    },
                    transaction
                )
                const precedingChunk = precedingChunks[0]
                if (!precedingChunk) {
                    throw new NotFoundError({ type: 'ActionChunk', id: precedingChunkId })
                }
                loadedChunks.set(precedingChunk.id, precedingChunk)
                followingAction = precedingActions.at(-1) ?? followingAction
                scanChunk = precedingChunk
                upperIndex = precedingChunk.endIndex
            }
        }

        const suffixChunkIds = this.getChunkIdsForRange(
            startIndex,
            endIndex,
            game.id,
            actionChunkSize
        )
        const missingChunkIds = suffixChunkIds.filter((chunkId) => !loadedChunks.has(chunkId))
        const missingChunks = await this.getActionChunksById(
            {
                actionChunkCollection,
                chunkIds: missingChunkIds
            },
            transaction
        )
        missingChunks.forEach((chunk) => loadedChunks.set(chunk.id, chunk))

        const actions = suffixChunkIds
            .flatMap((chunkId) => {
                const chunk = loadedChunks.get(chunkId)
                if (!chunk) {
                    throw new NotFoundError({ type: 'ActionChunk', id: chunkId })
                }
                return chunk.actions
            })
            .map((action) => this.convertGameAction(action))
            .filter(
                (action) =>
                    action.index !== undefined &&
                    action.index >= startIndex &&
                    action.index < endIndex
            )
            .toSorted((left, right) => (left.index ?? 0) - (right.index ?? 0))

        this.validateUndoActionWindow(actions, startIndex, endIndex)
        const canonicalTargetAction = actions.find((action) => action.id === actionId)
        if (!canonicalTargetAction) {
            return undefined
        }

        return { targetAction: canonicalTargetAction, startIndex, actions }
    }

    private async getActionChunksById(
        {
            actionChunkCollection,
            chunkIds
        }: {
            actionChunkCollection: CollectionReference
            chunkIds: string[]
        },
        transaction?: Transaction
    ): Promise<ActionChunk[]> {
        if (chunkIds.length === 0) {
            return []
        }

        const chunkRefs = chunkIds.map((chunkId) => actionChunkCollection.doc(chunkId))
        const snapshots = await this.readAll(chunkRefs, transaction)
        this.recordRead('actionChunk', snapshots.length)
        return snapshots.flatMap((snapshot) => {
            const data = snapshot.data()
            return data ? [this.convertActionChunk(data)] : []
        })
    }

    private validateUndoActionWindow(actions: GameAction[], startIndex: number, endIndex: number) {
        if (actions.length !== endIndex - startIndex) {
            throw Error('Undo action window is not contiguous')
        }
        actions.forEach((action, offset) => {
            if (action.index !== startIndex + offset) {
                throw Error('Undo action window has invalid indices')
            }
        })
    }

    private convertActionChunk(value: unknown): ActionChunk {
        const converted = Value.Convert(ActionChunk, value)
        Value.Assert(ActionChunk, converted)
        return converted
    }

    private convertGameAction(value: unknown): GameAction {
        const converted = Value.Convert(GameAction, value)
        Value.Assert(GameAction, converted)
        return converted
    }

    @Timed('store.findActionRangeForGame')
    async findActionRangeForGame(
        {
            game,
            startIndex,
            endIndex
        }: {
            game: Game
            startIndex: number
            endIndex: number
        },
        transaction?: Transaction
    ): Promise<GameAction[]> {
        const storedGame = game as StoredGame
        if (storedGame.actionChunkSize === undefined) {
            throw new Error('Game does not have action chunks')
        }

        if (storedGame.actionChunkSize) {
            const actionChunkCollection = this.getActionChunkCollection(storedGame.id)
            const chunkIds = this.getChunkIdsForRange(
                startIndex,
                endIndex,
                storedGame.id,
                storedGame.actionChunkSize
            )
            if (chunkIds.length === 0) {
                return []
            }
            const chunkRefs = chunkIds.map((chunkId) => actionChunkCollection.doc(chunkId))
            try {
                const chunks = (await this.readAll(chunkRefs, transaction))
                    .map((doc) => doc.data())
                    .filter((data) => data !== undefined) as ActionChunk[]
                this.recordRead('actionChunk', chunks.length)
                const actions = chunks
                    .flatMap((chunk) => chunk.actions)
                    .map((action) => Value.Convert(GameAction, action) as GameAction)
                return actions.filter(
                    (action) =>
                        (action.index ?? -1) >= startIndex && (action.index ?? -1) < endIndex
                )
            } catch (error) {
                this.handleError(error, storedGame.id)
            }
        } else {
            const actionCollection = this.getActionCollection(storedGame.id)
            try {
                const querySnapshot = await this.readQuery(
                    actionCollection.where(
                        Filter.and(
                            Filter.where('index', '>=', startIndex),
                            Filter.where('index', '<', endIndex)
                        )
                    ),
                    transaction
                )
                this.recordRead('action', querySnapshot.size)
                const results = querySnapshot.docs.map((doc) => doc.data()) as GameAction[]
                return results
            } catch (error) {
                this.handleError(error, storedGame.id)
            }
        }
    }

    async getActionChecksum(gameId: string): Promise<number | undefined> {
        const cacheKey = GameCacheKeys.checksum(gameId)

        const lookupChecksum = async () => {
            const gameState = await this.findGameState(gameId)
            return gameState?.actionChecksum
        }

        return await this.cacheService.cachingGet(cacheKey, lookupChecksum)
    }

    async setChecksum({ gameId, checksum }: { gameId: string; checksum: number }): Promise<number> {
        const stateCollection = this.getStateCollection(gameId)
        try {
            return await this.writeGame(
                gameId,
                GameCacheKeys.stateWrite(gameId),
                async () =>
                    await this.runTransaction(async (transaction) => {
                        const existingState = (
                            await this.readDocument(stateCollection.doc(gameId), transaction)
                        ).data() as GameState
                        this.recordRead('state')
                        if (!existingState) {
                            throw new NotFoundError({ type: 'GameState', id: gameId })
                        }

                        if (existingState.actionChecksum !== undefined) {
                            return existingState.actionChecksum
                        }

                        existingState.actionChecksum = checksum
                        transaction.set(stateCollection.doc(gameId), existingState)
                        return checksum
                    })
            )
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    async setGameState({ gameId, state }: { gameId: string; state: GameState }): Promise<void> {
        const stateCollection = this.getStateCollection(gameId)
        try {
            return await this.writeGame(
                gameId,
                GameCacheKeys.stateWrite(gameId),
                async () =>
                    await this.runTransaction(async (transaction) => {
                        const game = (
                            await this.readDocument(this.games.doc(gameId), transaction)
                        ).data()
                        if (game) assertOrdinaryGame(game)
                        const existingState = (
                            await this.readDocument(stateCollection.doc(gameId), transaction)
                        ).data() as GameState
                        if (!existingState) {
                            throw new NotFoundError({ type: 'GameState', id: gameId })
                        }
                        transaction.set(stateCollection.doc(gameId), state)
                    })
            )
        } catch (error) {
            this.handleError(error, gameId)
        }
    }

    private normalizeGame(game: Game): Game {
        detachHostFields(game)
        Value.Convert(Game, game)
        Value.Default(Game, game)
        return this.normalizeStoredGameConfig(game)
    }

    private normalizeStoredGameConfig(game: Game): Game {
        const normalized = normalizeStoredConfig(
            game.typeId,
            game.config,
            this.configNormalizer,
            `game ${game.id}`
        )
        if (normalized !== game.config) {
            game.config = normalized
        }
        return game
    }

    private runTransaction<T>(
        update: (transaction: Transaction) => Promise<T>,
        options?: ReadOnlyTransactionOptions | ReadWriteTransactionOptions
    ): Promise<T> {
        let attempts = 0
        return measure('firestore.transaction', () =>
            this.games.firestore.runTransaction((transaction) => {
                countTiming('firestore.transaction.attempts')
                if (attempts++ > 0) countTiming('firestore.transaction.retries')
                return measure('firestore.transaction.body', () => update(transaction))
            }, options)
        )
    }

    @Timed('firestore.document.get')
    private async readDocument<T extends DocumentData>(
        reference: DocumentReference<T>,
        transaction?: Transaction
    ) {
        return transaction ? transaction.get(reference) : reference.get()
    }

    @Timed('firestore.query.get')
    private async readQuery<T extends DocumentData>(query: Query<T>, transaction?: Transaction) {
        return transaction ? transaction.get(query) : query.get()
    }

    private readAll<T extends DocumentData[]>(
        references: { [K in keyof T]: DocumentReference<T[K]> },
        transaction?: Transaction
    ): Promise<{ [K in keyof T]: DocumentSnapshot<T[K]> }>
    @Timed('firestore.getAll')
    private async readAll(references: DocumentReference[], transaction?: Transaction) {
        return transaction
            ? transaction.getAll(...references)
            : this.firestore.getAll(...references)
    }

    private async findGameState(gameId: string): Promise<GameState | undefined> {
        return this.cacheService.cachingGet<GameState>(
            GameCacheKeys.state(gameId),
            () => this.getGameState(gameId),
            STATE_CACHE_SECONDS
        )
    }

    // Warms the next reader's Game load without delaying the writer's response.
    private async writeGame<T>(gameId: string, keys: string[], writer: ValueWriter<T>): Promise<T> {
        const result = await this.cacheService.lockWhileWriting(keys, writer)
        this.refillGameCache(gameId)
        return result
    }

    private refillGameCache(gameId: string): void {
        measure('store.refillGameCache', () =>
            Promise.all([
                this.findGameById(gameId),
                this.findGameState(gameId),
                this.getGameEtag(gameId)
            ])
        ).catch((error) => {
            console.error('Game cache refill failed', { gameId, error })
        })
    }

    private async getGameState(
        gameId: string,
        transaction?: Transaction
    ): Promise<GameState | undefined> {
        const doc = this.getStateCollection(gameId).doc(gameId)
        const state = (await this.readDocument(doc, transaction)).data()
        this.recordRead('state')
        return state
    }

    private async readGameAndState(gameId: string, transaction: Transaction) {
        const [game, state] = await this.readAll<[Game, GameState]>(
            [this.games.doc(gameId), this.getStateCollection(gameId).doc(gameId)],
            transaction
        )
        this.recordRead('game')
        this.recordRead('state')
        return [game.data(), state.data()] as const
    }

    private getActionCollection(gameId: string): CollectionReference {
        return this.firestore
            .collection('games')
            .doc(gameId)
            .collection('actions')
            .withConverter(actionConverter)
    }

    private getActionChunkCollection(gameId: string): CollectionReference {
        return this.firestore
            .collection('games')
            .doc(gameId)
            .collection('actionChunks')
            .withConverter(this.actionChunkConverter)
    }

    private getStateCollection(gameId: string): CollectionReference<GameState> {
        return this.firestore
            .collection('games')
            .doc(gameId)
            .collection('states')
            .withConverter(this.stateConverter)
    }

    private handleError(error: unknown, id: string): never {
        console.log(error)
        if (error instanceof BaseError) {
            throw error
        } else if (isFirestoreError(error) && error.code === 6) {
            // Extract the field from the error message
            const field = 'id'
            throw new AlreadyExistsError({
                type: 'Game',
                id,
                field,
                cause: error instanceof Error ? error : undefined
            })
        } else {
            throw new UnknownStorageError({
                type: 'Game',
                id,
                cause: error instanceof Error ? error : undefined
            })
        }
    }

    private recordRead(collection: string, amount: number = 1) {
        try {
            this.cacheService.incrementValue(`db-read-${collection}`, amount).catch((error) => {
                console.error('Failed to increment reads', error)
            })
        } catch (error) {
            console.error('Failed to increment reads', error)
        }
    }

    private async protectChangedLists(
        locks: CacheWriteLocks,
        before: Game | undefined,
        after: Game | undefined
    ): Promise<void> {
        const keys = GameCacheKeys.changedLists(before, after)
        const tournamentId = after?.tournament?.tournamentId
        if (tournamentId && !sameGameProgress(before?.progress, after?.progress))
            keys.push(this.tournamentCacheKeys.key('games', tournamentId))
        if (keys.length) await locks.addKeys(keys)
    }

    // Discovery lists may lag a committed write; updating them never delays or fails the write.
    // Awaited so a player's next read sees their own change; failures are handled inside.
    private async recordActivity(before: Game | undefined, after: Game | undefined): Promise<void> {
        void this.gameChanges?.applyChange(before, after)
        await Promise.all([
            this.titleActivity?.applyChange(before, after),
            this.seriesActivity?.applyChange(before, after),
            this.siteActivity?.applyChange(before, after)
        ])
    }

    private reopenedGameFields(): Partial<Game> {
        return {
            status: GameStatus.Started,
            finishedAt: undefined,
            result: undefined,
            canContinue: undefined,
            winningPlayerIds: [],
            finalScores: undefined,
            call: undefined,
            everFinished: true
        }
    }

    private recordTurnStarts(existingGame: Game | undefined, updates: Partial<Game>, at: Date) {
        if (updates.activePlayerIds === undefined) return
        updates.turnStartedAt = turnStartsAfter(existingGame, updates.activePlayerIds, at)
    }

    private createGameUpdateDocument(fields: Partial<Game>, updatedGame: Game): DocumentData {
        const document = this.createUpdateDocument(fields)
        if (fields.players !== undefined) {
            document.userIds = gameUserIds(updatedGame)
        }
        return document
    }

    private createUpdateDocument<T>(data: T): DocumentData {
        const result = structuredClone(data) as DocumentData
        for (const key in result) {
            if (result[key] === undefined) {
                result[key] = FieldValue.delete()
            }
        }
        return result
    }
}

function storedDate(value: unknown): Date {
    assert(value instanceof Timestamp, 'A stored game time must be a Firestore Timestamp')
    return value.toDate()
}

export const gameConverter = {
    toFirestore(game: Game): PartialWithFieldValue<StoredGame> {
        const docData = game as StoredGame

        // Flatten userIds for querying
        docData.userIds = gameUserIds(game)

        // Remove the game state
        delete docData.state
        return docData
    },
    fromFirestore(snapshot: QueryDocumentSnapshot): Game {
        const data = snapshot.data() as Partial<StoredGame>
        detachHostFields(data)
        // remove flattened userIds
        delete data.userIds

        // Fix new field
        if (data.winningPlayerIds === undefined) {
            data.winningPlayerIds = []
        }

        if (!data.actionChunkSize) {
            data.actionChunkSize = 0 // legacy individual action records
        }

        // Convert back to dates
        data.createdAt = data.createdAt ? (data.createdAt as Timestamp).toDate() : undefined
        data.updatedAt = data.updatedAt ? (data.updatedAt as Timestamp).toDate() : undefined
        data.deletedAt = data.deletedAt ? (data.deletedAt as Timestamp).toDate() : undefined
        data.autoStartAt = data.autoStartAt ? (data.autoStartAt as Timestamp).toDate() : undefined
        data.startedAt = data.startedAt ? (data.startedAt as Timestamp).toDate() : undefined
        data.finishedAt = data.finishedAt ? (data.finishedAt as Timestamp).toDate() : undefined
        data.lastActionAt = data.lastActionAt ? storedDate(data.lastActionAt) : undefined
        if (data.turnStartedAt)
            data.turnStartedAt = Object.fromEntries(
                Object.entries(data.turnStartedAt).map(([playerId, startedAt]) => [
                    playerId,
                    storedDate(startedAt)
                ])
            )

        // Default this for older records
        data.storage = GameStorage.Remote

        // data.state = data.state ? JSON.parse(data.state) : undefined
        return data as Game
    }
}

const stateConverter = (encoding: StoredJsonEncoding): FirestoreDataConverter<GameState> => ({
    toFirestore(gameState: GameState): DocumentData {
        return storedState.encode(gameState, encoding)
    },
    fromFirestore(snapshot: QueryDocumentSnapshot): GameState {
        return migrateFromSeedToPrng(storedState.decode(snapshot.data()))
    }
})

const migrateFromSeedToPrng = (state: GameState): GameState => {
    if (!state.prng) {
        state.prng = { seed: state.seed ?? generateSeed(), invocations: 0 }
    }
    return state
}

const actionConverter = {
    toFirestore(action: GameAction): PartialWithFieldValue<StoredAction> {
        const docData = structuredClone(action) as StoredAction
        docData.strUndoPatch = JSON.stringify(action.undoPatch)
        delete docData.undoPatch
        return docData
    },
    fromFirestore(snapshot: QueryDocumentSnapshot): GameAction {
        const data = snapshot.data() as StoredAction
        if (typeof data.strUndoPatch == 'string') {
            data.undoPatch = JSON.parse(data.strUndoPatch)
        }
        delete data.strUndoPatch
        data.createdAt = data.createdAt ? (data.createdAt as Timestamp).toDate() : undefined
        data.updatedAt = data.updatedAt ? (data.updatedAt as Timestamp).toDate() : undefined
        data.deletedAt = data.deletedAt ? (data.deletedAt as Timestamp).toDate() : undefined

        return data as GameAction
    }
}

const actionChunkConverter = (
    encoding: StoredJsonEncoding
): FirestoreDataConverter<ActionChunk> => ({
    toFirestore(chunk: ActionChunk): DocumentData {
        const { actions, ...fields } = chunk
        return {
            ...structuredClone(fields),
            ...storedActions.encode(actions, encoding),
            actionIds: actions.map((action) => action.id)
        }
    },
    fromFirestore(snapshot: QueryDocumentSnapshot): ActionChunk {
        const document = snapshot.data()
        const { id, gameId, startIndex, endIndex, createdAt, updatedAt } = document
        return {
            id,
            gameId,
            startIndex,
            endIndex,
            createdAt: createdAt?.toDate(),
            updatedAt: updatedAt?.toDate(),
            actions: storedActions.decode(document)
        }
    }
})
