import { createHash } from 'node:crypto'
import { lookupTitle, lookupTitles, type TitleLookup } from './titleLookup.js'
import { enqueueTournamentTask } from '../competitions/tournamentTasks.js'
import { messageLocale } from '@tabletop/email/i18n'
import { watchTournamentGame } from '../competitions/tournamentStalls.js'
import { Timed, measure, measureSync, countTiming } from '../diagnostics/requestTimings.js'
import type { ProjectedHistoryCache } from './projectedHistoryCache.js'
import {
    snapPaceMinutes,
    GameCreationOptions,
    deriveGameSeeds,
    generateMasterSeed,
    normalizeMasterSeed,
    assert,
    ActionSource,
    GameResult,
    calculateActionChecksum,
    createGameFork,
    linkGameContinuation,
    GameForkError,
    findLast,
    isInstructedAction,
    isOutOfTurnDeclaration,
    isUndoTargetAt,
    movesPlay,
    canOutliveUndo,
    isOtherPlayersGroupAction,
    type CallVote,
    createCallGameAction,
    createStalledGameAction,
    type CallGameAction,
    gameStallLevel,
    GameStallLevel,
    isTwoPlayerGame,
    canHoldAuthenticatedSession,
    getGameStatusesForCategory,
    PlayerVote,
    PlayerVoteKind,
    PlayerVoteOutcome,
    playerVoteOutcome,
    PlayerVoteRequestedNotification,
    UndoVoteDeclinedNotification,
    TookOverSeatNotification,
    LostSeatNotification,
    isActiveNamedAccount,
    UndoVote,
    UndoVotePreview,
    UndoVoteTarget,
    playerVoteIneligibility,
    gameHoldsUpPlayer,
    awaitsAnswerFrom,
    callRequestIneligibility,
    playerUndoRestriction,
    PlayerUndoRestriction,
    UndoAuthority,
    UndoConflictError,
    type UndoReversal,
    isPlayedAgain,
    reverseActions,
    withoutHostPlanning,
    isSequencedActionType,
    isSupersedableActionType,
    proveCommutation,
    racesSequencedAction,
    continuesFrom,
    followsSameMove,
    type SeenPosition,
    replaceSupersededAction,
    unnamedDuplicateReason,
    findPlayerForUserId,
    gameUserIds,
    isListedPublicGame,
    isFollowableGame,
    omitGameState,
    ownerMayDeleteGame,
    Game,
    GameAction,
    GameDefinition,
    GameEngine,
    reportGameProgress,
    type ActionCascadeResult,
    GameNotificationAction,
    type GameNotificationData,
    GameStartedNotification,
    GameStartableNotification,
    StartedWithoutYouNotification,
    joinedPlayers,
    joinedSeats,
    listedPlayerCounts,
    normalizeGameConfig,
    normalizePlayerCounts,
    unsuitedChoices,
    ownerMayStartEarly,
    playersWaitForEachOther,
    everySeatJoined,
    isReadyToStart,
    isSoloGame,
    reachedSmallestPlayerCount,
    GameState,
    GameStatus,
    GameStatusCategory,
    type GameHistoryCursor,
    type TitleActivity,
    type SeriesActivity,
    type LobbyPage,
    type LobbyScope,
    type LobbySummary,
    canDiscoverTitle,
    GameStorage,
    GameSyncStatus,
    IsYourTurnNotification,
    NotificationCategory,
    Player,
    PlayerDeclinedNotification,
    PlayerJoinedNotification,
    PlayerStatus,
    Role,
    User,
    UserNotification,
    UserNotificationAction,
    UserStatus,
    WasInvitedNotification,
    Visibility,
    assertExists,
    type Tournament,
    tournamentSeatAccounts,
    tournamentTableReference,
    tournamentTableSettled,
    tournamentTableConfig,
    knockoutDecider,
    knockoutRoundCount,
    knockoutTableName,
    type TournamentTableHandover,
    type TournamentSchedule,
    receivesGameAndCompetitionEmail,
    receivesGameEmail,
    playersWithDeletedAccount,
    playersWithRenamedSeat,
    turnReminderChoices,
    undoneReplayEntries,
    ReplayNotificationAction,
    type ActionReplayContext,
    type PlanEdit,
    type PlanEditResult,
    type PlansToPlay,
    type PlayerPlan,
    type PlayerReplayUpdate,
    type ReplayCaptureKind,
    type UndoneReplayCapture,
    type ReplayEdit,
    type ReplayEditResult
} from '@tabletop/common'
import { TaskService } from '../tasks/taskService.js'
import { TokenService, TokenType } from '../tokens/tokenService.js'
import { UserService } from '../users/userService.js'
import { isOffensiveGameName } from '../moderation/offensiveLanguage.js'
import type { PlayerRemovedEmailTask } from './playerRemovedEmail.js'
import {
    NotificationDistributionMethod,
    NotificationService
} from '../notifications/notificationService.js'
import {
    DisallowedActionError,
    RacedActionError,
    SeatHolderUnavailableError,
    DisallowedUndoError,
    DisallowedPlayerVoteError,
    DuplicatePlayerError,
    GameAlreadyStartedError,
    GameChoicesUnsuitedError,
    GameNotFoundError,
    FinishedGameDeletionError,
    GameNotInProgressError,
    GameNotWaitingForPlayersError,
    GameNotWaitingToStartError,
    GamePlayerCountInvalidError,
    GamePlayerCountsInvalidError,
    GamePropertyIsRequiredError,
    GameUpdateCollisionError,
    InvalidPlayerIdError,
    InvalidPlayerUserError,
    OwnerNotPlayingError,
    UnlistedGameNotPublicError,
    GameNameNotAllowedError,
    PlayersNotFoundError,
    PrivateGameNotFullError,
    UnauthorizedAccessError,
    UserAlreadyDeclinedError,
    UserAlreadyJoinedError,
    UserIsNotAllowedPlayerError
} from './errors.js'

import { GameInvitationTokenData } from '../tokens/tokenData.js'
import { nanoid } from 'nanoid'
import { seatHandover, type SeatHolder } from './seatHandover.js'
import {
    GameStore,
    type GameData,
    type GameDataReader,
    type PlanCommit,
    type ReplayReversal,
    type UndoActionWindow
} from '../persistence/stores/gameStore.js'
import type { ReplayPlayerUpdate } from './replayLedger.js'
import {
    PLAN_DELAY_MS,
    PlanKeeper,
    enqueuePlayPlans,
    firstDueAt,
    isMissed,
    planOfUser,
    plansDueBy,
    seatsOf,
    type PlanUpdate,
    type PlanWrites,
    type PlayPlansTask
} from './gamePlans.js'
import type { WaitingPlans } from '../persistence/model/storedPlan.js'
import type { GameFollowStore } from '../persistence/stores/gameFollowStore.js'
import type { ChatStore } from '../persistence/stores/chatStore.js'
import { UpdateValidationResult } from '../persistence/stores/validator.js'
import { Retryable } from 'typescript-retry-decorator'
import { RedisCacheService } from '../cache/cacheService.js'
import { EnvService } from '../env/envService.js'
import {
    createActionResultsRepresentation,
    projectGameRepresentationAsync,
    createGameRepresentationEtag,
    historyProjection,
    createGameSyncRepresentation,
    createUndoResultsRepresentation,
    type ActionResultsRepresentation,
    type GameRepresentation,
    type GameSyncRepresentation,
    type ProjectedGameRepresentation,
    type UndoResultsRepresentation
} from './gameRepresentation.js'
import {
    createGameNotification,
    publishActionResults,
    publishUndoResults,
    type PrecomputedProjectedActions
} from './gameNotifications.js'

import {
    assertOrdinaryGame,
    assertTournamentUndoAllowed,
    tournamentGameId,
    TournamentGameError,
    type TournamentTableRelease
} from './tournamentGames.js'
import * as Value from 'typebox/value'
import { enqueueGameAutoStart, type GameAutoStartTask } from './gameAutoStart.js'
import {
    DEFERRED_TURN_REMINDER_INDEX,
    enqueueTurnReminder,
    FIRST_TURN_REMINDER_INDEX,
    planTurnReminder,
    turnReminderIndex,
    wantsTurnReminder,
    type TurnReminderTask
} from './turnReminders.js'
import {
    runFinalScoresBackfillPage,
    startFinalScoresBackfill,
    type FinalScoresBackfillTask
} from './finalScoresBackfill.js'
import {
    runSeriesBackfillPage,
    startSeriesBackfill,
    type SeriesBackfillTask
} from './seriesBackfill.js'
import { lobbyPagePlan, lobbySummary, type LobbyPageRequest, type LobbyRead } from './lobbyPages.js'
import type { ActivityRevision } from './activityCache.js'
import { GLOBAL_TOPIC, gameTopic, userTopic } from '../notifications/topics.js'

type UndoPlan = {
    state: GameState
    actionToUndo: GameAction
    startIndex: number
    retainedActions: GameAction[]
    actions: GameAction[]
}

type ReplayCapturePolicy = { kind: ReplayCaptureKind; captures: boolean }

/** Whether the UI a title publishes shows the lists the host keeps. */
export type PublishedUiSupportsReplay = (titleId: string) => Promise<boolean>

const NOTHING_CAPTURED: UndoneReplayCapture = { mode: 'redo', entriesByPlayer: new Map() }

type GameEmailRecipient = User & { email: string }

type RecordedActions = Awaited<ReturnType<GameStore['addActionsToGame']>> & {
    updatedState: GameState
}

type OwnUpdates = { replayUpdate?: PlayerReplayUpdate; plan?: PlayerPlan }

export class GameService {
    // Tests instantiate GameService via Object.create(GameService.prototype) without running the constructor.
    private inFlightProjections?: Map<string, Promise<ProjectedGameRepresentation>>

    constructor(
        private readonly gameStore: GameStore,
        private readonly userService: UserService,
        private readonly tokenService: TokenService,
        private readonly taskService: TaskService,
        private readonly notificationService: NotificationService,
        private readonly cacheService: RedisCacheService,
        private readonly availableTitles: TitleLookup,
        private readonly gameFollows: Pick<
            GameFollowStore,
            'findFollowerIds' | 'removeFollow' | 'deleteFollowsForGame'
        >,
        private readonly projectedHistory?: ProjectedHistoryCache,
        private readonly unreadChats?: Pick<
            ChatStore,
            'removeUnreadChatGamesForUser' | 'deleteUnreadChatsForGame'
        >
    ) {}

    getTitle(titleId: string): GameDefinition | undefined {
        return lookupTitle(this.availableTitles, titleId)
    }

    getTitles(): GameDefinition[] {
        return Object.values(lookupTitles(this.availableTitles))
    }

    async createGame({
        definition,
        game,
        owner,
        options
    }: {
        definition: GameDefinition
        game: Partial<Game>
        owner: User
        options?: GameCreationOptions
    }): Promise<Game> {
        if (Object.hasOwn(game, 'tournament') || Object.hasOwn(game, 'concedable'))
            throw new TournamentGameError('Tournament membership cannot be supplied by clients')
        assertExists(game.id, 'Game id is required')
        if (options?.masterSeed !== undefined && !owner.roles.includes(Role.Admin)) {
            throw new UnauthorizedAccessError({ user: owner, gameId: game.id })
        }
        assert(
            options?.masterSeed === undefined || definition.runtime.randomnessVersion === 1,
            'This runtime does not support reproduction seeds'
        )
        const masterSeed =
            definition.runtime.randomnessVersion === 1
                ? normalizeMasterSeed(options?.masterSeed ?? generateMasterSeed())
                : undefined
        if (masterSeed !== undefined) game.seed = deriveGameSeeds(masterSeed).publicSeed
        game.ownerId = owner.id // Don't trust client
        game.storage = GameStorage.Remote // Has to be remote here on the backend

        const newGame = definition.runtime.initializer.initializeGame(game, definition)
        this.assignSeries(newGame, definition)
        delete newGame.protectedInformation
        const continuation = await linkGameContinuation(
            newGame,
            options?.continueFromGameId,
            definition,
            (sourceGameId) => this.findContinuationSource(sourceGameId, owner)
        )
        // Titles bundle their own initializer, which may predate unlisted games and pace.
        if (game.unlisted) newGame.unlisted = true
        else delete newGame.unlisted
        if (this.ownerPlaysAlone(newGame)) {
            newGame.isPublic = false
            delete newGame.unlisted
        }
        if (game.paceMinutes !== undefined && playersWaitForEachOther(newGame))
            newGame.paceMinutes = snapPaceMinutes(game.paceMinutes)
        else delete newGame.paceMinutes
        const playerCounts = this.requestedPlayerCounts(newGame, game.playerCounts)
        if (playerCounts) newGame.playerCounts = playerCounts
        else delete newGame.playerCounts
        delete newGame.startableNotified
        this.assertGameNameAllowed(newGame, owner)

        // Check the specified players and populate them with user data
        const usersByPlayerId = await this.validateAndPopulatePlayers(newGame.players, owner)

        this.checkForDuplicatePlayers(newGame.players)

        this.validatePlayerCount(newGame.id, newGame.players, definition)
        this.validatePlayerCounts(newGame.id, newGame.playerCounts, newGame.players, definition)
        this.validateChoices(newGame, listedPlayerCounts(newGame), definition)

        this.assertOwnerSeatedUnlessDeveloper(newGame, owner)

        if (newGame.unlisted && !newGame.isPublic) {
            throw new UnlistedGameNotPublicError({ id: newGame.id })
        }

        // Private games have to be full
        if (!newGame.isPublic && Object.keys(usersByPlayerId).length !== newGame.players.length) {
            throw new PrivateGameNotFullError({ id: newGame.id })
        }

        // Set the appropriate statuses
        for (const player of newGame.players) {
            if (player.userId === owner.id) {
                player.status = PlayerStatus.Joined
            } else if (player.userId) {
                player.status = PlayerStatus.Reserved
            }
        }

        const waitingGame = await this.gameStore.createGame(newGame, {
            ...(masterSeed === undefined ? {} : { masterSeed }),
            ...(continuation === undefined ? {} : { continuation })
        })
        const createdGame = this.ownerPlaysAlone(waitingGame)
            ? await this.startAtOnce(definition, waitingGame)
            : waitingGame

        // Send invites
        for (const user of Object.values(usersByPlayerId)) {
            if (user.id === owner.id) {
                continue
            }
            await this.emailGameInvitation({ owner, game: newGame, user })
            await this.notifyWasInvited(user, owner, createdGame)
        }

        // Send notifications
        await this.notifyGameAudience(GameNotificationAction.Create, { game: createdGame })

        return createdGame
    }

    // Takes a Game's name down at any status; the owner's own rename is limited to waiting Games.
    async renameGameAsAdministrator({
        gameId,
        name,
        administrator
    }: {
        gameId: string
        name: string
        administrator: User
    }): Promise<Game> {
        const trimmed = name.trim()
        if (trimmed.length === 0) {
            throw new GamePropertyIsRequiredError({ id: gameId, field: 'name' })
        }
        const game = await this.getGame({ gameId })
        if (!game) {
            throw new GameNotFoundError({ id: gameId })
        }
        const [updatedGame, updatedFields] = await this.gameStore.updateGame({
            game,
            fields: { name: trimmed }
        })
        if (!updatedFields.includes('name')) return updatedGame

        // The moderation record an appeal is reviewed against.
        console.log(
            JSON.stringify({
                event: 'game_renamed_by_administrator',
                gameId,
                administratorId: administrator.id,
                originalName: game.name,
                name: trimmed
            })
        )
        await this.notifyGameAudience(GameNotificationAction.Update, { game: updatedGame })
        return updatedGame
    }

    // An Administrator is exempt so that a false match can be resolved.
    private assertGameNameAllowed(
        game: Pick<Game, 'name' | 'isPublic' | 'unlisted'>,
        user: User
    ): void {
        if (
            isListedPublicGame(game) &&
            isOffensiveGameName(game.name) &&
            !user.roles.includes(Role.Admin)
        ) {
            throw new GameNameNotAllowedError()
        }
    }

    private async findContinuationSource(
        sourceGameId: string,
        user: User
    ): Promise<Game | undefined> {
        const source = await this.getGame({ gameId: sourceGameId, withState: true })
        if (source && !findPlayerForUserId(source, user.id) && !user.roles.includes(Role.Admin)) {
            throw new UnauthorizedAccessError({ user, gameId: sourceGameId })
        }
        return source
    }

