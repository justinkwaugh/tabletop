import {
    ExplorationHistory,
    getActionCascadeEndIndex,
    GameState,
    type GameAction,
    type HydratedGameState
} from '@tabletop/common'
import type { GameContext } from './gameContext.svelte.js'

export type StepDirection = 'forward' | 'backward'
type HistoryStepPredicate = (actionIndex: number) => boolean
export type HistoryAnimationIntent = 'full-action' | 'state-only' | 'silent-swap'

export type HistoryEnterCallback = () => void
export type HistoryActionCallback = (action: GameAction | undefined) => void
export type HistoryShouldAutoStepCallback = (action: GameAction, next?: GameAction) => boolean
export type HistoryStopsBeforeCallback = (
    actions: GameAction[],
    next: number
) => boolean | undefined
export type HistoryExitCallback = () => void
export type HistoryPresentCallback = (
    animationIntent: HistoryAnimationIntent,
    write: () => void
) => void
export type HistoryWaitForTransitionSettledCallback = () => Promise<void>

export type HistoryCallbacks = {
    onHistoryEnter?: HistoryEnterCallback
    onHistoryAction?: HistoryActionCallback
    shouldAutoStepAction?: HistoryShouldAutoStepCallback
    stopsBefore?: HistoryStopsBeforeCallback
    onHistoryExit?: HistoryExitCallback
    present?: HistoryPresentCallback
    waitForTransitionSettled?: HistoryWaitForTransitionSettledCallback
}

type ReplayReturn = { type: 'live' } | { type: 'history'; actionIndex: number; actionCount: number }

export interface HistoryPosition<T extends GameState, U extends HydratedGameState<T> & T> {
    context: GameContext<T, U>
    actionIndex: number
}

export class GameHistory<T extends GameState, U extends HydratedGameState<T> & T> {
    private gameContext: GameContext<T, U>

    // This holds a clone of the game context when entering history mode
    private historyContext?: GameContext<T, U> = $state(undefined)

    inHistory: boolean = $derived.by(() => this.historyContext !== undefined)
    actionIndex: number = $state(0)

    // This context represents the history navigated game with actions filtered by the action index
    visibleContext: GameContext<T, U> = $derived.by(() => {
        if (!this.historyContext) {
            return this.gameContext
        }

        const visibleContext = this.historyContext.clone({
            interceptActions: (actions) => {
                actions.splice(this.actionIndex + 1)
            }
        })
        return visibleContext
    })

    private replayReturn: ReplayReturn | undefined = $state(undefined)

    replaying: boolean = $derived(this.replayReturn !== undefined)

    // A replay's frames pass by on their own, so the Player stays where the replay returns to.
    viewedActionCount: number | undefined = $derived.by(() => {
        if (this.replayReturn) {
            return this.replayReturn.type === 'live' ? undefined : this.replayReturn.actionCount
        }
        return this.historyContext ? this.visibleContext.state.actionCount : undefined
    })

    /** Every Action of the history being viewed, those after the viewed position included. */
    get recordedActions(): readonly GameAction[] {
        return (this.historyContext ?? this.gameContext).actions
    }

    currentAction: GameAction | undefined = $derived.by(() => {
        if (!this.historyContext || this.actionIndex < 0) {
            return undefined
        }
        return this.historyContext.actions[this.actionIndex]
    })

    private earliestActionIndex: number = $derived.by(() =>
        (this.historyContext ?? this.gameContext).actions.findLastIndex(
            (action) => action.undoPatch === undefined
        )
    )

    hasPreviousAction: boolean = $derived.by(() => {
        const index = this.inHistory ? this.actionIndex : this.gameContext.actions.length - 1
        return !this.disabled && index > this.earliestActionIndex
    })

    hasNextAction: boolean = $derived.by(() => {
        if (!this.historyContext) {
            return false
        }
        return this.actionIndex <= this.historyContext.actions.length - 1
    })

    playing: boolean = $state(false)
    private explicitlyDisabled = $state(false)
    private disabled = $derived.by(
        () => this.explicitlyDisabled || !this.gameContext.hasCompleteHistory
    )
    private stepping: boolean = false
    private playTimer: ReturnType<typeof setTimeout> | null = null
    private playOnEnable: boolean = false

