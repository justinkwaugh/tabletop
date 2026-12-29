import type { GameSession } from '$lib/model/gameSession.svelte'
import type { BridgedContext } from '$lib/services/bridges/bridgedContext.svelte.js'
import type { NotificationService } from '$lib/services/notificationService.js'
import { GameClientCapability } from '@tabletop/common'
import type {
    ChoicePictures,
    Color,
    Game,
    GameAction,
    GameInfo,
    GameRuntime,
    GameState,
    HydratedGameState,
    PlayerPlan,
    Visibility
} from '@tabletop/common'
import type { Component } from 'svelte'
import type { GameColorizer } from './gameColorizer'
import type { ChatService } from '$lib/services/chatService'
import type { GameService } from '$lib/services/gameService.js'
import type { RemoteApiService } from '$lib/services/remoteApiService.js'
import type { HostReplayLoad } from '$lib/network/tabletopApi.svelte.js'
import type { DynamicComponent } from '$lib/utils/dynamicComponent.js'

export type PlayerColorValueSet = {
    fill: string
    text: string
    contrast?: string
}

export type PlayerColorPalette = Partial<Record<Color, PlayerColorValueSet>>

export type GameTable<T extends GameState, U extends HydratedGameState<T> & T> = Component<{
    gameSession: GameSession<T, U>
}>
export interface GameSessionConstructor<T extends GameState, U extends HydratedGameState<T> & T> {
    readonly supportsDeferredHistory?: boolean
    new ({
        gameService,
        bridgedContext,
        notificationService,
        chatService,
        api,
        runtime,
        game,
        state,
        actions,
        debug
    }: {
        gameService: GameService
        bridgedContext: BridgedContext
        notificationService: NotificationService
        chatService: ChatService
        api: RemoteApiService
        runtime: GameUIRuntime<T, U>
        game: Game
        state: T
        actions: GameAction[]
        historyComplete?: boolean
        debug?: boolean
        hostPerspective?: Visibility.Perspective
        hostReplay?: HostReplayLoad
        plan?: PlayerPlan
    }): GameSession<T, U>
}

/**
 * What a UI Artifact built from this code tells the host its Game Client can do. A title whose
 * table offers Redo and Replay passes `replay`, so the host keeps its players' lists.
 */
export function gameClientCapabilities({
    replay = false
}: { replay?: boolean } = {}): GameClientCapability[] {
    return replay
        ? [GameClientCapability.CalledGames, GameClientCapability.Replay]
        : [GameClientCapability.CalledGames]
}

// Optional because the Site Frontend also loads UI Artifacts published before capabilities existed.
export type GameUIInfo = GameInfo & {
    thumbnailUrl: string
    choicePictures?: ChoicePictures
    clientCapabilities?: GameClientCapability[]
}

export interface GameUIRuntime<
    T extends GameState,
    U extends HydratedGameState<T> & T
> extends GameRuntime<T, U> {
    gameUI: DynamicComponent<GameTable<T, U>>
    sessionClass: GameSessionConstructor<T, U>
    colorizer: GameColorizer
    playerColorPalette?: PlayerColorPalette
}

export type GameUiDefinition<T extends GameState, U extends HydratedGameState<T> & T> = {
    info: GameUIInfo
    runtime: () => Promise<GameUIRuntime<T, U>>
}
