import {
    GameSession,
    getStagedSelectionValue,
    setStagedSelectionValue,
    undoableStagedSelection,
    type PresentedTransition,
    type TitlePreferences
} from '@tabletop/frontend-components'
import { assertExists, Color } from '@tabletop/common'
import {
    ActionType,
    DrawLine,
    HydratedStreetcarBoard,
    RemoveHouse,
    TOWN,
    StreetcarPreferenceDefinition,
    type BoardStyle,
    type Building,
    type Cell,
    type EdgeId,
    type House,
    type HydratedStreetcarGameState,
    type Score,
    type StreetcarGameState,
    type StreetcarPreferences
} from '@tabletop/streetcar-suburb'
import { boardView, type BoardView } from '$lib/board/view.js'
import {
    StreetcarStageOrder,
    type StreetcarSelection,
    type StreetcarSelectionValues
} from './stagedSelection.js'
import { turnRestart, type TurnRestart } from './turnRestart.js'

export type MoveInterrupter = {
    interrupt(): void
    abandon(): void
}

// What taking a house would do: the buildings that go up, and the houses beside them, which are
// settled by it.
export type RemovalPreview = { built: Building[]; settled: House[] }

type SessionOptions = ConstructorParameters<
    typeof GameSession<StreetcarGameState, HydratedStreetcarGameState>
>[0]

const LINE_NAMES: Partial<Record<Color, string>> = { [Color.Red]: 'Red', [Color.Purple]: 'Purple' }

export class StreetcarGameSession extends GameSession<
    StreetcarGameState,
    HydratedStreetcarGameState
> {
    moveInterrupter: MoveInterrupter | undefined

    readonly preferences: TitlePreferences<typeof StreetcarPreferences> = this.createPreferences(
        StreetcarPreferenceDefinition
    )

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection<StreetcarSelectionValues>(
                StreetcarStageOrder,
                () => (this.pickedCell === undefined ? {} : this.selection),
                (selection) => (this.selection = selection)
            )
        )
    }

    showCoordinates: boolean = $derived(this.preferences.values.showCoordinates)
    topDownView: boolean = $derived(this.preferences.values.topDownView)
    boardStyle: BoardStyle = $derived(this.preferences.values.boardStyle)
    linesThroughBuildings: boolean = $derived(this.preferences.values.linesThroughBuildings)
    pyramids: boolean = $derived(this.preferences.values.pyramids)
    numbersOnBuildings: boolean = $derived(this.preferences.values.numbersOnBuildings)
    view: BoardView = $derived(boardView(this.topDownView))

    // Each preference changes what the board draws, so a move in flight lands first.
    toggleCoordinates() {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ showCoordinates: !this.showCoordinates })
    }

    toggleTopDownView() {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ topDownView: !this.topDownView })
    }

    toggleLinesThroughBuildings() {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ linesThroughBuildings: !this.linesThroughBuildings })
    }

    togglePyramids() {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ pyramids: !this.pyramids })
    }

    toggleNumbersOnBuildings() {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ numbersOnBuildings: !this.numbersOnBuildings })
    }

    // Whether the building's cubes stand in a pyramid rather than one on another.
    inPyramid(building: Building): boolean {
        return this.pyramids && building.height === 3
    }

    setBoardStyle(style: BoardStyle) {
        if (style === this.boardStyle) return
        this.moveInterrupter?.interrupt()
        this.preferences.set({ boardStyle: style })
    }

    canDraw = $derived(this.canAct(ActionType.DrawLine))
    canRemove = $derived(this.canAct(ActionType.RemoveHouse))

    drawableEdges: ReadonlySet<EdgeId> = $derived(
        this.canDraw && this.myPlayer
            ? new Set(this.gameState.drawableEdges(this.myPlayer.id))
            : new Set()
    )

    // While the player lays lines, the free streets closed to them: those that meet the other
    // player's lines.
    closedEdges: readonly EdgeId[] = $derived.by(() => {
        const player = this.canDraw ? this.myPlayer : undefined
        if (player === undefined) return []
        return [...TOWN.sides.keys()].filter(
            (edge) =>
                this.gameState.lineOwner(edge) === undefined &&
                !this.gameState.mayDraw(player.id, edge)
        )
    })

    removableCells: ReadonlySet<Cell> = $derived(
        this.canRemove
            ? new Set(this.gameState.board.removableHouses().map((house) => house.cell))
            : new Set()
    )

    // The first line of the turn, once drawn: the second must share a corner with it.
    turnLines: readonly EdgeId[] = $derived(this.gameState.drawn)

    private canAct(type: ActionType): boolean {
        return !this.isViewingHistory && this.isMyTurn && this.validActionTypes.includes(type)
    }

    colorOf(playerId: string): Color {
        return this.gameState.getPlayerState(playerId).color
    }

    lineName(playerId: string): string {
        const color = this.colorOf(playerId)
        const name = LINE_NAMES[color]
        assertExists(name, `No streetcar company has the colour ${color}`)
        return name
    }

    score(playerId: string): Score {
        return this.gameState.score(playerId)
    }

    previewRemoval(cell: Cell): RemovalPreview | undefined {
        if (!this.removableCells.has(cell)) return undefined
        const board = new HydratedStreetcarBoard(structuredClone(this.gameState.board.dehydrate()))
        const free = board.removableHouses()
        const { house, built } = board.removeHouse(cell)
        const stillFree = new Set(board.removableHouses().map(({ id }) => id))
        const settled = free.filter(({ id }) => id !== house.id && !stillFree.has(id))
        return { built, settled }
    }

    // The house a first tap has picked, whose taking the board shows until a second takes it.
    private selection: StreetcarSelection = $state({})
    pickedCell: Cell | undefined = $derived.by(() => {
        const cell = getStagedSelectionValue<StreetcarSelectionValues, 'house'>(
            this.selection,
            'house'
        )
        return cell !== undefined && this.removableCells.has(cell) ? cell : undefined
    })

    pickHouse(cell: Cell | undefined) {
        if (this.updatingVisibleState) return
        this.selection =
            cell === undefined || !this.removableCells.has(cell)
                ? {}
                : setStagedSelectionValue<StreetcarSelectionValues, 'house'>(
                      this.selection,
                      StreetcarStageOrder,
                      'house',
                      cell,
                      'manual'
                  )
    }

    turnRestart: TurnRestart | undefined = $derived.by(() => {
        const latest = this.undoableAction
        if (this.isViewingHistory || latest?.playerId !== this.myPlayer?.id) return undefined
        const reach = this.actions.length - this.undoableActions({ stopAtReveal: false }).length
        return turnRestart(this.actions, reach, latest)
    })

    async restartTurn() {
        const target = this.turnRestart?.target
        if (target === undefined || this.busy) return
        await this.undoCommittedAction(target)
    }

    get presentingState(): HydratedStreetcarGameState | undefined {
        return this.incomingGameState
    }

    override beforeNewState({ kind }: PresentedTransition): void {
        if (kind === 'view-switch') this.moveInterrupter?.abandon()
    }

    // Once an action is played, its motion runs on the state it started from, whose choices still
    // show as they fade; taps on them do nothing until the new state lands.
    async drawLine(edge: EdgeId) {
        if (this.updatingVisibleState || !this.drawableEdges.has(edge)) return
        await this.applyAction(this.createPlayerAction(DrawLine, { edge }))
    }

    async removeHouse(cell: Cell) {
        if (this.updatingVisibleState || !this.removableCells.has(cell)) return
        await this.applyAction(this.createPlayerAction(RemoveHouse, { cell }))
    }
}