    async provisionTournamentGame(
        tournament: Tournament,
        schedule: TournamentSchedule,
        tableId: string
    ): Promise<Game> {
        const table = schedule.tables.find((table) => table.id === tableId)
        assertExists(table, 'Scheduled tournament table not found')
        const stage = tournament.stages.find((stage) => stage.id === schedule.stageId)
        assertExists(stage, 'Scheduled tournament stage not found')
        assert(stage.scheduleId === schedule.id, 'Tournament schedule changed')
        const reference = tournamentTableReference(tournament.id, stage, tableId)
        const gameId = tournamentGameId(tournament, reference)
        const existing = await this.gameStore.findGameById(gameId, false)
        if (existing) {
            assert(
                Value.Equal(existing.tournament, reference),
                'Game identity belongs to another tournament table'
            )
            if (tournamentTableSettled(stage.dispatch, tableId)) return existing
            return this.gameStore.createGame(existing)
        }
        const definition = this.getTitle(tournament.rules.titleId)
        if (!definition?.runtime.initializer.supportsStartingPositions)
            throw new TournamentGameError(
                'This game title is not currently available for assigned tournament setup.'
            )
        const masterSeed =
            definition.runtime.randomnessVersion === 1 ? generateMasterSeed() : undefined
        const tableName =
            table.match && schedule.bracket
                ? knockoutTableName(table.match, knockoutRoundCount(schedule.bracket.slots))
                : `Table ${Number(tableId)}`
        // A Decider is set up the title's own way, so its seats are not assigned.
        const assignsSeats = !table.match || !knockoutDecider(table.match)
        const game = definition.runtime.initializer.initializeGame(
            {
                id: gameId,
                typeId: definition.info.id,
                ownerId: tournament.organizerId,
                name: `${tournament.name} · ${tableName}`,
                isPublic: true,
                storage: GameStorage.Remote,
                hotseat: false,
                config: structuredClone(tournamentTableConfig(tournament, table)),
                ...(masterSeed ? { seed: deriveGameSeeds(masterSeed).publicSeed } : {}),
                players: tournamentSeatAccounts(tournament, table.entrantIds).map(
                    (userId, index) => ({
                        id: `player-${index + 1}`,
                        userId,
                        name: '',
                        isHuman: true,
                        status: PlayerStatus.Joined
                    })
                )
            },
            definition
        )
        game.tournament = reference
        if (tournament.format.kind === 'knockout') game.concedable = true
        this.assignSeries(game, definition)
        this.validatePlayerCount(game.id, game.players, definition)
        this.checkForDuplicatePlayers(game.players)
        await this.validateAndPopulatePlayers(game.players)
        const { startedGame, initialState } = new GameEngine(definition.runtime).startGame(game, {
            ...(assignsSeats
                ? { startingPositions: { playerIds: game.players.map((player) => player.id) } }
                : {}),
            ...(masterSeed ? { masterSeed } : {})
        })
        startedGame.state = initialState
        startedGame.activePlayerIds = initialState.activePlayerIds
        const created = await this.gameStore.createGame(
            startedGame,
            masterSeed ? { masterSeed } : undefined
        )
        await this.notifyGamePlayers(GameNotificationAction.Create, { game: created })
        await this.startStallCheck(created)
        await this.announceGameStart(created)
        return created
    }

    private async startStallCheck(game: Game): Promise<void> {
        try {
            await watchTournamentGame(this.cacheService, this.taskService, game)
        } catch (error) {
            console.error('Failed to start a tournament stall check', error)
        }
    }

    /** Ends a Tournament Game that will never count, voiding its Table or restarting it. */
    async voidTournamentGame(gameId: string, outcome: TournamentTableRelease): Promise<void> {
        const game = await this.gameStore.voidTournamentGame(gameId, outcome)
        await this.notifyGamePlayers(GameNotificationAction.Update, { game })
    }

    /**
     * Passes a Tournament Game seat from one account to a Substitute, by taking over the Game in
     * progress or restarting its Table. A seat already handed over is left alone.
     */
    async handOverTournamentSeat(
        gameId: string,
        fromUserIds: string[],
        substitute: { id: string; username: string },
        handover: TournamentTableHandover
    ): Promise<void> {
        const game = await this.gameStore.findGameById(gameId, false)
        const seated = game?.players.find(
            (player) => player.userId && fromUserIds.includes(player.userId)
        )?.userId
        if (!game?.tournament || game.status !== GameStatus.Started || !seated) return
        if (handover === 'restart') return this.voidTournamentGame(gameId, 'restart')
        const updated = await this.gameStore.replaceTournamentSeat({
            gameId,
            fromUserIds,
            toUserId: substitute.id,
            toName: substitute.username
        })
        const seat = updated.players.find((player) => player.userId === substitute.id)
        assertExists(seat, 'The Substitute holds a seat')
        await this.settleSeatHandover(updated, seat.id, seated)
    }

    async handOverSeatAsAdministrator({
        gameId,
        playerId,
        username,
        administrator
    }: {
        gameId: string
        playerId: string
        username: string
        administrator: User
    }): Promise<{ game: Game; formerHolder: SeatHolder; newHolder: SeatHolder }> {
        const account = await this.userService.getUserByUsername(username.trim())
        if (!isActiveNamedAccount(account)) throw new SeatHolderUnavailableError({ username })
        const newHolder = { userId: account.id, name: account.username }
        let formerHolder: SeatHolder | undefined
        const [game] = await this.gameStore.updateGame({
            game: await this.requireGame(gameId),
            fields: {},
            validator: (existingGame, fieldsToUpdate) => {
                const handover = seatHandover(existingGame, playerId, newHolder)
                Object.assign(fieldsToUpdate, handover.changes)
                formerHolder = handover.formerHolder
                return UpdateValidationResult.Proceed
            }
        })
        assertExists(formerHolder, 'The seat was handed over')
        console.log(
            JSON.stringify({
                event: 'game_seat_handed_over_by_administrator',
                gameId,
                playerId,
                administratorId: administrator.id,
                formerUserId: formerHolder.userId,
                newUserId: newHolder.userId
            })
        )
        await this.settleSeatHandover(game, playerId, formerHolder.userId)
        await this.notifySeatHolders(game, formerHolder, newHolder)
        return { game, formerHolder, newHolder }
    }

    private async settleSeatHandover(
        game: Game,
        playerId: string,
        formerUserId: string
    ): Promise<void> {
        await this.cacheService.delete(this.makeTurnNotificationCacheKey(formerUserId, game.id))
        await this.notifyGamePlayers(GameNotificationAction.Update, { game }, [formerUserId])
        const newUserId = game.players.find((player) => player.id === playerId)?.userId
        if (newUserId) await this.stopFollowingSeatedGame(newUserId, game)
        await this.forgetFormerSeatUnreadChat(formerUserId, game)
        if (game.activePlayerIds?.includes(playerId))
            await this.scheduleTurnNotifications(game, [playerId], FIRST_TURN_REMINDER_INDEX)
        await this.settlePlansAfterHandover(game, playerId).catch((error: unknown) =>
            console.error('Settling plans after a seat handover failed', { gameId: game.id, error })
        )
    }

    async renamePlayerInGames(user: User): Promise<void> {
        const { username } = user
        assertExists(username, 'A renamed account has a username')
        await this.rewriteSeatInGames(user, async (game) => {
            if (!playersWithRenamedSeat(game.players, user.id, username)) return undefined
            return this.gameStore.renamePlayer({ gameId: game.id, userId: user.id, name: username })
        })
    }

    async anonymizePlayerInGames(user: User): Promise<void> {
        await this.rewriteSeatInGames(user, async (game) => {
            if (!playersWithDeletedAccount(game.players, user.id)) return undefined
            return this.gameStore.anonymizePlayer({ gameId: game.id, userId: user.id })
        })
    }

    private async rewriteSeatInGames(
        user: User,
        rewrite: (game: Game) => Promise<Game | undefined>
    ): Promise<void> {
        const games = await Promise.all(
            [
                GameStatusCategory.Active,
                GameStatusCategory.Completed,
                GameStatusCategory.Archived
            ].map((category) => this.gameStore.findGamesForUser(user, category))
        )
        await this.settleForEachGame(games.flat(), async (game) => {
            const updated = await rewrite(game)
            if (
                updated &&
                getGameStatusesForCategory(GameStatusCategory.Active).includes(updated.status)
            ) {
                await this.notifyGamePlayers(GameNotificationAction.Update, { game: updated })
            }
        })
    }

    async releaseBannedPlayer({
        user,
        supportsCalls
    }: {
        user: User
        supportsCalls: (titleId: string) => Promise<boolean>
    }): Promise<void> {
        const games = await this.gameStore.findGamesForUser(user, GameStatusCategory.Active)
        await this.settleForEachGame(games, async (game) => {
            if (game.tournament || game.hotseat) return
            if (game.status === GameStatus.Started) {
                if (!findPlayerForUserId(game, user.id)) return
                if (isTwoPlayerGame(game.players)) {
                    await this.concedeForBannedPlayer(user, game, supportsCalls)
                } else {
                    await this.emailPlayersOfBannedPlayer(user, game, supportsCalls)
                }
            } else if (game.ownerId === user.id) {
                await this.deleteGame(user, game.id)
            } else {
                await this.reopenSeatOfBannedPlayer(user, game)
            }
        })
    }

    private async reopenSeatOfBannedPlayer(user: User, game: Game): Promise<void> {
        const [updatedGame, updatedFields, existingGame] = await this.gameStore.updateGame({
            game,
            fields: { players: game.players },
            validator: (existingGame, fieldsToUpdate) => {
                const players = structuredClone(existingGame.players)
                const seat = findPlayerForUserId({ ...existingGame, players }, user.id)
                if (
                    !seat ||
                    (existingGame.status !== GameStatus.WaitingForPlayers &&
                        existingGame.status !== GameStatus.WaitingToStart)
                ) {
                    return UpdateValidationResult.Cancel
                }
                seat.userId = undefined
                seat.name = ''
                seat.status = PlayerStatus.Open
                fieldsToUpdate.players = players
                return UpdateValidationResult.Proceed
            }
        })
        if (updatedFields.length === 0) return
        await this.notifyGameAudience(GameNotificationAction.Update, { game: updatedGame })
        await this.notifyDeclined(
            user,
            updatedGame,
            this.findValidPlayerForUser({ user, game: existingGame })
        )
    }

    private async concedeForBannedPlayer(
        user: User,
        game: Game,
        supportsCalls: (titleId: string) => Promise<boolean>
    ): Promise<void> {
        const opponent = game.players.find((player) => player.userId !== user.id)
        if (!opponent) return
        try {
            await this.requestCall({
                user,
                definition: this.getRequiredTitle(game),
                gameId: game.id,
                declaredWinnerId: opponent.id,
                publishedUiSupportsCalls: await supportsCalls(game.typeId)
            })
        } catch (error) {
            if (!(error instanceof DisallowedPlayerVoteError)) throw error
            console.log(
                JSON.stringify({
                    event: 'banned_player_concession_refused',
                    gameId: game.id,
                    userId: user.id,
                    reason: error.message
                })
            )
        }
    }

    private async emailPlayersOfBannedPlayer(
        user: User,
        game: Game,
        supportsCalls: (titleId: string) => Promise<boolean>
    ): Promise<void> {
        if (callRequestIneligibility(game) || !(await supportsCalls(game.typeId))) return
        for (const player of game.players) {
            if (!player.userId || player.userId === user.id) continue
            const recipient = await this.userService.getUser(player.userId)
            if (!recipient || !receivesGameEmail(recipient)) continue
            await this.taskService.createPushTask({
                queue: 'game-end-email',
                path: '/email/sendPlayerRemovedEmail',
                payload: {
                    removedUserId: user.id,
                    gameId: game.id,
                    toEmail: recipient.email,
                    recipientId: recipient.id
                } satisfies PlayerRemovedEmailTask,
                uniqueName: `player-removed-${user.id}-${game.id}-${recipient.id}`
            })
        }
    }

    // One Game's failure must not hold up the rest; the caller's task retries what is left.
    private async settleForEachGame(
        games: Game[],
        settle: (game: Game) => Promise<void>
    ): Promise<void> {
        const failures: unknown[] = []
        for (const game of games) {
            try {
                await settle(game)
            } catch (error) {
                console.error(`Could not settle game ${game.id}`, error)
                failures.push(error)
            }
        }
        if (failures.length > 0) {
            throw new AggregateError(failures, `${failures.length} games could not be settled`)
        }
    }

    async deleteGame(user: User, gameId: string): Promise<void> {
        const game = await this.getGame({ gameId })
        if (!game) {
            throw new GameNotFoundError({ id: gameId })
        }
        assertOrdinaryGame(game)

        const isAdmin = user.roles.includes(Role.Admin)
        if (game.ownerId !== user.id && !isAdmin) {
            throw new UnauthorizedAccessError({ user, gameId })
        }

        await this.gameStore.deleteGame(game, (existingGame) => {
            if (!isAdmin && !ownerMayDeleteGame(existingGame)) {
                throw new FinishedGameDeletionError({ id: gameId })
            }
        })
        await this.notifyGameAudience(GameNotificationAction.Delete, { game })
        await this.forgetGameFollows(game)
        await this.forgetGameUnreadChats(game)
    }

    async forkGame({
        definition,
        gameId,
        actionIndex,
        name,
        owner
    }: {
        definition: GameDefinition
        gameId: string
        actionIndex: number
        name?: string
        owner: User
    }): Promise<Game> {
        const data = await this.gameStore.loadGameData(gameId)
        if (!data) {
            throw new GameNotFoundError({ id: gameId })
        }
        const { game, actions } = data
        if (!game.state || game.typeId !== definition.info.id) {
            throw new GameForkError(gameId, actionIndex)
        }
        const fork = createGameFork({
            game,
            state: game.state,
            actions,
            actionIndex,
            runtime: definition.runtime,
            name
        })
        this.assertGameNameAllowed(fork.game, owner)
        fork.game.ownerId = owner.id
        this.assignSeries(fork.game, definition)
        fork.game.storage = GameStorage.Remote
        fork.game.status = GameStatus.WaitingForPlayers
        fork.game.lastActionAt = undefined
        for (const player of fork.game.players) {
            player.status = player.userId === owner.id ? PlayerStatus.Joined : PlayerStatus.Reserved
        }
        const { storedGame } = await this.gameStore.writeFullGameData(
            fork.game,
            fork.state,
            fork.actions
        )
        const forkedGame = this.ownerPlaysAlone(storedGame)
            ? await this.startAtOnce(definition, storedGame)
            : storedGame
        await this.notifyGameAudience(GameNotificationAction.Create, { game: forkedGame })
        return forkedGame
    }

    canAccessHostView(user: User): boolean {
        return this.hasDeveloperAccess(user)
    }

    async getGameEtag(gameId: string): Promise<string> {
        const etag = await this.gameStore.getGameEtag(gameId)
        assertExists(etag, `Game ${gameId} ETag is unavailable`)
        return etag
    }

    async getGameEtagForUser({
        gameId,
        hostView = false,
        publishedUiSupportsReplay,
        user
    }: {
        gameId: string
        hostView?: boolean
        publishedUiSupportsReplay?: PublishedUiSupportsReplay
        user: User
    }): Promise<string | undefined> {
        this.assertHostViewAccess({ gameId, hostView, user })

        const game = await this.getGame({ gameId })
        if (game === undefined) {
            return undefined
        }

        const definition = this.getRequiredTitle(game)
        const plansAhead = PlanKeeper.forTitle(definition) !== undefined
        const [canonicalEtag, replaySeat] = await Promise.all([
            this.getGameEtag(gameId),
            this.hostReplaySeat({ game, hostView, publishedUiSupportsReplay, user }),
            plansAhead && this.replaceMissedTask(game)
        ])
        const carriesPlan = !hostView && plansAhead
        const seat = replaySeat ?? (carriesPlan ? this.replaySeat(game, user) : undefined)
        return createGameRepresentationEtag({
            canonicalEtag,
            game,
            hostView,
            visibility: definition.runtime.visibility,
            replaySeatId: seat?.id,
            user
        })
    }

    async getGame({
        gameId,
        withState = false
    }: {
        gameId: string
        withState?: boolean
    }): Promise<Game | undefined> {
        return await this.gameStore.findGameById(gameId, withState)
    }

    async getGameData(gameId: string): Promise<GameData | undefined> {
        return await this.gameStore.loadGameData(gameId)
    }

    async getGameActions(game: Game): Promise<GameAction[]> {
        return await this.gameStore.findActionsForGame(game)
    }

    async getGameForUser({
        gameId,
        hostView = false,
        includeActions = true,
        publishedUiSupportsReplay,
        user
    }: {
        gameId: string
        hostView?: boolean
        includeActions?: boolean
        publishedUiSupportsReplay?: PublishedUiSupportsReplay
        user: User
    }): Promise<GameRepresentation | undefined> {
        this.assertHostViewAccess({ gameId, hostView, user })

        const data = await this.gameStore.readGameData(gameId, async (reader) => {
            const seat = await this.hostReplaySeat({
                game: reader.game,
                hostView,
                publishedUiSupportsReplay,
                user
            })
            const [replay, plan, actions] = await Promise.all([
                seat && reader.playerReplay(seat.id),
                hostView ? undefined : this.readOwnPlan(reader, user),
                includeActions ||
                (reader.game.state !== undefined && reader.game.state.actionChecksum === undefined)
                    ? reader.actions()
                    : []
            ])
            return { game: reader.game, replay, plan, actions }
        })
        if (!data) return undefined
        const { game, replay, plan, actions } = data
        const definition = this.getRequiredTitle(game)

        if (game.state && game.state.actionChecksum === undefined) {
            const checksum = await this.backfillChecksum(game.state, actions)
            game.state.actionChecksum = checksum
        }

        const projection = includeActions
            ? historyProjection({ game, hostView, visibility: definition.runtime.visibility, user })
            : undefined
        const cached =
            projection !== undefined && actions.length > 0
                ? await this.projectedHistory?.read(
                      {
                          gameId,
                          perspective: projection.perspective,
                          logicVersion: definition.info.metadata.version
                      },
                      actions.map((action) => action.id)
                  )
                : undefined
        const projectedPrefix = cached?.actions ?? []

        const runAndPersist = async (): Promise<ProjectedGameRepresentation> => {
            const projected = await measure('projection.response.game', () =>
                projectGameRepresentationAsync({
                    game,
                    actions: includeActions ? actions : [],
                    includeActions,
                    hostView,
                    runtime: definition.runtime,
                    visibility: definition.runtime.visibility,
                    user,
                    projectedPrefix
                })
            )
            if (projected.historyFullyProjected) {
                await cached?.save(projected.representation.actions.slice(projectedPrefix.length))
            }
            return projected
        }
        let result: ProjectedGameRepresentation
        let isLeader = true
        if (
            projection === undefined ||
            !includeActions ||
            game.state === undefined ||
            actions.length <= projectedPrefix.length
        ) {
            result = await runAndPersist()
        } else {
            const metadataDigest = createHash('sha256')
                .update(JSON.stringify(omitGameState(game)))
                .digest('base64url')
            const flightKey = `${gameId}:${Visibility.perspectiveKey(projection.perspective)}:${definition.info.metadata.version}:${game.state.actionCount}:${game.state.actionChecksum}:${projectedPrefix.length}:${metadataDigest}`
            const inFlight = (this.inFlightProjections ??= new Map())
            const existing = inFlight.get(flightKey)
            if (existing !== undefined) {
                result = await existing
                isLeader = false
            } else {
                const pending = runAndPersist()
                inFlight.set(flightKey, pending)
                try {
                    result = await pending
                } finally {
                    inFlight.delete(flightKey)
                }
            }
        }
        const representation = isLeader
            ? result.representation
            : structuredClone(result.representation)
        if (projection !== undefined) {
            countTiming('projection.history.cached', projectedPrefix.length)
            if (isLeader) {
                countTiming('projection.history.projected', actions.length - projectedPrefix.length)
            }
        }
        const own = plan ? { ...representation, plan } : representation
        if (!replay) return own
        return {
            ...own,
            hostReplaySupported: true,
            replayRevision: replay.revision,
            ...(replay.state ? { replayState: replay.state } : {})
        }
    }

