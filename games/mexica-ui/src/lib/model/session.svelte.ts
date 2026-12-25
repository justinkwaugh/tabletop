import type { GameAction } from '@tabletop/common'
import {
    GameSession,
    type PresentedTransition,
    type TitlePreferences,
    undoableStagedSelection
} from '@tabletop/frontend-components'
import {
    ActionType,
    areAdjacent,
    Axis,
    BuildBridge,
    BuildTemple,
    type Cell,
    ChooseStart,
    DigCanal,
    EndTurn,
    FoundDistrict,
    type HydratedMexicaGameState,
    isDigCanal,
    LAND_CELLS,
    type Layout,
    type Level,
    LEVELS,
    type MexicaGameState,
    MexicaPreferenceDefinition,
    type MexicaPreferences,
    type Move,
    MoveBridge,
    MovePilli,
    START_CELLS,
    TakeToken
} from '@tabletop/mexica'
import {
    keptCanal,
    pickedAgain,
    setMexicaSelection,
    toolOf,
    MexicaStageOrder,
    type MexicaSelection,
    type Tool
} from './stagedSelection.js'
import {
    boardView,
    type BoardView,
    fitsTurned,
    type QuarterTurns,
    type Space
} from '$lib/board/view.js'
import { PIGMENTS } from './palette.js'
import { turnRestart, type TurnRestart } from './turnRestart.js'

// A motion under way on the board, which a change of view must stop.
export type MoveInterrupter = {
    // Lands the move at once; the rest of its replay still plays.
    interrupt(): void
    // Lands it and drops the rest of its replay: another state is being shown.
    abandon(): void
}

type SessionOptions = ConstructorParameters<
    typeof GameSession<MexicaGameState, HydratedMexicaGameState>
>[0]

const AXES = [Axis.NorthSouth, Axis.EastWest]

export class MexicaGameSession extends GameSession<MexicaGameState, HydratedMexicaGameState> {
    selection: MexicaSelection = $state({})
    // Anyone but the selection's owner, as the harness's Non-active view can be after an Undo,
    // sees none of it, and Undo passes it by.
    private selectionOwner: string | undefined = $state()
    private ownSelection: MexicaSelection = $derived(
        this.selectionOwner !== undefined && this.selectionOwner === this.myPlayer?.id
            ? this.selection
            : {}
    )

    readonly moveInterrupters = new Set<MoveInterrupter>()
    // Called as the state a presentation leads to is shown, or of several moves redone in a row,
    // the last.
    readonly stateShownListeners = new Set<() => void>()
    // The state a presentation was leading to when a view switch cut it short. The presenter
    // still steps through the rest of its replay, which nothing may show.
    private abandonedState: HydratedMexicaGameState | undefined

    // Whether the selection was spent on an action that has not been shown yet. It stays on the
    // board until that action is, and Undo passes it by to take the action back.
    private spent = false

    constructor(options: SessionOptions) {
        super(options)
        const staged = undoableStagedSelection(
            MexicaStageOrder,
            () => this.ownSelection,
            (selection) => this.select(selection)
        )
        this.localSelections.register({ ...staged, undo: () => !this.spent && staged.undo() })
    }

    readonly preferences: TitlePreferences<typeof MexicaPreferences> = this.createPreferences(
        MexicaPreferenceDefinition
    )

    flatBoard: boolean = $derived(this.preferences.values.flatBoard)
    moveCosts: boolean = $derived(this.preferences.values.moveCosts)

    // Whether the space for the board is taller than it is wide, as on a phone held upright.
    private tallSpace = $state(false)

    quarterTurns: QuarterTurns = $derived(
        this.tallSpace ? this.preferences.values.tallTurns : this.preferences.values.wideTurns
    )

    // The board stood on its side, its long edge up the screen.
    vertical: boolean = $derived(this.quarterTurns % 2 === 1)

    view: BoardView = $derived(boardView(this.flatBoard, this.quarterTurns))

    // The end of the game is on screen.
    ended: boolean = $derived(this.gameState.result !== undefined && !this.isViewingHistory)

    // How the game had ended when the viewer went to look back over it.
    private endLeft: 'played' | 'called' | undefined = $state()
    private end: 'played' | 'called' | undefined = $derived.by(() => {
        if (this.gameState.result === undefined) {
            return this.isViewingHistory ? this.endLeft : undefined
        }
        return this.gameCall === undefined ? 'played' : 'called'
    })

