import {
    GameSession,
    undoableStagedSelection,
    type PresentedTransition,
    type TitlePreferences
} from '@tabletop/frontend-components'
import { Color, type GameAction } from '@tabletop/common'
import {
    ActionType,
    AmazonsPreferenceDefinition,
    isMoveAmazon,
    MoveAmazon,
    ShootArrow,
    SwapColors,
    type Amazon,
    type AmazonColor,
    type AmazonId,
    type AmazonsGameState,
    type AmazonsPreferences,
    type HydratedAmazonsGameState,
    type Square
} from '@tabletop/amazons'
import { AmazonsStageOrder, setAmazonsSelection, type AmazonsSelection } from './stagedSelection.js'
import { quarterTurnsOf, type QuarterTurns } from '$lib/board/view.js'

// Lets the session stop the move the board animator is playing.
export type MoveInterrupter = {
    // Lands the move at once; the rest of its replay still plays.
    interrupt(): void
    // Lands it and drops the rest of its replay: another state is being shown.
    abandon(): void
}

type SessionOptions = ConstructorParameters<
    typeof GameSession<AmazonsGameState, HydratedAmazonsGameState>
>[0]

export class AmazonsGameSession extends GameSession<AmazonsGameState, HydratedAmazonsGameState> {
    selection: AmazonsSelection = $state({})
    // Anyone but the selection's owner, as the harness's Non-active view can be after an Undo,
    // sees none of it, and Undo passes it by.
    private selectionOwner: string | undefined = $state()
    private ownSelection: AmazonsSelection = $derived(
        this.selectionOwner !== undefined && this.selectionOwner === this.myPlayer?.id
            ? this.selection
            : {}
    )
    // The move your own Undo takes back, whose amazon is chosen again as it lands.
    private undoingMove: MoveAmazon | undefined
    moveInterrupter: MoveInterrupter | undefined

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                AmazonsStageOrder,
                () => this.ownSelection,
                (selection) => this.select(selection)
            )
        )
    }

    readonly preferences: TitlePreferences<typeof AmazonsPreferences> = this.createPreferences(
        AmazonsPreferenceDefinition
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

    // How far the board is turned clockwise from White's side, a quarter at a time.
    quarterTurns: QuarterTurns = $derived(quarterTurnsOf(this.preferences.values.quarterTurns))

    // A quarter turn clockwise, or anticlockwise with `way` -1.
    turnBoard(way: 1 | -1 = 1) {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ quarterTurns: (this.quarterTurns + way + 4) % 4 })
    }

    // Each side's sealed regions tinted on the board.
    showTerritory: boolean = $derived(this.preferences.values.showTerritory)

    toggleTerritory() {
        this.preferences.set({ showTerritory: !this.showTerritory })
    }

    // A badge by each amazon with the empty squares she can still reach.
    showRoom: boolean = $derived(this.preferences.values.showRoom)

    toggleRoom() {
        this.preferences.set({ showRoom: !this.showRoom })
    }

    // The arrows' red dust over the craters they leave.
    redDust: boolean = $derived(this.preferences.values.redDust)

    toggleRedDust() {
        this.preferences.set({ redDust: !this.redDust })
    }

    canMove = $derived(this.canAct(ActionType.MoveAmazon))
    canShoot = $derived(this.canAct(ActionType.ShootArrow))
    canSwap = $derived(this.canAct(ActionType.SwapColors))

    private myColor: AmazonColor | undefined = $derived(
        this.myPlayer ? this.gameState.colorOf(this.myPlayer.id) : undefined
    )

    movable: Amazon[] = $derived(
        this.canMove && this.myColor !== undefined
            ? this.gameState.board.movableAmazons(this.myColor)
            : []
    )

    chosen: Amazon | undefined = $derived(
        this.movable.find((amazon) => amazon.id === this.ownSelection.amazon?.value)
    )

    destinations: ReadonlySet<Square> = $derived(
        new Set(this.chosen ? this.gameState.board.reachFrom(this.chosen.square) : [])
    )

    shooter: Amazon | undefined = $derived(
        this.canShoot && this.gameState.shooterId !== undefined
            ? this.gameState.board.amazon(this.gameState.shooterId)
            : undefined
    )

    targets: ReadonlySet<Square> = $derived(
        new Set(this.shooter ? this.gameState.board.reachFrom(this.shooter.square) : [])
    )

    private canAct(type: ActionType): boolean {
        return !this.isViewingHistory && this.isMyTurn && this.validActionTypes.includes(type)
    }

    // Once an action is played, its motion runs on the state it started from, whose choices still
    // show as they fade; taps on them do nothing until the new state lands.
    private get moving(): boolean {
        return this.updatingVisibleState
    }

    colorOf(playerId: string): AmazonColor {
        return this.gameState.colorOf(playerId)
    }

    playerOf(color: AmazonColor): string {
        return this.gameState.playerWith(color)
    }

    colorName(color: AmazonColor): string {
        return color === Color.White ? 'White' : 'Black'
    }

    override willUndo(action: GameAction): void {
        this.undoingMove = isMoveAmazon(action) ? action : undefined
    }

    get presentingState(): HydratedAmazonsGameState | undefined {
        return this.incomingGameState
    }

    // The move your own Undo takes back from `to`, whose amazon is chosen again. None when the
    // view passes to the other player as the Undo lands, as the harness's Non-active view does.
    restagedMove(to: Pick<AmazonsGameState, 'actionCount'>): MoveAmazon | undefined {
        const move = this.undoingMove
        if (move === undefined || move.index !== to.actionCount) return undefined
        return this.isViewingAsNonActivePlayer ? undefined : move
    }

    // Undoing your move sends the amazon home and leaves her chosen; the next Undo lets her go.
    override beforeNewState({ kind }: PresentedTransition): void {
        if (kind === 'view-switch') this.moveInterrupter?.abandon()
        const incoming = this.presentingState
        const move = kind === 'undo' && incoming ? this.restagedMove(incoming) : undefined
        if (move) {
            this.selection = setAmazonsSelection({}, 'amazon', move.amazonId)
            this.selectionOwner = move.playerId
        }
        this.undoingMove = undefined
    }

    // Tapping where there is nothing to choose lets go of a chosen amazon.
    letGo() {
        if (this.moving || this.chosen === undefined) return
        this.select(setAmazonsSelection(this.ownSelection, 'amazon', undefined))
    }

    isMovable(id: AmazonId): boolean {
        return this.movable.some((amazon) => amazon.id === id)
    }

    chooseAmazon(id: AmazonId) {
        if (this.moving || !this.isMovable(id)) return
        const same = this.chosen?.id === id
        this.select(setAmazonsSelection(this.ownSelection, 'amazon', same ? undefined : id))
    }

    // A square tapped: a destination for the chosen amazon, a target for the arrow, or an amazon
    // of yours to choose.
    async chooseSquare(square: Square) {
        if (this.moving) return
        if (this.chosen && this.destinations.has(square)) {
            await this.applyAction(
                this.createPlayerAction(MoveAmazon, { amazonId: this.chosen.id, to: square })
            )
            return
        }
        if (this.shooter && this.targets.has(square)) {
            await this.applyAction(this.createPlayerAction(ShootArrow, { to: square }))
            return
        }
        const amazon = this.gameState.board.amazonAt(square)
        if (amazon !== undefined && this.isMovable(amazon.id)) this.chooseAmazon(amazon.id)
        else this.letGo()
    }

    async swapColors() {
        if (this.moving || !this.canSwap) return
        await this.applyAction(this.createPlayerAction(SwapColors, {}))
    }

    private select(selection: AmazonsSelection) {
        this.selection = selection
        this.selectionOwner = this.myPlayer?.id
    }
}