    private async hostReplaySeat({
        game,
        hostView,
        publishedUiSupportsReplay,
        user
    }: {
        game: Game
        hostView: boolean
        publishedUiSupportsReplay?: PublishedUiSupportsReplay
        user: User
    }): Promise<Player | undefined> {
        if (hostView || !(await publishedUiSupportsReplay?.(game.typeId))) return undefined
        return this.replaySeat(game, user)
    }

    private replaySeat(game: Game, user: User): Player | undefined {
        return game.hotseat ? undefined : findPlayerForUserId(game, user.id)
    }

    private firstRemovedIndex(removed: readonly GameAction[]): number {
        const index = removed.at(0)?.index
        assertExists(index, 'A reversal removes an Action without an index')
        return index
    }

    async userHasCachedActiveGames(user: User): Promise<boolean> {
        return await this.gameStore.hasCachedActiveGames(user)
    }

    async getActiveGamesForUser(user: User): Promise<Game[]> {
        const games = await this.gameStore.findGamesForUser(user, GameStatusCategory.Active)
        const filteredGames = games.filter(
            (game) =>
                game.status === GameStatus.Started ||
                game.status === GameStatus.WaitingToStart ||
                game.status === GameStatus.WaitingForPlayers
        )
        return filteredGames
    }

    async getActiveGamesForTitle(titleId: string): Promise<Game[]> {
        return this.gameStore.findActiveGamesForTitle(titleId)
    }

    async getOpenGamesForTitle(titleId: string): Promise<Game[]> {
        return await this.gameStore.findOpenGamesForTitle(titleId)
    }

    async getTitleActivity(titleId: string): Promise<TitleActivity> {
        return this.gameStore.findTitleActivity(titleId)
    }

    getTitleName(titleId: string): string {
        return this.getTitle(titleId)?.info.metadata.name ?? titleId
    }

    getSeriesTitleIds(seriesId: string, roles: readonly Role[]): string[] {
        return this.getTitles()
            .filter(
                ({ info }) =>
                    info.metadata.series === seriesId && canDiscoverTitle(info.metadata, roles)
            )
            .map(({ info }) => info.id)
    }

    async getSeriesActivity(seriesId: string, titleIds: string[]): Promise<SeriesActivity> {
        const activity = await this.gameStore.findSeriesActivity(seriesId)
        const listed = (games: Game[]) => games.filter((game) => titleIds.includes(game.typeId))
        return {
            open: listed(activity.open),
            inProgress: listed(activity.inProgress),
            recentlyFinished: listed(activity.recentlyFinished)
        }
    }

    getLobbyTitleIds(scope: LobbyScope, roles: readonly Role[]): string[] {
        if (scope.kind === 'series') return this.getSeriesTitleIds(scope.seriesId, roles)
        return this.getTitles()
            .filter(({ info }) => canDiscoverTitle(info.metadata, roles))
            .map(({ info }) => info.id)
    }

    async getLobbyRevision(scope: LobbyScope): Promise<ActivityRevision> {
        return this.gameStore.findLobbyRevision(scope)
    }

    async getLobbySummary({ scope, titleIds, build }: LobbyRead): Promise<LobbySummary> {
        const { listings, open } = await this.gameStore.findLobbyListings(scope, {
            withOpenGames: true,
            build
        })
        return lobbySummary(listings, open, new Set(titleIds))
    }

    async getLobbyPage(
        { scope, titleIds, build }: LobbyRead,
        request: LobbyPageRequest
    ): Promise<LobbyPage> {
        const { listings } = await this.gameStore.findLobbyListings(scope, {
            withOpenGames: false,
            build
        })
        const { gameIds, total, next } = lobbyPagePlan(listings, new Set(titleIds), request)
        const games = await this.gameStore.findLobbyCards(scope, request.list, gameIds, build)
        return { games, total, ...(next ? { next } : {}) }
    }

    async getCompletedGamesForUser(user: User): Promise<Game[]> {
        return await this.gameStore.findGamesForUser(user, GameStatusCategory.Completed)
    }

    async getGameHistoryForUser(user: User, before?: GameHistoryCursor) {
        return this.gameStore.findGameHistory(user, before)
    }

    async getGameStatsForUser(user: User) {
        return this.gameStore.findGameStats(user)
    }

    async startFinalScoresBackfill(write: boolean): Promise<string> {
        return startFinalScoresBackfill(this.taskService, write)
    }

    async backfillFinalScores(task: FinalScoresBackfillTask): Promise<void> {
        await runFinalScoresBackfillPage(
            { store: this.gameStore, tasks: this.taskService, titles: this.availableTitles },
            task
        )
    }

    async startSeriesBackfill(write: boolean): Promise<string> {
        return startSeriesBackfill(this.taskService, this.availableTitles, write)
    }

    async backfillSeries(task: SeriesBackfillTask): Promise<void> {
        await runSeriesBackfillPage(
            { store: this.gameStore, tasks: this.taskService, titles: this.availableTitles },
            task
        )
    }

    async setGameState(state: GameState): Promise<void> {
        const game = await this.getGame({ gameId: state.gameId })
        if (!game) {
            throw new GameNotFoundError({ id: state.gameId })
        }
        assertOrdinaryGame(game)
        new GameEngine(this.getRequiredTitle(game).runtime).validateCanonicalState(state)
        await this.gameStore.setGameState({ gameId: state.gameId, state })
    }

    async checkSync({
        gameId,
        checksum,
        index,
        replayRevision,
        user
    }: {
        gameId: string
        checksum: number
        index: number
        replayRevision?: number
        user: User
    }): Promise<GameSyncRepresentation> {
        // Try a potentially cached check
        const currentChecksum = await this.gameStore.getActionChecksum(gameId)
        if (checksum === currentChecksum) {
            return { status: GameSyncStatus.InSync, actions: [], checksum: currentChecksum }
        }

        const data = await this.gameStore.readGameData(gameId, async (reader) => {
            const game = reader.game
            if (!game.state) {
                throw new GameNotFoundError({ id: gameId })
            }

            const state = game.state

            // Look up actions and verify the checksum
            const actions = await reader.actionRange(index + 1, state.actionCount)

            const calculatedChecksum = calculateActionChecksum(checksum, actions)

            let syncStatus = GameSyncStatus.InSync
            // If we are not in sync, we need to say so and return enough actions to hopefully allow the client to resync
            if (calculatedChecksum !== state.actionChecksum) {
                syncStatus = GameSyncStatus.OutOfSync

                // Add 10 actions in the past to help the client resync (this should cover most undo scenarios)
                const startIndex = Math.max(index - 10, 0)
                const extraActions = await reader.actionRange(
                    startIndex,
                    Math.min(index + 1, state.actionCount)
                )
                actions.unshift(...extraActions)
            }
            const seat = replayRevision === undefined ? undefined : this.replaySeat(game, user)
            const replay = seat && {
                seat,
                read: await reader.playerReplay(seat.id, replayRevision)
            }
            const plan = await this.readOwnPlan(reader, user)
            return { game, actions, syncStatus, replay, plan }
        })
        if (!data) throw new GameNotFoundError({ id: gameId })
        const { game, actions, syncStatus, replay, plan } = data
        const definition = this.getRequiredTitle(game)
        const synced = createGameSyncRepresentation({
            game,
            status: syncStatus,
            actions,
            runtime: definition.runtime,
            visibility: definition.runtime.visibility,
            user
        })
        const representation = plan ? { ...synced, plan } : synced
        if (!replay || replayRevision === undefined || replay.read.revision <= replayRevision) {
            return representation
        }
        const { state, revision } = replay.read
        return {
            ...representation,
            replayUpdate: state
                ? { kind: 'replace', state }
                : { kind: 'cleared', playerId: replay.seat.id, revision }
        }
    }

    async checkInvitation({ user, gameId }: { user: User; gameId: string }): Promise<Game> {
        const game = await this.getGame({ gameId })
        if (!game) {
            throw new GameNotFoundError({ id: gameId })
        }

        if (game.status != GameStatus.WaitingForPlayers) {
            throw new GameNotWaitingForPlayersError({ id: game.id })
        }

        const player = this.findValidPlayerForUser({ user, game })

        if (player.status === PlayerStatus.Joined) {
            throw new UserAlreadyJoinedError({ user, gameId: game.id })
        } else if (player.status === PlayerStatus.Declined) {
            throw new UserAlreadyDeclinedError({ user, gameId: game.id })
        }

        return game
    }

    async updateGame({
        gameId,
        fields,
        user
    }: {
        gameId: string
        fields: Partial<Game>
        user: User
    }): Promise<Game> {
        if (Object.hasOwn(fields, 'tournament') || Object.hasOwn(fields, 'concedable'))
            throw new TournamentGameError('Tournament membership cannot be changed')
        assert(!Object.hasOwn(fields, 'protectedInformation'), 'Game protection cannot be changed')
        const game = await this.getGame({ gameId })
        if (!game) {
            throw new GameNotFoundError({ id: gameId })
        }
        assertOrdinaryGame(game)

        if (game.ownerId !== user.id && !user.roles.includes(Role.Admin)) {
            throw new UnauthorizedAccessError({ user, gameId })
        }
        const owner = user.id === game.ownerId ? user : await this.userService.getUser(game.ownerId)

        if (fields.paceMinutes !== undefined) {
            fields.paceMinutes = snapPaceMinutes(fields.paceMinutes)
        }

        if (fields.name !== undefined) {
            fields.name = fields.name.trim()
            if (fields.name.length === 0) {
                throw new GamePropertyIsRequiredError({ id: gameId, field: 'name' })
            }
        }

        let usersByPlayerId: Record<string, User> = {}
        if (fields.players === undefined) {
            delete fields.playerCounts
        } else {
            const definition = await this.getTitle(game.typeId)
            if (!definition) {
                // This should be a different error, but also should never happen
                throw new GameNotFoundError({ id: gameId })
            }

            this.validatePlayerCount(gameId, fields.players, definition)
            fields.playerCounts = this.requestedPlayerCounts(game, fields.playerCounts)
            this.validatePlayerCounts(gameId, fields.playerCounts, fields.players, definition)

            usersByPlayerId = await this.validateAndPopulatePlayers(fields.players, owner)
            if (fields.isPublic === false) {
                if (fields.players.find((p) => !p.userId)) {
                    throw new PrivateGameNotFullError({ id: gameId })
                }
            }

            this.checkForDuplicatePlayers(fields.players)
        }

        const [updatedGame, updatedFields, originalGame] = await this.gameStore.updateGame({
            game,
            fields,
            validator: (existingGame, fieldsToUpdate) => {
                // Only waiting games can be updated by the user
                if (
                    existingGame.status !== GameStatus.WaitingForPlayers &&
                    existingGame.status !== GameStatus.WaitingToStart
                ) {
                    throw new GameAlreadyStartedError({ id: gameId })
                }

                if (fieldsToUpdate.players !== undefined) {
                    if (fieldsToUpdate.isPublic === undefined && existingGame.isPublic === false) {
                        if (fieldsToUpdate.players.find((p) => !p.userId)) {
                            throw new PrivateGameNotFullError({ id: gameId })
                        }
                    }

                    // set appropriate statuses based on existing ones
                    const existingGameStatusesByUserId: Record<string, PlayerStatus> = {}
                    for (const player of existingGame.players) {
                        if (player.userId) {
                            existingGameStatusesByUserId[player.userId] = player.status
                        }
                    }
                    for (const player of fieldsToUpdate.players) {
                        if (!player.userId) {
                            continue
                        }
                        if (player.userId === existingGame.ownerId) {
                            player.status = PlayerStatus.Joined
                            continue
                        }
                        const existingStatus = existingGameStatusesByUserId[player.userId]
                        if (
                            !existingStatus ||
                            (existingStatus === PlayerStatus.Declined &&
                                player.status === PlayerStatus.Reserved)
                        ) {
                            player.status = PlayerStatus.Reserved
                        } else {
                            player.status = existingStatus
                        }
                    }

                    this.assertOwnerSeatedUnlessDeveloper(
                        { ...existingGame, players: fieldsToUpdate.players },
                        owner
                    )
                }

                if (existingGame.unlisted && fieldsToUpdate.isPublic === false) {
                    throw new UnlistedGameNotPublicError({ id: gameId })
                }

                const updated = { ...existingGame, ...fieldsToUpdate }
                if (fieldsToUpdate.players !== undefined || fieldsToUpdate.config !== undefined) {
                    this.validateChoices(
                        updated,
                        listedPlayerCounts(updated),
                        this.getRequiredTitle(existingGame)
                    )
                }

                const nameOrPublicSettingChanged =
                    updated.name !== existingGame.name || updated.isPublic !== existingGame.isPublic
                if (nameOrPublicSettingChanged) this.assertGameNameAllowed(updated, user)

                if (fieldsToUpdate.isPublic === false && fieldsToUpdate.players === undefined) {
                    if (existingGame.players.find((p) => !p.userId)) {
                        throw new PrivateGameNotFullError({ id: gameId })
                    }
                }

                return UpdateValidationResult.Proceed
            }
        })

        // Send invites (TODO: or removals)
        if (updatedFields.includes('players')) {
            const preExistingGameStatusesByUserId: Record<string, PlayerStatus> = {}
            for (const player of originalGame.players) {
                if (player.userId) {
                    preExistingGameStatusesByUserId[player.userId] = player.status
                }
            }

            for (const player of updatedGame.players) {
                if (!player.userId || player.userId === updatedGame.ownerId) {
                    continue
                }

                const preExistingStatus = preExistingGameStatusesByUserId[player.userId]
                if (
                    !preExistingStatus ||
                    (preExistingStatus === PlayerStatus.Declined &&
                        player.status === PlayerStatus.Reserved)
                ) {
                    const invitee = usersByPlayerId[player.id]
                    if (!invitee) {
                        // This really should never happen, so lets not bother with an error
                        continue
                    }
                    await this.emailGameInvitation({
                        owner: user,
                        game: updatedGame,
                        user: invitee
                    })
                    await this.notifyWasInvited(invitee, user, updatedGame)
                }
            }
        }

        await this.notifyGameAudience(GameNotificationAction.Update, { game: updatedGame })
        await this.ensureAutoStartScheduled(updatedGame)
        if (!this.ownerPlaysAlone(updatedGame)) return updatedGame

        const startedGame = await this.startAtOnce(this.getRequiredTitle(updatedGame), updatedGame)
        await this.notifyStartedGame(startedGame)
        return startedGame
    }

