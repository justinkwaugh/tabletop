import type * as Type from 'typebox'
import { TitlePreferences } from '../preferences/titlePreferences.svelte.js'
import * as Value from 'typebox/value'
import {
    type TitlePreferenceDefinition,
    ActionSource,
    findStandingAction,
    replaceSupersededAction,
    unnamedDuplicateReason,
    isSupersedableActionType,
    isOutOfTurnActionType,
    isStandingDeclaration,
    latestPlayerUndoTarget,
    playerUndoReach,
    playerUndoRestriction,
    undoRefusal,
    gameCallOf,
    isCallGameAction,
    isCascadedSystemAction,
    type GameCall,
    Game,
    GameAction,
    GameEngine,
    type Player,
    type PlayerVote,
    PlayerVoteKind,
    undoVoteHoldsUp,
    GameState,
    type ActionInput,
    type HydratedGameState,
    PlayerAction,
    GameStorage,
    assert,
    assertExists,
    createAction,
    type ActionReplayContext,
    type PlayerPlan,
    type PlayerReplay,
    type User,
    type GameChat,
    type GameChatMessage,
    Visibility,
    startsInstructedTurn,
    seenPosition,
    type SeenPosition
} from '@tabletop/common'
import { watch } from 'runed'
import { toast } from 'svelte-sonner'
import { nanoid } from 'nanoid'
import { fromStore, readable } from 'svelte/store'
import type { NotificationService } from '$lib/services/notificationService.js'
import type { AuthorizationBridge } from '$lib/services/bridges/authorizationBridge.svelte.js'
import type { BridgedContext } from '$lib/services/bridges/bridgedContext.svelte.js'
import type { ChatServiceBridge } from '$lib/services/bridges/chatServiceBridge.svelte.js'
import type { GameUIRuntime } from '$lib/definition/gameUiDefinition'
import type { ChatAuthor, ChatService } from '$lib/services/chatService'
import type { GameService } from '$lib/services/gameService.js'
import { GameSessionBridge } from '$lib/services/bridges/gameSessionBridge.svelte.js'
import { GameContext } from './gameContext.svelte.js'
import { GameReconciliation } from './gameReconciliation.js'
import {
    TransitionPresenter,
    type PresentedTransition,
    type PresentedWrite,
    type TransitionIntent,
    type TransitionKind,
    type TransitionListener,
    type TransitionRequest
} from './transitionPresenter.js'
import { GameUndo } from './gameUndo.js'
import {
    planRedo,
    planReplay,
    replayQueueOf,
    resolveReplayEntry,
    undoneAction,
    type ReplayContext,
    type ReplayPlan,
    type ReplayStep,
    type ReplayStepResolution,
    type UndoneAction
} from './gameRedo.js'
import { LocalSelections } from './localSelections.js'
import type { PlanChange } from './hostedPlan.svelte.js'
import { OwnPlan, type PlanRevision, type PlannedStep, type PlanView } from './ownPlan.svelte.js'
import { ReplayLists } from './replayLists.svelte.js'
import { viewedHistoryPosition, type ViewedHistoryPosition } from './viewedHistoryPosition.js'
import { GameNotifications } from './gameNotifications.js'
import { GameRepresentations, HostViewUnsupportedError } from './gameRepresentations.svelte.js'
import {
    GameHistory,
    type HistoryAnimationIntent,
    type HistoryPosition
} from './gameHistory.svelte.js'
import { GameActionResults } from './gameActionResults.svelte.js'
import { GameColors } from './gameColors.svelte.js'
import { GameExplorations } from './gameExplorations.svelte.js'
import { AnimationContext } from '$lib/utils/animations.js'
import type { RemoteApiService } from '$lib/services/remoteApiService.js'
import type { HostReplayLoad } from '$lib/network/tabletopApi.svelte.js'
import type { Static, TSchema } from 'typebox'
import { VersionChange } from '$lib/network/versionChecker.js'
import { shouldInvalidateAdminActingPlayerChoice } from './adminActingPlayer.js'

const MAX_UNDO_TARGETS = 10

export enum GameSessionMode {
    Play = 'play',
    Explore = 'explore',
    History = 'history'
}

export type GameStateChangeListener<U extends HydratedGameState> = TransitionListener<
    U,
    AnimationContext
>

export type ActionTarget<T extends GameState> = Omit<ActionInput<T>, 'action'>

type PlayerStateOf<U extends HydratedGameState> = U['players'][number]

type SentWithAction = {
    replayContext?: ActionReplayContext
    plan?: readonly GameAction[]
    seen?: SeenPosition
}

export class GameSession<T extends GameState, U extends HydratedGameState<T> & T> {
    static readonly supportsDeferredHistory = true
    historyLoading = $state(false)
    historyLoadFailed = $state(false)
    private disposed = false
    private initialSynchronizationNeeded: boolean
    synchronizationFailed = $state(false)
    private synchronizingGame = $state(false)
    private applyingSynchronization = $state(false)
    private pendingHistory?: { context: GameContext<T, U>; isCurrent: () => boolean }

    get hasCompleteHistory(): boolean {
        return this.currentVisibleContext.hasCompleteHistory
    }

    private debug? = false

    processingActions = $state(false)
    updatingVisibleState = $state(false)
    private loadingGameRepresentation = $state(false)
    private preparingAction = $state(false)
    private replaying = $state(false)

    private actionBusy = $derived(
        this.processingActions ||
            this.preparingAction ||
            this.updatingVisibleState ||
            this.loadingGameRepresentation ||
            this.synchronizingGame
    )

    busy = $derived(this.actionBusy || this.replaying)

    private historyBusy = $derived(
        this.processingActions ||
            this.preparingAction ||
            this.replaying ||
            this.updatingVisibleState ||
            this.loadingGameRepresentation ||
            this.applyingSynchronization
    )

    private authorizationBridge: AuthorizationBridge
    private chatBridge: ChatServiceBridge
    private explorationGamesStore: { current: Game[] }
    private playerVoteStore: { current: PlayerVote | undefined }
    private showDebugStore: { current: boolean }
    private actAsAdminStore: { current: boolean }
    private sessionUserStore: { current: User | undefined }
    private notifications: GameNotifications

    public runtime: GameUIRuntime<T, U>
    private engine: GameEngine<T, U>
    private api: RemoteApiService

    private presenter: TransitionPresenter<T, U, AnimationContext>

    private reconciliation: GameReconciliation<T, U>
    private gameContext: GameContext<T, U>
    private representations: GameRepresentations<T, U>
    private readonly ownPlan?: OwnPlan<T, U>
    explorationContext?: GameContext<T, U> = $state()

    private nonActivePlayerViewEnabled = $state(false)

    history: GameHistory<T, U>
    private explorationReturnPosition?: HistoryPosition<T, U>
    private readonly hostPerspective?: Visibility.Perspective
    private explorationReturnPerspective?: Visibility.Perspective
    explorations: GameExplorations<T, U>
    colors: GameColors<T>
    bridge: GameSessionBridge<T, U>

    chatService: ChatService
    gameService: GameService

    mode: GameSessionMode = $state(GameSessionMode.Play)

    isPlayable = $derived(
        !this.synchronizationFailed &&
            (this.mode === GameSessionMode.Play || this.mode === GameSessionMode.Explore)
    )
    isExploring = $derived(this.mode === GameSessionMode.Explore)
    get isDeveloperHarness(): boolean {
        return this.gameService.developerHarness === true
    }
    get isViewingHost(): boolean {
        return (
            this.representations.hostContext !== undefined &&
            !this.representations.isViewingAsActingPlayer
        )
    }

    get isViewingAsActingPlayer(): boolean {
        return this.representations.isViewingAsActingPlayer
    }

    get canViewAsActingPlayer(): boolean {
        return !this.isExploring && this.representations.actingPlayer !== undefined
    }
    isExitingHistory = $state(false)
    isViewingHistory = $derived.by(() => this.history.inHistory || this.isExitingHistory)

    primaryGame: Game = $derived.by(() => {
        return this.gameContext.game
    })

    // Exposed directly for the UI
    game: Game = $derived.by(() => {
        return this.currentVisibleContext.game
    })

    // Exposed directly / hydrated for the UI
    // Only updated after game state change listeners complete
    gameState: U

    // The actions that led to gameState, published with it
    actions: GameAction[]

    private plan: PlanView<T> | undefined = $state.raw()

    private standingPlan: PlanView<T> | undefined = $derived.by(() =>
        this.history.inHistory || this.isExploring ? undefined : this.plan
    )

    plannedSteps: readonly PlannedStep<T>[] = $derived(this.standingPlan?.steps ?? [])

    /** The game as it stands for everybody, without what the Player has planned or foresees. */
    recordedGameState: U = $derived.by(() =>
        this.standingPlan
            ? this.runtime.hydrator.hydrateState(this.standingPlan.recorded)
            : this.gameState
    )

