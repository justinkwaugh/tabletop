import {
    GameSession,
    validateLocalGameState,
    type GameService as GameServiceInterface,
    TabletopApi,
    type GetGameOptions,
    type GameLoadResult,
    type AuthorizationService,
    type GameStore,
    type NotificationEvent,
    isDataEvent,
    isDiscontinuityEvent,
    NotificationChannel,
    IndexedDbGameStore,
    localGameRecord,
    storeLocalGame,
    type GameList
} from '@tabletop/frontend-components'
import {
    type GameCreationOptions,
    Game,
    GameNotificationAction,
    GameStatus,
    GameAction,
    GameState,
    type HydratedGameState,
    GameEngine,
    createGameFork,
    linkGameContinuation,
    GameForkError,
    GameStorage,
    GameCategory,
    PlayerStatus,
    gameUserIds,
    isListedOpenGame,
    isListedPublicGame,
    isGameNotification,
    isYourTurnNotification,
    omitGameState,
    sameSeatAccounts,
    type LobbyPage,
    type LobbyPageOptions,
    type LobbyScope,
    type LobbySummary,
    type PagedLobbyList,
    type UndoVotePreview,
    type UndoVoteTarget,
    type User,
    type PlayerVote
} from '@tabletop/common'
import * as Type from 'typebox'
import * as Value from 'typebox/value'
import { SvelteMap } from 'svelte/reactivity'
import type { NotificationService } from './notificationService.svelte'
import {
    awaitedFromUserNonHotseat,
    isWaitingOnUser,
    type UserAwaited
} from '$lib/utils/dashboardGames'
import { isNewerGame } from '$lib/utils/gameUpdates'
import { TimeOffsetStore } from './timeOffsets.svelte'
import { timeDifferenceStartsAt } from '$lib/utils/timeDifferenceStart'
import { compareGameInvitations } from '$lib/utils/gameInvitation'
import { gamePageDependency } from '$lib/utils/gamePage'
import { invalidate } from '$app/navigation'

import type { LibraryService } from './libraryService.svelte'
import { readStoredValue, removeStoredValue, writeStoredValue } from '$lib/utils/storedValue'

const StoredCurrentGames = Type.Object({ userId: Type.String(), games: Type.Array(Game) })

type GameListChange = { game: Game; removed: boolean }

type CurrentGames = GameList & { localGames: Game[] }

function isListedWithOpenSeat(game: Game): boolean {
    return (
        isListedPublicGame(game) &&
        game.players.some((player) => player.status === PlayerStatus.Open)
    )
}

export class GameService implements GameServiceInterface {
    get supportsReproductionSeed(): boolean {
        return this.api.supportsReproductionSeed === true
    }
    private gamesById: Map<string, Game> = new SvelteMap()
    private localGamesById: Map<string, Game> = new SvelteMap()

    localGameStore: GameStore

    loading = $state(false)
    private loadingPromise: Promise<void> | null = null
    private currentGamesFetched = false
    private reloadRequested = false
    private changesDuringLoad: GameListChange[] | undefined
    private static readonly storedCurrentGamesKey = 'currentGames'

    currentGameSession: GameSession<GameState, HydratedGameState> | undefined = $state(undefined)

    activeGames: Game[] = $derived.by(() => {
        const sessionUser = this.authorizationService.getSessionUser()
        if (!sessionUser) {
            return []
        }

        return [...this.gamesById.values(), ...this.localGamesById.values()]
            .filter(
                (game) =>
                    game.status === GameStatus.Started && game.category !== GameCategory.Exploration
            )
            .toSorted((a, b) => {
                const waitsOnMeB = isWaitingOnUser(b, sessionUser.id)
                const waitsOnMeA = isWaitingOnUser(a, sessionUser.id)
                const activityOrder =
                    (a.lastActionAt ?? a.createdAt).getTime() -
                    (b.lastActionAt ?? b.createdAt).getTime()
                return (
                    Number(a.hotseat) - Number(b.hotseat) ||
                    (waitsOnMeB ? 1 : 0) - (waitsOnMeA ? 1 : 0) ||
                    (waitsOnMeA ? activityOrder : -activityOrder)
                )
            })
    })

    waitingGames: Game[] = $derived(
        Array.from(this.gamesById.values())
            .filter(
                (game) =>
                    (game.status === GameStatus.WaitingForPlayers ||
                        game.status === GameStatus.WaitingToStart) &&
                    game.category !== GameCategory.Exploration
            )
            .toSorted(
                (a, b) =>
                    compareGameInvitations(a, b, this.authorizationService.getSessionUser()?.id) ||
                    b.createdAt.getTime() - a.createdAt.getTime()
            )
    )