    // No turn is left to take: the end of the game, or a look back from it.
    over: boolean = $derived(this.end !== undefined)
    // Where each player's points came from is told once a game was played out.
    tellsScores: boolean = $derived(this.end === 'played')

    nameOf(playerId: string): string {
        return playerId === this.myPlayer?.id ? 'You' : this.getPlayerName(playerId)
    }

    // A player asking for the colourblind palette keeps the site's colours for it.
    playerFill(playerId?: string): string {
        if (this.colors.colorBlind) return this.colors.getPlayerBgColorValue(playerId)
        return PIGMENTS[this.colors.getPlayerColor(playerId)].fill
    }

    playerInk(playerId?: string): string {
        if (this.colors.colorBlind) return this.colors.getPlayerTextColorValue(playerId)
        return PIGMENTS[this.colors.getPlayerColor(playerId)].ink
    }

    toggleFlatBoard() {
        this.interruptMoves()
        this.preferences.set({ flatBoard: !this.flatBoard })
    }

    toggleVertical() {
        this.interruptMoves()
        const turns: QuarterTurns = this.vertical ? 0 : 1
        this.preferences.set(this.tallSpace ? { tallTurns: turns } : { wideTurns: turns })
    }

    // Told as the space for the board changes; crossing from wide to tall re-lays the board.
    boardSpaceChanged(space: Space) {
        const tall = fitsTurned(space)
        if (tall === this.tallSpace) return
        this.interruptMoves()
        this.tallSpace = tall
    }

    private interruptMoves() {
        for (const interrupter of this.moveInterrupters) interrupter.interrupt()
    }

    // The tool of the action this player is taking back, picked again once it is undone, so they
    // can make the same kind of move another way. A turn taken back whole starts with none.
    private undoneTool: Tool | undefined
    private restartingFrom: string | undefined

    override willUndo(action: GameAction) {
        this.undoneTool = action.id === this.restartingFrom ? undefined : toolOf(action)
        this.restartingFrom = undefined
    }

    turnRestart: TurnRestart | undefined = $derived.by(() => {
        if (!this.isActing) return undefined
        const reach = this.actions.length - this.undoableActions({ stopAtReveal: false }).length
        return turnRestart(this.actions, reach, this.undoableAction)
    })

    async restartTurn() {
        const target = this.turnRestart?.target
        if (target === undefined || this.busy) return
        this.restartingFrom = target.id
        await this.undoCommittedAction(target)
    }

    // Undo pressed while a move is still being shown waits for it to land, and then takes it back:
    // until then the move is not yet the last action. Presses in a row queue, each taking back
    // one more.
    private undoing: Promise<void> = Promise.resolve()

    override undoCommittedAction(target?: GameAction): Promise<void> {
        // An earlier press that failed has said so to its caller; this one still runs.
        this.undoing = this.undoing
            .catch(() => undefined)
            .then(async () => {
                await this.replayed
                if (this.updatingVisibleState) await this.waitForVisibleTransitionSettled()
                // The action to take back is the last one shown once the move has landed.
                await super.undoCommittedAction(target)
                await this.waitForVisibleTransitionSettled()
            })
        return this.undoing
    }

    override redo(): Promise<void> {
        return this.spendSelection(super.redo())
    }

    // Several moves redone or replayed in a row, which Undo waits for the end of.
    private replayed: Promise<void> = Promise.resolve()
    private replayingRow = false

    override replayThrough(stepIndex: number): Promise<void> {
        const replaying = this.replayRow(stepIndex)
        this.replayed = replaying.catch(() => undefined)
        return replaying
    }

    private async replayRow(stepIndex: number) {
        this.replayingRow = true
        try {
            await this.spendSelection(super.replayThrough(stepIndex))
        } finally {
            this.replayingRow = false
            this.tellStateShown()
        }
    }

    private tellStateShown() {
        if (this.replayingRow) return
        for (const listener of this.stateShownListeners) listener()
    }

    override beforeNewState({ kind, actions }: PresentedTransition): void {
        this.tellStateShown()
        if (kind !== 'history' || this.end !== undefined) this.endLeft = this.end
        if (kind === 'own-action' && actions.some(isDigCanal) && this.canDigAnother()) {
            this.select(keptCanal())
        }
        // A hosted Undo is shown twice, at once and then as the host confirms it.
        if (kind === 'undo' && this.undoneTool !== undefined)
            this.select(pickedAgain(this.undoneTool))
        if (kind !== 'undo') this.undoneTool = undefined
        if (kind === 'view-switch') {
            this.abandonedState = this.incomingGameState
            for (const interrupter of this.moveInterrupters) interrupter.abandon()
        }
    }