    async joinGame({ user, gameId }: { user: User; gameId: string }): Promise<Game> {
        const game = await this.getGame({ gameId })
        if (!game) {
            throw new GameNotFoundError({ id: gameId })
        }
        assertOrdinaryGame(game)

        const [updatedGame, updatedFields] = await this.gameStore.updateGame({
            game,
            fields: { players: game.players },
            validator: (existingGame, fieldsToUpdate) => {
                const existingPlayer = findPlayerForUserId(existingGame, user.id)
                if (existingGame.isPublic && existingPlayer?.status === PlayerStatus.Joined) {
                    return UpdateValidationResult.Cancel
                }
                if (existingGame.status !== GameStatus.WaitingForPlayers) {
                    throw new GameNotWaitingForPlayersError({ id: existingGame.id })
                }
                if (!existingGame.isPublic) {
                    this.findValidPlayerForUser({ user, game: existingGame })
                    if (existingPlayer?.status === PlayerStatus.Joined) {
                        throw new UserAlreadyJoinedError({ user, gameId: game.id })
                    }
                }

                const players = structuredClone(existingGame.players)
                const player = existingPlayer
                    ? players.find((candidate) => candidate.id === existingPlayer.id)
                    : players.find((candidate) => candidate.status === PlayerStatus.Open)
                if (!player) {
                    throw new GameNotWaitingForPlayersError({ id: existingGame.id })
                }
                if (!existingPlayer) {
                    player.userId = user.id
                    player.name = user.username ?? 'Player'
                }
                player.status = PlayerStatus.Joined
                fieldsToUpdate.players = players
                if (this.becomesStartable({ ...existingGame, players })) {
                    fieldsToUpdate.startableNotified = true
                }
                return UpdateValidationResult.Proceed
            }
        })

        if (updatedFields.length === 0) {
            await this.ensureAutoStartScheduled(updatedGame)
            return updatedGame
        }
        const player = this.findValidPlayerForUser({ user, game: updatedGame })
        await this.notifyGameAudience(GameNotificationAction.Update, { game: updatedGame })
        if (user.id !== updatedGame.ownerId) {
            await this.notifyJoined(user, updatedGame, player)
        }
        if (updatedFields.includes('startableNotified')) {
            await this.notifyGameStartable(updatedGame)
        }
        await this.ensureAutoStartScheduled(updatedGame)
        await this.stopFollowingSeatedGame(user.id, updatedGame)
        return updatedGame
    }

    async declineGame({ user, gameId }: { user: User; gameId: string }): Promise<Game> {
        const game = await this.getGame({ gameId })
        if (!game) {
            throw new GameNotFoundError({ id: gameId })
        }
        assertOrdinaryGame(game)

        const [updatedGame, , existingGame] = await this.gameStore.updateGame({
            game,
            fields: { players: game.players },
            validator: (existingGame, fieldsToUpdate) => {
                if (
                    existingGame.status !== GameStatus.WaitingForPlayers &&
                    existingGame.status !== GameStatus.WaitingToStart
                ) {
                    throw new GameNotWaitingForPlayersError({ id: existingGame.id })
                }

                const players = structuredClone(existingGame.players)
                const player = this.findValidPlayerForUser({
                    user,
                    game: { ...existingGame, players }
                })
                if (player.status === PlayerStatus.Declined) {
                    throw new UserAlreadyDeclinedError({ user, gameId: game.id })
                }
                if (existingGame.isPublic) {
                    player.userId = undefined
                    player.name = ''
                    player.status = PlayerStatus.Open
                } else {
                    player.status = PlayerStatus.Declined
                }
                fieldsToUpdate.players = players
                return UpdateValidationResult.Proceed
            }
        })

        await this.notifyGameAudience(GameNotificationAction.Update, { game: updatedGame })
        await this.notifyDeclined(
            user,
            updatedGame,
            this.findValidPlayerForUser({ user, game: existingGame })
        )
        return updatedGame
    }

    async emailGameInvitation({
        owner,
        game,
        user
    }: {
        owner: User
        game: Game
        user: User
    }): Promise<void> {
        assertOrdinaryGame(game)
        if (!user.email || user.status !== UserStatus.Active) {
            throw new InvalidPlayerUserError({ user })
        }

        if (!receivesGameAndCompetitionEmail(user)) return

        const invitationData = { gameId: game.id, userId: user.id }
        //TODO fix expiration
        const token = await this.tokenService.createToken<GameInvitationTokenData>({
            type: TokenType.GameInvitation,
            data: invitationData,
            expiresInSeconds: 60 * 60 * 24 * 7 // 7 Days
        })
        await this.taskService.sendGameInvitationEmail({
            userId: owner.id,
            gameId: game.id,
            token,
            toEmail: user.email,
            inviteeId: user.id
        })
    }

    async startGame({
        definition,
        gameId,
        user
    }: {
        definition: GameDefinition
        gameId: string
        user: User
    }): Promise<Game> {
        const game = await this.getGame({ gameId })
        if (!game) {
            throw new GameNotFoundError({ id: gameId })
        }
        this.assertGameTitle(game, definition)
        assertOrdinaryGame(game)

        if (game.ownerId !== user.id && !user.roles.includes(Role.Admin)) {
            throw new UnauthorizedAccessError({ user, gameId })
        }

        const { minPlayers } = definition.info.metadata
        const startsEarly = ownerMayStartEarly(game, minPlayers)
        if (startsEarly) this.validateChoices(game, [joinedSeats(game)], definition)
        const seatedGame = startsEarly ? { ...game, players: joinedPlayers(game) } : game
        const startedGame = await this.startReadyGame(definition, seatedGame, (existingGame) => {
            if (!isReadyToStart(existingGame) && !ownerMayStartEarly(existingGame, minPlayers)) {
                throw new GameNotWaitingToStartError({ id: gameId })
            }
            return UpdateValidationResult.Proceed
        })
        assertExists(startedGame, `Game ${gameId} start was cancelled`)
        const removedPlayers = game.players.filter(
            (player) => !startedGame.players.some((seated) => seated.id === player.id)
        )
        await this.notifyStartedGame(startedGame, removedPlayers)
        return startedGame
    }

    async autoStartGame({ gameId, autoStartAt }: GameAutoStartTask): Promise<void> {
        const game = await this.getGame({ gameId })
        if (game?.autoStartAt?.getTime() !== autoStartAt) {
            return
        }

        const startedGame = await this.startReadyGame(
            this.getRequiredTitle(game),
            game,
            (existingGame) =>
                existingGame.autoStartAt?.getTime() === autoStartAt
                    ? UpdateValidationResult.Proceed
                    : UpdateValidationResult.Cancel
        )
        if (!startedGame) {
            return
        }
        try {
            await this.notifyStartedGame(startedGame)
        } catch (error) {
            // A retried task would find the game started and could not resend these notifications.
            console.error(`Failed to notify players that game ${gameId} started`, error)
        }
    }

    private ownerPlaysAlone(game: Pick<Game, 'players' | 'ownerId'>): boolean {
        return isSoloGame(game) && findPlayerForUserId(game, game.ownerId) !== undefined
    }

    private async startAtOnce(definition: GameDefinition, game: Game): Promise<Game> {
        const startedGame = await this.startReadyGame(
            definition,
            game,
            () => UpdateValidationResult.Proceed
        )
        assertExists(startedGame, `Game ${game.id} start was cancelled`)
        return omitGameState(startedGame)
    }

    private async ensureAutoStartScheduled(game: Game): Promise<void> {
        if (game.autoStartAt) {
            await enqueueGameAutoStart(this.taskService, game.id, game.autoStartAt)
        }
    }

    private async startReadyGame(
        definition: GameDefinition,
        game: Game,
        validateReady: (existingGame: Game) => UpdateValidationResult
    ): Promise<Game | undefined> {
        let readiness = UpdateValidationResult.Proceed
        const validateCurrentReadyGame = (existingGame: Game) => {
            readiness = validateReady(existingGame)
            if (
                readiness === UpdateValidationResult.Proceed &&
                existingGame.updatedAt?.getTime() !== game.updatedAt?.getTime()
            ) {
                throw new GameUpdateCollisionError({ id: game.id })
            }
            return readiness
        }

        let startedGame: Game
        if (game.parentId) {
            // Forked games just need the status to be updated
            ;[startedGame] = await this.gameStore.updateGame({
                game,
                fields: {
                    startedAt: new Date(),
                    status: GameStatus.Started,
                    players: game.players,
                    playerCounts: undefined
                },
                validator: validateCurrentReadyGame
            })
        } else {
            const masterSeed =
                definition.runtime.randomnessVersion === 1
                    ? await this.gameStore.getMasterSeed(game.id)
                    : undefined
            const continuation = game.continuedFromGameId
                ? await this.gameStore.getContinuation(game.id)
                : undefined
            const { startedGame: initializedGame, initialState } = new GameEngine(
                definition.runtime
            ).startGame(game, { masterSeed, continuation })
            ;[startedGame] = await this.gameStore.updateGame({
                game,
                fields: {
                    startedAt: new Date(),
                    status: GameStatus.Started,
                    players: game.players,
                    playerCounts: undefined,
                    seed: initializedGame.seed,
                    ...(initializedGame.protectedInformation ? { protectedInformation: true } : {}),
                    progress: initializedGame.progress,
                    state: initialState
                },
                validator: (existingGame, fieldsToUpdate) => {
                    const result = validateCurrentReadyGame(existingGame)
                    if (result === UpdateValidationResult.Proceed) {
                        fieldsToUpdate.activePlayerIds = initialState?.activePlayerIds ?? []
                    }
                    return result
                }
            })
        }

        return readiness === UpdateValidationResult.Proceed ? startedGame : undefined
    }

    private async notifyStartedGame(game: Game, removedPlayers: Player[] = []): Promise<void> {
        const removedUsers = removedPlayers.flatMap(({ userId, status }) =>
            userId ? [{ userId, invited: status === PlayerStatus.Reserved }] : []
        )
        await this.notifyGamePlayers(
            GameNotificationAction.Update,
            { game },
            removedUsers.map(({ userId }) => userId)
        )
        await this.announceGameStart(game)
        for (const { userId, invited } of removedUsers) {
            if (invited) await this.notifyStartedWithoutYou(userId, game)
        }
    }

    private async announceGameStart(game: Game): Promise<void> {
        await this.notifyGameStarted(game)
        await this.scheduleStartingTurnNotifications(game)
        await this.sendGameStartedEmail(game)
    }

    @Retryable({
        maxAttempts: 3,
        value: [GameUpdateCollisionError]
    })
    @Timed('game.applyActionToGame')
    async applyActionToGame({
        definition,
        action,
        user,
        replayContext,
        plan,
        seen
    }: {
        definition: GameDefinition
        action: GameAction
        user: User
        replayContext?: ActionReplayContext
        plan?: GameAction[]
        /** Absent from a client that predates it, whose Action is taken as it comes. */
        seen?: SeenPosition
    }): Promise<ActionResultsRepresentation> {
        countTiming('game.action.attempts')
        const gameId = action.gameId
        let game = await this.getGame({ gameId, withState: true })
        if (!game || !game.state) {
            throw new GameNotFoundError({ id: gameId })
        }
        this.assertGameTitle(game, definition)

        // Fill in the player id if not specified
        if (!action.playerId) {
            if (game.hotseat) {
                throw Error(`Hotseat games must have player id specified on actions`)
            }
            this.fillInActionPlayerId(action, game, user)
        }

        // Validate the player id is part of the game
        const player = this.findPlayerByPlayerId(game, action.playerId)
        if (!player) {
            throw new InvalidPlayerIdError({ playerId: action.playerId, gameId })
        }

        if (!game.hotseat && !user.roles.includes(Role.Admin)) {
            this.verifyUserIsActionPlayer(action, game, user)
        }

        // Checked again with the stored Game below; checked here first because superseding a
        // declaration persists its reversal before the Action is applied.
        this.assertNotHeldUpByUndoVote(game, player, user, action)
        await this.assertPositionStands({ game, action, seen })
        game = await this.supersedeDeclaration({ definition, game, action, user })
        const reconciledRace = await this.reconcileRace({ definition, game, action })

        const initialIndex = action.index

        const initialState = game.state
        assertExists(initialState, 'Applying an Action requires current Game State')
        const gameEngine = new GameEngine(definition.runtime)
        const actionResult = measureSync('engine.execute', () =>
            gameEngine.executeCanonicalAction({
                action,
                state: initialState,
                game
            })
        )
        const { indexOffset } = actionResult
        const isOwnMove = player.userId === user.id
        const plans = this.planCommit(definition, (keeper) =>
            keeper.writesFor({
                actions: [action],
                plan: isOwnMove ? keeper.checked(action, plan) : []
            })
        )

        const recorded = await this.recordActions({
            definition,
            game,
            actionResult,
            replayContext: isOwnMove ? replayContext : undefined,
            plans,
            validate: (existingGame) =>
                this.assertNotHeldUpByUndoVote(existingGame, player, user, action),
            relatedActions: async (existingGame) => {
                // Lookup and verify the missing actions
                if (indexOffset <= 0 || initialIndex === undefined) return reconciledRace
                const missingActions = await this.gameStore.findActionRangeForGame({
                    game: existingGame,
                    startIndex: initialIndex,
                    endIndex: initialIndex + indexOffset
                })

                if (missingActions.length !== indexOffset) {
                    throw Error('Unable to find all missing actions')
                }

                if (
                    !isOutOfTurnDeclaration(action) &&
                    !missingActions.every(
                        (missingAction) =>
                            missingAction.simultaneousGroupId === action.simultaneousGroupId
                    )
                ) {
                    throw Error('Missing actions are not part of the sane simultaneous group')
                }
                return [...reconciledRace, ...missingActions]
            }
        })
        const { updatedGame, storedActions, relatedActions, priorState } = recorded

        const announced = await this.announceActionResults({
            definition,
            user,
            updatedGame,
            actionResult,
            storedActions,
            relatedActions,
            priorState
        })
        return {
            ...announced,
            ...(await this.followUp({
                definition,
                game,
                recorded,
                user,
                actingPlayerId: player.id
            }))
        }
    }

    private async recordActions({
        definition,
        game,
        actionResult,
        replayContext,
        plans,
        validate,
        relatedActions: findRelatedActions
    }: {
        definition: GameDefinition
        game: Game
        actionResult: ActionCascadeResult
        replayContext?: ActionReplayContext
        plans?: PlanCommit
        validate?: (existingGame: Game) => void
        relatedActions?: (existingGame: Game) => Promise<GameAction[]>
    }): Promise<RecordedActions> {
        const gameId = game.id
        const { processedActions, updatedState } = actionResult
        countTiming('game.processedActions', processedActions.length)
        const stored = await this.gameStore.addActionsToGame({
            game,
            actions: processedActions,
            state: updatedState,
            replayContext,
            plans,
            validator: async (
                existingGame,
                existingState,
                newState,
                actions,
                gameUpdates,
                relatedActions
            ) => {
                if (actions.length === 0) {
                    return UpdateValidationResult.Cancel
                }

                if (existingGame.status !== GameStatus.Started) {
                    throw new GameNotInProgressError({ id: gameId })
                }

                validate?.(existingGame)

                const executedState = actionResult.actionCascade.before
                if (
                    executedState.actionCount !== existingState.actionCount ||
                    executedState.actionChecksum !== existingState.actionChecksum
                ) {
                    throw new GameUpdateCollisionError({ id: gameId })
                }

                let newActionIndex = existingState.actionCount
                actions.forEach((action) => {
                    action.index = newActionIndex
                    newActionIndex += 1
                })

                const newActionCount = newActionIndex
                if (newActionCount != newState.actionCount) {
                    throw new GameUpdateCollisionError({
                        id: gameId
                    })
                }

                relatedActions.push(...((await findRelatedActions?.(existingGame)) ?? []))

                gameUpdates.activePlayerIds = newState.activePlayerIds
                gameUpdates.progress = reportGameProgress(definition.runtime, newState)
                const lastPlayerAction = findLast(actions, (a) => a.playerId != undefined)
                if (lastPlayerAction && movesPlay(actions)) {
                    gameUpdates.lastActionPlayerId = lastPlayerAction.playerId
                }
                // A finished Tournament Game is final, so an Undo Vote cannot pass after it ends.
                if (
                    newState.result &&
                    (existingGame.vote?.kind === PlayerVoteKind.Call || existingGame.tournament)
                ) {
                    gameUpdates.vote = undefined
                }
                if (
                    !existingState.result &&
                    newState.result &&
                    newState.result !== GameResult.Abandoned &&
                    definition.runtime.scoring
                ) {
                    gameUpdates.finalScores = definition.runtime.scoring.finalScores(newState)
                }

                return UpdateValidationResult.Proceed
            }
        })
        await this.schedulePlans(gameId, stored.planChange?.newlyDueAt)
        await this.wakeTournament(stored.priorState, stored.updatedGame)
        await this.startStallCheck(stored.updatedGame)
        return { ...stored, updatedState }
    }

    private async followUp({
        definition,
        game,
        recorded: { updatedGame, updatedState, priorState, replayUpdates, planChange },
        user,
        actingPlayerId
    }: {
        definition: GameDefinition
        game: Game
        recorded: RecordedActions
        user?: User
        actingPlayerId?: string
    }): Promise<OwnUpdates> {
        const replayUpdate = await this.publishReplayUpdates(game.id, replayUpdates, user)
        const plan = await this.publishPlans(game.id, planChange?.updates, user)

        await this.remindActivePlayers(updatedGame, {
            activePlayerIds: this.playersAtMove(definition, updatedState),
            alreadyActivePlayerIds: this.playersAtMove(definition, priorState),
            actingPlayerId
        })

        if (!game.result && updatedGame.result) {
            await this.sendGameEndEmail(updatedGame)
        }
        return { ...(replayUpdate ? { replayUpdate } : {}), ...(plan ? { plan } : {}) }
    }

    private async announceActionResults({
        definition,
        user,
        updatedGame,
        actionResult,
        storedActions,
        relatedActions,
        priorState
    }: {
        definition: GameDefinition
        user: User
        updatedGame: Game
        actionResult: ActionCascadeResult
        storedActions: GameAction[]
        relatedActions: GameAction[]
        priorState: GameState
    }): Promise<ActionResultsRepresentation> {
        const representation = measureSync('projection.response.action', () =>
            createActionResultsRepresentation({
                game: updatedGame,
                result: actionResult,
                storedActions,
                missingActions: relatedActions,
                priorState,
                runtime: definition.runtime,
                visibility: definition.runtime.visibility,
                user
            })
        )

        await this.publishActionResultsToPlayers({
            definition,
            updatedGame,
            actionResult,
            storedActions,
            priorState,
            precomputed: representation.perspective
                ? { perspective: representation.perspective, actions: representation.actions }
                : undefined
        })
        return representation
    }