    finishedGames: Game[] = $derived(
        Array.from(this.gamesById.values())
            .filter(
                (game) =>
                    game.status === GameStatus.Finished &&
                    game.category !== GameCategory.Exploration
            )
            .toSorted(
                (a, b) =>
                    (b.finishedAt ?? b.lastActionAt ?? b.createdAt).getTime() -
                    (a.finishedAt ?? a.lastActionAt ?? a.createdAt).getTime()
            )
            .slice(0, 20)
    )

    finishedLocalGames: Game[] = $derived(
        Array.from(this.localGamesById.values()).filter(
            (game) =>
                game.status === GameStatus.Finished && game.category !== GameCategory.Exploration
        )
    )

    openGamesByTitleId: Map<string, Game[]> = new SvelteMap()
    readonly timeOffsets = new TimeOffsetStore(timeDifferenceStartsAt)

    constructor(
        private readonly libraryService: Pick<LibraryService, 'getTitle' | 'whenReady'>,
        private readonly authorizationService: Pick<AuthorizationService, 'getSessionUser'>,
        notificationService: Pick<NotificationService, 'addListener'>,
        private readonly api: TabletopApi
    ) {
        notificationService.addListener(this.NotificationListener)
        this.localGameStore = new IndexedDbGameStore()
    }

    awaitedFromSessionUser(gameId: string): UserAwaited | undefined {
        const game = this.gamesById.get(gameId)
        if (game === undefined) return undefined
        return awaitedFromUserNonHotseat(game, this.authorizationService.getSessionUser()?.id)
    }

    async hasActiveGames() {
        if (this.readStoredCurrentGames()?.length) {
            return true
        }
        return this.api.hasActiveGames()
    }

    async loadGames() {
        if (this.loadingPromise) {
            this.reloadRequested = true
        } else {
            this.loading = true
            this.loadingPromise = this.loadCurrentGames().finally(() => {
                this.loading = false
                this.loadingPromise = null
                this.changesDuringLoad = undefined
            })
        }
        return this.loadingPromise
    }

    private async loadCurrentGames() {
        if (!this.currentGamesFetched) {
            this.applyStoredCurrentGames()
        }
        const sessionUser = this.authorizationService.getSessionUser()
        let fetched: CurrentGames | undefined
        let changes: GameListChange[]
        do {
            this.reloadRequested = false
            changes = []
            this.changesDuringLoad = changes
            fetched = await this.fetchCurrentGames(sessionUser)
            if (!fetched) {
                return
            }
        } while (this.reloadRequested)
        this.changesDuringLoad = undefined
        const { games, localGames, timeOffsets } = fetched
        this.timeOffsets.record(games, timeOffsets)

        const ids = new Set(games.map((game) => game.id))
        games.forEach((game) => {
            this.gamesById.set(game.id, game)
        })
        this.gamesById.forEach((game, id) => {
            if (!ids.has(id)) {
                this.gamesById.delete(id)
            }
        })
        this.localGamesById.clear()
        localGames.forEach((game) => {
            this.localGamesById.set(game.id, game)
        })
        this.replayChanges(changes)
        this.currentGamesFetched = true
        if (sessionUser) {
            writeStoredValue(GameService.storedCurrentGamesKey, {
                userId: sessionUser.id,
                games: [...this.gamesById.values()]
            })
        }
    }

    private replayChanges(changes: GameListChange[]) {
        const newestByGame = new Map<string, GameListChange>()
        for (const change of changes) {
            const newest = newestByGame.get(change.game.id)
            if (
                !newest ||
                change.removed ||
                (!newest.removed && isNewerGame(change.game, newest.game))
            ) {
                newestByGame.set(change.game.id, change)
            }
        }
        for (const { game, removed } of newestByGame.values()) {
            if (removed) {
                this.removeFromPrivateCache(game.id)
                continue
            }
            this.upsertCachedGame(game)
        }
    }

    private async fetchCurrentGames(
        sessionUser: User | undefined
    ): Promise<CurrentGames | undefined> {
        const [current, localGames] = await Promise.all([
            this.api.getMyGameList('current'),
            sessionUser ? this.findLocalGames(sessionUser) : []
        ])
        if (this.authorizationService.getSessionUser()?.id !== sessionUser?.id) {
            return undefined
        }
        return { ...current, localGames }
    }

