import {
    GameSession,
    undoableStagedSelection,
    type PresentedTransition,
    type TitlePreferences
} from '@tabletop/frontend-components'
import { Color, type GameAction } from '@tabletop/common'
import {
    ActionType,
    CellShape,
    isMovePiece,
    isPushPillar,
    KingsValleyPreferenceDefinition,
    MovePiece,
    PushPillar,
    type BoardStyle,
    type Cell,
    type HydratedKingsValleyGameState,
    type KingsValleyGameState,
    type KingsValleyPreferences,
    type Piece,
    type Pillar,
    type Side,
    type Slide
} from '@tabletop/kings-valley'
import {
    KingsValleyStageOrder,
    setKingsValleySelection,
    type KingsValleySelection
} from './stagedSelection.js'
import { boardView, type BoardView } from '$lib/board/view.js'
import { boardStylesOf } from '$lib/board/looks.js'
import type { Seating } from '$lib/history/historyEntries.js'

// Lets the session stop the move the board animator is playing.
export type MoveInterrupter = {
    // Lands the move at once; the rest of its replay still plays.
    interrupt(): void
    // Lands it and drops the rest of its replay: another state is being shown.
    abandon(): void
}

type SessionOptions = ConstructorParameters<
    typeof GameSession<KingsValleyGameState, HydratedKingsValleyGameState>
>[0]

const SIDE_NAMES: Record<Side, string> = { [Color.White]: 'Stag', [Color.Black]: 'Dragon' }

export class KingsValleyGameSession extends GameSession<
    KingsValleyGameState,
    HydratedKingsValleyGameState