    /** Whether an Action that others hold up is planned here, to be played when they are done. */
    mayPlanAhead: boolean = $derived.by(() => {
        if (this.standingPlan !== undefined) return true
        if (this.history.inHistory || this.isExploring) return false
        const playerId = this.planner()?.playerId
        if (playerId === undefined) return false
        const recorded = this.gameState.dehydrate()
        return this.runtime.planning?.planningState(recorded, playerId) !== undefined
    })

    /** Whether an Action of the history is only planned, or follows from one that is. */
    isPlanned({ index }: GameAction): boolean {
        return this.plan !== undefined && (index ?? Infinity) >= this.plan.recorded.actionCount
    }

    /** The recorded Actions under a plan, latest first, each with the position before it. */
    *recordedBeforePlan(): Generator<{ action: GameAction; before: T }> {
        const { standingPlan, gameContext } = this
        if (standingPlan === undefined) return
        let state = standingPlan.recorded
        for (const action of standingPlan.history.toReversed()) {
            if (action.undoPatch === undefined) return
            state = gameContext.engine.undoProcessedAction({ action, state })
            yield { action, before: state }
        }
    }

    currentAction = $derived.by(() => {
        return this.actions.at(-1)
    })

    // How the game was called, when the state on screen is the call's result. A game opens
    // before its history loads, so the latest state may have only the game record's call.
    gameCall: GameCall | undefined = $derived.by(() => {
        const shownActionCount = this.gameState.actionCount
        const action = this.currentAction
        if (action?.index === shownActionCount - 1) return gameCallOf(action)
        return shownActionCount === this.gameContext.state.actionCount
            ? this.primaryGame.call
            : undefined
    })

    currentActionIndex = $derived.by(() => {
        return this.gameState.actionCount - 1
    })

    // Switches between the contexts to show in the UI
    private currentVisibleContext: GameContext<T, U> = $derived.by(() => {
        if (this.history.inHistory) {
            return this.history.visibleContext
        } else if (this.explorationContext) {
            return this.explorationContext
        } else {
            return this.ownContext
        }
    })

    // The game as this Player sees it: with their plan played, while they plan ahead
    private get ownContext(): GameContext<T, U> {
        return this.ownPlan?.context ?? this.gameContext
    }

    // Switches between the contexts that can be modified
    private currentModifiableContext: GameContext<T, U> = $derived.by(() => {
        if (this.isExploring && this.explorationContext) {
            return this.explorationContext
        } else {
            return this.gameContext
        }
    })

    protected get actionTarget(): ActionTarget<T> {
        const context = this.currentModifiableContext
        const isOwn = context === this.gameContext
        const { game, state } = isOwn ? this.ownContext : context
        return { game, state, perspective: this.projectedExecutionPerspective(context) }
    }

    private liveUndoReach: number | undefined = $derived.by(() =>
        this.myPlayer ? this.ownUndoReach(this.ownContext.actions, this.myPlayer.id) : undefined
    )

    viewedHistoryPosition: ViewedHistoryPosition | undefined = $derived.by(() => {
        const viewedActionCount = this.history.viewedActionCount
        if (viewedActionCount === undefined || !this.myPlayer) {
            return undefined
        }
        return viewedHistoryPosition({
            actionIndex: viewedActionCount,
            liveActionCount: this.ownContext.state.actionCount,
            viewedActions: this.history.recordedActions,
            liveActions: this.ownContext.actions,
            undoReach: this.liveUndoReach,
            replaying: this.history.replaying
        })
    })

    protected readonly localSelections = new LocalSelections()

    get hasLocalSelection(): boolean {
        return this.localSelections.hasManual()
    }

    private superUserAccess = $derived.by(
        () => (this.isActingAdmin || this.isExploring) && !this.isViewingAsNonActivePlayer
    )

    private localHotseatAccess = $derived.by(
        () =>
            this.game.hotseat &&
            !this.usesHostExecution(this.currentModifiableContext) &&
            !this.isViewingAsNonActivePlayer
    )

    private playsEverySeat = $derived(this.superUserAccess || this.localHotseatAccess)

    undoableTargets: readonly GameAction[] = $derived.by(() => {
        const { planning } = this.runtime
        const played = this.playedUndoTargets.filter(
            (action) => !planning?.planningRole(action) && !this.isPlanned(action)
        )
        return [...this.plannedUndoTargets, ...played].slice(0, MAX_UNDO_TARGETS)
    })

    // What the Player planned last goes first, wherever it stands in the plan.
    private plannedUndoTargets: readonly GameAction[] = $derived.by(() => {
        if (this.history.inHistory) return []
        const shown = new Map(this.actions.map((action) => [action.id, action]))
        return this.plannedSteps
            .toSorted((one, other) => other.rank - one.rank)
            .map(({ action }) => shown.get(action.id) ?? action)
    })

    private playedUndoTargets: readonly GameAction[] = $derived.by(() => {
        const { superUserAccess, localHotseatAccess } = this

        // No spectators, must have actions, not viewing history
        if (
            this.history.inHistory ||
            (!this.playsEverySeat && !this.myPlayer) ||
            this.actions.length === 0
        ) {
            return []
        }

        const actions = this.undoableActions({
            stopAtReveal: localHotseatAccess && !superUserAccess
        })
        const playerId = this.playsEverySeat ? undefined : this.myPlayer?.id
        const targets: GameAction[] = []
        let end = actions.length
        while (end > 0 && targets.length < MAX_UNDO_TARGETS) {
            const slice = actions.slice(0, end)
            const target = playerId
                ? latestPlayerUndoTarget(slice, playerId)
                : slice.findLast(
                      (action, index) =>
                          action.source === ActionSource.User &&
                          !isStandingDeclaration(slice, index)
                  )
            if (!target) break
            const position = slice.indexOf(target)
            if (
                playerId &&
                targets.length > 0 &&
                playerUndoRestriction(actions.slice(position), target, playerId)
            ) {
                break
            }
            targets.push(target)
            end = position
        }
        return targets
    })

    undoableAction: GameAction | undefined = $derived(this.undoableTargets[0])

    private readonly replayLists: ReplayLists<T, U>

    private replayFor(context: GameContext<T, U>): PlayerReplay | undefined {
        return this.replayLists.listsOf(context)
    }

    private offersReplay(context: GameContext<T, U>): boolean {
        return (
            !this.history.inHistory &&
            !this.actsThroughHostView(context) &&
            context.state.result === undefined
        )
    }

    private actsForActionPlayer(playerId: string | undefined): boolean {
        return (
            this.playsEverySeat ||
            (!this.isViewingAsNonActivePlayer && playerId === this.myPlayer?.id)
        )
    }

    redoableAction: GameAction | undefined = $derived.by(() => {
        const context = this.currentModifiableContext
        if (!this.offersReplay(context)) return undefined
        const head = this.replayFor(context)?.redo?.remaining.at(0)
        if (!head) return context === this.gameContext ? this.ownPlan?.redoable : undefined
        const next = undoneAction(head).action
        return this.actsForActionPlayer(next.playerId) ? next : undefined
    })

    protected resolveReplayStep(_context: {
        state: T
        entry: UndoneAction
    }): ReplayStepResolution | undefined {
        return undefined
    }

    protected resolveReplayBridge(_context: {
        state: T
        entry: UndoneAction
        playerId: string
    }): GameAction | undefined {
        return undefined
    }

    private replayContext(context: GameContext<T, U>): ReplayContext<T, U> {
        return {
            engine: context.engine,
            game: context.game,
            state: context.state,
            perspective: this.projectedExecutionPerspective(context),
            withSupersededAction: (action) => this.withSupersededAction(action),
            resolveStep: (target) => this.resolveReplayStep(target),
            resolveBridge: (target) => this.resolveReplayBridge(target)
        }
    }

    replayPlan: ReplayPlan<T> | undefined = $derived.by(() => {
        const context = this.currentModifiableContext
        const replay = this.replayFor(context)
        const queue = replay?.redo ? undefined : replayQueueOf(replay?.replay, context.actions)
        const playsEveryStep = queue?.remaining.every((entry) =>
            this.actsForActionPlayer(entry.recorded.playerId)
        )
        if (!queue || !playsEveryStep || !this.offersReplay(context)) return undefined
        return planReplay({ ...this.replayContext(context), queue })
    })

    redoPlan: ReplayPlan<T> | undefined = $derived.by(() => {
        const redo = this.replayFor(this.currentModifiableContext)?.redo
        return redo && redo.remaining.length > 1 && this.redoableAction ? planRedo(redo) : undefined
    })

    private listsSteps = $derived(this.replayPlan !== undefined || this.redoPlan !== undefined)

    replayListShown: boolean = $derived.by(() => {
        void this.listsSteps
        void this.isViewingHistory
        return false
    })