    private async findLocalGames(user: User): Promise<Game[]> {
        const games = await this.localGameStore.findGamesForUser(user)
        return Promise.all(games.map((game) => this.withFinishedOutcome(game)))
    }

    /**
     * Saves before the fix for finished hotseat games left them started, with nobody to move.
     * Their state still holds the result.
     */
    private async withFinishedOutcome(game: Game): Promise<Game> {
        if (game.status !== GameStatus.Started || game.activePlayerIds?.length) return game
        const state = await this.localGameStore.loadGameState(game.id)
        if (!state?.result) return game
        return localGameRecord(game, state, game.updatedAt ?? game.createdAt)
    }

    private applyStoredCurrentGames() {
        this.readStoredCurrentGames()?.forEach((game) => {
            if (!this.gamesById.has(game.id)) {
                this.gamesById.set(game.id, game)
            }
        })
    }

    private readStoredCurrentGames(): Game[] | undefined {
        const sessionUser = this.authorizationService.getSessionUser()
        const stored = readStoredValue(GameService.storedCurrentGamesKey, StoredCurrentGames)
        return sessionUser && stored?.userId === sessionUser.id ? stored.games : undefined
    }

    // Should debounce this
    async loadOpenGames(titleId: string) {
        const { games, timeOffsets } = await this.api.getOpenGameList(titleId)
        this.timeOffsets.record(games, timeOffsets)
        this.openGamesByTitleId.set(titleId, this.latestOpenGames(games))
    }

    async loadLobbySummary(scope: LobbyScope, titleIds: string[]): Promise<LobbySummary> {
        const { summary, timeOffsets } = await this.api.getLobbySummary(scope)
        this.timeOffsets.record(summary.open, timeOffsets)
        for (const titleId of titleIds)
            this.openGamesByTitleId.set(
                titleId,
                this.latestOpenGames(summary.open.filter((game) => game.typeId === titleId))
            )
        return summary
    }

    async loadLobbyPage(
        scope: LobbyScope,
        list: PagedLobbyList,
        options: LobbyPageOptions
    ): Promise<LobbyPage> {
        const { page, timeOffsets } = await this.api.getLobbyPage(scope, list, options)
        this.timeOffsets.record(page.games, timeOffsets)
        return page
    }

    async loadGame(id: string, options: GetGameOptions = {}): Promise<GameLoadResult> {
        // First check local hotseat games
        if (!this.localGamesById.has(id)) {
            const localGame = await this.localGameStore.findGameById(id)
            if (localGame) {
                this.localGamesById.set(localGame.id, localGame)
            }
        }

        const localGame = this.localGamesById.get(id)
        if (localGame) {
            const data = await this.localGameStore.loadGameData(id)
            if (data.game?.state)
                await validateLocalGameState(this.libraryService, data.game, data.game.state)
            return data
        }

        // Check remote games
        const { game, actions, historyComplete } = await this.api.getGame(id, options)
        if (game) {
            this.gamesById.set(game.id, this.latestCopy(game))
        }
        return { game, actions, historyComplete }
    }

    getExplorations(gameId: string): Game[] {
        return Array.from(this.localGamesById.values()).filter(
            (game) => game.parentId === gameId && game.category === GameCategory.Exploration
        )
    }

    getPlayerVote(gameId: string): PlayerVote | undefined {
        return this.cachedGame(gameId)?.vote
    }

    async createGame(game: Partial<Game>, options?: GameCreationOptions): Promise<Game> {
        await this.libraryService.whenReady()
        let newGame: Game
        if (!game.typeId) {
            throw new Error('Game typeId is required to create a game')
        }

        if (game.storage === GameStorage.Local) {
            const definition = this.libraryService.getTitle(game.typeId)
            if (!definition) {
                throw new Error(`Game definition not found for typeId ${game.typeId}`)
            }

            for (const player of game.players ?? []) {
                player.userId = game.ownerId
            }

            const runtime = await definition.runtime()
            const gameDefinition = { info: definition.info, runtime }
            const initializedGame = runtime.initializer.initializeGame(game, gameDefinition)
            const continuation = await linkGameContinuation(
                initializedGame,
                options?.continueFromGameId,
                gameDefinition,
                async (sourceGameId) => (await this.localGameStore.loadGameData(sourceGameId)).game
            )

            const engine = new GameEngine(runtime)
            const { startedGame, initialState } = engine.startGame(initializedGame, {
                masterSeed: options?.masterSeed,
                continuation
            })

            startedGame.activePlayerIds = initialState.activePlayerIds

            newGame = await this.localGameStore.createGame(startedGame, initialState)
            this.localGamesById.set(newGame.id, newGame)
        } else {
            newGame = this.latestCopy(await this.api.createGame(game, options))
            this.gamesById.set(newGame.id, newGame)

            if (isListedOpenGame(newGame)) {
                this.listOpenGame(newGame)
            }
        }

        return newGame
    }

