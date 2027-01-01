import {
    GameAction,
    GameContinuation,
    Game,
    GameState,
    User,
    GameStatusCategory,
    GameHistoryPage,
    GameHistoryCursor,
    UserGameStats,
    TitleActivity,
    SeriesActivity,
    LobbyList,
    LobbyScope,
    type ActionReplayContext,
    type PlayerReplayState,
    type PlanEdit,
    type ReplayEdit,
    type ReplayEditResult,
    type ReplayRollback,
    type UndoneReplayCapture
} from '@tabletop/common'
import { UpdateValidationResult, UpdateValidator } from './validator.js'
import type { ReplayPlayerUpdate } from '../../games/replayLedger.js'
import type {
    PlanChange,
    PlanDocuments,
    PlanEditOutcome,
    PlanKeeper,
    PlanWrites
} from '../../games/gamePlans.js'
import type { WaitingPlans } from '../model/storedPlan.js'
import type {
    ActivityRevision,
    LobbyListings,
    LobbyListingsRequest
} from '../../games/activityCache.js'
import type { TournamentSeatHandover, TournamentTableRelease } from '../../games/tournamentGames.js'

export type ActionUpdateValidator = (
    existingGame: Game,
    existingState: GameState,
    newState: GameState,
    actions: GameAction[],
    gameUpdates: Partial<Game>,
    relatedActions: GameAction[]
) => Promise<UpdateValidationResult>

export type ActionUndoValidator = (
    existingGame: Game,
    existingState: GameState,
    existingActions: GameAction[],

    newState: GameState,
    gameUpdates: Partial<Game>
) => Promise<UpdateValidationResult>

export type UndoActionWindow = {
    targetAction: GameAction
    startIndex: number
    actions: GameAction[]
}

export type GameData = { game: Game; actions: GameAction[] }

export type GameInitialization = { masterSeed?: string; continuation?: GameContinuation }

export type PlayerReplayRead = {
    state?: PlayerReplayState
    revision: number
}

export type ReplayReversal = { capture: UndoneReplayCapture; rollback: ReplayRollback }

/** A stretch at the end of the history, and what of it is played again. */
export type ReplacedActions = { readonly undone: GameAction[]; readonly redone: GameAction[] }

export type PlanCommit = {
    readonly keeper: PlanKeeper
    readonly writes: PlanWrites
    readonly midTurnStepIds?: ReadonlySet<string>
}

export interface GameDataReader {
    readonly game: Game
    readonly waitingPlans: WaitingPlans
    plans(playerIds: readonly string[]): Promise<PlanDocuments>
    /** The player's lists, unless the reader already holds them at `knownRevision`. */
    playerReplay(playerId: string, knownRevision?: number): Promise<PlayerReplayRead>
    actions(): Promise<GameAction[]>
    actionRange(startIndex: number, endIndex: number): Promise<GameAction[]>
    undoWindow(actionId: string): Promise<UndoActionWindow | undefined>
}