    private actsThroughHostView(context: GameContext<T, U>): boolean {
        return context === this.gameContext && this.representations.hostContext !== undefined
    }

    private settleReplay() {
        this.replayLists.settle(this.currentModifiableContext)
    }

    /** The index of the earliest Action the Player can undo alone, wherever they are looking. */
    protected ownUndoReach(liveActions: GameAction[], playerId: string): number | undefined {
        return playerUndoReach(liveActions, playerId)
    }

    protected undoableActions({ stopAtReveal }: { stopAtReveal: boolean }): GameAction[] {
        const undoLimit =
            this.currentModifiableContext.state.explorationState?.checkpoint?.undoLimit
        let start = this.actions.length
        while (start > 0) {
            const action = this.actions[start - 1]
            if (
                action.undoPatch === undefined ||
                (undoLimit !== undefined && start - 1 < undoLimit) ||
                (stopAtReveal && (action.revealsInfo || isCallGameAction(action)))
            ) {
                break
            }
            start--
        }
        return this.actions.slice(start)
    }

    private acceptsUndoOf(target: GameAction): boolean {
        const actions = this.undoableActions({ stopAtReveal: false })
        const targetPosition = actions.findIndex(({ id }) => id === target.id)
        const playerId = this.playsEverySeat ? undefined : target.playerId
        return (
            targetPosition >= 0 && undoRefusal({ actions, targetPosition, playerId }) === undefined
        )
    }

    // A new object each time Admin mode turns on, so an explicit acting-player choice only lasts
    // for the Admin activation it was made in.
    private adminActivation: object | undefined = $derived.by(() =>
        this.isActingAdmin ? {} : undefined
    )
    private adminChoice = $state.raw<{ activation: object | undefined; playerId: string }>()
    private get chosenAdminPlayerId(): string | undefined {
        const choice = this.adminChoice
        return choice && choice.activation === this.adminActivation ? choice.playerId : undefined
    }
    private set chosenAdminPlayerId(playerId: string | undefined) {
        this.adminChoice =
            playerId === undefined ? undefined : { activation: this.adminActivation, playerId }
    }
    adminPlayerId: string | undefined = $derived.by(() => {
        if (!this.isActingAdmin) {
            return undefined
        }

        const chosenPlayer = this.activePlayers.find(
            (player) => player.id === this.chosenAdminPlayerId
        )
        if (chosenPlayer) {
            return chosenPlayer.id
        }

        if (this.activePlayers.length === 1) {
            return this.activePlayers[0].id
        }
        return undefined
    })

    private playerNamesById = $derived(
        new Map(this.game.players.map((player) => [player.id, player.name]))
    )

    activePlayers: Player[] = $derived.by(() => this.getActivePlayers())

    protected getActivePlayers(): Player[] {
        return this.game.players.filter((player) =>
            this.gameState.activePlayerIds.includes(player.id)
        )
    }

    private nonActivePlayer: Player | undefined = $derived.by(() =>
        this.findNonActivePlayer(this.gameState)
    )

    canViewAsNonActivePlayer: boolean = $derived(
        this.hostPerspective === undefined &&
            this.game.hotseat &&
            this.nonActivePlayer !== undefined
    )

    isViewingAsNonActivePlayer: boolean = $derived(
        this.nonActivePlayerViewEnabled && this.canViewAsNonActivePlayer
    )

    myPrimaryPlayer: Player | undefined = $derived.by(() => {
        if (this.hostPerspective !== undefined) {
            const perspective = this.hostPerspective
            return perspective.kind === 'player'
                ? this.primaryGame.players.find((player) => player.id === perspective.playerId)
                : undefined
        }
        const sessionUser = this.sessionUserStore.current
        if (!sessionUser) {
            return undefined
        }
        return this.primaryGame.players.find((player) => player.userId === sessionUser.id)
    })

    numPlayers: number = $derived.by(() => this.gameState.numPlayers)

    /** The viewer's seat where an undo vote could be asked for: none in hotseat play or Exploration. */
    protected undoVoteSeat: Player | undefined = $derived(
        this.primaryGame.hotseat || this.isExploring ? undefined : this.myPrimaryPlayer
    )

    myPlayer: Player | undefined = $derived.by(() => {
        if (this.isViewingAsNonActivePlayer) {
            return this.nonActivePlayer
        }

        if (this.isExploring) {
            return this.activePlayers.at(0)
        }

        if (this.isActingAdmin && this.adminPlayerId) {
            return this.gameContext.game.players.find((player) => player.id === this.adminPlayerId)
        }

        if (this.hostPerspective !== undefined && !this.isViewingHost) {
            return this.myPrimaryPlayer
        }

        if (this.gameContext.game.hotseat) {
            return this.activePlayers.at(0)
        }

        const sessionUser = this.sessionUserStore.current
        if (!sessionUser) {
            return undefined
        }

        return this.gameContext.game.players.find((player) => player.userId === sessionUser.id)
    })

    chatMessagePlayer: Player | undefined = $derived.by(() =>
        this.primaryGame.hotseat && this.chatAvailable ? this.myPlayer : this.myPrimaryPlayer
    )

    isChatParticipant: boolean = $derived(this.chatMessagePlayer !== undefined)

    chatAuthor: ChatAuthor | undefined = $derived.by(() => {
        if (!this.chatAvailable) {
            return undefined
        }
        if (!this.primaryGame.hotseat && this.isActingAdmin) {
            return { kind: 'admin' }
        }
        const player = this.chatMessagePlayer
        return player ? { kind: 'player', player } : undefined
    })

    heldUpByUndoVote: boolean = $derived.by(() => {
        const player = this.myPlayer
        return (
            this.mode === GameSessionMode.Play &&
            player !== undefined &&
            player.userId === this.sessionUserStore.current?.id &&
            undoVoteHoldsUp(this.playerVoteStore.current, player)
        )
    })

    myPlayerState: PlayerStateOf<U> | undefined = $derived.by(() =>
        this.gameState.findPlayerState(this.myPlayer?.id)
    )

    turnPlayerState: PlayerStateOf<U> | undefined = $derived.by(() => {
        const currentTurn = this.gameState.turnManager.currentTurn()
        if (!currentTurn) {
            return undefined
        }
        return this.gameState.findPlayerState(currentTurn.playerId)
    })

    isMyTurn: boolean = $derived.by(() => {
        if (this.isViewingAsNonActivePlayer) {
            return false
        }

        if (
            this.isExploring ||
            (this.gameContext.game.hotseat && !this.usesHostExecution(this.gameContext)) ||
            this.isActingAdmin
        ) {
            return true
        }

        const myPlayer = this.myPlayer
        if (!myPlayer) {
            return false
        }
        const isMyPlayerActive =
            this.activePlayers.find((player) => player.id === myPlayer.id) != undefined

        return isMyPlayerActive
    })

    validActionTypes: string[] = $derived.by(() => {
        if (!this.myPlayer) {
            return []
        }

        try {
            const types = this.engine.getValidActionTypesForPlayer(
                this.primaryGame,
                this.gameState,
                this.myPlayer.id,
                {
                    perspective: this.projectedExecutionPerspective(this.currentVisibleContext)
                }
            )
            return this.isViewingAsNonActivePlayer
                ? types.filter((type) => isOutOfTurnActionType(this.runtime.apiActions, type))
                : types
        } catch (error) {
            if (!Visibility.isUnavailableProjectedValueError(error)) {
                throw error
            }
            return []
        }
    })

    setViewingAsNonActivePlayer(enabled: boolean) {
        this.nonActivePlayerViewEnabled = enabled && this.canViewAsNonActivePlayer
    }

    setActingPlayer(playerId: string) {
        const activePlayerIds = this.gameContext.state.activePlayerIds
        const actingPlayer = this.gameContext.game.players.find(
            (player) => player.id === playerId && activePlayerIds.includes(player.id)
        )
        assertExists(actingPlayer, `Active player ${playerId} not found`)
        this.chosenAdminPlayerId = actingPlayer.id

        if (this.representations.isViewingAsActingPlayer) {
            this.representations.setViewAsActingPlayer(true)
        }
    }

    clearActingPlayer() {
        this.chosenAdminPlayerId = undefined
        this.setViewAsActingPlayer(false)
    }

    private findNonActivePlayer(state: U): Player | undefined {
        return this.game.players.find((player) => !state.activePlayerIds.includes(player.id))
    }

    private reconcilePlayerPerspective(state: U) {
        if (!this.findNonActivePlayer(state)) {
            this.nonActivePlayerViewEnabled = false
        }

        if (
            shouldInvalidateAdminActingPlayerChoice({
                isExploring: this.isExploring,
                chosenPlayerId: this.chosenAdminPlayerId,
                activePlayerIds: state.activePlayerIds
            })
        ) {
            this.chosenAdminPlayerId = undefined
        }
    }

    // For admin users
    showDebug: boolean = $derived.by(() => {
        return this.showDebugStore.current
    })

