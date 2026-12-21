import {
    GameSession,
    undoableStagedSelection,
    type PresentedTransition,
    type TitlePreferences
} from '@tabletop/frontend-components'
import {
    ActionType,
    BuildBridge,
    MachineState,
    Pass,
    PlaceTile,
    PontePreferenceDefinition,
    SwapColors,
    type HydratedPonteGameState,
    type PonteGameState,
    type PontePreferences,
    type TileColor
} from '@tabletop/ponte-del-diavolo'
import { boardView, quarterTurnsOf, type BoardView, type QuarterTurns } from '$lib/board/view.js'
import { PonteStageOrder, setPonteSelection, type PonteSelection } from './stagedSelection.js'
import { historyEntries } from '$lib/history/historyEntries.js'

// Lets the session stop the move the board animator is playing.
export type MoveInterrupter = {
    // Lands the move at once; the rest of its replay still plays.
    interrupt(): void
}

type SessionOptions = ConstructorParameters<
    typeof GameSession<PonteGameState, HydratedPonteGameState>
>[0]

export class PonteGameSession extends GameSession<PonteGameState, HydratedPonteGameState> {
    moveInterrupter: MoveInterrupter | undefined
    // Animators showing a presentation's steps ahead of the published state, told as each state
    // is published, silent swaps included, which reach no step listener.
    private readonly publishListeners = new Set<(transition: PresentedTransition) => void>()
    // The presentation a switch of view left behind: the presenter still sends its remaining
    // steps, which show a state no longer shown, so no animator plays them.
    private abandonedState: HydratedPonteGameState | undefined