    // Whether the presentation under way is one a view switch cut short.
    get presentationAbandoned(): boolean {
        const presenting = this.incomingGameState
        return presenting !== undefined && presenting === this.abandonedState
    }

    toggleMoveCosts() {
        this.preferences.set({ moveCosts: !this.moveCosts })
    }

    canChooseStart = $derived(this.canAct(ActionType.ChooseStart))
    canEndTurn = $derived(this.canAct(ActionType.EndTurn))
    canTakeToken = $derived(this.canAct(ActionType.TakeToken))
    canFound = $derived(this.canAct(ActionType.FoundDistrict))
    isActing = $derived(this.canEndTurn)

    tool: Tool | undefined = $derived(this.ownSelection.tool?.value)
    chosenCell: Cell | undefined = $derived(this.ownSelection.cell?.value)
    chosenDestination: Cell | undefined = $derived(this.ownSelection.destination?.value)

    private me: string | undefined = $derived(this.myPlayer?.id)

    apLeft: number = $derived(this.gameState.apLeft)
    apAvailable: number = $derived(
        this.me !== undefined && this.isActing ? this.gameState.apAvailable(this.me) : 0
    )

    startCells: ReadonlySet<Cell> = $derived(
        new Set(
            this.canChooseStart ? START_CELLS.filter((cell) => this.gameState.canStartOn(cell)) : []
        )
    )

    // What stands where in the state shown, gathered once for every rule query it answers.
    private layout: Layout = $derived(this.gameState.layout())

    // The token on the Emperor's display that the Pilli Mexica's district can take now.
    foundingToken: number | undefined = $derived(
        this.canFound && this.me !== undefined
            ? this.gameState.foundingToken(this.me, this.layout)
            : undefined
    )

    // Where the Pilli Mexica can go in the state shown, kept while a tool is picked up and put
    // down so the moves are found once per state.
    private reachable: ReadonlyMap<Cell, Move> = $derived.by(() => {
        const playerId = this.me
        if (!this.isActing || playerId === undefined) return new Map()
        const state = this.gameState
        const ap = state.apAvailable(playerId)
        const moves = new Map<Cell, Move>()
        for (const [cell, move] of state.moves(playerId, this.layout)) {
            if (move.cost > ap) continue
            if (!this.everyoneFreeAfter({ pilli: { playerId, cell } })) continue
            moves.set(cell, move)
        }
        return moves
    })

    // Where the Pilli Mexica can go now, and for how much, while no tool is picked up.
    moves: ReadonlyMap<Cell, Move> = $derived(this.tool === undefined ? this.reachable : new Map())

    templeLevels: readonly Level[] = $derived(
        this.me === undefined || !this.isActing
            ? []
            : LEVELS.filter(
                  (level) =>
                      this.apAvailable >= level &&
                      LAND_CELLS.some((cell) =>
                          this.gameState.canBuildTemple(this.me ?? '', cell, level, this.layout)
                      )
              )
    )

    canDig: boolean = $derived(
        this.isActing && this.apAvailable >= 1 && this.gameState.canalTilesLeft() > 0
    )
    canBuildBridge: boolean = $derived(
        this.isActing &&
            this.apAvailable >= 1 &&
            this.gameState.bridgesLeft() > 0 &&
            [...this.layout.canals].some((cell) =>
                AXES.some((axis) => this.gameState.canBuildBridge(cell, axis, this.layout))
            )
    )
    canMoveBridge: boolean = $derived(
        this.isActing && this.apAvailable >= 1 && this.gameState.bridgesLeft() === 0
    )

    // The spaces the picked-up tool can go on now.
    targets: ReadonlySet<Cell> = $derived.by(() => {
        const playerId = this.me
        const tool = this.tool
        if (!this.isActing || playerId === undefined || tool === undefined) return new Set()
        const state = this.gameState
        const layout = this.layout
        const free = this.everyoneFreeAfter
        if (typeof tool === 'number') {
            return new Set(
                LAND_CELLS.filter(
                    (cell) =>
                        state.canBuildTemple(playerId, cell, tool, layout) &&
                        free({ temple: { cell, level: tool, playerId } })
                )
            )
        }
        if (tool === 'found') {
            return new Set(
                LAND_CELLS.filter(
                    (cell) =>
                        state.canFound(playerId, cell, layout) &&
                        free(state.foundingChange(playerId, cell, layout))
                )
            )
        }
        if (tool === 'canal') return this.canalTargets()
        if (tool === 'bridge') {
            return new Set(
                [...layout.canals].filter((cell) =>
                    AXES.some((axis) => state.canBuildBridge(cell, axis, layout))
                )
            )
        }
        const moving = this.chosenCell
        if (moving === undefined) {
            return new Set(
                state.bridges
                    .filter((bridge) => !layout.pillis.has(bridge.cell))
                    .map((bridge) => bridge.cell)
            )
        }
        return new Set(
            [...layout.canals].filter((cell) =>
                AXES.some(
                    (axis) =>
                        state.canMoveBridge(moving, cell, axis, layout) &&
                        free({ bridge: { from: moving, to: { cell, axis } } })
                )
            )
        )
    })