    async forkGame(game: Partial<Game>, actionIndex: number, name: string): Promise<Game> {
        if (game.storage === GameStorage.Local) {
            if (!game.id) {
                throw new Error('Game ID is required to fork a local game')
            }

            const { game: actualGame, actions } = await this.loadGame(game.id)
            if (!actualGame) {
                throw new Error(`Local game not found for id ${game.id}`)
            }

            const definition = this.libraryService.getTitle(actualGame.typeId)
            if (!definition) {
                throw new Error(`Game definition not found for typeId ${actualGame.typeId}`)
            }

            if (!actualGame.state) throw new GameForkError(actualGame.id, actionIndex)
            const fork = createGameFork({
                game: actualGame,
                state: actualGame.state,
                actions,
                actionIndex,
                runtime: await definition.runtime(),
                name
            })
            await this.saveGameLocally(fork)
            return fork.game
        } else {
            const newGame = this.latestCopy(await this.api.forkGame(game, actionIndex, name))
            this.gamesById.set(newGame.id, newGame)
            return newGame
        }
    }

    async updateGame(game: Partial<Game>): Promise<Game> {
        const updatedGame = await this.api.updateGame(game)
        this.upsertCachedGame(updatedGame)
        return updatedGame
    }

    async saveGameLocally(save: { game: Game; state: GameState; actions: GameAction[] }) {
        const saved = await storeLocalGame(this.localGameStore, this.libraryService, save)
        this.localGamesById.set(saved.id, saved)
    }

    async deleteGame(gameId: string): Promise<void> {
        if (this.localGamesById.has(gameId)) {
            await this.localGameStore.deleteGame(gameId)
        } else {
            await this.api.deleteGame(gameId)
        }
        this.removeFromPrivateCache(gameId)
        this.removeFromPublicCache(gameId)
    }

    async startGame(game: Game): Promise<Game> {
        const startedGame = await this.api.startGame(game)
        this.upsertCachedGame(startedGame)
        return startedGame
    }

    async joinGame(gameId: string): Promise<Game> {
        const game = await this.api.joinGame(gameId)
        this.upsertCachedGame(game)
        return game
    }

    async declineGame(gameId: string): Promise<Game> {
        const game = await this.api.declineGame(gameId)
        this.upsertCachedGame(game)
        return game
    }

    cachedGame(gameId: string): Game | undefined {
        return this.gamesById.get(gameId)
    }

    rememberGame(game: Game) {
        this.upsertCachedGame(omitGameState(game))
    }

    async previewUndoVote(game: Game, target: UndoVoteTarget): Promise<UndoVotePreview> {
        return this.api.previewUndoVote(game, target)
    }

    async openUndoVote(game: Game, preview: UndoVotePreview): Promise<Game> {
        const updatedGame = await this.api.openUndoVote(
            game,
            preview.targetActionIndex,
            preview.targetActionId
        )
        this.upsertCachedGame(updatedGame)
        return updatedGame
    }

    async requestCall(game: Game, declaredWinnerId?: string): Promise<Game> {
        const updatedGame = await this.api.requestCall(game, declaredWinnerId)
        this.upsertCachedGame(updatedGame)
        return updatedGame
    }

    async approveVote(game: Game, voteId: string): Promise<Game> {
        const updatedGame = await this.api.approveVote(game, voteId)
        this.upsertCachedGame(updatedGame)
        return updatedGame
    }

    async declineVote(game: Game, voteId: string): Promise<Game> {
        const updatedGame = await this.api.declineVote(game, voteId)
        this.upsertCachedGame(updatedGame)
        return updatedGame
    }

    async withdrawVote(game: Game, voteId: string): Promise<Game> {
        const updatedGame = await this.api.withdrawVote(game, voteId)
        this.upsertCachedGame(updatedGame)
        return updatedGame
    }