    private onHistoryEnter: HistoryEnterCallback = () => {}
    private onHistoryAction: HistoryActionCallback = () => {}
    private shouldAutoStepAction: HistoryShouldAutoStepCallback = () => false
    private stopsBefore: HistoryStopsBeforeCallback = () => undefined
    private onHistoryExit: HistoryExitCallback = () => {}
    private present: HistoryPresentCallback = (_animationIntent, write) => write()
    private waitForTransitionSettled: HistoryWaitForTransitionSettledCallback = async () => {}

    constructor(gameContext: GameContext<T, U>, callbacks?: HistoryCallbacks) {
        this.gameContext = $state(gameContext)
        this.actionIndex = gameContext.actions.length - 1
        if (callbacks) {
            this.onHistoryEnter = callbacks.onHistoryEnter ?? this.onHistoryEnter
            this.onHistoryAction = callbacks.onHistoryAction ?? this.onHistoryAction
            this.shouldAutoStepAction = callbacks.shouldAutoStepAction ?? this.shouldAutoStepAction
            this.stopsBefore = callbacks.stopsBefore ?? this.stopsBefore
            this.onHistoryExit = callbacks.onHistoryExit ?? this.onHistoryExit
            this.present = callbacks.present ?? this.present
            this.waitForTransitionSettled =
                callbacks.waitForTransitionSettled ?? this.waitForTransitionSettled
        }
    }

    capturePosition(): HistoryPosition<T, U> | undefined {
        if (!this.historyContext) return undefined
        const context = this.visibleContext.clone()
        context.addActions(
            this.historyContext.actions
                .slice(this.actionIndex + 1)
                .map((action) => structuredClone(action))
        )
        return { context, actionIndex: this.actionIndex }
    }

    restorePosition(gameContext: GameContext<T, U>, position?: HistoryPosition<T, U>): void {
        this.updateSourceGameContext(gameContext)
        if (!position) return
        this.present('silent-swap', () => {
            this.historyContext = position.context
            this.actionIndex = position.actionIndex
        })
        this.onHistoryEnter()
        this.onHistoryAction(this.currentAction)
    }

    createExplorationSource(): GameContext<T, U> {
        const source = this.visibleContext.clone()
        if (!this.historyContext) return source
        const end = getActionCascadeEndIndex(this.historyContext.actions, this.actionIndex)
        const history = new ExplorationHistory(source.engine)
        for (const action of this.historyContext.actions.slice(this.actionIndex + 1, end + 1)) {
            source.updateGameState(
                history.forward(
                    source.state,
                    action,
                    source.game,
                    this.gameContext.state.explorationState
                )
            )
            source.addAction(structuredClone(action))
        }
        source.verifyFullChecksum()
        return source
    }

    updateSourceGameContext(gameContext: GameContext<T, U>) {
        this.stopHistoryPlayback()
        this.exitHistory()
        this.gameContext = gameContext
    }

    /** The live game goes on in another context. A position being viewed stays on screen. */
    followSource(gameContext: GameContext<T, U>) {
        this.gameContext = gameContext
    }

    disable() {
        this.explicitlyDisabled = true
    }

    enable() {
        this.explicitlyDisabled = false

        // Resume playing if needed
        if (this.playOnEnable) {
            this.playOnEnable = false
            this.stepForward({ stopPlayback: false, animated: true })
                .then(() => {
                    if (this.playing) {
                        this.schedulePlayTimer()
                    }
                })
                .catch(() => {
                    console.log('Error resuming history playback')
                })
        }
    }

    isDisabled() {
        return this.disabled
    }

    public async goToBeginning() {
        if (this.stepping || this.disabled) {
            return
        }
        this.stepping = true
        try {
            await this.gotoAction(-1)
        } finally {
            this.stepping = false
        }
    }

    public goToEnd() {
        if (this.stepping || this.disabled || !this.historyContext) {
            return
        }
        this.stepping = true

        try {
            this.exitHistory()
        } finally {
            this.stepping = false
        }
    }

    public async goToPreviousAction() {
        if (this.stepping || this.disabled) {
            return
        }
        this.stepping = true
        try {
            await this.stepBackward({ animationIntent: 'state-only' })
        } finally {
            // This allows stupid flip animations to finish
            setTimeout(() => {
                this.stepping = false
            })
        }
    }

    public async goToNextAction(animated: boolean = false) {
        if (this.stepping || this.disabled) {
            return
        }
        this.stepping = true
        try {
            await this.stepForward({
                animated,
                animationIntent: animated ? 'full-action' : 'state-only'
            })
        } finally {
            // This allows stupid flip animations to finish
            setTimeout(() => {
                this.stepping = false
            })
        }
    }