    private async publishActionResultsToPlayers({
        definition,
        updatedGame,
        actionResult,
        storedActions,
        priorState,
        precomputed
    }: {
        definition: GameDefinition
        updatedGame: Game
        actionResult: ActionCascadeResult
        storedActions: GameAction[]
        priorState: GameState
        precomputed?: PrecomputedProjectedActions
    }): Promise<void> {
        await measure('projection.publish.action', () =>
            publishActionResults({
                game: updatedGame,
                result: actionResult,
                storedActions,
                priorState,
                runtime: definition.runtime,
                visibility: definition.runtime.visibility,
                notificationService: this.notificationService,
                projectedHistory: this.projectedHistory && {
                    cache: this.projectedHistory,
                    logicVersion: definition.info.metadata.version
                },
                precomputed
            })
        )
        await this.notifyGamePlayers(GameNotificationAction.Update, { game: updatedGame })
    }

    private async assertPositionStands({
        game,
        action,
        seen
    }: {
        game: Game
        action: GameAction
        seen?: SeenPosition
    }): Promise<void> {
        if (!seen) return
        const state = game.state
        assertExists(state, 'Checking the position requires current Game State')
        const { actionCount: startIndex } = seen
        const { actionCount: endIndex } = state
        const later =
            startIndex < endIndex
                ? await this.gameStore.findActionRangeForGame({ game, startIndex, endIndex })
                : []
        if (continuesFrom(seen, later, state)) return
        const actions = await this.gameStore.findActionsForGame(game)
        if (followsSameMove(seen, actions, action)) return
        throw new RacedActionError({
            gameId: game.id,
            actionId: action.id,
            reason: 'the position it was chosen on has been undone'
        })
    }

    private async reconcileRace({
        definition,
        game,
        action
    }: {
        definition: GameDefinition
        game: Game
        action: GameAction
    }): Promise<GameAction[]> {
        const state = game.state
        assertExists(state, 'Reconciling a race requires current Game State')
        const apiActions = definition.runtime.apiActions
        if (
            action.index === undefined ||
            action.index >= state.actionCount ||
            isOutOfTurnDeclaration(action) ||
            !Object.keys(apiActions).some((type) => isSequencedActionType(apiActions, type))
        )
            return []
        const raced = await this.gameStore.findActionRangeForGame({
            game,
            startIndex: action.index,
            endIndex: state.actionCount
        })
        if (!racesSequencedAction(apiActions, action, raced)) return []
        const outcome = proveCommutation({
            engine: new GameEngine(definition.runtime),
            apiActions,
            game,
            state,
            raced,
            late: action
        })
        if (outcome.kind === 'invalid')
            throw new RacedActionError({
                gameId: game.id,
                actionId: action.id,
                reason: outcome.reason
            })
        action.index = state.actionCount
        return raced
    }

    private assertNotHeldUpByUndoVote(
        game: Game,
        player: Player,
        user: User,
        action: GameAction
    ): void {
        if (player.userId === user.id && gameHoldsUpPlayer(game, player)) {
            throw new DisallowedActionError({
                gameId: game.id,
                actionId: action.id,
                reason: 'the undo request needs your answer first'
            })
        }
    }

    private async supersedeDeclaration({
        definition,
        game,
        action,
        user
    }: {
        definition: GameDefinition
        game: Game
        action: GameAction
        user: User
    }): Promise<Game & { state: GameState }> {
        const state = game.state
        assertExists(state, 'Superseding requires current Game State')
        const apiActions = definition.runtime.apiActions
        const disallowed = (reason: string) =>
            new DisallowedActionError({ gameId: game.id, actionId: action.id, reason })
        if (action.supersedesActionId === undefined) {
            if (!isSupersedableActionType(apiActions, action.type)) return { ...game, state }
            const lastActions =
                state.actionCount === 0
                    ? []
                    : await this.gameStore.readGameData(game.id, (reader) =>
                          reader.actionRange(state.actionCount - 1, state.actionCount)
                      )
            const duplicate = unnamedDuplicateReason(apiActions, lastActions ?? [], action)
            if (duplicate) throw disallowed(duplicate)
            return { ...game, state }
        }
        const supersedesActionId = action.supersedesActionId
        const data = await this.gameStore.readGameData(game.id, async (reader) => ({
            undoWindow: await reader.undoWindow(supersedesActionId)
        }))
        const undoWindow = data?.undoWindow
        const targetPosition =
            undoWindow?.actions.findIndex((candidate) => candidate.id === supersedesActionId) ?? -1
        if (!undoWindow || targetPosition < 0)
            throw disallowed('the Action it replaces is not in Action History')
        const window = undoWindow.actions.slice(targetPosition)
        const gameEngine = new GameEngine(definition.runtime)
        const outcome = replaceSupersededAction({
            engine: gameEngine,
            apiActions,
            game,
            state,
            window,
            replacement: action
        })
        if (outcome.kind === 'invalid') throw disallowed(outcome.reason)
        await this.persistReversal({
            definition,
            gameId: game.id,
            user,
            actionToUndo: window[0],
            startIndex: undoWindow.startIndex,
            retainedActions: undoWindow.actions.slice(0, targetPosition),
            actions: window,
            redoneActions: outcome.redone,
            updatedState: outcome.state,
            priorActionCount: state.actionCount,
            priorChecksum: state.actionChecksum,
            replay: {
                kind: 'supersede',
                firstRemovedIndex: this.firstRemovedIndex(window),
                removedCount: window.length - outcome.redone.length
            }
        })
        const reloaded = await this.getGame({ gameId: game.id, withState: true })
        const reloadedState = reloaded?.state
        if (!reloaded || !reloadedState) throw new GameNotFoundError({ id: game.id })
        return { ...reloaded, state: reloadedState }
    }

    @Retryable({
        maxAttempts: 3,
        value: [GameUpdateCollisionError]
    })
    @Timed('game.undoAction')
    async undoAction({
        user,
        definition,
        gameId,
        actionId,
        keptActionIds = [],
        undoneStepIds = [],
        capturesReplay = false,
        asAdmin = false
    }: {
        user: User
        definition: GameDefinition
        gameId: string
        actionId: string
        /** Of the target's Player, as far as they have been played. */
        keptActionIds?: readonly string[]
        /** What leaves the plan of the target's Player with the Undo. */
        undoneStepIds?: readonly string[]
        capturesReplay?: boolean
        /** Whether an administrator means to act as one, also on their own Actions. */
        asAdmin?: boolean
    }): Promise<UndoResultsRepresentation> {
        const { game, undoWindow } = await this.readUndoWindow(gameId, { actionId })
        this.assertGameTitle(game, definition)
        assertTournamentUndoAllowed(game)
        const userPlayer = this.undoingPlayer({ user, game, asAdmin }, undoWindow?.targetAction)

        if (userPlayer && undoWindow?.targetAction.playerId !== userPlayer.id) {
            throw new DisallowedUndoError({
                gameId,
                actionId,
                reason: `Cannot undo another player's action`
            })
        }

        const plan = this.planUndo({ definition, game, undoWindow, actionId })
        if (userPlayer) {
            const restriction = playerUndoRestriction(
                plan.actions,
                plan.actionToUndo,
                userPlayer.id
            )
            if (restriction) {
                throw new DisallowedUndoError({
                    gameId,
                    actionId,
                    reason: this.undoRestrictionReason(restriction)
                })
            }
        }
        const keptIds = new Set(keptActionIds)
        const kept = plan.actions.filter(({ id }) => keptIds.has(id))
        if (!kept.every((action) => canOutliveUndo(action, plan.actionToUndo))) {
            throw new DisallowedUndoError({
                gameId,
                actionId,
                reason: 'Only later actions of its player can be kept'
            })
        }

        return this.reverseActions({
            definition,
            game,
            user,
            plan,
            authority: userPlayer ? UndoAuthority.Player : UndoAuthority.Table,
            keptActionIds: keptIds,
            undoneStepIds: new Set(undoneStepIds),
            actingPlayerId: userPlayer?.id,
            replay: {
                kind: userPlayer ? 'undo' : 'adminUndo',
                captures: capturesReplay
            }
        })
    }

    /** Undefined for an administrator. One who plays along undoes their own Actions as a Player. */
    private undoingPlayer(
        { user, game, asAdmin }: { user: User; game: Game; asAdmin: boolean },
        target: GameAction | undefined
    ): Player | undefined {
        if (!user.roles.includes(Role.Admin)) return this.findValidPlayerForUser({ user, game })
        const seat = findPlayerForUserId(game, user.id)
        return !asAdmin && seat && seat.id === target?.playerId ? seat : undefined
    }

    @Timed('game.previewUndoVote')
    async previewUndoVote({
        user,
        definition,
        gameId,
        ...target
    }: {
        user: User
        definition: GameDefinition
        gameId: string
    } & UndoVoteTarget): Promise<UndoVotePreview> {
        const { game, plan } = await this.readUndoVotePlan({ definition, gameId, target })
        return this.undoVotePreview(
            { definition, game, plan },
            this.findVotingPlayer({ user, game })
        )
    }

    @Retryable({
        maxAttempts: 3,
        value: [GameUpdateCollisionError]
    })
    @Timed('game.openUndoVote')
    async openUndoVote({
        user,
        definition,
        gameId,
        targetActionId
    }: {
        user: User
        definition: GameDefinition
        gameId: string
        targetActionId: string
    }): Promise<Game> {
        const { game, plan } = await this.readUndoVotePlan({
            definition,
            gameId,
            target: { targetActionId }
        })
        const player = this.findVotingPlayer({ user, game })
        const { targetActionIndex, ownUndoReaches } = this.undoVotePreview(
            { definition, game, plan },
            player
        )
        if (ownUndoReaches) {
            throw new DisallowedPlayerVoteError({ gameId, reason: 'you can undo this yourself' })
        }

        return this.openVote(game, player, {
            id: nanoid(),
            kind: PlayerVoteKind.Undo,
            initiatorPlayerId: player.id,
            targetActionId,
            targetActionIndex,
            approvingPlayerIds: [player.id]
        })
    }

    @Timed('game.requestCall')
    async requestCall({
        user,
        definition,
        gameId,
        declaredWinnerId,
        publishedUiSupportsCalls
    }: {
        user: User
        definition: GameDefinition
        gameId: string
        declaredWinnerId?: string
        publishedUiSupportsCalls: boolean
    }): Promise<Game> {
        if (!publishedUiSupportsCalls) {
            throw new DisallowedPlayerVoteError({
                gameId,
                reason: 'this game cannot be called until its next update'
            })
        }
        const game = await this.requireGame(gameId)
        this.assertGameTitle(game, definition)
        const player = this.findVotingPlayer({
            user,
            game,
            ineligibility: callRequestIneligibility
        })
        const ineligibility = callRequestIneligibility(game)
        if (ineligibility) {
            throw new DisallowedPlayerVoteError({ gameId, reason: ineligibility })
        }
        this.validateDeclaredWinner(game, player, declaredWinnerId)
        const vote: CallVote = {
            id: nanoid(),
            kind: PlayerVoteKind.Call,
            initiatorPlayerId: player.id,
            approvingPlayerIds: [player.id],
            decliningPlayerIds: []
        }
        if (declaredWinnerId !== undefined) vote.declaredWinnerId = declaredWinnerId
        if (playerVoteOutcome(vote, game.players) === PlayerVoteOutcome.Passed) {
            return this.carryOutVote(game, vote, () =>
                this.endGameByCall({ user, definition, gameId, vote })
            )
        }
        return this.openVote(game, player, vote)
    }

    private validateDeclaredWinner(game: Game, player: Player, declaredWinnerId?: string) {
        const disallowed = (reason: string) =>
            new DisallowedPlayerVoteError({ gameId: game.id, reason })
        if (
            declaredWinnerId !== undefined &&
            !game.players.some((other) => other.id === declaredWinnerId)
        ) {
            throw disallowed('the winner is not a player in this game')
        }
        if (isTwoPlayerGame(game.players)) {
            const opponent = game.players.find((other) => other.id !== player.id)
            if (declaredWinnerId === undefined || declaredWinnerId !== opponent?.id) {
                throw disallowed('conceding makes the other player the winner')
            }
        }
    }

    private async openVote(game: Game, player: Player, vote: PlayerVote): Promise<Game> {
        const [updatedGame] = await this.gameStore.updateGame({
            game,
            fields: { vote },
            validator: (existingGame) => {
                // An Undo Vote's target was found in the history as it was read. Any write since
                // may have moved it, even one that moves no play on, like replacing a declaration.
                if (
                    vote.kind === PlayerVoteKind.Undo &&
                    existingGame.updatedAt?.getTime() !== game.updatedAt?.getTime()
                ) {
                    throw new GameUpdateCollisionError({ id: game.id })
                }
                const ineligibility =
                    vote.kind === PlayerVoteKind.Call
                        ? callRequestIneligibility(existingGame)
                        : playerVoteIneligibility(existingGame)
                if (ineligibility) {
                    throw new DisallowedPlayerVoteError({ gameId: game.id, reason: ineligibility })
                }
                if (existingGame.vote) {
                    throw new DisallowedPlayerVoteError({
                        gameId: game.id,
                        reason: 'a vote is open'
                    })
                }
                return UpdateValidationResult.Proceed
            }
        })
        await this.notifyGamePlayers(GameNotificationAction.Update, { game: updatedGame })
        await this.notifyPlayerVoteRequested(updatedGame, vote, player)
        return updatedGame
    }

    @Timed('game.approveVote')
    async approveVote({
        user,
        definition,
        gameId,
        voteId,
        capturesReplay = false
    }: {
        user: User
        definition: GameDefinition
        gameId: string
        voteId: string
        capturesReplay?: boolean
    }): Promise<Game> {
        const game = await this.requireGame(gameId)
        this.assertGameTitle(game, definition)
        const player = this.findVotingPlayer({ user, game })
        const [updatedGame, updatedFields] = await this.gameStore.updateGame({
            game,
            fields: {},
            validator: (existingGame, fields) => {
                const vote = existingGame.vote
                if (vote?.id !== voteId) {
                    throw new DisallowedPlayerVoteError({ gameId, reason: 'the vote is closed' })
                }
                if (vote.approvingPlayerIds.includes(player.id)) {
                    return UpdateValidationResult.Cancel
                }
                if (
                    vote.kind === PlayerVoteKind.Call &&
                    vote.decliningPlayerIds.includes(player.id)
                ) {
                    throw new DisallowedPlayerVoteError({ gameId, reason: 'you declined' })
                }
                fields.vote = {
                    ...vote,
                    approvingPlayerIds: [...vote.approvingPlayerIds, player.id]
                }
                return UpdateValidationResult.Proceed
            }
        })
        if (updatedFields.length > 0) {
            await this.notifyGamePlayers(GameNotificationAction.Update, { game: updatedGame })
        }

        const vote = updatedGame.vote
        if (
            vote?.id !== voteId ||
            playerVoteOutcome(vote, updatedGame.players) !== PlayerVoteOutcome.Passed
        ) {
            return updatedGame
        }
        return this.carryOutVote(updatedGame, vote, () =>
            vote.kind === PlayerVoteKind.Undo
                ? this.resolveUndoVote({
                      user,
                      definition,
                      gameId,
                      vote,
                      approvingPlayer: player,
                      capturesReplay
                  })
                : this.endGameByCall({ user, definition, gameId, vote })
        )
    }

    @Timed('game.declineVote')
    async declineVote({
        user,
        gameId,
        voteId
    }: {
        user: User
        gameId: string
        voteId: string
    }): Promise<Game> {
        const game = await this.requireGame(gameId)
        const player = this.findVotingPlayer({ user, game })
        if (game.vote?.kind !== PlayerVoteKind.Call) {
            const [updatedGame, closedVote] = await this.closeVote(game, voteId)
            if (
                closedVote?.kind === PlayerVoteKind.Undo &&
                closedVote.initiatorPlayerId !== player.id
            ) {
                await this.notifyUndoVoteDeclined(updatedGame, closedVote, player)
            }
            return updatedGame
        }
        const [updatedGame, updatedFields] = await this.gameStore.updateGame({
            game,
            fields: {},
            validator: (existingGame, fields) => {
                const vote = existingGame.vote
                if (vote?.id !== voteId || vote.kind !== PlayerVoteKind.Call) {
                    throw new DisallowedPlayerVoteError({ gameId, reason: 'the vote is closed' })
                }
                if (!awaitsAnswerFrom(vote, player.id)) {
                    return UpdateValidationResult.Cancel
                }
                const declined = {
                    ...vote,
                    decliningPlayerIds: [...vote.decliningPlayerIds, player.id]
                }
                fields.vote =
                    playerVoteOutcome(declined, existingGame.players) === PlayerVoteOutcome.Failed
                        ? undefined
                        : declined
                return UpdateValidationResult.Proceed
            }
        })
        if (updatedFields.length > 0) {
            await this.notifyGamePlayers(GameNotificationAction.Update, { game: updatedGame })
        }
        return updatedGame
    }