    // A game's updates are published moments apart and may arrive in either order.
    private latestCopy(game: Game): Game {
        const held = [
            this.gamesById.get(game.id),
            this.localGamesById.get(game.id),
            this.openGamesByTitleId.get(game.typeId)?.find(({ id }) => id === game.id)
        ]
        return held.reduce<Game>(
            (latest, copy) => (copy && isNewerGame(copy, latest) ? copy : latest),
            game
        )
    }

    private latestOpenGames(games: Game[]): Game[] {
        return games.flatMap((game) => {
            const latest = this.latestCopy(game)
            return latest === game || isListedWithOpenSeat(latest) ? [latest] : []
        })
    }

    private listOpenGame(game: Game) {
        const titleGames = [...(this.openGamesByTitleId.get(game.typeId) ?? [])]
        const index = titleGames.findIndex((existing) => existing.id === game.id)
        if (index === -1) titleGames.push(game)
        else titleGames[index] = game
        this.openGamesByTitleId.set(game.typeId, titleGames)
    }

    private upsertCachedGame(update: Game): Game {
        const game = this.latestCopy(update)
        const myUserId = this.authorizationService.getSessionUser()?.id
        const seatedPlayers = game.players.filter(
            (player) =>
                player.status === PlayerStatus.Joined || player.status === PlayerStatus.Reserved
        )
        const isMember =
            myUserId !== undefined &&
            gameUserIds({ ...game, players: seatedPlayers }).includes(myUserId)

        if (!game.isPublic) {
            if (!isMember) {
                this.removeFromPrivateCache(game.id)
            } else if (game.storage === GameStorage.Local) {
                this.localGamesById.set(game.id, game)
            } else {
                this.gamesById.set(game.id, game)
            }
        } else {
            if (isListedWithOpenSeat(game)) {
                this.listOpenGame(game)
            } else {
                this.removeFromPublicCache(game.id)
            }

            if (!isMember) {
                this.removeFromPrivateCache(game.id)
            } else {
                this.gamesById.set(game.id, game)
            }
        }
        return game
    }

    private removeFromPrivateCache(gameId: string) {
        this.gamesById.delete(gameId)
        this.localGamesById.delete(gameId)
    }

    private removeFromPublicCache(gameId: string) {
        for (const [titleId, games] of this.openGamesByTitleId) {
            const hasGame = games.find((game) => game.id === gameId)
            if (!hasGame) {
                continue
            }
            this.openGamesByTitleId.set(
                titleId,
                games.filter((game) => game.id !== gameId)
            )
        }
    }

    async setGameState(game: Game, state: GameState): Promise<void> {
        if (game.storage === GameStorage.Local) {
            const gameData = await this.loadGame(game.id)
            if (!gameData.game) {
                throw new Error(`Local game not found for id ${game.id}`)
            }
            await this.saveGameLocally({
                game: gameData.game,
                state: structuredClone(state),
                actions: gameData.actions
            })
        } else {
            await this.api.setGameState(state)
        }
    }

    clear() {
        this.gamesById.clear()
        this.timeOffsets.clear()
        this.currentGamesFetched = false
        removeStoredValue(GameService.storedCurrentGamesKey)
    }

    private NotificationListener = async (event: NotificationEvent) => {
        if (isDataEvent(event)) {
            const notification = event.notification
            if (isYourTurnNotification(notification)) {
                await this.loadGames()
                return
            }
            if (!isGameNotification(notification)) {
                return
            }
            const game = Value.Convert(Game, notification.data.game) as Game
            if (
                notification.action === GameNotificationAction.Create ||
                notification.action === GameNotificationAction.Update
            ) {
                this.changesDuringLoad?.push({ game, removed: false })
                this.reloadOpenGameAfterSeatHandover(this.upsertCachedGame(game))
            } else if (notification.action === GameNotificationAction.Delete) {
                this.changesDuringLoad?.push({ game, removed: true })
                this.removeFromPrivateCache(game.id)
                this.removeFromPublicCache(game.id)
            }
        } else if (isDiscontinuityEvent(event) && event.channel === NotificationChannel.User) {
            await this.loadGames()
        }
    }

    // The open Game Session keeps its own Game and perspective, so a seat changing hands
    // needs a new session rather than an update to this one.
    private reloadOpenGameAfterSeatHandover(game: Game) {
        const open = this.currentGameSession?.game
        if (open?.id !== game.id || sameSeatAccounts(open.players, game.players)) return
        void invalidate(gamePageDependency(game.id))
    }
}