    public async goToActionIndex(
        actionIndex: number,
        {
            exact = false,
            animationIntent = 'state-only'
        }: {
            exact?: boolean
            animationIntent?: HistoryAnimationIntent
        } = {}
    ) {
        if (this.stepping || this.disabled || !Number.isFinite(actionIndex)) {
            return
        }
        this.stepping = true
        try {
            await this.gotoAction(Math.trunc(actionIndex), {
                ensureHistory: true,
                animationIntent,
                exact
            })
        } finally {
            setTimeout(() => {
                this.stepping = false
            })
        }
    }

    public async goToBeforeAction(actionIndex: number, actionId?: string) {
        if (this.stepping || this.disabled) {
            return
        }
        const live = this.gameContext.actions
        const position =
            actionId === undefined ? actionIndex : live.findIndex(({ id }) => id === actionId)
        if (position < 0) {
            return
        }
        const viewed = this.recordedActions
        if (live.slice(0, position + 1).some(({ id }, at) => id !== viewed[at]?.id)) {
            this.goToEnd()
        }
        await this.goToActionIndex(position - 1, { exact: true })
    }

    public async replayRange(
        startIndex: number,
        endIndex: number = startIndex,
        { holdMs = 750 }: { holdMs?: number } = {}
    ) {
        if (
            this.stepping ||
            this.disabled ||
            this.gameContext.actions.length === 0 ||
            !Number.isFinite(startIndex) ||
            !Number.isFinite(endIndex)
        ) {
            return
        }

        this.stopHistoryPlayback()
        this.stepping = true

        const returnTarget: ReplayReturn = this.inHistory
            ? {
                  type: 'history',
                  actionIndex: this.actionIndex,
                  actionCount: this.visibleContext.state.actionCount
              }
            : { type: 'live' }
        this.replayReturn = returnTarget

        try {
            const actions = this.historyContext?.actions ?? this.gameContext.actions
            const lastAvailableActionIndex = actions.length - 1
            if (lastAvailableActionIndex <= this.earliestActionIndex) {
                return
            }

            let normalizedStartIndex = Math.trunc(startIndex)
            let normalizedEndIndex = Math.trunc(endIndex)
            if (normalizedEndIndex < normalizedStartIndex) {
                ;[normalizedStartIndex, normalizedEndIndex] = [
                    normalizedEndIndex,
                    normalizedStartIndex
                ]
            }

            normalizedStartIndex = Math.max(
                this.earliestActionIndex + 1,
                Math.min(normalizedStartIndex, lastAvailableActionIndex)
            )
            normalizedEndIndex = Math.max(
                normalizedStartIndex,
                Math.min(normalizedEndIndex, lastAvailableActionIndex)
            )

            await this.gotoAction(normalizedStartIndex - 1, {
                ensureHistory: true,
                animationIntent: 'silent-swap',
                exact: true
            })
            await this.waitForTransitionSettled()
            await this.waitMs(holdMs)

            await this.stepForward({
                toActionIndex: normalizedEndIndex,
                stopPlayback: true,
                animated: true,
                animationIntent: 'full-action'
            })
            await this.waitForTransitionSettled()

            if (returnTarget.type === 'live') {
                this.exitHistory('silent-swap')
            } else {
                await this.gotoAction(returnTarget.actionIndex, {
                    ensureHistory: true,
                    animationIntent: 'silent-swap',
                    exact: true
                })
            }
            await this.waitForTransitionSettled()
        } finally {
            this.replayReturn = undefined
            setTimeout(() => {
                this.stepping = false
            })
        }
    }

    private async waitMs(durationMs: number) {
        if (!(durationMs > 0)) {
            return
        }

        await new Promise<void>((resolve) => {
            setTimeout(resolve, durationMs)
        })
    }

    private autoStepsAt(actions: GameAction[], actionIndex: number): boolean {
        const stops = this.stopsBefore(actions, actionIndex + 1)
        return stops === undefined
            ? this.shouldAutoStepAction(actions[actionIndex], actions.at(actionIndex + 1))
            : !stops
    }