> {
    selection: KingsValleySelection = $state({})
    // Anyone but the selection's owner, as the harness's Non-active view can be after an Undo,
    // sees none of it, and Undo passes it by.
    private selectionOwner: string | undefined = $state()
    private ownSelection: KingsValleySelection = $derived(
        this.selectionOwner !== undefined && this.selectionOwner === this.myPlayer?.id
            ? this.selection
            : {}
    )
    // The move or push your own Undo takes back, whose piece or pillar is chosen again as it
    // lands.
    private undoing: MovePiece | PushPillar | undefined
    moveInterrupter: MoveInterrupter | undefined

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                KingsValleyStageOrder,
                () => this.ownSelection,
                (selection) => this.select(selection)
            )
        )
    }

    readonly preferences: TitlePreferences<typeof KingsValleyPreferences> = this.createPreferences(
        KingsValleyPreferenceDefinition
    )

    showCoordinates: boolean = $derived(this.preferences.values.showCoordinates)

    // The coordinates take room round the board, so the move in flight lands first.
    toggleCoordinates() {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ showCoordinates: !this.showCoordinates })
    }

    // The board seen from straight above rather than from the near side of the table.
    flatBoard: boolean = $derived(this.preferences.values.flatBoard)

    toggleFlatBoard() {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ flatBoard: !this.flatBoard })
    }

    // A player sees the board from their own side; a spectator or a hotseat table from the light
    // side. The preference turns it round from there.
    private seenFromDark: boolean = $derived.by(() => {
        const player = this.myPrimaryPlayer
        if (this.primaryGame.hotseat || player === undefined) return false
        return this.gameState.players.some(
            (seat) => seat.playerId === player.id && seat.color === Color.Black
        )
    })

    turned: boolean = $derived(this.seenFromDark !== this.preferences.values.turned)

    turnBoard() {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ turned: !this.preferences.values.turned })
    }

    // The hex board stood up as a diamond, which other boards ignore.
    uprightBoard: boolean = $derived(this.preferences.values.uprightHex)

    toggleUprightBoard() {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ uprightHex: !this.uprightBoard })
    }

    // The board's ground, as chosen for this shape of board where it may be chosen; the next
    // style it would switch to, if any.
    boardStyles: readonly BoardStyle[] = $derived(boardStylesOf(this.gameState.board.layout))
    private readonly styleKey = $derived(
        this.gameState.board.geometry.shape === CellShape.Hex ? 'hexBoard' : 'squareBoard'
    )
    boardStyle: BoardStyle = $derived.by(() => {
        const chosen = this.preferences.values[this.styleKey]
        return this.boardStyles.includes(chosen) ? chosen : this.boardStyles[0]
    })
    otherBoardStyle: BoardStyle | undefined = $derived(
        this.boardStyles.length > 1
            ? this.boardStyles[
                  (this.boardStyles.indexOf(this.boardStyle) + 1) % this.boardStyles.length
              ]
            : undefined
    )

    // The new ground may still be decoding, and the board holds its pieces back until it is, so a
    // move in flight lands at once rather than playing on pieces about to be drawn again.
    nextBoardStyle() {
        if (this.otherBoardStyle === undefined) return
        this.moveInterrupter?.interrupt()
        this.preferences.set({ [this.styleKey]: this.otherBoardStyle })
    }

    view: BoardView = $derived(
        boardView(
            this.gameState.board.layout,
            this.flatBoard,
            this.turned,
            this.uprightBoard,
            this.boardStyle
        )
    )

    canMove = $derived(this.canAct(ActionType.MovePiece))
    canPush = $derived(this.canAct(ActionType.PushPillar))

    // Each piece the viewer may move now, with its slides.
    private moves: ReadonlyMap<number, Slide[]> = $derived(
        this.canMove && this.myPlayer ? this.gameState.movesFor(this.myPlayer.id) : new Map()
    )

    // Each pillar the viewer may push now, with where to.
    private pushes: ReadonlyMap<number, Cell[]> = $derived(
        this.canPush && this.myPlayer ? this.gameState.pushesFor(this.myPlayer.id) : new Map()
    )

    movable: Piece[] = $derived(
        this.gameState.board.pieces.filter((piece) => this.moves.has(piece.id))
    )

    pushable: Pillar[] = $derived(
        this.gameState.board.pillars.filter((pillar) => this.pushes.has(pillar.id))
    )

    chosenPiece: Piece | undefined = $derived(
        this.movable.find((piece) => piece.cell === this.ownSelection.cell?.value)
    )

    chosenPillar: Pillar | undefined = $derived(
        this.pushable.find((pillar) => pillar.cell === this.ownSelection.cell?.value)
    )

    // Where the chosen piece may slide to, by where it stops.
    slides: ReadonlyMap<Cell, Slide> = $derived(
        new Map(
            (this.chosenPiece ? (this.moves.get(this.chosenPiece.id) ?? []) : []).map((slide) => [
                slide.to,
                slide
            ])
        )
    )

    // Where the chosen pillar may be pushed to.
    pushTargets: ReadonlySet<Cell> = $derived(
        new Set(this.chosenPillar ? (this.pushes.get(this.chosenPillar.id) ?? []) : [])
    )

    private canAct(type: ActionType): boolean {
        return !this.isViewingHistory && this.isMyTurn && this.validActionTypes.includes(type)
    }

    // Once an action is played, its motion runs on the state it started from, whose choices still
    // show as they fade; taps on them do nothing until the new state lands.
    private get moving(): boolean {
        return this.updatingVisibleState
    }

    sideOf(playerId: string): Side {
        return this.gameState.sideOf(playerId)
    }

    sideName(side: Side): string {
        return SIDE_NAMES[side]
    }

    // Which pieces are kings and who plays which side, for reading the history.
    seating: Seating = $derived({
        piecesPerSide: this.gameState.board.piecesPerSide,
        sideOf: (playerId: string) => this.gameState.sideOf(playerId)
    })

    moonsOf(playerId: string): number {
        return this.gameState.moonsOf(playerId)
    }

    override willUndo(action: GameAction): void {
        this.undoing = isMovePiece(action) || isPushPillar(action) ? action : undefined
    }

    get presentingState(): HydratedKingsValleyGameState | undefined {
        return this.incomingGameState
    }

    // The move your own Undo takes back from `to`, whose piece or pillar is chosen again. None
    // when the view passes to the other player as the Undo lands, as the harness's Non-active
    // view does.
    restagedAction(
        to: Pick<KingsValleyGameState, 'actionCount'>
    ): MovePiece | PushPillar | undefined {
        const action = this.undoing
        if (action === undefined || action.index !== to.actionCount) return undefined
        return this.isViewingAsNonActivePlayer ? undefined : action
    }

    // Undoing your move sends the piece back and leaves it chosen; the next Undo lets it go.
    override beforeNewState({ kind }: PresentedTransition): void {
        if (kind === 'view-switch') this.moveInterrupter?.abandon()
        const incoming = this.presentingState
        const action = kind === 'undo' && incoming ? this.restagedAction(incoming) : undefined
        if (action?.metadata) {
            this.selection = setKingsValleySelection({}, 'cell', action.metadata.from)
            this.selectionOwner = action.playerId
        }
        this.undoing = undefined
    }

    // Tapping where there is nothing to choose lets go of a chosen piece or pillar.
    letGo() {
        if (this.moving || this.ownSelection.cell === undefined) return
        this.select(setKingsValleySelection(this.ownSelection, 'cell', undefined))
    }

    isChoosable(cell: Cell): boolean {
        return (
            this.movable.some((piece) => piece.cell === cell) ||
            this.pushable.some((pillar) => pillar.cell === cell)
        )
    }

    // A cell tapped: where the chosen piece stops, where the chosen pillar goes, or a piece or
    // pillar to choose, or to let go when tapped again.
    async chooseCell(cell: Cell) {
        if (this.moving) return
        if (this.chosenPiece && this.slides.has(cell)) {
            await this.applyAction(
                this.createPlayerAction(MovePiece, { pieceId: this.chosenPiece.id, to: cell })
            )
            return
        }
        if (this.chosenPillar && this.pushTargets.has(cell)) {
            await this.applyAction(
                this.createPlayerAction(PushPillar, { pillarId: this.chosenPillar.id, to: cell })
            )
            return
        }
        if (!this.isChoosable(cell)) {
            this.letGo()
            return
        }
        const same = this.ownSelection.cell?.value === cell
        this.select(setKingsValleySelection(this.ownSelection, 'cell', same ? undefined : cell))
    }

    private select(selection: KingsValleySelection) {
        this.selection = selection
        this.selectionOwner = this.myPlayer?.id
    }
}