    // A bridge whose canal takes it either way waits for the player to choose.
    axisChoices: readonly Axis[] = $derived.by(() => {
        const state = this.gameState
        if (this.tool === 'bridge' && this.chosenCell !== undefined) {
            const cell = this.chosenCell
            return AXES.filter((axis) => state.canBuildBridge(cell, axis, this.layout))
        }
        if (
            this.tool === 'moveBridge' &&
            this.chosenCell !== undefined &&
            this.chosenDestination !== undefined
        ) {
            const bridgeCell = this.chosenCell
            const cell = this.chosenDestination
            return AXES.filter((axis) => state.canMoveBridge(bridgeCell, cell, axis, this.layout))
        }
        return []
    })

    // The district a picked-up temple can go anywhere free in: the Pilli Mexica's.
    templeDistrict: readonly Cell[] = $derived(
        typeof this.tool === 'number' && this.me !== undefined
            ? (this.gameState.pilliDistrict(this.me, this.layout) ?? [])
            : []
    )

    // The ways a bridge could run on a canal square the picked-up bridge can go to.
    spanAxes(cell: Cell): readonly Axis[] {
        const state = this.gameState
        if (this.tool === 'bridge') {
            return AXES.filter((axis) => state.canBuildBridge(cell, axis, this.layout))
        }
        if (this.tool === 'moveBridge' && this.chosenCell !== undefined) {
            const bridgeCell = this.chosenCell
            return AXES.filter((axis) => state.canMoveBridge(bridgeCell, cell, axis, this.layout))
        }
        return []
    }

    private canAct(type: ActionType): boolean {
        return !this.isViewingHistory && this.isMyTurn && this.validActionTypes.includes(type)
    }

    // Whether the chosen square can take a single canal, which it cannot once the single tiles
    // are all on the board.
    get canDigChosenAlone(): boolean {
        const chosen = this.chosenCell
        return this.tool === 'canal' && chosen !== undefined && this.targets.has(chosen)
    }

    private diggable: readonly Cell[] = $derived(
        LAND_CELLS.filter((cell) => this.gameState.canDigAt(cell, this.layout))
    )

    private everyoneFreeAfter = $derived(
        this.me === undefined ? () => false : this.gameState.everyoneFreeAfter(this.me)
    )

    // The spaces that finish a double canal begun at `first`.
    private canalSeconds(first: Cell): Cell[] {
        if (this.gameState.doubleCanalsLeft() === 0) return []
        return this.diggable.filter(
            (cell) => areAdjacent(first, cell) && this.everyoneFreeAfter({ dug: [first, cell] })
        )
    }

    // Whether a double canal fits anywhere; where none does, the first space chosen is dug alone.
    canDigDouble: boolean = $derived(
        this.isActing && this.diggable.some((cell) => this.canalSeconds(cell).length > 0)
    )

    private canalTargets(): Set<Cell> {
        const first = this.chosenCell
        const alone = (cell: Cell) =>
            this.gameState.singleCanalsLeft() > 0 && this.everyoneFreeAfter({ dug: [cell] })
        if (first !== undefined) {
            const seconds = this.canalSeconds(first)
            return new Set(alone(first) ? [first, ...seconds] : seconds)
        }
        return new Set(
            this.diggable.filter((cell) => alone(cell) || this.canalSeconds(cell).length > 0)
        )
    }

    pickTool(tool: Tool) {
        if (this.updatingVisibleState || !this.isActing) return
        this.select(this.tool === tool ? {} : setMexicaSelection({}, 'tool', tool))
    }

    // Tapping where there is nothing to choose lets go of what was picked up.
    letGo() {
        if (this.updatingVisibleState || this.tool === undefined) return
        this.select({})
    }