    isActingAdmin: boolean = $derived.by(() => {
        return (
            this.actAsAdminStore.current &&
            (this.hostPerspective === undefined || this.isViewingHost || this.isExploring)
        )
    })

    explorationsForGame: Game[] = $derived.by(() => {
        return this.explorationGamesStore.current
    })

    private currentGameChatStore: { current: GameChat | undefined }
    private hasUnreadMessagesStore: { current: boolean }

    currentGameChat = $derived.by(() => {
        return this.currentGameChatStore.current
    })

    hasUnreadMessages = $derived.by(() => {
        return this.isChatParticipant && this.hasUnreadMessagesStore.current
    })

    async sendChatMessage(text: string): Promise<void> {
        const author = this.chatAuthor
        assertExists(author, 'No chat author for this session')
        const attribution: Pick<GameChatMessage, 'playerId' | 'admin'> =
            author.kind === 'admin' ? { admin: true } : { playerId: author.player.id }
        await this.chatService.sendGameChatMessage(
            { id: nanoid(), timestamp: new Date(), text, ...attribution },
            this.primaryGame.id
        )
    }

    async markChatRead(): Promise<void> {
        if (!this.isChatParticipant) {
            return
        }
        await this.chatService.markLatestRead()
    }

    async advanceChatReadPosition(lastReadTimestamp: Date): Promise<void> {
        if (!this.isChatParticipant) {
            return
        }
        await this.chatService.setGameChatBookmark(lastReadTimestamp)
    }

    readonly chatAvailable: boolean

    private effectDisposer: () => void

    constructor({
        gameService,
        bridgedContext,
        notificationService,
        chatService,
        api,
        runtime,
        game,
        state,
        actions,
        historyComplete = true,
        debug = false,
        hostPerspective,
        hostReplay,
        plan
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
    }) {
        this.initialSynchronizationNeeded = !historyComplete
        this.authorizationBridge = bridgedContext.authorization
        this.chatBridge = bridgedContext.chatService
        this.showDebugStore = fromStore(this.authorizationBridge.showDebug)
        this.actAsAdminStore = fromStore(this.authorizationBridge.actAsAdmin)
        this.sessionUserStore = fromStore(this.authorizationBridge.user)
        this.explorationGamesStore = fromStore(bridgedContext.gameService.explorations)
        this.playerVoteStore = fromStore(
            bridgedContext.gameService.playerVote ?? readable(undefined)
        )
        this.currentGameChatStore = fromStore(this.chatBridge.currentGameChat)
        this.hasUnreadMessagesStore = fromStore(this.chatBridge.hasUnreadMessages)
        this.chatService = chatService
        this.gameService = gameService

        this.hostPerspective = hostPerspective
        this.api = api
        this.replayLists = new ReplayLists<T, U>({
            api,
            hostedContext: () => this.gameContext,
            playsHosted: () => this.usesHostExecution(this.gameContext),
            playsEverySeat: () => this.playsEverySeat,
            isDisposed: () => this.disposed
        })

        this.runtime = runtime
        this.engine = new GameEngine(runtime)

        this.debug = debug
        this.chatAvailable = chatService.isAvailable?.(game) ?? !game.hotseat

        delete game.state
        this.gameContext = new GameContext<T, U>({
            runtime,
            game,
            state,
            actions,
            historyComplete
        })
        if (hostReplay) this.replayLists.acceptLoad(hostReplay)

        this.representations = new GameRepresentations(this.gameContext, {
            getGame: (...args) => this.loadGame(...args),
            supportsHostView: () => this.api.supportsHostView === true,
            hostPerspective,
            getUserId: () => this.sessionUserStore.current?.id,
            getChosenPlayerId: () => this.chosenAdminPlayerId,
            publish: (context) => this.replacePrimaryGameContext(context),
            setLoading: (loading) => {
                this.loadingGameRepresentation = loading
            }
        })

        this.reconciliation = new GameReconciliation(this.gameContext, {
            checkSync: async (gameId, checksum, index) => {
                const result = await this.api.checkSync(
                    gameId,
                    checksum,
                    index,
                    this.replayLists.hostRevision
                )
                this.replayLists.acceptUpdate(result.replayUpdate)
                this.ownPlan?.accept(result.plan)
                return result
            },
            reload: () => this.loadRecoveryContext(),
            isPaused: () => this.busy,
            recover: () => this.checkSync(),
            beforeSynchronizationUpdate: () => {
                this.applyingSynchronization = true
            },
            present: (request, write) => this.present(request, write),
            acceptsPerspective: (perspective) => this.matchesPrimaryPerspective(perspective)
        })

        const hotseat = !this.usesHostExecution(this.gameContext) && game.hotseat
        this.notifications = new GameNotifications({ id: game.id, hotseat }, notificationService, {
            usesProjection: Visibility.getGameVisibility(game, this.runtime) !== undefined,
            acceptsPerspective: (perspective) => this.matchesPrimaryPerspective(perspective),
            hasHostContext: () => this.representations.hostContext !== undefined,
            refreshHost: () => this.representations.refreshHost(),
            enqueue: (update) => this.reconciliation.enqueue(update),
            recover: () => this.checkSync(),
            onReplayUpdate: (update) => this.replayLists.acceptUpdate(update),
            onPlan: (plan) => this.ownPlan?.accept(plan),
            onDeleted: () => toast.error('The game has been deleted')
        })

        this.presenter = new TransitionPresenter<T, U, AnimationContext>({
            source: () => this.currentVisibleContext,
            output: {
                publish: (state, transition, actions, plan) => {
                    this.publishState(state, transition, actions)
                    this.plan = plan
                },
                publishActions: (actions, plan) => {
                    this.actions = actions
                    this.plan = plan
                },
                setPending: (pending) => this.setPendingPresentation(pending)
            },
            createAnimationContext: () => new AnimationContext(),
            onError: (error) => console.error('Error presenting game state:', error)
        })

        const { planning } = runtime
        if (planning) {
            const planSession = {
                api,
                planner: () => this.planner(),
                isIdle: () => !this.busy && !this.isUndoVoteOpen,
                isDisposed: () => this.disposed,
                present: (kind: TransitionKind, change?: () => void) =>
                    this.present({ kind }, change)
            }
            this.ownPlan = new OwnPlan(this.gameContext, planning, planSession, plan)
        }

        this.history = new GameHistory(this.ownContext, {
            onHistoryAction: (action) => this.onHistoryAction(action),
            shouldAutoStepAction: (action, next) => this.shouldAutoStepAction(action, next),
            stopsBefore: (actions, next) =>
                this.undoVoteSeat && this.stopsHistoryBefore(actions, next, this.undoVoteSeat.id),
            onHistoryExit: () => {
                this.isExitingHistory = true
                this.onHistoryExit()
            },
            present: (animationIntent, write) =>
                this.presenter.present(
                    { kind: 'history', intent: this.historyTransition(animationIntent) },
                    write
                ),
            waitForTransitionSettled: () => this.waitForVisibleTransitionSettled()
        })

        this.explorations = new GameExplorations<T, U>(
            this.authorizationBridge,
            this.gameService,
            this.runtime,
            {
                onExplorationEnter: (context) =>
                    this.presenter.present({ kind: 'exploration' }, () => {
                        this.mode = GameSessionMode.Explore
                        this.explorationContext = context
                        this.history.updateSourceGameContext(context)
                    }),
                onExplorationEnd: () =>
                    this.presenter.present({ kind: 'exploration' }, () => {
                        this.mode = GameSessionMode.Play
                        const position = Value.Equal(
                            this.explorationReturnPerspective,
                            this.explorationPerspective(this.gameContext)
                        )
                            ? this.explorationReturnPosition
                            : undefined
                        this.history.restorePosition(this.ownContext, position)
                        this.explorationReturnPosition = undefined
                        this.explorationReturnPerspective = undefined
                        this.explorationContext = undefined
                    }),
                onExplorationSwitched: (context) =>
                    this.presenter.present({ kind: 'exploration' }, () => {
                        this.explorationContext = context
                        this.history.updateSourceGameContext(context)
                    })
            }
        )

        this.colors = new GameColors(this.authorizationBridge, this.gameContext)

        this.gameState = $state.raw(this.runtime.hydrator.hydrateState(this.ownContext.state))
        this.actions = $state.raw([...this.ownContext.actions])
        this.plan = this.ownContext.plan
        this.bridge = new GameSessionBridge(this)

        if (!game.hotseat) {
            this.chatService.setGameId(game.id, { trackReadPosition: this.isChatParticipant })
        }

        // Add self as a listener for game state changes for subclasses to override
        this.addGameStateChangeListener(this.onGameStateChange.bind(this))
        this.presenter.presentInitial()

        this.effectDisposer = $effect.root(() => {
            this.bridge.connect()

            watch(
                () => this.historyBusy,
                (newBusy) => {
                    if (newBusy) {
                        this.history.disable()
                    } else {
                        this.history.enable()
                    }
                }
            )

            watch(
                () => this.isUndoVoteOpen,
                (isOpen) => {
                    if (!isOpen) this.ownPlan?.playIfDue()
                },
                { lazy: true }
            )

            watch(
                () => this.busy,
                (newBusy) => {
                    // Work resumed here can make the session busy again from inside this callback,
                    // and that busy period is never observed, so act whenever it is idle.
                    if (!newBusy) {
                        this.applyLoadedHistory()
                        this.reconciliation.resume().catch((error) => {
                            console.error('Error applying queued server updates:', error)
                        })
                        this.ownPlan?.playIfDue()
                    }
                }
            )

            watch(
                () =>
                    this.hostPerspective === undefined &&
                    (this.showDebugStore.current || this.actAsAdminStore.current),
                (privilegedViewRequested) => {
                    void this.setPrivilegedGameViewEnabled(privilegedViewRequested).catch((error) =>
                        this.handleGameRepresentationError(error)
                    )
                },
                { lazy: true }
            )
        })

        if (
            this.hostPerspective === undefined &&
            (this.showDebugStore.current || this.actAsAdminStore.current)
        ) {
            void this.setPrivilegedGameViewEnabled(true).catch((error) =>
                this.handleGameRepresentationError(error)
            )
        }
    }

