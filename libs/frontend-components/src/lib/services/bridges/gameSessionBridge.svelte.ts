import type { Game, GameState, HydratedGameState, Player } from '@tabletop/common'
import type { Readable } from 'svelte/store'
import type { GameSession } from '$lib/model/gameSession.svelte.js'
import type { ViewedHistoryPosition } from '$lib/model/viewedHistoryPosition.js'
import { RuneBackedStore } from '$lib/utils/runeBackedStore.svelte.js'

export type GameSessionBridgeColors = {
    getPlayerBgColor: (playerId?: string) => string
    getPlayerTextColor: (playerId?: string) => string
    getPlayerBgColorValue: (playerId?: string) => string
    getPlayerTextColorValue: (playerId?: string) => string
}

export interface PrivilegedGameViewControls {
    readonly isViewingHost: Readable<boolean>
    readonly isViewingAsActingPlayer: Readable<boolean>
    readonly canViewAsActingPlayer: Readable<boolean>
    readonly busy: Readable<boolean>
    setActingPlayerPerspectiveEnabled(enabled: boolean): void
}

export class PrivilegedGameViewBridge<
    T extends GameState,
    U extends HydratedGameState<T> & T
> implements PrivilegedGameViewControls {
    readonly isViewingHost: RuneBackedStore<boolean>
    readonly isViewingAsActingPlayer: RuneBackedStore<boolean>
    readonly canViewAsActingPlayer: RuneBackedStore<boolean>
    readonly busy: RuneBackedStore<boolean>

    constructor(private session: GameSession<T, U>) {
        this.isViewingHost = new RuneBackedStore(() => this.session.isViewingHost)
        this.isViewingAsActingPlayer = new RuneBackedStore(
            () => this.session.isViewingAsActingPlayer
        )
        this.canViewAsActingPlayer = new RuneBackedStore(() => this.session.canViewAsActingPlayer)
        this.busy = new RuneBackedStore(() => this.session.busy)
    }

    connect() {
        this.isViewingHost.connect()
        this.isViewingAsActingPlayer.connect()
        this.canViewAsActingPlayer.connect()
        this.busy.connect()
    }

    setActingPlayerPerspectiveEnabled(enabled: boolean) {
        this.session.setViewAsActingPlayer(enabled)
    }
}

export class GameSessionBridge<T extends GameState, U extends HydratedGameState<T> & T> {
    readonly isExploring: RuneBackedStore<boolean>
    readonly gameHotseat: RuneBackedStore<boolean>
    readonly activePlayers: RuneBackedStore<Player[]>
    readonly adminPlayerId: RuneBackedStore<string | undefined>
    readonly myPlayer: RuneBackedStore<Player | undefined>
    readonly explorationsForGame: RuneBackedStore<Game[]>
    readonly currentExplorationGame: RuneBackedStore<Game | undefined>
    readonly hasUnsavedChanges: RuneBackedStore<boolean>
    readonly isViewingHistory: RuneBackedStore<boolean>
    readonly gameState: RuneBackedStore<U | undefined>
    readonly colors: RuneBackedStore<GameSessionBridgeColors>
    // Optional because the Site Frontend can host an older independently published UI Artifact.
    readonly privilegedGameView?: PrivilegedGameViewBridge<T, U>
    readonly viewedHistoryPosition?: RuneBackedStore<ViewedHistoryPosition | undefined>
    // A UI Artifact published before the id was passed goes by the index alone.
    readonly showHistoryBeforeAction?: (actionIndex: number, actionId?: string) => Promise<void>
    readonly showLiveGame?: () => void

    constructor(private session: GameSession<T, U>) {
        this.isExploring = new RuneBackedStore(() => this.session.isExploring)
        this.gameHotseat = new RuneBackedStore(() => this.session.game.hotseat)
        this.activePlayers = new RuneBackedStore(() => this.session.activePlayers)
        this.adminPlayerId = new RuneBackedStore(() => this.session.adminPlayerId)
        this.myPlayer = new RuneBackedStore(() => this.session.myPlayer)
        this.explorationsForGame = new RuneBackedStore(() => this.session.explorationsForGame)
        this.currentExplorationGame = new RuneBackedStore(
            () => this.session.explorations.getCurrentExploration()?.game
        )
        this.hasUnsavedChanges = new RuneBackedStore(() =>
            this.session.explorations.hasUnsavedChanges()
        )
        this.isViewingHistory = new RuneBackedStore(() => this.session.isViewingHistory)
        this.gameState = new RuneBackedStore(() => this.session.gameState)
        this.colors = new RuneBackedStore(() => this.buildColorsSnapshot())
        this.privilegedGameView = new PrivilegedGameViewBridge(this.session)
        this.viewedHistoryPosition = new RuneBackedStore(() => this.session.viewedHistoryPosition)
        this.showHistoryBeforeAction = (actionIndex, actionId) =>
            this.session.history.goToBeforeAction(actionIndex, actionId)
        this.showLiveGame = () => this.session.history.goToEnd()
    }

    connect() {
        this.isExploring.connect()
        this.gameHotseat.connect()
        this.activePlayers.connect()
        this.adminPlayerId.connect()
        this.myPlayer.connect()
        this.explorationsForGame.connect()
        this.currentExplorationGame.connect()
        this.hasUnsavedChanges.connect()
        this.isViewingHistory.connect()
        this.gameState.connect()
        this.colors.connect()
        this.privilegedGameView?.connect()
        this.viewedHistoryPosition?.connect()
    }

    // The frontend shell and game UI artifacts deploy independently, so this remains the
    // compatibility entry point for acting-player selection across artifact versions.
    setChosenAdminPlayerId(value: string | undefined) {
        if (value === undefined) {
            this.session.clearActingPlayer()
        } else {
            this.session.setActingPlayer(value)
        }
    }

    private buildColorsSnapshot(): GameSessionBridgeColors {
        const bgById = new Map<string, string>()
        const textById = new Map<string, string>()
        const bgValueById = new Map<string, string>()
        const textValueById = new Map<string, string>()
        for (const player of this.session.game.players) {
            bgById.set(player.id, this.session.colors.getPlayerBgColor(player.id))
            textById.set(player.id, this.session.colors.getPlayerTextColor(player.id))
            bgValueById.set(player.id, this.session.colors.getPlayerBgColorValue(player.id))
            textValueById.set(player.id, this.session.colors.getPlayerTextColorValue(player.id))
        }

        const defaultBg = this.session.colors.getPlayerBgColor(undefined)
        const defaultText = this.session.colors.getPlayerTextColor(undefined)
        const defaultBgValue = this.session.colors.getPlayerBgColorValue(undefined)
        const defaultTextValue = this.session.colors.getPlayerTextColorValue(undefined)

        return {
            getPlayerBgColor: (playerId?: string) => bgById.get(playerId ?? 'unknown') ?? defaultBg,
            getPlayerTextColor: (playerId?: string) =>
                textById.get(playerId ?? 'unknown') ?? defaultText,
            getPlayerBgColorValue: (playerId?: string) =>
                bgValueById.get(playerId ?? 'unknown') ?? defaultBgValue,
            getPlayerTextColorValue: (playerId?: string) =>
                textValueById.get(playerId ?? 'unknown') ?? defaultTextValue
        }
    }
}