    @Timed('game.withdrawVote')
    async withdrawVote({
        user,
        gameId,
        voteId
    }: {
        user: User
        gameId: string
        voteId: string
    }): Promise<Game> {
        const game = await this.requireGame(gameId)
        const player = this.findVotingPlayer({ user, game })
        if (game.vote?.id === voteId && game.vote.initiatorPlayerId !== player.id) {
            throw new DisallowedPlayerVoteError({
                gameId,
                reason: 'only the player who asked can withdraw it'
            })
        }
        const [updatedGame] = await this.closeVote(game, voteId)
        return updatedGame
    }

    @Retryable({
        maxAttempts: 3,
        value: [GameUpdateCollisionError]
    })
    private async resolveUndoVote({
        user,
        definition,
        gameId,
        vote,
        approvingPlayer,
        capturesReplay
    }: {
        user: User
        definition: GameDefinition
        gameId: string
        vote: UndoVote
        approvingPlayer: Player
        capturesReplay: boolean
    }): Promise<Game> {
        const { game, undoWindow } = await this.readUndoWindow(gameId, {
            actionId: vote.targetActionId
        })
        if (game.vote?.id !== vote.id) {
            return game
        }
        let plan: UndoPlan
        try {
            plan = this.planUndo({ definition, game, undoWindow, actionId: vote.targetActionId })
        } catch (error) {
            if (error instanceof DisallowedUndoError) {
                const [updatedGame] = await this.closeVote(game, vote.id)
                return updatedGame
            }
            throw error
        }
        const representation = await this.reverseActions({
            definition,
            game,
            user,
            plan,
            authority: UndoAuthority.Table,
            actingPlayerId: approvingPlayer.id,
            resolvingVoteId: vote.id,
            replay: { kind: 'undoVote', captures: capturesReplay }
        })
        return representation.game
    }

    private async carryOutVote(
        game: Game,
        vote: PlayerVote,
        carryOut: () => Promise<Game>
    ): Promise<Game> {
        try {
            return await carryOut()
        } catch (error) {
            // Nobody is left to vote on a passed vote, so one that cannot be carried out closes.
            await this.closeVote(game, vote.id)
            throw error
        }
    }

    @Retryable({
        maxAttempts: 3,
        value: [GameUpdateCollisionError]
    })
    private async endGameByCall({
        user,
        definition,
        gameId,
        vote
    }: {
        user: User
        definition: GameDefinition
        gameId: string
        vote: CallVote
    }): Promise<Game> {
        const game = await this.getGame({ gameId, withState: true })
        const state = game?.state
        if (!game || !state) {
            throw new GameNotFoundError({ id: gameId })
        }
        const gameOver = new DisallowedPlayerVoteError({ gameId, reason: 'the game is over' })
        if (game.status !== GameStatus.Started || state.result !== undefined) {
            throw gameOver
        }
        const action = createCallGameAction({
            gameId,
            index: state.actionCount,
            ballot: vote,
            players: game.players
        })
        const ended = await this.appendCall({
            definition,
            game,
            state,
            action,
            validate: (existingGame) => {
                if (existingGame.status !== GameStatus.Started) {
                    throw gameOver
                }
                if (!isTwoPlayerGame(existingGame.players) && existingGame.vote?.id !== vote.id) {
                    throw new DisallowedPlayerVoteError({ gameId, reason: 'the vote is closed' })
                }
                return UpdateValidationResult.Proceed
            }
        })
        const representation = await this.announceActionResults({ definition, user, ...ended })
        await this.sendGameEndEmail(representation.game)
        return representation.game
    }

    /**
     * Ends a Stalled Game as abandoned. Returns false, changing nothing, when its title cannot
     * offer calls yet or the Game has moved or ended since it was found stalled.
     */
    @Retryable({
        maxAttempts: 3,
        value: [GameUpdateCollisionError]
    })
    async endStalledGame({
        gameId,
        supportsCalls,
        now = new Date()
    }: {
        gameId: string
        supportsCalls: (titleId: string) => Promise<boolean>
        now?: Date
    }): Promise<boolean> {
        const game = await this.getGame({ gameId, withState: true })
        const state = game?.state
        const due = (candidate: Game) => gameStallLevel(candidate, now) === GameStallLevel.Due
        if (!game || !state || state.result !== undefined || !due(game)) return false
        if (!(await supportsCalls(game.typeId))) return false

        const definition = this.getRequiredTitle(game)
        const ended = await this.appendCall({
            definition,
            game,
            state,
            action: createStalledGameAction({ gameId, index: state.actionCount }),
            validate: (existingGame, existingState) =>
                due(existingGame) && existingState.result === undefined
                    ? UpdateValidationResult.Proceed
                    : UpdateValidationResult.Cancel
        })
        if (ended.storedActions.length === 0) return false

        await this.publishActionResultsToPlayers({ definition, ...ended })
        await this.sendGameEndEmail(ended.updatedGame)
        return true
    }

    // Appends a callGame Action at the state it was built on, recording its call on the Game.
    private async appendCall({
        definition,
        game,
        state,
        action,
        validate
    }: {
        definition: GameDefinition
        game: Game
        state: GameState
        action: CallGameAction
        validate: (existingGame: Game, existingState: GameState) => UpdateValidationResult
    }) {
        const actionResult = measureSync('engine.execute', () =>
            new GameEngine(definition.runtime).executeCanonicalAction({ action, state, game })
        )
        const stored = await this.gameStore.addActionsToGame({
            game,
            actions: actionResult.processedActions,
            state: actionResult.updatedState,
            plans: this.planCommit(definition),
            validator: async (existingGame, existingState, newState, _actions, gameUpdates) => {
                if (validate(existingGame, existingState) === UpdateValidationResult.Cancel) {
                    return UpdateValidationResult.Cancel
                }
                if (
                    existingState.actionCount !== state.actionCount ||
                    existingState.actionChecksum !== state.actionChecksum
                ) {
                    throw new GameUpdateCollisionError({ id: game.id })
                }
                gameUpdates.activePlayerIds = newState.activePlayerIds
                gameUpdates.vote = undefined
                gameUpdates.call = action.call
                return UpdateValidationResult.Proceed
            }
        })
        await this.publishReplayUpdates(game.id, stored.replayUpdates)
        // A conceded Knockout Game settles its Table like any other ending.
        if (stored.storedActions.length) await this.wakeTournament(state, stored.updatedGame)
        return { actionResult, ...stored }
    }

    /** Wakes a Tournament's dispatch once one of its Games has just ended. */
    private async wakeTournament(priorState: Pick<GameState, 'result'>, game: Game) {
        if (priorState.result || !game.result || !game.tournament) return
        try {
            await enqueueTournamentTask(this.taskService, {
                tournamentId: game.tournament.tournamentId
            })
        } catch (error) {
            console.error('Failed to enqueue tournament completion task', error)
        }
    }

    private async closeVote(game: Game, voteId: string): Promise<[Game, PlayerVote | undefined]> {
        let openVote: PlayerVote | undefined
        const [updatedGame, updatedFields] = await this.gameStore.updateGame({
            game,
            fields: { vote: undefined },
            validator: (existingGame) => {
                openVote = existingGame.vote
                return openVote?.id === voteId
                    ? UpdateValidationResult.Proceed
                    : UpdateValidationResult.Cancel
            }
        })
        if (updatedFields.length === 0) {
            return [updatedGame, undefined]
        }
        await this.notifyGamePlayers(GameNotificationAction.Update, { game: updatedGame })
        if (openVote?.kind === PlayerVoteKind.Undo) await this.resumePlans(updatedGame)
        return [updatedGame, openVote]
    }

    private async requireGame(gameId: string): Promise<Game> {
        const game = await this.gameStore.findGameById(gameId, false)
        if (!game) {
            throw new GameNotFoundError({ id: gameId })
        }
        return game
    }

    private findVotingPlayer({
        user,
        game,
        ineligibility = playerVoteIneligibility
    }: {
        user: User
        game: Game
        // A Call Request has its own rules: a Knockout Game may be conceded.
        ineligibility?: (game: Game) => string | undefined
    }): Player {
        const reason = ineligibility(game)
        if (reason) {
            throw new DisallowedPlayerVoteError({ gameId: game.id, reason })
        }
        return this.findValidPlayerForUser({ user, game })
    }

    private async readUndoVotePlan({
        definition,
        gameId,
        target
    }: {
        definition: GameDefinition
        gameId: string
        target: UndoVoteTarget
    }): Promise<{ game: Game; plan: UndoPlan }> {
        const { game, undoWindow } = await this.readUndoWindow(
            gameId,
            'targetActionId' in target ? { actionId: target.targetActionId } : target
        )
        this.assertGameTitle(game, definition)
        if (!undoWindow) {
            throw new DisallowedPlayerVoteError({ gameId, reason: 'the history has changed' })
        }
        const actionId = undoWindow.targetAction.id
        return { game, plan: this.planUndo({ definition, game, undoWindow, actionId }) }
    }

    private undoVotePreview(
        { definition, game, plan }: { definition: GameDefinition; game: Game; plan: UndoPlan },
        player: Player
    ): UndoVotePreview {
        const { actionToUndo, actions } = plan
        assertExists(actionToUndo.index, 'Undo target has no index')
        const isOwn = actionToUndo.playerId === player.id
        const hasOthersSince = actions.some((action) =>
            isOtherPlayersGroupAction(action, actionToUndo)
        )
        return {
            targetActionId: actionToUndo.id,
            targetActionIndex: actionToUndo.index,
            affectedPlayerIds: this.playersTakenBack({ definition, game, plan }),
            // What others did since can stand in the way, also of what a title offers to undo.
            ownUndoReaches:
                isOwn &&
                !hasOthersSince &&
                playerUndoRestriction(actions, actionToUndo, player.id) === undefined
        }
    }

    private playersTakenBack({
        definition,
        game,
        plan
    }: {
        definition: GameDefinition
        game: Game
        plan: UndoPlan
    }): string[] {
        const { state, actions } = plan
        const redoneIds = new Set<string>()
        if (actions.some((_, position) => isPlayedAgain(actions, position))) {
            const engine = new GameEngine(definition.runtime)
            const authority = UndoAuthority.Table
            const { redoneActions } = measureSync('engine.undo', () =>
                reverseActions({ engine, game, state, actions, authority })
            )
            for (const { id } of redoneActions) redoneIds.add(id)
        }
        const moves = withoutHostPlanning(definition.runtime.planning, actions).filter(
            (action) => action.source === ActionSource.User || isInstructedAction(action)
        )
        const lost = moves.filter(({ id }) => !redoneIds.has(id))
        return [...new Set(lost.flatMap(({ playerId }) => playerId ?? []))]
    }

    private undoRestrictionReason(restriction: PlayerUndoRestriction): string {
        switch (restriction) {
            case PlayerUndoRestriction.CalledGame:
                return `Cannot undo a game that was called`
            case PlayerUndoRestriction.RevealsInformation:
                return `Cannot undo action that reveals information`
            case PlayerUndoRestriction.OtherPlayersActions:
                return `Cannot undo another player's actions`
        }
    }

    private async readUndoWindow(
        gameId: string,
        target: { actionId: string } | { actionIndex: number }
    ): Promise<{ game: Game; undoWindow: UndoActionWindow | undefined }> {
        const data = await this.gameStore.readGameData(gameId, async (reader) => {
            if (!reader.game.state) return { game: reader.game, undoWindow: undefined }
            const actionId =
                'actionId' in target
                    ? target.actionId
                    : (await reader.actionRange(target.actionIndex, target.actionIndex + 1))[0]?.id
            return {
                game: reader.game,
                undoWindow: actionId ? await reader.undoWindow(actionId) : undefined
            }
        })
        if (!data) {
            throw new GameNotFoundError({ id: gameId })
        }
        return data
    }

    private planUndo({
        definition,
        game,
        undoWindow,
        actionId
    }: {
        definition: GameDefinition
        game: Game
        undoWindow: UndoActionWindow | undefined
        actionId: string
    }): UndoPlan {
        const gameId = game.id
        if (!game.state) {
            throw new DisallowedUndoError({ gameId, actionId, reason: `Game state not found` })
        }
        if (!undoWindow || undoWindow.targetAction.index === undefined) {
            throw new DisallowedUndoError({ gameId, actionId, reason: `Action not found` })
        }
        const actionToUndo = undoWindow.targetAction
        const targetPosition = undoWindow.actions.findIndex((action) => action.id === actionId)
        if (targetPosition < 0) {
            throw new DisallowedUndoError({ gameId, actionId, reason: `No actions to undo` })
        }
        if (!isUndoTargetAt(undoWindow.actions, targetPosition)) {
            throw new DisallowedUndoError({
                gameId,
                actionId,
                reason: `Cannot undo to the middle of a turn`
            })
        }
        const retainedActions = undoWindow.actions.slice(0, targetPosition)
        const actions = undoWindow.actions.slice(targetPosition)

        const visibility = Visibility.getGameVisibility(game, definition.runtime)
        if (visibility) {
            const history = Visibility.projectActionHistory({
                game: game,
                startIndex: actionToUndo.index,
                currentState: game.state,
                actions,
                visibility,
                perspective: { kind: 'spectator' }
            })
            if (history.actions.some((action) => action.undoPatch === undefined)) {
                throw new DisallowedUndoError({
                    gameId,
                    actionId,
                    reason: 'Cannot undo across unavailable history'
                })
            }
        }

        return {
            state: game.state,
            actionToUndo,
            startIndex: undoWindow.startIndex,
            retainedActions,
            actions
        }
    }

    /** The plans of those who had their turn back since: what is undone may have been the cause. */
    private async plansHandedBack(
        definition: GameDefinition,
        game: Game,
        [target, ...since]: readonly GameAction[]
    ): Promise<((playerId: string) => readonly GameAction[]) | undefined> {
        const playerIds = PlanKeeper.forTitle(definition)
            ?.handedBack(since)
            .filter((playerId) => playerId !== target?.playerId)
        if (!playerIds?.length) return undefined
        const plans = await this.gameStore.readGameData(game.id, (reader) =>
            reader.plans(playerIds)
        )
        const seats = seatsOf(game)
        return (playerId) => planOfUser(playerId, plans?.get(playerId), seats.get(playerId)).steps
    }

    private async reverseActions({
        definition,
        game,
        user,
        plan,
        authority,
        keptActionIds = new Set(),
        undoneStepIds,
        actingPlayerId,
        resolvingVoteId,
        replay
    }: {
        definition: GameDefinition
        game: Game
        user: User
        plan: UndoPlan
        authority: UndoAuthority
        keptActionIds?: ReadonlySet<string>
        undoneStepIds?: ReadonlySet<string>
        actingPlayerId?: string
        resolvingVoteId?: string
        replay: ReplayCapturePolicy
    }): Promise<UndoResultsRepresentation> {
        const { state, actionToUndo, actions } = plan
        const priorActionCount = state.actionCount
        const priorChecksum = state.actionChecksum
        const priorActivePlayerIds = this.playersAtMove(definition, state)
        const refused = (reason: string, cause?: Error) =>
            new DisallowedUndoError({ gameId: game.id, actionId: actionToUndo.id, reason, cause })

        const planOf = await this.plansHandedBack(definition, game, actions)
        let reversal: UndoReversal
        try {
            reversal = measureSync('engine.undo', () =>
                reverseActions({
                    engine: new GameEngine(definition.runtime),
                    game,
                    state,
                    actions,
                    authority,
                    keptActionIds,
                    planOf
                })
            )
        } catch (error) {
            if (!(error instanceof UndoConflictError)) throw error
            throw refused(error.message, error.cause instanceof Error ? error.cause : undefined)
        }
        const { state: gameState, machineStates } = reversal
        const redoneActions = [...reversal.redoneActions]
        if (keptActionIds.size > 0 && gameState.result !== undefined) {
            throw refused('The actions to keep would end the game')
        }

        const representation = await this.persistReversal({
            definition,
            gameId: game.id,
            user,
            actionToUndo,
            startIndex: plan.startIndex,
            retainedActions: plan.retainedActions,
            actions,
            redoneActions,
            updatedState: gameState,
            priorActionCount,
            priorChecksum,
            undoneStepIds,
            resolvingVoteId,
            replay: {
                kind: 'rollback',
                capture: replay.captures
                    ? this.captureUndoneReplay({
                          definition,
                          game,
                          kind: replay.kind,
                          actions,
                          redoneActions,
                          machineStates
                      })
                    : NOTHING_CAPTURED,
                rollback: {
                    firstRemovedIndex: this.firstRemovedIndex(actions),
                    postUndoIndex: gameState.actionCount
                }
            }
        })
        await this.remindActivePlayers(representation.game, {
            activePlayerIds: this.playersAtMove(definition, gameState),
            // A passed vote can change the position of a Player who keeps the turn.
            alreadyActivePlayerIds: resolvingVoteId === undefined ? priorActivePlayerIds : [],
            actingPlayerId
        })
        return representation
    }