    private preferenceDisposers: (() => void)[] = []

    protected createPreferences<P extends Type.TObject>(definition: TitlePreferenceDefinition<P>) {
        const preferences = new TitlePreferences(
            definition,
            this.game.typeId,
            this.api,
            () => this.sessionUserStore.current?.id,
            (message) => toast.error(`Preferences: ${message}`)
        )
        this.preferenceDisposers.push(() => preferences.dispose())
        return preferences
    }

    dispose() {
        this.disposed = true
        this.pendingHistory = undefined
        this.reconciliation.clearPending()
        for (const dispose of this.preferenceDisposers) dispose()
        this.notifications.stop()
        this.representations.dispose()
        this.effectDisposer()
    }

    async setPrivilegedGameViewEnabled(privilegedViewRequested: boolean): Promise<void> {
        await this.representations.setPrivilegedEnabled(privilegedViewRequested)
    }

    setViewAsActingPlayer(enabled: boolean): void {
        this.representations.setViewAsActingPlayer(enabled)
    }

    private replacePrimaryGameContext(context: GameContext<T, U>): void {
        this.reconciliation.invalidatePendingRepresentation()
        if (this.isExploring) {
            this.gameContext.restoreFrom(context.clone())
            this.followPlan()
            return
        }
        // A representation change is a confidentiality boundary. Publish its state immediately
        // instead of retaining the prior perspective while asynchronous listeners settle.
        this.presenter.publishNow('view-switch', () => {
            this.gameContext.restoreFrom(context.clone())
            this.followPlan()
            this.history.updateSourceGameContext(this.ownContext)
        })
    }

    private handleGameRepresentationError(error: unknown): void {
        console.error('Unable to change Game representation', error)
        toast.error(
            error instanceof HostViewUnsupportedError ? error.message : 'Unable to change game view'
        )
    }

    isBusy(): boolean {
        return this.busy
    }

    private present(request: TransitionRequest, write: () => void = () => {}): void {
        this.presenter.present(request, () => {
            write()
            return this.followPlan()
        })
    }

    private followPlan(): ReturnType<PresentedWrite<T>> {
        const steps = this.ownPlan?.follow()
        if (this.ownPlan && !this.isExploring) this.history.followSource(this.ownContext)
        return steps
    }

    private planner(): { playerId: string; perspective?: Visibility.Perspective } | undefined {
        const { gameContext, myPrimaryPlayer } = this
        if (
            !myPrimaryPlayer ||
            this.api.supportsPlanning !== true ||
            !this.usesHostExecution(gameContext) ||
            this.representations.hostContext !== undefined ||
            this.actAsAdminStore.current ||
            gameContext.state.result !== undefined
        ) {
            return undefined
        }
        const perspective = this.projectedExecutionPerspective(gameContext)
        return { playerId: myPrimaryPlayer.id, perspective }
    }

    private get isUndoVoteOpen(): boolean {
        return this.playerVoteStore.current?.kind === PlayerVoteKind.Undo
    }

    async waitForVisibleTransitionSettled(): Promise<void> {
        await new Promise<void>((resolve) => {
            queueMicrotask(resolve)
        })
        await this.presenter.settled()
    }

    async presentState(state: T): Promise<void> {
        this.present({ kind: 'edit' }, () => this.gameContext.updateGameState(state))
        await this.waitForVisibleTransitionSettled()
    }

    protected get incomingGameState(): U | undefined {
        return this.presenter.incoming
    }

    private publishState(state: U, transition: PresentedTransition, actions: GameAction[]) {
        if (!this.keepsLocalSelections(transition)) this.localSelections.clear()
        this.settleReplay()
        this.beforeNewState(transition)
        this.reconcilePlayerPerspective(state)
        this.gameState = state
        this.actions = actions
    }

    private setPendingPresentation(pending: boolean) {
        this.updatingVisibleState = pending
        if (!pending) this.isExitingHistory = false
    }

    private historyTransition(animationIntent: HistoryAnimationIntent): TransitionIntent {
        switch (animationIntent) {
            case 'full-action':
                return 'actions'
            case 'state-only':
                return 'state'
            case 'silent-swap':
                return 'silent'
        }
    }

    protected keepsLocalSelections(_transition: PresentedTransition): boolean {
        return false
    }

    beforeNewState(_transition: PresentedTransition) {}

    async onGameStateChange(_args: {
        kind: TransitionKind
        to: U
        from?: U
        action?: GameAction
        animationContext: AnimationContext
    }) {
        // Default implementation does nothing
    }

    getPlayerName(playerId?: string): string {
        if (!playerId) return 'Someone'
        return this.playerNamesById.get(playerId) ?? 'Someone'
    }

    listenToGame() {
        this.notifications.start()
        this.ownPlan?.playIfDue()
        if (!this.gameContext.hasCompleteHistory) void this.loadHistory()
        if (this.initialSynchronizationNeeded) {
            this.initialSynchronizationNeeded = false
            if (!this.notifications.handlesInitialSynchronization) {
                void this.reconciliation.enqueue({ kind: 'synchronize' })
            }
        }
    }

    async loadHistory(): Promise<void> {
        if (this.historyLoading || this.gameContext.hasCompleteHistory || this.disposed) return
        this.historyLoading = true
        this.historyLoadFailed = false
        const isCurrent = this.representations.captureValidity()
        try {
            const complete = await this.loadRecoveryContext()
            if (this.disposed || !isCurrent()) return
            this.pendingHistory = { context: complete, isCurrent }
            this.applyLoadedHistory()
        } catch (error) {
            if (this.disposed || !isCurrent()) return
            console.error('Unable to load Action History:', error)
            this.historyLoadFailed = true
        } finally {
            this.historyLoading = false
        }
    }

    private applyLoadedHistory(): void {
        if (this.busy || !this.pendingHistory) return
        const pending = this.pendingHistory
        this.pendingHistory = undefined
        if (this.disposed || !pending.isCurrent()) return
        if (!this.gameContext.hydrateHistory(pending.context)) {
            void this.checkSync(true)
            return
        }
        this.followPlan()
        this.presenter.historyLoaded()
    }

    async retrySynchronization(): Promise<void> {
        if (!this.busy) await this.checkSync()
    }

    stopListeningToGame() {
        this.notifications.stop()
    }

    createPlayerAction<T extends TSchema>(schema: T, data?: Partial<Static<T>>): Static<T> {
        const actionData = data ?? {}
        const playerActionData = this.createPartialPlayerAction()
        Object.assign(actionData, playerActionData)
        return createAction(schema, actionData)
    }

    private createPartialPlayerAction(): Partial<PlayerAction> {
        assertExists(this.myPlayer, 'Player not found')

        return {
            id: nanoid(),
            gameId: this.gameContext.game.id,
            playerId: this.myPlayer.id,
            source: ActionSource.User,
            createdAt: new Date()
        }
    }

    get canExplore(): boolean {
        return (
            this.hasCompleteHistory &&
            (this.explorationPerspective() === undefined ||
                this.runtime.exploration?.createFromProjectedState !== undefined)
        )
    }

    protected explorationPerspective(
        context = this.currentVisibleContext
    ): Visibility.Perspective | undefined {
        if (
            !this.usesHostExecution(context) ||
            !Visibility.getGameVisibility(context.game, this.runtime) ||
            this.isViewingHost
        )
            return undefined
        if (this.isViewingAsActingPlayer) {
            const player = this.representations.actingPlayer
            assertExists(player, 'Acting Player is not available')
            return { kind: 'player', playerId: player.id }
        }
        const player = this.myPrimaryPlayer
        return player ? { kind: 'player', playerId: player.id } : { kind: 'spectator' }
    }