    private async stepBackward({
        toActionIndex,
        stopPlayback = true,
        predicate,
        animationIntent = 'state-only',
        exact = false
    }: {
        toActionIndex?: number
        stopPlayback?: boolean
        predicate?: HistoryStepPredicate
        animationIntent?: HistoryAnimationIntent
        exact?: boolean
    } = {}) {
        if (
            !this.hasPreviousAction ||
            (toActionIndex !== undefined && toActionIndex >= this.actionIndex)
        ) {
            return
        }

        this.enterHistory()

        const historyContext = this.historyContext
        if (!historyContext) {
            return
        }

        let actionIndex = this.actionIndex
        let stateSnapshot = historyContext.state
        let lastAction: GameAction | undefined
        do {
            lastAction = historyContext.actions[actionIndex]
            const updatedState = new ExplorationHistory(historyContext.engine).backward(
                stateSnapshot,
                lastAction,
                this.gameContext.state.explorationState
            )
            actionIndex -= 1
            stateSnapshot = updatedState
        } while (
            actionIndex > this.earliestActionIndex &&
            ((toActionIndex !== undefined && (lastAction.index ?? 0) > toActionIndex + 1) ||
                (!exact && this.autoStepsAt(historyContext.actions, actionIndex)) ||
                (predicate && predicate(actionIndex) === false))
        )
        this.onHistoryAction(actionIndex >= 0 ? historyContext.actions[actionIndex] : undefined)
        this.presentStep(animationIntent, historyContext, actionIndex, stateSnapshot)

        if (stopPlayback) {
            this.stopHistoryPlayback()
        }
    }

    private async stepForward({
        toActionIndex,
        stopPlayback = true,
        animated = false,
        predicate,
        animationIntent = animated ? 'full-action' : 'state-only',
        exact = false
    }: {
        toActionIndex?: number
        stopPlayback?: boolean
        animated?: boolean
        predicate?: HistoryStepPredicate
        animationIntent?: HistoryAnimationIntent
        exact?: boolean
    } = {}) {
        const historyContext = this.historyContext
        if (!historyContext) {
            return
        }

        if (this.actionIndex === historyContext.actions.length - 1) {
            this.stopHistoryPlayback()
            this.exitHistory(animationIntent)
            return
        }

        if (this.actionIndex >= historyContext.actions.length - 1) {
            return
        }

        const gameSnapshot = historyContext.game
        let actionIndex = this.actionIndex
        let stateSnapshot = historyContext.state

        let nextAction: GameAction | undefined
        do {
            const nextActionIndex = actionIndex + 1
            nextAction = historyContext.actions[nextActionIndex]
            stateSnapshot = new ExplorationHistory(historyContext.engine).forward(
                stateSnapshot,
                nextAction,
                gameSnapshot,
                this.gameContext.state.explorationState
            )
            actionIndex = nextActionIndex
        } while (
            actionIndex < historyContext.actions.length - 1 &&
            ((toActionIndex !== undefined && (nextAction.index ?? 0) < toActionIndex) ||
                (!exact && this.autoStepsAt(historyContext.actions, actionIndex)) ||
                (predicate && predicate(actionIndex) === false))
        )
        this.onHistoryAction(historyContext.actions[actionIndex])
        this.presentStep(animationIntent, historyContext, actionIndex, stateSnapshot)

        const skippableLastAction =
            actionIndex === historyContext.actions.length - 1 &&
            this.shouldAutoStepAction(nextAction)
        if (stopPlayback || skippableLastAction) {
            this.stopHistoryPlayback()
        }

        if (skippableLastAction) {
            if (animationIntent === 'full-action') {
                await this.waitForTransitionSettled()
            }
            this.exitHistory(animationIntent)
        }
    }

    private presentStep(
        animationIntent: HistoryAnimationIntent,
        historyContext: GameContext<T, U>,
        actionIndex: number,
        state: T
    ) {
        this.present(animationIntent, () => {
            this.actionIndex = actionIndex
            historyContext.updateGameState(state)
        })
    }

    private async gotoAction(
        actionIndex: number,
        {
            ensureHistory = false,
            animationIntent = 'state-only',
            exact = false
        }: {
            ensureHistory?: boolean
            animationIntent?: HistoryAnimationIntent
            exact?: boolean
        } = {}
    ) {
        actionIndex = Math.max(actionIndex, this.earliestActionIndex)
        if (!this.historyContext) {
            if (this.gameContext.actions.length === 0) {
                return
            }
            if (actionIndex >= this.gameContext.actions.length - 1 && !ensureHistory) {
                return
            }
            this.enterHistory()
        }

        if (this.historyContext && actionIndex > this.historyContext.actions.length - 1) {
            actionIndex = this.historyContext.actions.length - 1
        }

        if (actionIndex < this.actionIndex) {
            await this.stepBackward({ toActionIndex: actionIndex, animationIntent, exact })
        } else if (actionIndex > this.actionIndex) {
            await this.stepForward({ toActionIndex: actionIndex, animationIntent, exact })
        }
    }