    private async persistReversal({
        definition,
        gameId,
        user,
        actionToUndo,
        startIndex,
        retainedActions,
        actions,
        redoneActions,
        updatedState,
        priorActionCount,
        priorChecksum,
        undoneStepIds,
        resolvingVoteId,
        replay
    }: {
        definition: GameDefinition
        gameId: string
        user: User
        actionToUndo: GameAction
        startIndex: number
        retainedActions: GameAction[]
        actions: GameAction[]
        redoneActions: GameAction[]
        updatedState: GameState
        priorActionCount: number
        priorChecksum: number
        undoneStepIds?: ReadonlySet<string>
        resolvingVoteId?: string
        replay: ReplayReversal
    }): Promise<UndoResultsRepresentation> {
        const gameEngine = new GameEngine(definition.runtime)
        measureSync('engine.validate', () => gameEngine.validateCanonicalState(updatedState))
        let closesVote = false
        const {
            undoneActions,
            updatedGame,
            redoneActions: processedRedoneActions,
            replayUpdates,
            planChange
        } = await this.gameStore.undoActionsFromGame({
            gameId,
            actions,
            redoneActions,
            state: updatedState,
            replay,
            plans: this.planCommit(definition, (keeper) => {
                const { playerId } = actionToUndo
                const undone = actions.filter(({ id }) =>
                    redoneActions.every((redone) => redone.id !== id)
                )
                const emptied = keeper.writesFor({ undone })
                if (!playerId || !undoneStepIds?.size || emptied.has(playerId)) return emptied
                return new Map([...emptied, [playerId, { leavingOut: undoneStepIds }]])
            }),
            validator: async (
                existingGame,
                existingState,
                existingActions,
                newState,
                gameUpdates
            ) => {
                if (
                    existingState.actionCount !== priorActionCount ||
                    existingState.actionChecksum !== priorChecksum
                ) {
                    throw new GameUpdateCollisionError({ id: gameId })
                }

                // We just need to validate transactional consistency here, so we reverse the checksum.
                // Because our hash merge is XOR based, we can just run the exact same function but with the reversed actions
                existingActions.sort((a, b) => (b.index ?? 0) - (a.index ?? 0))
                // Checksum the undone actions
                let undoneChecksum = calculateActionChecksum(
                    existingState.actionChecksum,
                    existingActions
                )

                // Also checksum the redone actions
                if (redoneActions.length > 0) {
                    undoneChecksum = calculateActionChecksum(undoneChecksum, redoneActions)
                }

                if (undoneChecksum !== newState.actionChecksum) {
                    console.log(
                        'Checksum mismatch during undo',
                        undoneChecksum,
                        newState.actionChecksum
                    )
                    throw new GameUpdateCollisionError({ id: gameId })
                }

                gameUpdates.activePlayerIds = newState.activePlayerIds
                gameUpdates.progress = reportGameProgress(definition.runtime, newState)
                if (resolvingVoteId !== undefined && existingGame.vote?.id !== resolvingVoteId) {
                    throw new DisallowedPlayerVoteError({ gameId, reason: 'the vote is closed' })
                }
                const vote = existingGame.vote
                if (vote && vote.id === resolvingVoteId) {
                    gameUpdates.vote = undefined
                } else if (
                    vote?.kind === PlayerVoteKind.Undo &&
                    actions.some((action) => action.id === vote.targetActionId)
                ) {
                    const target = redoneActions.find((action) => action.id === vote.targetActionId)
                    if (target) {
                        assertExists(target.index, 'A redone Action has no index')
                        gameUpdates.vote = { ...vote, targetActionIndex: target.index }
                    } else {
                        gameUpdates.vote = undefined
                    }
                }
                closesVote =
                    vote !== undefined && this.mayPlayPlans({ ...existingGame, ...gameUpdates })
                return UpdateValidationResult.Proceed
            }
        })
        await this.schedulePlans(gameId, planChange?.newlyDueAt)
        if (closesVote) await this.resumePlans(updatedGame)

        const replayActions = [...retainedActions, ...processedRedoneActions]
        const actionReplay = {
            startIndex,
            actions: replayActions
        }
        const undoResults = measureSync('projection.response.undo', () =>
            createUndoResultsRepresentation({
                game: updatedGame,
                actionReplay,
                undoneActions,
                redoneActions: processedRedoneActions,
                runtime: definition.runtime,
                visibility: definition.runtime.visibility,
                user
            })
        )

        await measure('projection.publish.undo', () =>
            publishUndoResults({
                game: updatedGame,
                actionReplay,
                actionToUndo,
                redoneActions: processedRedoneActions,
                runtime: definition.runtime,
                visibility: definition.runtime.visibility,
                notificationService: this.notificationService,
                precomputed: undoResults.perspective
                    ? {
                          perspective: undoResults.perspective,
                          actionReplay: undoResults.actionReplay
                      }
                    : undefined
            })
        )
        await this.notifyGamePlayers(GameNotificationAction.Update, {
            game: undoResults.game
        })
        const replayUpdate = await this.publishReplayUpdates(gameId, replayUpdates, user)
        const plan = await this.publishPlans(gameId, planChange?.updates, user)
        return {
            ...undoResults,
            ...(replayUpdate ? { replayUpdate } : {}),
            ...(plan ? { plan } : {})
        }
    }

    // Best effort: a capture that fails is dropped, never the undo it belongs to.
    private captureUndoneReplay({
        definition,
        game,
        kind,
        actions,
        redoneActions,
        machineStates
    }: {
        definition: GameDefinition
        game: Game
        kind: ReplayCaptureKind
        actions: GameAction[]
        redoneActions: GameAction[]
        machineStates: ReadonlyMap<string, string>
    }): UndoneReplayCapture {
        if (game.hotseat) return NOTHING_CAPTURED
        try {
            const projector = Visibility.getGameVisibility(game, definition.runtime)?.actions
            const keeper = PlanKeeper.forTitle(definition)
            return undoneReplayEntries({
                kind,
                undone: keeper
                    ? actions.filter((action) => !keeper.isPlanningAction(action))
                    : actions,
                reappliedIds: new Set(redoneActions.map((action) => action.id)),
                machineStates,
                project: projector
                    ? (action) =>
                          action.playerId === undefined
                              ? action
                              : projector.project(
                                    action,
                                    { kind: 'player', playerId: action.playerId },
                                    { config: game.config }
                                )
                    : undefined
            })
        } catch (error) {
            console.warn('Capturing undone actions for replay failed', { gameId: game.id, error })
            return NOTHING_CAPTURED
        }
    }

    private async publishReplayUpdates(
        gameId: string,
        updates: ReplayPlayerUpdate[],
        user?: User
    ): Promise<PlayerReplayUpdate | undefined> {
        for (const { userId, update } of updates) {
            try {
                await this.notificationService.sendNotification({
                    notification: {
                        id: nanoid(),
                        type: NotificationCategory.Replay,
                        action: ReplayNotificationAction.Update,
                        data: { gameId, update }
                    },
                    topics: [userTopic(userId)],
                    channels: [NotificationDistributionMethod.Topical]
                })
            } catch (error) {
                console.error('Publishing a replay update failed', { gameId, error })
            }
        }
        return updates.find((update) => update.userId === user?.id)?.update
    }

    @Timed('game.editPlayerReplay')
    async editPlayerReplay({
        user,
        gameId,
        expectedRevision,
        edit
    }: {
        user: User
        gameId: string
        expectedRevision: number
        edit: ReplayEdit
    }): Promise<ReplayEditResult> {
        const game = await this.requireGame(gameId)
        const player = this.findValidPlayerForUser({ user, game })
        const result = await this.gameStore.editPlayerReplay({
            gameId,
            playerId: player.id,
            userId: user.id,
            expectedRevision,
            edit
        })
        if (!result.conflict) {
            await this.publishReplayUpdates(gameId, [
                { playerId: player.id, userId: user.id, update: result.replayUpdate }
            ])
        }
        return result
    }

    @Retryable({
        maxAttempts: 3,
        value: [GameUpdateCollisionError]
    })
    @Timed('game.editPlan')
    async editPlan({
        definition,
        user,
        gameId,
        expectedRevision,
        steps
    }: PlanEdit & {
        definition: GameDefinition
        user: User
        gameId: string
    }): Promise<PlanEditResult> {
        const { keeper, player } = await this.requirePlanner({ definition, user, gameId })
        const { newlyDueAt, ...result } = await this.gameStore.editPlan({
            gameId,
            playerId: player.id,
            userId: user.id,
            keeper,
            expectedRevision,
            steps: keeper.checked({ gameId, playerId: player.id }, steps)
        })
        if (!result.conflict) {
            await this.schedulePlans(gameId, newlyDueAt)
            await this.publishPlans(gameId, [{ userId: user.id, plan: result.plan }])
        }
        return result
    }

    @Retryable({
        maxAttempts: 3,
        value: [GameUpdateCollisionError]
    })
    @Timed('game.playOwnPlan')
    async playOwnPlan({
        definition,
        user,
        gameId
    }: {
        definition: GameDefinition
        user: User
        gameId: string
    }): Promise<void> {
        const { player } = await this.requirePlanner({ definition, user, gameId })
        await this.playPlans(gameId, () => ({ playerIds: [player.id] }), player.id)
    }

    @Retryable({
        maxAttempts: 3,
        value: [GameUpdateCollisionError]
    })
    @Timed('game.playDuePlans')
    async playDuePlans({ gameId, dueAt }: PlayPlansTask): Promise<void> {
        await this.playPlans(gameId, (waiting) => {
            const playerIds = plansDueBy(waiting, Math.max(Date.now(), dueAt))
            return {
                playerIds,
                followers: Object.keys(waiting).filter((id) => waiting[id].dueAt === undefined),
                failing: playerIds.filter((id) => waiting[id].fails)
            }
        })
    }

    private async playPlans(
        gameId: string,
        choose: (waiting: WaitingPlans) => PlansToPlay,
        actingPlayerId?: string
    ): Promise<void> {
        const data = await this.gameStore.readGameData(gameId, async (reader) => {
            const { game } = reader
            const { state } = game
            const keeper = PlanKeeper.forTitle(this.getRequiredTitle(game))
            if (!state || !keeper || !this.mayPlayPlans(game)) return undefined
            const toPlay = choose(reader.waitingPlans)
            const { playerIds, followers = [] } = toPlay
            if (!playerIds.some((playerId) => keeper.hasPlan(state, playerId))) return undefined
            const documents = await reader.plans([...playerIds, ...followers])
            return { keeper, position: { game, state, documents, ...toPlay } }
        })
        if (!data) return
        const { game } = data.position
        const definition = this.getRequiredTitle(game)
        const played = measureSync('engine.playPlans', () => data.keeper.play(data.position))
        if (!played) return
        const { result: actionResult, writes } = played
        const recorded = await this.recordActions({
            definition,
            game,
            actionResult,
            plans: this.planCommit(definition, () => writes),
            validate: (existingGame) => {
                if (!this.mayPlayPlans(existingGame)) {
                    throw new GameUpdateCollisionError({ id: gameId })
                }
            }
        })
        try {
            await this.publishActionResultsToPlayers({ definition, actionResult, ...recorded })
            await this.followUp({ definition, game, recorded, actingPlayerId })
        } catch (error) {
            // The plans have been played, and playing them again would tell nobody more.
            console.error('Telling the Players about their plans failed', { gameId, error })
        }
    }

    /** Nothing moves on by itself while the Players decide what to take back. */
    private mayPlayPlans({ status, vote }: Game): boolean {
        return status === GameStatus.Started && vote?.kind !== PlayerVoteKind.Undo
    }

    private planCommit(
        definition: GameDefinition,
        writes: (keeper: PlanKeeper) => PlanWrites = () => new Map()
    ): PlanCommit | undefined {
        const keeper = PlanKeeper.forTitle(definition)
        return keeper && { keeper, writes: writes(keeper) }
    }

    private async requirePlanner({
        definition,
        user,
        gameId
    }: {
        definition: GameDefinition
        user: User
        gameId: string
    }): Promise<{ keeper: PlanKeeper; player: Player }> {
        const game = await this.requireGame(gameId)
        this.assertGameTitle(game, definition)
        const keeper = PlanKeeper.forTitle(definition)
        if (!keeper || game.hotseat) {
            throw new DisallowedActionError({
                gameId,
                actionId: 'plan',
                reason: 'nobody plans ahead in this game'
            })
        }
        return { keeper, player: this.findValidPlayerForUser({ user, game }) }
    }

    private async readOwnPlan(
        { game, plans }: GameDataReader,
        user: User
    ): Promise<PlayerPlan | undefined> {
        const seat = this.replaySeat(game, user)
        const keeper = PlanKeeper.forTitle(this.getRequiredTitle(game))
        if (!seat || !game.state || !keeper?.hasPlan(game.state, seat.id)) return undefined
        const documents = await plans([seat.id])
        return planOfUser(seat.id, documents.get(seat.id), user.id)
    }

    private async publishPlans(
        gameId: string,
        updates: readonly PlanUpdate[] = [],
        user?: User
    ): Promise<PlayerPlan | undefined> {
        for (const { userId, plan } of updates) {
            try {
                await this.notificationService.sendNotification({
                    notification: {
                        id: nanoid(),
                        type: NotificationCategory.Replay,
                        action: ReplayNotificationAction.Plan,
                        data: { gameId, plan }
                    },
                    topics: [userTopic(userId)],
                    channels: [NotificationDistributionMethod.Topical]
                })
            } catch (error) {
                console.error('Publishing a plan failed', { gameId, error })
            }
        }
        return updates.find(({ userId }) => userId === user?.id)?.plan
    }

    private async schedulePlans(gameId: string, dueAt: number | undefined): Promise<void> {
        if (dueAt === undefined) return
        try {
            await enqueuePlayPlans(this.taskService, { gameId, dueAt })
        } catch (error) {
            console.error('Failed to schedule playing plans', { gameId, dueAt, error })
        }
    }

    /** Plans that fell due during a vote get their time again once it closes. */
    private async resumePlans(game: Game): Promise<void> {
        if (!PlanKeeper.forTitle(this.getRequiredTitle(game))) return
        const waiting = await this.gameStore.findWaitingPlans(game.id)
        if (firstDueAt(waiting) === undefined) return
        await this.schedulePlans(game.id, Date.now() + PLAN_DELAY_MS)
    }

    private async replaceMissedTask(game: Game): Promise<void> {
        const dueAt = firstDueAt(await this.gameStore.findWaitingPlans(game.id))
        if (dueAt === undefined || !isMissed(dueAt) || !this.mayPlayPlans(game)) return
        await this.schedulePlans(game.id, dueAt)
    }

    /** A plan ends with its maker's seat, and so does an undo vote that held up the others. */
    @Retryable({
        maxAttempts: 3,
        value: [GameUpdateCollisionError]
    })
    private async settlePlansAfterHandover(game: Game, playerId: string): Promise<void> {
        if (!PlanKeeper.forTitle(this.getRequiredTitle(game))) return
        await this.playPlans(game.id, () => ({ playerIds: [playerId] }))
        await this.resumePlans(game)
    }

    private async isPlayedFor({ id: gameId, typeId }: Game, playerId: string): Promise<boolean> {
        const definition = this.getTitle(typeId)
        const keeper = definition && PlanKeeper.forTitle(definition)
        if (!keeper) return false
        const state = (await this.getGame({ gameId, withState: true }))?.state
        return state !== undefined && keeper.playsFor(state, playerId)
    }

    private playersAtMove(definition: GameDefinition, state: GameState): string[] {
        const keeper = PlanKeeper.forTitle(definition)
        return state.activePlayerIds.filter((playerId) => !keeper?.playsFor(state, playerId))
    }

    async backfillChecksum(state: GameState, actions: GameAction[]): Promise<number> {
        const checksum = calculateActionChecksum(0, actions)
        state.actionChecksum = checksum
        await this.gameStore.setChecksum({ gameId: state.gameId, checksum })
        return checksum
    }

    private verifyUserIsActionPlayer(action: GameAction, game: Game, user: User) {
        const userPlayer = this.findValidPlayerForUser({ user, game })
        if (!userPlayer || userPlayer.id !== action.playerId) {
            throw new UserIsNotAllowedPlayerError({ user, gameId: game.id })
        }
    }

    private fillInActionPlayerId(action: GameAction, game: Game, user: User) {
        const playerForCurrentUser = this.findValidPlayerForUser({ user, game })
        if (!playerForCurrentUser) {
            throw Error(`Cannot find player for user`)
        }
        action.playerId = playerForCurrentUser.id
        return playerForCurrentUser.id
    }

    private findPlayerByPlayerId(game: Game, playerId?: string): Player | undefined {
        if (!playerId) {
            return undefined
        }
        return game.players.find((player) => {
            return player.id === playerId
        })
    }

    private assertHostViewAccess({
        gameId,
        hostView,
        user
    }: {
        gameId: string
        hostView: boolean
        user: User
    }): void {
        if (hostView && !this.canAccessHostView(user)) {
            throw new UnauthorizedAccessError({ user, gameId })
        }
    }

    private assertOwnerSeatedUnlessDeveloper(
        game: Pick<Game, 'id' | 'ownerId' | 'players'>,
        owner: User | undefined
    ): void {
        if (findPlayerForUserId(game, game.ownerId)) return
        if (owner && this.hasDeveloperAccess(owner)) return
        throw new OwnerNotPlayingError({ id: game.id })
    }

    private hasDeveloperAccess(user: User): boolean {
        return user.roles.includes(Role.Admin) || user.roles.includes(Role.Developer)
    }

    // A title route may only act on that title's games: another title's game is not found there.
    private assertGameTitle(game: Game, definition: GameDefinition): void {
        if (game.typeId !== definition.info.id) throw new GameNotFoundError({ id: game.id })
    }

    private getRequiredTitle(game: Game): GameDefinition {
        const definition = this.getTitle(game.typeId)
        assertExists(definition, `Game definition ${game.typeId} is unavailable`)
        return definition
    }