    async chooseCell(cell: Cell) {
        if (this.updatingVisibleState) return
        if (this.canChooseStart) {
            if (this.startCells.has(cell)) {
                await this.act(this.createPlayerAction(ChooseStart, { cell }))
            }
            return
        }
        const tool = this.tool
        if (tool === undefined) {
            if (this.moves.has(cell)) {
                await this.act(this.createPlayerAction(MovePilli, { to: cell }))
            }
            return
        }
        if (!this.targets.has(cell)) {
            // Tapping the canal's first square again with no single tile left lets go of it alone.
            if (tool === 'canal' && cell === this.chosenCell) {
                this.select(setMexicaSelection(this.ownSelection, 'cell', undefined))
            } else {
                this.letGo()
            }
            return
        }
        if (typeof tool === 'number') {
            await this.act(this.createPlayerAction(BuildTemple, { cell, level: tool }))
        } else if (tool === 'found') {
            await this.act(this.createPlayerAction(FoundDistrict, { cell }))
        } else if (tool === 'canal') {
            await this.chooseCanalCell(cell)
        } else if (tool === 'bridge') {
            await this.chooseBridgeCell(cell)
        } else {
            await this.chooseMovedBridgeCell(cell)
        }
    }

    private async chooseCanalCell(cell: Cell) {
        const first = this.chosenCell
        if (first === undefined) {
            if (this.canalSeconds(cell).length === 0) {
                await this.digCanal([cell])
                return
            }
            this.select(setMexicaSelection(this.ownSelection, 'cell', cell))
            return
        }
        await this.digCanal(first === cell ? [cell] : [first, cell])
    }

    async digCanal(cells: Cell[]) {
        if (this.updatingVisibleState) return
        await this.act(this.createPlayerAction(DigCanal, { cells }))
    }

    // The canal tool stays picked after a dig, a redone one included, while another can be dug, as
    // players often dig several; it goes on a tap off the marks, another tool or the canal button.
    private canDigAnother(): boolean {
        const after = this.incomingGameState
        return (
            after !== undefined &&
            this.me !== undefined &&
            after.apAvailable(this.me) >= 1 &&
            after.canalTilesLeft() >= 1
        )
    }

    private async chooseBridgeCell(cell: Cell) {
        const axes = AXES.filter((axis) => this.gameState.canBuildBridge(cell, axis))
        if (axes.length === 1) {
            await this.act(this.createPlayerAction(BuildBridge, { cell, axis: axes[0] }))
            return
        }
        this.select(setMexicaSelection(this.ownSelection, 'cell', cell))
    }

    private async chooseMovedBridgeCell(cell: Cell) {
        const moving = this.chosenCell
        if (moving === undefined) {
            this.select(setMexicaSelection(this.ownSelection, 'cell', cell))
            return
        }
        const axes = AXES.filter((axis) => this.gameState.canMoveBridge(moving, cell, axis))
        if (axes.length === 1) {
            await this.act(
                this.createPlayerAction(MoveBridge, { bridgeCell: moving, cell, axis: axes[0] })
            )
            return
        }
        this.select(setMexicaSelection(this.ownSelection, 'destination', cell))
    }

    async chooseAxis(axis: Axis) {
        if (this.updatingVisibleState || !this.axisChoices.includes(axis)) return
        if (this.tool === 'bridge' && this.chosenCell !== undefined) {
            await this.act(this.createPlayerAction(BuildBridge, { cell: this.chosenCell, axis }))
        } else if (this.chosenCell !== undefined && this.chosenDestination !== undefined) {
            const bridgeCell = this.chosenCell
            const cell = this.chosenDestination
            await this.act(this.createPlayerAction(MoveBridge, { bridgeCell, cell, axis }))
        }
    }

    async takeToken() {
        if (this.updatingVisibleState || !this.canTakeToken) return
        await this.act(this.createPlayerAction(TakeToken, {}))
    }

    async endTurn() {
        if (this.updatingVisibleState || !this.canEndTurn) return
        await this.act(this.createPlayerAction(EndTurn, {}))
    }

    private async act(action: GameAction) {
        await this.spendSelection(this.applyAction(action))
    }

    // What is picked up as an action is taken is spent until the action is shown, which clears it.
    // An action refused before it is shown leaves the selection as it was.
    private async spendSelection(applying: Promise<void>) {
        this.spent = this.tool !== undefined && this.updatingVisibleState
        await applying
    }

    private select(selection: MexicaSelection) {
        this.spent = false
        this.selection = selection
        this.selectionOwner = this.myPlayer?.id
    }
}