    public async playHistory() {
        if (
            this.disabled ||
            this.playing ||
            this.gameContext.actions.length - 1 <= this.earliestActionIndex
        ) {
            return
        }

        this.playing = true

        if (!this.historyContext || this.actionIndex === this.historyContext.actions.length - 1) {
            await this.stepBackward({
                toActionIndex: -1,
                stopPlayback: false,
                animationIntent: 'full-action'
            })
        } else {
            await this.stepForward({
                stopPlayback: false,
                animated: true,
                animationIntent: 'full-action'
            })
        }
        if (this.playing) {
            this.schedulePlayTimer()
        }
    }

    private clearPlayTimer() {
        if (this.playTimer) {
            clearInterval(this.playTimer)
            this.playTimer = null
        }
    }

    private schedulePlayTimer() {
        this.playTimer = setInterval(async () => {
            if (this.disabled) {
                this.playOnEnable = true
                this.clearPlayTimer()
            } else {
                await this.stepForward({
                    stopPlayback: false,
                    animated: true,
                    animationIntent: 'full-action'
                })
            }
        }, 1000)
    }

    public async goToPlayersPreviousTurn(playerId: string) {
        if (this.stepping || !this.hasPreviousAction) {
            return
        }
        await this.stepUntil('backward', (actionIndex) => {
            return (
                actionIndex === -1 ||
                !this.historyContext ||
                this.historyContext.actions[actionIndex].playerId === playerId
            )
        })
    }

    public async goToPlayersNextTurn(playerId: string) {
        if (!this.playerHasFutureTurn(playerId)) {
            return
        }

        if (this.disabled || this.stepping || !this.historyContext) {
            return
        }

        // Now find my next turn
        await this.stepUntil('forward', (actionIndex) => {
            return (
                !this.historyContext ||
                this.historyContext.actions[actionIndex].playerId === playerId
            )
        })
    }

    public stopHistoryPlayback() {
        if (!this.playing) {
            return
        }
        this.playing = false
        this.playOnEnable = false
        if (this.playTimer) {
            clearInterval(this.playTimer)
        }
    }

    public playerHasPriorTurn(playerId: string): boolean {
        const contextToSearch = this.historyContext ?? this.gameContext
        const startIndex = this.historyContext
            ? this.actionIndex
            : this.gameContext.actions.length - 1

        for (let i = startIndex; i > this.earliestActionIndex; i--) {
            const action = contextToSearch.actions[i]
            if (action.playerId === playerId) {
                return true
            }
        }
        return false
    }

    public playerHasFutureTurn(playerId: string): boolean {
        if (!this.historyContext) {
            return false
        }
        // find next action for player
        for (let i = this.actionIndex + 1; i < this.historyContext.actions.length; i++) {
            const action = this.historyContext.actions[i]
            if (action.playerId === playerId) {
                return true
            }
        }
        return false
    }

    private async stepUntil(direction: StepDirection, predicate: HistoryStepPredicate) {
        this.stepping = true
        try {
            if (direction === 'backward') {
                await this.stepBackward({
                    stopPlayback: true,
                    predicate,
                    animationIntent: 'state-only'
                })
            } else {
                await this.stepForward({
                    stopPlayback: true,
                    predicate,
                    animationIntent: 'state-only'
                })
            }
        } finally {
            this.stepping = false
        }
    }

    private enterHistory() {
        if (this.inHistory) {
            return
        }
        const historyContext = this.gameContext.clone()
        historyContext.updateGameState(
            new ExplorationHistory(historyContext.engine).recordedState(
                historyContext.state,
                this.gameContext.state.explorationState
            )
        )
        this.present('state-only', () => {
            this.historyContext = historyContext
            this.actionIndex = historyContext.actions.length - 1
        })

        this.onHistoryEnter()
    }

    private exitHistory(animationIntent: HistoryAnimationIntent = 'state-only') {
        if (!this.inHistory) {
            return
        }
        this.present(animationIntent, () => {
            this.historyContext = undefined
            this.actionIndex = 0
        })
        this.onHistoryExit()
    }
}