    private assignSeries(game: Game, definition: GameDefinition): void {
        const { series } = definition.info.metadata
        if (series) game.series = series
        else delete game.series
    }

    private validatePlayerCount(id: string, players: Player[], definition: GameDefinition): void {
        const { minPlayers, maxPlayers } = definition.info.metadata
        if (players.length < minPlayers || players.length > maxPlayers)
            throw new GamePlayerCountInvalidError({
                id,
                playerCount: players.length,
                minPlayers,
                maxPlayers
            })
    }

    private requestedPlayerCounts(
        game: Pick<Game, 'hotseat' | 'parentId'>,
        playerCounts: number[] | undefined
    ): number[] | undefined {
        return game.hotseat || game.parentId !== undefined || playerCounts === undefined
            ? undefined
            : normalizePlayerCounts(playerCounts)
    }

    private validatePlayerCounts(
        id: string,
        playerCounts: number[] | undefined,
        players: Player[],
        definition: GameDefinition
    ): void {
        if (playerCounts === undefined) return
        const { minPlayers, maxPlayers } = definition.info.metadata
        const largest = playerCounts[playerCounts.length - 1]
        if (playerCounts[0] < minPlayers || largest > maxPlayers || largest !== players.length)
            throw new GamePlayerCountsInvalidError({ id, playerCounts })
    }

    private validateChoices(
        { id, config }: Pick<Game, 'id' | 'config'>,
        playerCounts: number[],
        { info: { configurator } }: GameDefinition
    ): void {
        if (!configurator) return
        const choices = unsuitedChoices(
            configurator.options,
            normalizeGameConfig(config, configurator),
            playerCounts
        )
        if (choices.length > 0) throw new GameChoicesUnsuitedError({ id, playerCounts, choices })
    }

    private becomesStartable(game: Game): boolean {
        return (
            game.startableNotified !== true &&
            reachedSmallestPlayerCount(game) &&
            !everySeatJoined(game)
        )
    }

    private checkForDuplicatePlayers(players: Player[]): void {
        const userIds = new Set<string>()
        for (const player of players) {
            if (!player.userId) {
                continue
            }
            if (userIds.has(player.userId)) {
                throw new DuplicatePlayerError({ username: player.name, userId: player.userId })
            }
            userIds.add(player.userId)
        }
    }

    findValidPlayerForUser({ user, game }: { user: User; game: Game }): Player {
        const player = findPlayerForUserId(game, user.id)
        if (!player) {
            throw new UserIsNotAllowedPlayerError({ user, gameId: game.id })
        }

        return player
    }

    private async validateAndPopulatePlayers(
        players: Player[],
        owner?: User
    ): Promise<Record<string, User>> {
        const missingPlayers: Player[] = []
        const usersByPlayerId: Record<string, User> = {}
        for await (const player of players) {
            if (!player.name && !player.userId) {
                continue
            }

            const user = player.userId === owner?.id ? owner : await this.getPlayerUser(player)
            if (!user || user.status !== UserStatus.Active) {
                missingPlayers.push(player)
                continue
            }

            player.userId = user.id
            if (user.username) {
                player.name = user.username
            }

            usersByPlayerId[player.id] = user
        }

        if (missingPlayers.length > 0) {
            throw new PlayersNotFoundError({ players: missingPlayers })
        }

        return usersByPlayerId
    }

    private async getPlayerUser(player: Player): Promise<User | undefined> {
        let user: User | undefined
        if (player.userId) {
            user = await this.userService.getUser(player.userId)
        } else if (player.name) {
            user = await this.userService.getUserByUsername(player.name)
        }
        return user
    }

    async notifyGameInstance(
        action: GameNotificationAction,
        data: GameNotificationData
    ): Promise<void> {
        const notification = createGameNotification(action, data)
        const topic = gameTopic(data.game.id)
        await this.notificationService.sendNotification({
            notification,
            topics: [topic],
            channels: [NotificationDistributionMethod.Topical]
        })
    }

    @Timed('game.notifyGamePlayers')
    private async notifyGamePlayers(
        action: GameNotificationAction,
        data: GameNotificationData,
        formerUserIds: string[] = []
    ): Promise<void> {
        const notification = createGameNotification(action, data)
        const userIds = new Set([
            ...gameUserIds(data.game),
            ...formerUserIds,
            ...(await this.findGameFollowerIds(data.game))
        ])
        await this.notificationService.sendNotification({
            notification,
            topics: [...userIds].map(userTopic),
            channels: [NotificationDistributionMethod.Topical]
        })
    }

    // The seat change has already committed. A follow left behind is pruned the next time the
    // user's followed games load, so a failed removal must not fail the seat change.
    private async stopFollowingSeatedGame(userId: string, game: Game): Promise<void> {
        try {
            await this.gameFollows.removeFollow({ userId, gameId: game.id })
        } catch (error) {
            console.error('Removing a seated game follow failed', { gameId: game.id, error })
        }
    }

    // The deletion has already committed. Follows left behind are pruned the next time each
    // follower's list loads, so a failed cleanup must not fail the deletion.
    private async forgetGameFollows(game: Game): Promise<void> {
        try {
            await this.gameFollows.deleteFollowsForGame(game.id)
        } catch (error) {
            console.error('Deleting game follows failed', { gameId: game.id, error })
        }
    }

    private async forgetFormerSeatUnreadChat(userId: string, game: Game): Promise<void> {
        await this.runUnreadChatCleanup('Removing former seat unread chat', game.id, (store) =>
            store.removeUnreadChatGamesForUser(userId, [game.id])
        )
    }

    private async forgetGameUnreadChats(game: Game): Promise<void> {
        await this.runUnreadChatCleanup('Deleting game unread chats', game.id, (store) =>
            store.deleteUnreadChatsForGame(game.id)
        )
    }

    private async runUnreadChatCleanup(
        label: string,
        gameId: string,
        cleanup: (store: NonNullable<GameService['unreadChats']>) => Promise<void>
    ): Promise<void> {
        if (!this.unreadChats) return
        try {
            await cleanup(this.unreadChats)
        } catch (error) {
            console.error(`${label} failed`, { gameId, error })
        }
    }

    // Followers only follow the game from their lists, so a failed lookup must not stop the
    // players' notification.
    private async findGameFollowerIds(game: Game): Promise<string[]> {
        if (!isFollowableGame(game)) return []
        try {
            return await this.gameFollows.findFollowerIds(game.id)
        } catch (error) {
            console.error('Game follower lookup failed', { gameId: game.id, error })
            return []
        }
    }

    private async sendGameStartedEmail(game: Game): Promise<void> {
        if (game.hotseat) return
        for (const user of await this.gameEmailRecipients(game)) {
            await this.taskService.sendGameStartedEmail({
                userId: user.id,
                gameId: game.id,
                toEmail: user.email
            })
        }
    }

    private async sendGameEndEmail(game: Game): Promise<void> {
        for (const user of await this.gameEmailRecipients(game)) {
            await this.taskService.sendGameEndEmail({
                userId: user.id,
                gameId: game.id,
                toEmail: user.email
            })
        }
    }

    private async gameEmailRecipients(game: Game): Promise<GameEmailRecipient[]> {
        if (isSoloGame(game)) return []
        const recipients: GameEmailRecipient[] = []
        for (const player of game.players) {
            if (!player.userId) continue
            const user = await this.userService.getUser(player.userId)
            if (user && receivesGameEmail(user)) {
                recipients.push(user)
            }
        }
        return recipients
    }

    private async notifyGameAudience(
        action: GameNotificationAction,
        data: GameNotificationData
    ): Promise<void> {
        if (isListedPublicGame(data.game)) await this.notifyGlobal(action, data)
        else await this.notifyGamePlayers(action, data)
    }

    private async notifyGlobal(
        action: GameNotificationAction,
        data: GameNotificationData
    ): Promise<void> {
        const notification = createGameNotification(action, data)
        await this.notificationService.sendNotification({
            notification,
            topics: [GLOBAL_TOPIC],
            channels: [NotificationDistributionMethod.Topical]
        })
    }

    private async scheduleStartingTurnNotifications(game: Game): Promise<void> {
        await this.scheduleTurnNotifications(
            game,
            game.activePlayerIds ?? [],
            DEFERRED_TURN_REMINDER_INDEX
        )
    }

    /**
     * The acting Player is at the screen, so their reminder comes later, and restarts any older
     * chain that would otherwise ping them about a turn they are already taking.
     */
    private async remindActivePlayers(
        game: Game,
        {
            activePlayerIds,
            alreadyActivePlayerIds,
            actingPlayerId
        }: { activePlayerIds: string[]; alreadyActivePlayerIds: string[]; actingPlayerId?: string }
    ): Promise<void> {
        await this.scheduleTurnNotifications(
            game,
            activePlayerIds.filter(
                (playerId) =>
                    playerId !== actingPlayerId && !alreadyActivePlayerIds.includes(playerId)
            ),
            FIRST_TURN_REMINDER_INDEX
        )
        if (actingPlayerId !== undefined && activePlayerIds.includes(actingPlayerId)) {
            await this.scheduleTurnNotifications(
                game,
                [actingPlayerId],
                DEFERRED_TURN_REMINDER_INDEX
            )
        }
    }

    private async scheduleTurnNotifications(
        game: Game,
        playerIds: string[],
        fromReminderIndex: number
    ): Promise<void> {
        if (isSoloGame(game)) return
        for (const playerId of playerIds) {
            const player = this.findPlayerByPlayerId(game, playerId)
            if (!player?.userId) {
                continue
            }
            const user = await this.userService.getUser(player.userId)
            if (!user) {
                continue
            }
            await this.scheduleTurnNotification(user, game.id, fromReminderIndex)
        }
    }

    @Timed('game.scheduleTurnNotification')
    private async scheduleTurnNotification(
        user: User,
        gameId: string,
        fromReminderIndex: number
    ): Promise<void> {
        const cacheKey = this.makeTurnNotificationCacheKey(user.id, gameId)
        const planned = planTurnReminder(fromReminderIndex, new Date(), user)
        if (!planned) {
            await this.cacheService.delete(cacheKey)
            return
        }
        const notificationId = nanoid()
        await this.cacheService.set(cacheKey, notificationId, planned.inSeconds + 60)
        enqueueTurnReminder(
            this.taskService,
            {
                userId: user.id,
                gameId,
                notificationId,
                reminderIndex: planned.reminderIndex
            },
            planned.inSeconds
        ).catch((e) => {
            console.error('Failed to send turn notification', e)
        })
    }

    async notifyIsYourTurn(task: TurnReminderTask): Promise<void> {
        const { userId, gameId, notificationId } = task
        const cacheKey = this.makeTurnNotificationCacheKey(userId, gameId)
        const { value } = await this.cacheService.get(cacheKey)
        if (value !== notificationId) {
            console.log('Notification id not found')
            return
        }

        const user = await this.userService.getUser(userId)
        const game = await this.getGame({ gameId })

        if (!user || !game) {
            console.log('Cannot find user or game for notification', userId, gameId)
            return
        }

        try {
            const playerId = this.findValidPlayerForUser({ user, game }).id
            const isPlayedFor = await this.isPlayedFor(game, playerId)

            // Make sure the game is still in play and it's still the user's turn
            if (
                game.status !== GameStatus.Started ||
                isSoloGame(game) ||
                !game.activePlayerIds?.includes(playerId) ||
                isPlayedFor
            ) {
                return
            }

            const notification: IsYourTurnNotification = {
                id: notificationId,
                type: NotificationCategory.User,
                action: UserNotificationAction.IsYourTurn,
                data: {
                    user: {
                        id: user.id
                    },
                    game: this.notificationGame(game)
                }
            }
            const reminderIndex = turnReminderIndex(task)
            if (wantsTurnReminder(reminderIndex, turnReminderChoices(user.preferences))) {
                await this.notifyUser(notification)
            }
            if (!EnvService.isLocal()) {
                await this.scheduleTurnNotification(user, gameId, reminderIndex + 1)
            }
        } catch (e) {
            console.log('error in notifyIsYourTurn', e)
        }
    }

    private async notifyWasInvited(user: User, owner: User, game: Game): Promise<void> {
        const notification: WasInvitedNotification = {
            id: nanoid(),
            type: NotificationCategory.User,
            action: UserNotificationAction.WasInvited,
            data: {
                user: {
                    id: user.id
                },
                game: this.notificationGame(game),
                owner: {
                    id: owner.id,
                    username: owner.username
                }
            }
        }
        await this.notifyUser(notification)
    }

    private async notifyPlayerVoteRequested(
        game: Game,
        vote: PlayerVote,
        initiator: Player
    ): Promise<void> {
        for (const player of game.players) {
            if (!player.userId || player.id === initiator.id) {
                continue
            }
            const notification: PlayerVoteRequestedNotification = {
                id: nanoid(),
                type: NotificationCategory.User,
                action: UserNotificationAction.PlayerVoteRequested,
                data: {
                    user: { id: player.userId },
                    game: this.notificationGame(game),
                    initiator: { id: initiator.id, name: initiator.name },
                    kind: vote.kind
                }
            }
            await this.notifyUser(notification)
        }
    }

    private async notifyUndoVoteDeclined(
        game: Game,
        vote: PlayerVote,
        decliner: Player
    ): Promise<void> {
        const initiator = this.findPlayerByPlayerId(game, vote.initiatorPlayerId)
        assertExists(initiator, 'Vote initiator is not a player')
        if (!initiator.userId) {
            return
        }
        const notification: UndoVoteDeclinedNotification = {
            id: nanoid(),
            type: NotificationCategory.User,
            action: UserNotificationAction.UndoVoteDeclined,
            data: {
                user: { id: initiator.userId },
                game: this.notificationGame(game),
                decliner: { id: decliner.id, name: decliner.name }
            }
        }
        await this.notifyUser(notification)
    }

    private async notifySeatHolders(
        game: Game,
        formerHolder: SeatHolder,
        newHolder: SeatHolder
    ): Promise<void> {
        const gameSummary = this.notificationGame(game)
        const tookOver: TookOverSeatNotification = {
            id: nanoid(),
            type: NotificationCategory.User,
            action: UserNotificationAction.TookOverSeat,
            data: {
                user: { id: newHolder.userId },
                game: gameSummary,
                formerHolder: { name: formerHolder.name }
            }
        }
        const lost: LostSeatNotification = {
            id: nanoid(),
            type: NotificationCategory.User,
            action: UserNotificationAction.LostSeat,
            data: {
                user: { id: formerHolder.userId },
                game: gameSummary,
                newHolder: { name: newHolder.name }
            }
        }
        await this.notifyUser(tookOver)
        await this.notifyUser(lost)
    }

    private async notifyGameStarted(game: Game): Promise<void> {
        if (isSoloGame(game)) return
        for (const player of game.players) {
            if (!player.userId) {
                continue
            }
            const notification: GameStartedNotification = {
                id: nanoid(),
                type: NotificationCategory.User,
                action: UserNotificationAction.GameStarted,
                data: {
                    user: {
                        id: player.userId
                    },
                    game: this.notificationGame(game)
                }
            }
            await this.notifyUser(notification)
        }
    }

    private notificationGame(game: Game): Pick<Game, 'id' | 'typeId' | 'name'> {
        return { id: game.id, typeId: game.typeId, name: game.name }
    }

    private async notifyGameStartable(game: Game): Promise<void> {
        const notification: GameStartableNotification = {
            id: nanoid(),
            type: NotificationCategory.User,
            action: UserNotificationAction.GameStartable,
            data: {
                user: { id: game.ownerId },
                game: this.notificationGame(game),
                joined: joinedSeats(game)
            }
        }
        await this.notifyUser(notification)
    }

    private async notifyStartedWithoutYou(userId: string, game: Game): Promise<void> {
        const notification: StartedWithoutYouNotification = {
            id: nanoid(),
            type: NotificationCategory.User,
            action: UserNotificationAction.StartedWithoutYou,
            data: {
                user: { id: userId },
                game: this.notificationGame(game)
            }
        }
        await this.notifyUser(notification)
    }

    private async notifyJoined(user: User, game: Game, player: Player): Promise<void> {
        const notification: PlayerJoinedNotification = {
            id: nanoid(),
            type: NotificationCategory.User,
            action: UserNotificationAction.PlayerJoined,
            data: {
                user: {
                    id: game.ownerId
                },
                game: this.notificationGame(game),
                player: {
                    id: player.id,
                    name: player.name
                }
            }
        }
        await this.notifyUser(notification)
    }

    private async notifyDeclined(user: User, game: Game, player: Player): Promise<void> {
        const notification: PlayerDeclinedNotification = {
            id: nanoid(),
            type: NotificationCategory.User,
            action: UserNotificationAction.PlayerDeclined,
            data: {
                user: {
                    id: game.ownerId
                },
                game: this.notificationGame(game),
                player: {
                    id: player.id,
                    name: player.name
                }
            }
        }
        await this.notifyUser(notification)
    }

    private async notifyUser(notification: UserNotification): Promise<void> {
        const recipient = await this.userService.getUser(notification.data.user.id)
        if (recipient && !canHoldAuthenticatedSession(recipient)) return
        const topic = userTopic(notification.data.user.id)
        await this.notificationService.sendNotification({
            notification,
            topics: [topic],
            channels: [NotificationDistributionMethod.UserDirect],
            locale: messageLocale(recipient)
        })
    }

    private makeTurnNotificationCacheKey(userId: string, gameId: string): string {
        return `turn-notification-${userId}-${gameId}`
    }
}