    async startExploring() {
        if (this.isExploring) {
            return
        }

        if (!this.canExplore) return
        this.history.stopHistoryPlayback()
        // What the others only leave has yet to happen in the game that is explored.
        const isPreview = this.ownPlan?.isPreview === true && !this.history.inHistory
        const source = isPreview ? this.gameContext.clone() : this.history.createExplorationSource()
        this.explorationReturnPosition = this.history.capturePosition()
        this.explorationReturnPerspective = this.explorationPerspective()
        try {
            await this.explorations.startExploring(
                source,
                this.explorationReturnPerspective,
                this.history.inHistory
            )
        } finally {
            if (!this.isExploring) {
                this.explorationReturnPosition = undefined
                this.explorationReturnPerspective = undefined
            }
        }
    }

    // This will only be triggered by the UI and as such we can use the current context
    // internally, rather than having to pass it in.  No server generated actions go through
    // here.
    withSupersededAction(action: GameAction): GameAction {
        const context = this.currentModifiableContext
        if (!isSupersedableActionType(this.runtime.apiActions, action.type)) return action
        const standing = findStandingAction(this.runtime.apiActions, context.actions, action)
        if (!standing) return action
        const named = { ...action, supersedesActionId: standing.id }
        const outcome = replaceSupersededAction({
            engine: context.engine,
            apiActions: this.runtime.apiActions,
            game: context.game,
            state: context.state,
            window: context.actions.slice(context.actions.indexOf(standing)),
            replacement: named,
            perspective: this.projectedExecutionPerspective(context)
        })
        return outcome.kind === 'replace' ? named : action
    }

    private reverseSupersededAction(context: GameContext<T, U>, action: GameAction): void {
        const apiActions = this.runtime.apiActions
        if (action.supersedesActionId === undefined) {
            const duplicate = unnamedDuplicateReason(apiActions, context.actions, action)
            if (duplicate) throw new Error(duplicate)
            return
        }
        const position = context.actions.findIndex(
            (candidate) => candidate.id === action.supersedesActionId
        )
        if (position < 0) throw new Error('The Action it replaces is not in Action History')
        const window = context.actions.slice(position)
        const outcome = replaceSupersededAction({
            engine: context.engine,
            apiActions,
            game: context.game,
            state: context.state,
            window,
            replacement: action,
            perspective: this.projectedExecutionPerspective(context)
        })
        if (outcome.kind === 'invalid') throw new Error(outcome.reason)
        for (const _ of window) context.undoLastAction()
        context.applyActionResults(new GameActionResults(outcome.redone, outcome.state))
    }

    protected prepareAction(action: GameAction): GameAction | Promise<GameAction> {
        return action
    }

    private preparedAction(
        prepare: () => GameAction | undefined | Promise<GameAction | undefined>
    ): GameAction | undefined | Promise<GameAction | undefined> {
        const built = prepare()
        if (built instanceof Promise)
            return built.then((action) => action && this.prepareAction(action))
        return built && this.prepareAction(built)
    }

    async applyAction(action: GameAction) {
        await this.applyPreparedAction(() => action)
    }

    private withSimultaneousGroup(action: GameAction): GameAction {
        const { simultaneousGroupId, hydrator } = this.runtime
        const { type, playerId } = action
        if (simultaneousGroupId === undefined || playerId === undefined) return action
        const state = hydrator.hydrateState(this.actionTarget.state)
        return { ...action, simultaneousGroupId: simultaneousGroupId(state, { type, playerId }) }
    }

    private acceptsSubmission(allowReplaying = false): boolean {
        const busy = allowReplaying ? this.actionBusy : this.busy
        if (!this.isPlayable || busy) return false
        if (this.heldUpByUndoVote) {
            toast.info('Answer the undo request in the banner before you play')
            return false
        }
        return true
    }

    /** Builds the Action while the session is busy, so nothing else applies before it does. */
    async applyPreparedAction(
        prepare: () => GameAction | undefined | Promise<GameAction | undefined>
    ) {
        await this.submitPreparedAction(prepare, false)
    }

    private async submitPreparedAction(
        prepare: () => GameAction | undefined | Promise<GameAction | undefined>,
        allowReplaying: boolean,
        replayContext?: ActionReplayContext
    ) {
        if (!this.acceptsSubmission(allowReplaying)) return
        let prepared = this.preparedAction(prepare)
        if (prepared instanceof Promise) {
            this.preparingAction = true
            try {
                prepared = await prepared
            } finally {
                this.preparingAction = false
            }
        }
        if (!prepared) return
        const relevantContext = this.currentModifiableContext
        let action = this.withSimultaneousGroup(prepared)
        let plan: readonly GameAction[] | undefined
        if (this.ownPlan && relevantContext === this.gameContext && replayContext === undefined) {
            const submission = this.ownPlan.submissionFor(action)
            if (!submission) return
            ;({ action, plan } = submission)
        }
        const replaySubmission = this.replayLists.submitting(
            relevantContext,
            action.id,
            replayContext
        )
        const planStart = plan && this.ownPlan?.starting(plan)
        const { state, actions } = relevantContext
        const sent: SentWithAction = {
            replayContext: replaySubmission.hostContext,
            plan,
            seen: seenPosition(state, actions, action)
        }
        const isRepresentationCurrent = this.representations.captureValidity()
        const requiresAuthoritativeApplication = this.requiresServerAuthoritativeProcessing(
            relevantContext,
            action
        )

        // Clone to avoid mutation issues
        action = structuredClone($state.snapshot(action))

        // Make copy of original state to allow rollback
        const priorContext = relevantContext.clone()
        if (this.executesLocally(relevantContext)) {
            this.present({ kind: 'own-action' }, () =>
                this.reverseSupersededAction(relevantContext, action)
            )
        }

        const gameSnapshot = structuredClone(relevantContext.game)
        const stateSnapshot = structuredClone(relevantContext.state)
        try {
            // Block server actions while we are processing
            if (this.mode === GameSessionMode.Play) {
                // console.log('ApplyAction setting processing actions to true')
                this.processingActions = true
            }

            if (this.debug) {
                console.log(`Applying ${action.type} ${action.id} from UI: `, action)
            }

            if (this.actsThroughHostView(relevantContext)) {
                await this.applyActionInPrivilegedView(action)
                return
            }

            if (requiresAuthoritativeApplication) {
                await this.applyServerAuthoritativeAction(action, relevantContext, sent)
                return
            }

            if (this.replacesEarlierDeclaration(relevantContext, action)) {
                await this.applyEarlierDeclarationReplacement(action, relevantContext, sent)
                return
            }

            // Optimistically apply the action locally (this will assign indices to the actions and store them)
            let actionResults: GameActionResults<T>
            try {
                actionResults = this.executeActionInGame(
                    action,
                    gameSnapshot,
                    stateSnapshot,
                    this.projectedExecutionPerspective(relevantContext)
                )
            } catch (error) {
                if (
                    !Visibility.isUnavailableProjectedValueError(error) &&
                    !Visibility.isUnavailableProjectedActionError(error)
                ) {
                    throw error
                }
                await this.applyServerAuthoritativeAction(action, relevantContext, sent)
                return
            }

            // Don't update the local state if the action reveals info, instead wait for the server to validate.
            // This is because the server may reject the action due to undo or any other reason and we
            // do not want to show the player the revealed info.
            if (!this.usesHostExecution(relevantContext) || !actionResults.revealing) {
                this.present({ kind: 'own-action' }, () =>
                    relevantContext.applyActionResults(actionResults)
                )
            }

            // Our processed action has the updated index so grab it
            const processedAction = actionResults.processedActions.find((a) => a.id === action.id)
            if (!processedAction) {
                throw new Error(`Processed action not found for ${action.id}`)
            }
            action.index = processedAction.index

            // Now handle local or remote persistence
            if (this.executesLocally(relevantContext)) {
                await this.gameService.saveGameLocally({
                    game: relevantContext.game,
                    actions: relevantContext.actions,
                    state: relevantContext.state
                })
            } else if (this.submitsToHost(relevantContext)) {
                // Now send the action to the server
                if (this.debug) {
                    console.log(`Sending ${action.type} ${action.id} to server: `, action)
                }

                // Send the actions to the server and receive the updated actions back
                const response = await this.sendAction(this.gameContext.game, action, sent)
                if (!isRepresentationCurrent()) {
                    await this.representations.reload()
                    return
                }
                const isInSync = this.reconciliation.acceptSubmission(action.id, response, {
                    before: priorContext,
                    result: actionResults
                })
                if (!isInSync) await this.checkSync()
                this.announceReconciledRace(action, response.missingActions)
            }
        } catch (e) {
            console.log(e)
            const representationRequestStale = !isRepresentationCurrent()
            if (!representationRequestStale) {
                this.present({ kind: 'reconciliation' }, () =>
                    relevantContext.restoreFrom(priorContext)
                )
                replaySubmission.failed()
            }
            if (!this.isMajorChange()) {
                toast.error(
                    e instanceof Error && e.name === 'RacedActionError'
                        ? 'Another player acted first, so your action was not applied'
                        : 'An error occurred processing your action, resyncing'
                )
                if (representationRequestStale) {
                    await this.representations.reload()
                } else {
                    await this.checkSync()
                }
            }
        } finally {
            if (this.mode === GameSessionMode.Play) {
                // console.log('ApplyAction setting processingActions to false')
                this.processingActions = false
            }
            planStart?.withdraw()
        }
    }