    // The tile a bridge is being built from, chosen by the player who chose it: anyone else
    // sees none of it, and Undo passes it by.
    private selection: PonteSelection = $state({})
    private selectionOwner: string | undefined = $state()
    private ownSelection: PonteSelection = $derived(
        this.selectionOwner !== undefined && this.selectionOwner === this.myPlayer?.id
            ? this.selection
            : {}
    )

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                PonteStageOrder,
                () => this.ownSelection,
                (selection) => this.select(selection)
            )
        )
    }

    readonly preferences: TitlePreferences<typeof PontePreferences> =
        this.createPreferences(PontePreferenceDefinition)

    showCoordinates: boolean = $derived(this.preferences.values.showCoordinates)
    topDownView: boolean = $derived(this.preferences.values.topDownView)
    // Quarter turns clockwise seen from above.
    turns: QuarterTurns = $derived(quarterTurnsOf(this.preferences.values.turns))

    view: BoardView = $derived(boardView(this.gameState.board.size, this.topDownView, this.turns))

    toggleCoordinates() {
        this.preferences.set({ showCoordinates: !this.showCoordinates })
    }

    // A move's motion is laid out in the view it started in, so changing the view lands it.
    toggleTopDownView() {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ topDownView: !this.topDownView })
    }

    // Turns the board a quarter clockwise (1) or anticlockwise (-1).
    turnBoard(by: 1 | -1) {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ turns: (this.turns + by + 4) % 4 })
    }

    canPlace = $derived(this.canAct(ActionType.PlaceTile))
    canBridge = $derived(this.canAct(ActionType.BuildBridge))
    canPass = $derived(this.canAct(ActionType.Pass))
    canSwap = $derived(this.canAct(ActionType.SwapColors))

    myColor: TileColor | undefined = $derived(
        this.myPlayer ? this.gameState.colorOf(this.myPlayer.id) : undefined
    )

    secondTile = $derived(this.gameState.machineState === MachineState.PlacingSecondTile)

    // The last finished turn's tiles or bridge, which glow on the board, from the actions the
    // shown state has played, so history shows its own.
    turnMarks: {
        tiles: readonly string[]
        bridge: readonly [string, string] | undefined
    } = $derived.by(() => {
        const played = historyEntries(this.actions.slice(0, this.gameState.actionCount)).filter(
            (entry) => entry.kind !== 'call'
        )
        const finished = this.secondTile ? played.at(-2) : played.at(-1)
        return {
            tiles: finished?.kind === 'tiles' ? finished.squares : [],
            bridge: finished?.kind === 'bridge' ? [finished.from, finished.to] : undefined
        }
    })

    // The squares the next tile may go on.
    placeable: ReadonlySet<string> = $derived.by(() => {
        const color = this.myColor
        if (!this.canPlace || color === undefined) return new Set()
        const board = this.gameState.board
        return new Set(this.secondTile ? board.placements(color) : board.firstPlacements(color))
    })

    bridgeFrom: string | undefined = $derived(this.ownSelection.bridgeFrom?.value)

    // Tiles a bridge may start from, before one is chosen.
    bridgeStarts: ReadonlySet<string> = $derived.by(() => {
        const color = this.myColor
        if (!this.canBridge || color === undefined) return new Set()
        const board = this.gameState.board
        return new Set(
            board.tiles
                .filter((tile) => tile.color === color && board.bridgeEnds(tile.square).length > 0)
                .map((tile) => tile.square)
        )
    })

    // Tiles a bridge from the chosen tile may reach.
    bridgeEnds: ReadonlySet<string> = $derived.by(() => {
        const from = this.bridgeFrom
        if (!this.canBridge || from === undefined) return new Set()
        return new Set(this.gameState.board.bridgeEnds(from))
    })

    private canAct(type: ActionType): boolean {
        return !this.isViewingHistory && this.isMyTurn && this.validActionTypes.includes(type)
    }

    colorOf(playerId: string): TileColor {
        return this.gameState.colorOf(playerId)
    }

    get presentingState(): HydratedPonteGameState | undefined {
        return this.incomingGameState
    }

    // Whether the step playing belongs to a presentation a switch of view left behind.
    get presentationAbandoned(): boolean {
        const presenting = this.presentingState
        return presenting !== undefined && presenting === this.abandonedState
    }

    // The publish of a switch of view is silent, so the animators hearing it stop what they play.
    // Any later publish has left that presentation behind for good.
    override beforeNewState(transition: PresentedTransition): void {
        this.abandonedState = transition.kind === 'view-switch' ? this.presentingState : undefined
        for (const listener of this.publishListeners) listener(transition)
    }

    onPublish(listener: (transition: PresentedTransition) => void): () => void {
        this.publishListeners.add(listener)
        return () => this.publishListeners.delete(listener)
    }

    private select(selection: PonteSelection) {
        this.selection = selection
        this.selectionOwner = this.myPlayer?.id
    }

    // Tapping off the choices lets go of a chosen tile; Undo does the same from the keyboard.
    letGo() {
        if (this.updatingVisibleState || this.bridgeFrom === undefined) return
        this.select(setPonteSelection(this.ownSelection, 'bridgeFrom', undefined))
    }

    async placeTile(square: string) {
        if (this.updatingVisibleState || !this.placeable.has(square)) return
        this.letGo()
        await this.applyAction(this.createPlayerAction(PlaceTile, { square }))
    }

    // A tap on one of your tiles: choose it to bridge from, let it go, or finish the bridge.
    async chooseTile(square: string) {
        if (this.updatingVisibleState) return
        const from = this.bridgeFrom
        if (from !== undefined && this.bridgeEnds.has(square)) {
            await this.applyAction(this.createPlayerAction(BuildBridge, { from, to: square }))
            return
        }
        if (from === square) {
            this.letGo()
            return
        }
        if (this.bridgeStarts.has(square)) {
            this.select(setPonteSelection(this.ownSelection, 'bridgeFrom', square))
        }
    }

    async pass() {
        if (this.updatingVisibleState || !this.canPass) return
        await this.applyAction(this.createPlayerAction(Pass, {}))
    }

    async swapColors() {
        if (this.updatingVisibleState || !this.canSwap) return
        await this.applyAction(this.createPlayerAction(SwapColors, {}))
    }
}