export interface GameStore {
    loadGameData(gameId: string): Promise<GameData | undefined>
    readGameData<T>(
        gameId: string,
        read: (reader: GameDataReader) => Promise<T>
    ): Promise<T | undefined>
    createGame(game: Game, initialization?: GameInitialization): Promise<Game>
    getMasterSeed(gameId: string): Promise<string | undefined>
    getContinuation(gameId: string): Promise<GameContinuation | undefined>
    writeFullGameData(
        game: Game,
        state: GameState,
        actions: GameAction[]
    ): Promise<{
        storedGame: Game
        storedGameState: GameState
        storedActions: GameAction[]
    }>
    getGameEtag(gameId: string): Promise<string | undefined>
    hasCachedActiveGames(user: User): Promise<boolean>
    findGamesForUser(user: User, category: GameStatusCategory): Promise<Game[]>
    renamePlayer(rename: { gameId: string; userId: string; name: string }): Promise<Game>
    anonymizePlayer(seat: { gameId: string; userId: string }): Promise<Game>
    findGameHistory(user: User, before?: GameHistoryCursor): Promise<GameHistoryPage>
    findGameStats(user: User): Promise<UserGameStats>
    findOpenGamesForTitle(titleId: string): Promise<Game[]>
    findActiveGamesForTitle(titleId: string): Promise<Game[]>
    findTitleActivity(titleId: string): Promise<TitleActivity>
    findSeriesActivity(seriesId: string): Promise<SeriesActivity>
    findLobbyRevision(scope: LobbyScope): Promise<ActivityRevision>
    findLobbyListings(scope: LobbyScope, options: LobbyListingsRequest): Promise<LobbyListings>
    findLobbyCards(
        scope: LobbyScope,
        list: LobbyList,
        gameIds: string[],
        build: string
    ): Promise<Game[]>
    findTitleGames(titleId: string, afterGameId: string | undefined, limit: number): Promise<Game[]>
    recordGameSeries(gameId: string, series: string): Promise<boolean>
    findFinishedGames(afterGameId: string | undefined, limit: number): Promise<Game[]>
    findStartedGames(): Promise<Game[]>
    hasGamesForUser(userId: string): Promise<boolean>
    readStateFromStorage(gameId: string): Promise<GameState | undefined>
    recordFinalScores({
        gameId,
        finishedAt,
        finalScores
    }: {
        gameId: string
        finishedAt: Date
        finalScores: Record<string, number>
    }): Promise<boolean>
    findGameById(gameId: string, includeState: boolean): Promise<Game | undefined>
    findGamesById(ids: string[]): Promise<Game[]>
    findUndoActionWindow({
        game,
        actionId,
        endIndex
    }: {
        game: Game
        actionId: string
        endIndex: number
    }): Promise<UndoActionWindow | undefined>
    findActionsForGame(game: Game): Promise<GameAction[]>
    findActionRangeForGame({
        game,
        startIndex,
        endIndex
    }: {
        game: Game
        startIndex: number
        endIndex: number
    }): Promise<GameAction[]>

    addActionsToGame({
        game,
        actions,
        state,
        validator
    }: {
        game: Game
        actions: GameAction[]
        state: GameState
        validator?: ActionUpdateValidator
        replayContext?: ActionReplayContext
        plans?: PlanCommit
        /** Taken out of the history in the same write. */
        replacing?: ReplacedActions
    }): Promise<{
        storedActions: GameAction[]
        updatedGame: Game
        relatedActions: GameAction[]
        priorState: GameState
        replayUpdates: ReplayPlayerUpdate[]
        planChange?: PlanChange
    }>

    voidTournamentGame(gameId: string, outcome: TournamentTableRelease): Promise<Game>

    replaceTournamentSeat(handover: TournamentSeatHandover): Promise<Game>

    undoActionsFromGame({
        gameId,
        actions,
        redoneActions,
        state,
        validator
    }: {
        gameId: string
        actions: GameAction[]
        redoneActions: GameAction[]
        state: GameState
        validator?: ActionUndoValidator
        replay?: ReplayReversal
        plans?: PlanCommit
    }): Promise<{
        undoneActions: GameAction[]
        updatedGame: Game
        redoneActions: GameAction[]
        priorState: GameState
        replayUpdates: ReplayPlayerUpdate[]
        planChange?: PlanChange
    }>

    editPlayerReplay(edit: {
        gameId: string
        playerId: string
        userId: string
        expectedRevision: number
        edit: ReplayEdit
    }): Promise<ReplayEditResult>

    findWaitingPlans(gameId: string): Promise<WaitingPlans>

    /** Throws a `GameUpdateCollisionError` when something else changed the plan meanwhile. */
    editPlan(
        edit: PlanEdit & {
            gameId: string
            playerId: string
            userId: string
            keeper: PlanKeeper
        }
    ): Promise<PlanEditOutcome>

    updateGame({
        game,
        fields,
        validator
    }: {
        game: Game
        fields: Partial<Game>
        validator?: UpdateValidator<Game>
    }): Promise<[Game, string[], Game]>

    deleteGame(game: Game, authorize?: (existingGame: Game) => void): Promise<void>

    getActionChecksum(gameId: string): Promise<number | undefined>
    setGameState({ gameId, state }: { gameId: string; state: GameState }): Promise<void>

    // This is just for seamless migration to the new checksum system
    setChecksum({ gameId, checksum }: { gameId: string; checksum: number }): Promise<number>
}