    dropPlannedSteps(actionIds: readonly string[]) {
        if (!this.busy && !this.isViewingHistory) this.ownPlan?.drop(actionIds)
    }

    /**
     * Changes the plan as a whole. An `own-action` ends what the Player was choosing, as their
     * Actions do; an `other-action` leaves it alone.
     */
    revisePlan(kind: PlanRevision, change: PlanChange) {
        if (!this.busy && !this.isViewingHistory) this.ownPlan?.revise(kind, change)
    }

    private announceReconciledRace(action: GameAction, raced: readonly GameAction[] = []) {
        const racers = raced.filter(
            (other) => other.source === ActionSource.User && other.playerId !== action.playerId
        )
        if (!racers.length || ![action, ...racers].some((other) => other.sequenced)) return
        const names = [...new Set(racers.map((other) => this.getPlayerName(other.playerId)))]
        toast.info(`Your action was applied after ${names.join(' and ')}’s`)
    }

    private async applyActionInPrivilegedView(action: GameAction): Promise<void> {
        const hostContext = this.representations.hostContext
        assertExists(hostContext, 'Host View is not available')
        action.index = hostContext.state.actionCount

        if (this.debug) {
            console.log(`Sending ${action.type} ${action.id} to server: `, action)
        }

        const { game, state, actions } = hostContext
        const response = await this.sendAction(game, action, {
            seen: seenPosition(state, actions, action)
        })
        assertExists(
            response.actions.find((processedAction) => processedAction.id === action.id),
            `Processed action not found for ${action.id}`
        )
        await this.representations.reload()
    }

    private submitsToHost(context: GameContext<T, U>): boolean {
        return this.usesHostExecution(context) || context.game.storage === GameStorage.Remote
    }

    private async sendAction(
        game: Game,
        action: GameAction,
        { replayContext, plan, seen }: SentWithAction = {}
    ) {
        const response = await this.api.applyAction(game, action, replayContext, plan, seen)
        this.replayLists.acceptUpdate(response.replayUpdate)
        this.ownPlan?.accept(response.plan)
        return response
    }

    // Undefined when the representation went stale while the host answered, and was reloaded.
    private async submitToHost(
        action: GameAction,
        context: GameContext<T, U>,
        sent: SentWithAction
    ) {
        const isRepresentationCurrent = this.representations.captureValidity()
        action.index = context.state.actionCount

        if (this.debug) {
            console.log(`Sending ${action.type} ${action.id} to server: `, action)
        }

        const response = await this.sendAction(context.game, action, sent)
        if (!isRepresentationCurrent()) {
            await this.representations.reload()
            return undefined
        }
        return response
    }

    // The host replays the Actions after a replaced declaration, regenerating their System
    // Actions (ADR 0008), so the client takes the host's history rather than predicting it.
    private replacesEarlierDeclaration(context: GameContext<T, U>, action: GameAction): boolean {
        const replaced = action.supersedesActionId
        return (
            replaced !== undefined &&
            this.usesHostExecution(context) &&
            context.actions.at(-1)?.id !== replaced
        )
    }

    private async applyEarlierDeclarationReplacement(
        action: GameAction,
        context: GameContext<T, U>,
        sent: SentWithAction
    ): Promise<void> {
        const response = await this.submitToHost(action, context, sent)
        if (!response) return
        assertExists(
            response.actions.find((processedAction) => processedAction.id === action.id),
            `Processed action not found for ${action.id}`
        )
        // The host's broadcasts of the replay predate this game, so they are not applied again.
        this.present({ kind: 'own-action' }, () => context.updateGame(response.game))
        await this.checkSync()
    }

    private async applyServerAuthoritativeAction(
        action: GameAction,
        context: GameContext<T, U>,
        sent: SentWithAction
    ): Promise<void> {
        const response = await this.submitToHost(action, context, sent)
        if (response && !this.reconciliation.acceptSubmission(action.id, response)) {
            await this.checkSync()
        }
    }

    async undo() {
        if (this.isViewingHistory) return
        if (this.localSelections.undo()) return
        await this.undoCommittedAction()
    }

    async redo() {
        const head = this.replayFor(this.currentModifiableContext)?.redo?.remaining.at(0)
        const next = this.redoableAction
        if (!next || !this.acceptsSubmission()) return
        if (!head) {
            await this.ownPlan?.redo((action) => this.applyAction(action))
            return
        }

        const action = this.withSupersededAction({ ...next, id: nanoid(), createdAt: new Date() })
        await this.submitPreparedAction(() => action, false, {
            kind: 'redo',
            undoneActionId: head.recorded.id
        })
    }

    async replayThrough(stepIndex: number) {
        const context = this.currentModifiableContext
        const replayPlan = this.replayPlan
        const plan = replayPlan ?? this.redoPlan
        if (
            !plan ||
            stepIndex < 0 ||
            stepIndex >= plan.runnableCount ||
            !this.acceptsSubmission()
        ) {
            return
        }

        const recorded = (action: GameAction) =>
            this.currentModifiableContext === context &&
            context.actions.some((candidate) => candidate.id === action.id)
        const submit = async (source: GameAction, replayContext?: ActionReplayContext) => {
            const action = this.withSupersededAction({
                ...structuredClone(source),
                id: nanoid(),
                createdAt: new Date()
            })
            await this.submitPreparedAction(() => action, true, replayContext)
            await this.waitForVisibleTransitionSettled()
            this.settleReplay()
            return recorded(action)
        }
        const redoStep = async (step: ReplayStep) => {
            const head = this.replayFor(context)?.redo?.remaining.at(0)
            const next = this.redoableAction
            if (head?.recorded.id !== step.id || !next) return false
            return submit(next, { kind: 'redo', undoneActionId: step.id })
        }
        const replayStep = async (step: ReplayStep) => {
            const queue = replayQueueOf(this.replayFor(context)?.replay, context.actions)
            const resolved =
                queue &&
                resolveReplayEntry({
                    ...this.replayContext(context),
                    entry: queue.remaining.find((item) => item.recorded.id === step.id)
                })
            if (!resolved) return false
            for (const bridge of resolved.bridgeActions) {
                if (!(await submit(bridge))) return false
            }
            return submit(resolved.action, { kind: 'replayStep', undoneActionId: step.id })
        }
        const play = replayPlan ? replayStep : redoStep

        this.replaying = true
        try {
            for (const step of plan.steps.slice(0, stepIndex + 1)) {
                if (this.currentModifiableContext !== context || !(await play(step))) break
            }
        } finally {
            this.replaying = false
        }
    }

    dismissReplayAction(actionId: string) {
        if (this.busy || this.isViewingHistory) return
        const firstStep = this.replayPlan?.steps[0]
        this.replayLists.edit(this.currentModifiableContext, {
            kind: 'dismiss',
            actionId,
            ...(firstStep?.id === actionId ? { trimBeforeIndex: firstStep.queueIndex } : {})
        })
    }

    clearReplay() {
        if (this.busy || this.isViewingHistory) return
        this.replayLists.edit(this.currentModifiableContext, { kind: 'clear' })
    }

    /** Whether an Undo can keep later Actions of its Player. An earlier Site Frontend cannot ask for it. */
    get canKeepOnUndo(): boolean {
        const context = this.currentModifiableContext
        return !this.submitsToHost(context) || this.api.supportsKeepingOnUndo === true
    }

    /**
     * Takes back `target` and what its Player did since, planned Actions included. With `kept`,
     * even an empty one, that goes by where the Actions stand in place of when they were planned,
     * and leaves those of them that it names.
     */
    async undoCommittedAction(
        target: GameAction | undefined = this.undoableAction,
        kept?: readonly GameAction[]
    ) {
        if (!this.isPlayable || this.isViewingHistory || !target || this.busy) {
            return
        }
        assert(!kept?.length || this.canKeepOnUndo, 'The host cannot keep Actions on Undo')

        const context = this.currentModifiableContext
        const plan = context === this.gameContext ? this.ownPlan : undefined
        const recorded = plan
            ? plan.recordedTarget(target, kept, (start) => this.acceptsUndoOf(start))
            : target
        this.willUndo({
            ...structuredClone($state.snapshot(target)),
            index: (recorded ?? target).index
        })
        if (!recorded) {
            plan?.takeBack(target, kept)
            return
        }
        const planUndo = plan?.takingBack(target, kept)
        const keptIds = kept?.map(({ id }) => id) ?? []
        const replayUndo = this.replayLists.undoing(context)
        const isRepresentationCurrent = this.representations.captureValidity()
        const targetAction = structuredClone($state.snapshot(recorded))
        const before = context.clone()
        const hosted = this.submitsToHost(context)
        const privileged = this.actsThroughHostView(context)

        let optimisticState: T | undefined
        if (this.mode === GameSessionMode.Play) this.processingActions = true
        try {
            try {
                const preview = new GameUndo(context).preview(
                    targetAction,
                    this.projectedExecutionPerspective(context),
                    new Set(keptIds)
                )
                this.present({ kind: 'undo' }, () => context.restoreFrom(preview))
                optimisticState = context.state
            } catch (error) {
                if (!hosted) throw error
                if (this.debug) console.log('Local Undo unavailable; awaiting host', error)
            }

            if (hosted) {
                const response = await this.api.undoAction(before.game, targetAction.id, {
                    keptActionIds: keptIds,
                    undoneStepIds: planUndo?.stepIds,
                    asAdmin: this.isActingAdmin
                })
                this.replayLists.acceptUpdate(response.replayUpdate)
                this.ownPlan?.accept(response.plan)
                planUndo?.landed()
                await this.waitForVisibleTransitionSettled()
                if (!isRepresentationCurrent() || privileged) {
                    await this.representations.reload()
                    return
                }
                this.present({ kind: 'undo' }, () =>
                    this.reconciliation.replace(
                        response.actionReplay ?? response.canonicalReplay,
                        response.checksum,
                        response.game,
                        before
                    )
                )
            } else if (context.game.storage === GameStorage.Local) {
                await this.gameService.saveGameLocally({
                    game: context.game,
                    actions: context.actions,
                    state: context.state
                })
            }
            replayUndo.landed(targetAction, before)
        } catch (error) {
            console.error('Unable to undo action:', error)
            await this.waitForVisibleTransitionSettled()
            const stale = !isRepresentationCurrent()
            const restores = !stale || context.state === optimisticState
            this.present({ kind: 'reconciliation' }, () => {
                if (restores) context.restoreFrom(before)
                planUndo?.failed()
            })
            if (restores) replayUndo.failed()
            if (!this.isMajorChange()) {
                toast.error('An error occurred while undoing an action')
                if (stale) {
                    await this.representations.reload()
                } else {
                    await this.checkSync()
                }
            }
        } finally {
            if (this.mode === GameSessionMode.Play) this.processingActions = false
        }
    }

    async forkGame(newGameName: string): Promise<void> {
        try {
            const lastRecorded = this.gameContext.state.actionCount - 1
            const actionIndex = Math.min(this.currentActionIndex, lastRecorded)
            await this.gameService.forkGame(this.primaryGame, actionIndex, newGameName)
        } catch {
            toast.error('This game cannot be forked from that position.')
        }
    }

    addGameStateChangeListener(listener: GameStateChangeListener<U>) {
        this.presenter.addListener(listener)
    }

    removeGameStateChangeListener(listener: GameStateChangeListener<U>) {
        this.presenter.removeListener(listener)
    }

    /**
     * Whether stepping stops before the Action at `position` for the Player viewing, or undefined
     * where `shouldAutoStepAction` decides. Never because of another Player's instructed turn,
     * which the stop would give away.
     */
    protected stopsHistoryBefore(
        actions: readonly GameAction[],
        position: number,
        playerId: string
    ): boolean | undefined {
        return startsInstructedTurn(actions, position, playerId) || undefined
    }

    public shouldAutoStepAction(action: GameAction, _next?: GameAction) {
        return isCascadedSystemAction(action)
    }

    willUndo(_action: GameAction) {}

    onHistoryAction(_action?: GameAction) {}

    onHistoryExit() {}

    async setGameState(state: T) {
        if (this.isViewingAsActingPlayer) {
            throw new Error('Canonical Game State can only be edited from Host View')
        }
        this.engine.validateCanonicalState(state)
        const editingHostView = this.representations.hostContext !== undefined
        const isRepresentationCurrent = this.representations.captureValidity()
        await this.gameService.setGameState(this.primaryGame, state)
        if (editingHostView || !isRepresentationCurrent()) {
            await this.representations.reload()
            return
        }
        this.present({ kind: 'edit' }, () => this.gameContext.updateGameState(state))
    }

    private executeActionInGame(
        action: GameAction,
        game: Game,
        state: T,
        perspective?: Visibility.Perspective
    ): GameActionResults<T> {
        const { processedActions, updatedState } =
            perspective === undefined
                ? this.engine.executeCanonicalAction({ action, state, game })
                : this.engine.executeAction({ action, state, game, perspective })
        return new GameActionResults(processedActions, updatedState)
    }

    // For primary game context only
    private async checkSync(forceReload = false) {
        if (this.disposed) return
        if (!this.usesHostExecution(this.gameContext)) {
            return
        }

        const isRepresentationCurrent = this.representations.captureValidity()
        this.synchronizingGame = true
        try {
            if (this.representations.hostContext !== undefined) {
                await this.representations.refreshHost()
            } else if (this.representations.inspectionRequested) {
                await this.representations.reload()
            } else {
                const result = await this.reconciliation.synchronize(
                    () => !this.disposed && isRepresentationCurrent(),
                    forceReload
                )
                if (this.disposed) return
                if (result === 'stale') await this.representations.reload()
            }
            if (!this.disposed) this.synchronizationFailed = false
        } catch (error) {
            if (this.disposed) return
            this.synchronizationFailed = true
            console.error('Unable to synchronize game:', error)
            toast.error('Unable to load game, try refreshing')
        } finally {
            this.applyingSynchronization = false
            this.synchronizingGame = false
        }
    }

    private async loadGame(
        ...args: Parameters<RemoteApiService['getGame']>
    ): ReturnType<RemoteApiService['getGame']> {
        const load = await this.api.getGame(...args)
        if (load.hostReplay) this.replayLists.acceptLoad(load.hostReplay)
        this.ownPlan?.accept(load.plan)
        return load
    }

    private async loadRecoveryContext(): Promise<GameContext<T, U>> {
        const { game, actions } = await this.loadGame(this.gameContext.game.id)
        if (!game.state) {
            throw new Error('Game state is missing from server')
        }
        return new GameContext<T, U>({
            runtime: this.runtime,
            game,
            state: game.state as T,
            actions
        })
    }

    private matchesPrimaryPerspective(perspective: Visibility.Perspective): boolean {
        if (Visibility.getGameVisibility(this.gameContext.game, this.runtime) === undefined) {
            return false
        }

        const player = this.myPrimaryPlayer
        if (perspective.kind === 'spectator') {
            return player === undefined
        }
        return perspective.playerId === player?.id
    }

    private executesLocally(context: GameContext<T, U>): boolean {
        return context.game.storage === GameStorage.Local && !this.usesHostExecution(context)
    }

    private usesHostExecution(context: GameContext<T, U>): boolean {
        return (
            context.game.id === this.gameContext.game.id &&
            (this.hostPerspective !== undefined ||
                (context.game.storage === GameStorage.Remote && !context.game.hotseat))
        )
    }

    private requiresServerAuthoritativeProcessing(
        context: GameContext<T, U>,
        action: GameAction
    ): boolean {
        if (!this.usesHostExecution(context)) {
            return false
        }
        return !!(action.revealsInfo || action.skipOptimisticExecution)
    }

    private projectedExecutionPerspective(
        context: GameContext<T, U>
    ): Visibility.Perspective | undefined {
        if (context !== this.gameContext && context !== this.ownContext) return undefined
        const hostContext = this.representations.hostContext
        if (hostContext !== undefined && this.representations.isViewingAsActingPlayer) {
            const actingPlayer = this.representations.actingPlayer
            return actingPlayer === undefined
                ? undefined
                : { kind: 'player', playerId: actingPlayer.id }
        }

        if (
            !this.usesHostExecution(context) ||
            Visibility.getGameVisibility(context.game, this.runtime) === undefined ||
            this.isExploring ||
            (this.hostPerspective === undefined ? this.actAsAdminStore.current : this.isViewingHost)
        ) {
            return undefined
        }

        const player = this.myPrimaryPlayer
        return player === undefined
            ? { kind: 'spectator' }
            : { kind: 'player', playerId: player.id }
    }

    private isMajorChange(): boolean {
        return (
            this.api.versionChange === VersionChange.MajorUpgrade ||
            this.api.versionChange === VersionChange.Rollback
        )
    }
}
