import {
    GameSession,
    undoableStagedSelection,
    type PresentedTransition,
    type TitlePreferences,
    type TransitionKind
} from '@tabletop/frontend-components'
import type { GameAction, OffsetCoordinates } from '@tabletop/common'
import {
    ActionType,
    isMoveStack,
    isPlacePiece,
    MoveStack,
    PlacedAs,
    PlacePiece,
    spaceKey,
    TakPreferenceDefinition,
    otherColor,
    komiFromConfig,
    takWarningFromConfig,
    type HydratedTakGameState,
    type PieceColor,
    type TakGameState,
    type TakPreferences
} from '@tabletop/tak'
import {
    addTap,
    choosePlacement,
    liftStack,
    restagedSelection,
    TakPlacementOrder,
    TakStageOrder,
    type TakPlacement,
    type TakSelection
} from './stagedSelection.js'
import type { ShownBoard } from '$lib/board/pieceLayout.js'
import { takSpaceOf } from '$lib/board/takCallout.js'
import { isTakMove, moveSpacesOf, type MoveSpaces } from '$lib/board/moveSpaces.js'
import {
    current,
    foldTaps,
    isComplete,
    nextTaps,
    planMove,
    stagedBoard,
    restageTaps,
    settleForced,
    tapsOf,
    type Hand,
    type MovePlan,
    type ShownStack,
    type Tap
} from '$lib/board/movePlan.js'

// Every title preference is a toggle on the board.
export type TakToggle = 'topDownView' | 'showCoordinates' | 'diagonal' | 'shapedPieces' | 'onPoints'

export function sameSpace(a: OffsetCoordinates, b: OffsetCoordinates): boolean {
    return a.col === b.col && a.row === b.row
}

// Lets the session land the move the board animator is playing.
export type MoveInterrupter = {
    interrupt(): void
    abandon(): void
    // Shows the pieces moving to where a change to the move being chosen leaves them.
    restage(change: () => void): void
}

type SessionOptions = ConstructorParameters<
    typeof GameSession<TakGameState, HydratedTakGameState>
>[0]

export class TakGameSession extends GameSession<TakGameState, HydratedTakGameState> {
    selection: TakSelection = $state({})
    // Anyone but the selection's owner, as the harness's Non-active view can be after an Undo,
    // sees none of it, and Undo passes it by.
    private selectionOwner: string | undefined = $state()
    private ownSelection: TakSelection = $derived(
        this.selectionOwner !== undefined && this.selectionOwner === this.myPlayer?.id
            ? this.selection
            : {}
    )
    // The move your own Undo takes back, which comes back lifted, all but its last drop made.
    private undoingMove: MoveStack | undefined
    // The kind your own Undo of a placement takes back, chosen again in the panel.
    private undoingPlacement: PlacedAs | undefined
    moveInterrupter: MoveInterrupter | undefined

    // What a placement puts down: a flat stone, unless a wall or capstone is chosen in the panel.
    // The choice is a staged selection, so Undo takes it back first, and any new state shown
    // clears it.
    placement: TakPlacement = $state({})
    placeAs: PlacedAs = $derived(this.placement.as?.value ?? PlacedAs.Flat)

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                TakStageOrder,
                () => this.ownSelection,
                (selection) => this.select(selection)
            )
        )
        this.localSelections.register(
            undoableStagedSelection(
                TakPlacementOrder,
                () => this.placement,
                (placement) => (this.placement = placement)
            )
        )
    }

    readonly preferences: TitlePreferences<typeof TakPreferences> =
        this.createPreferences(TakPreferenceDefinition)

    // Straight down rather than from the near side of the table.
    topDownView: boolean = $derived(this.preferences.values.topDownView)
    showCoordinates: boolean = $derived(this.preferences.values.showCoordinates)
    // The board turned a further eighth on the table, seen corner on: only from the near side, so
    // never with the view straight down.
    diagonal: boolean = $derived(this.preferences.values.diagonal && !this.topDownView)
    // Square stones unless a player would rather have the trapezoids and rounded stones.
    squarePieces: boolean = $derived(!this.preferences.values.shapedPieces)
    // Stones on the points where the lines cross, on a board a square smaller, rather than in the
    // squares.
    onPoints: boolean = $derived(this.preferences.values.onPoints)
    // Chosen with the game: a table that calls "Tak" warns both players.
    takWarning: boolean = $derived(takWarningFromConfig(this.game.config))

    // Quarter turns anticlockwise seen from above: each side of the table in turn.
    turns: number = $derived(this.preferences.values.turns)

    // A move's motion is laid out on the board it started on, so changing how the board is drawn
    // lands it first. Turns the board a quarter: anticlockwise seen from above for 1, clockwise
    // for -1.
    turnBoard(by: 1 | -1) {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ turns: (this.turns + by + 4) % 4 })
    }

    // Straight down and corner on each switch the other off.
    toggle(key: TakToggle) {
        this.moveInterrupter?.interrupt()
        const values: Record<TakToggle, boolean> = {
            ...this.preferences.values,
            diagonal: this.diagonal
        }
        const on = !values[key]
        this.preferences.set({
            [key]: on,
            ...(on && key === 'topDownView' ? { diagonal: false } : {}),
            ...(on && key === 'diagonal' ? { topDownView: false } : {})
        })
    }

    canPlace = $derived(this.canAct(ActionType.PlacePiece))
    canMove = $derived(this.canAct(ActionType.MoveStack))

    private canAct(type: ActionType): boolean {
        return !this.isViewingHistory && this.isMyTurn && this.validActionTypes.includes(type)
    }

    // The colour a placement puts down: the opponent's on each player's first turn.
    placingColor: PieceColor | undefined = $derived.by(() => {
        const playerId = this.myPlayer?.id
        if (!this.canPlace || playerId === undefined) return undefined
        return this.gameState.placedColor(playerId)
    })

    isOpening: boolean = $derived(this.gameState.isOpening())

    // The kinds this player can place now, with how many are left of each.
    placeChoices: { as: PlacedAs; left: number }[] = $derived.by(() => {
        const color = this.placingColor
        if (color === undefined) return []
        const reserve = this.gameState.board.reserve(color)
        const choices = [
            { as: PlacedAs.Flat, left: reserve.stones },
            { as: PlacedAs.Wall, left: reserve.stones },
            { as: PlacedAs.Capstone, left: reserve.capstones }
        ]
        return this.isOpening ? choices.slice(0, 1) : choices.filter((choice) => choice.left > 0)
    })

    // The kind a tap on an empty space places: the chosen one if it can be placed, else a flat.
    placing: PlacedAs | undefined = $derived.by(() => {
        if (this.placeChoices.length === 0) return undefined
        return this.placeChoices.some((choice) => choice.as === this.placeAs)
            ? this.placeAs
            : this.placeChoices[0].as
    })

    choosePlaceAs(as: PlacedAs) {
        this.placement = choosePlacement(this.placement, as)
    }

    color(playerId: string): PieceColor {
        return this.gameState.colorOf(playerId)
    }

    // The stacks the player may lift.
    movable: OffsetCoordinates[] = $derived.by(() => {
        const playerId = this.myPlayer?.id
        if (!this.canMove || playerId === undefined) return []
        return this.gameState.movableStacks(playerId)
    })

    movePlan: MovePlan | undefined = $derived.by(() => {
        const fromKey = this.ownSelection.from?.value
        if (fromKey === undefined || !this.canMove) return undefined
        const from = this.movable.find(
            (coords) => spaceKey(this.gameState.board.size, coords) === fromKey
        )
        if (from === undefined) return undefined
        return foldTaps(this.gameState.board, from, this.ownSelection.taps?.value ?? [])
    })

    // The board as shown: the game's, or as the move being chosen leaves it, with the hand.
    staged: { stacks: ShownStack[]; hand?: Hand } | undefined = $derived(
        this.movePlan ? stagedBoard(this.gameState.board, this.movePlan) : undefined
    )

    taps: Tap[] = $derived(this.movePlan ? nextTaps(this.gameState.board, this.movePlan) : [])

    // Where the hand is.
    handAt: OffsetCoordinates | undefined = $derived(
        this.movePlan ? current(this.movePlan) : undefined
    )

    // "Tak": the opponent of the player to move has a road one move away.
    takThreat: boolean = $derived(this.takThreatIn(this.gameState))

    // The space "Tak!" stands over: where the move that brought it left its piece on the road.
    takSpace: OffsetCoordinates | undefined = $derived.by(() => {
        if (!this.takThreat || this.isViewingHistory) return undefined
        const action = this.actions.at(-1)
        const mover = action?.playerId
        if (action === undefined || mover === undefined) return undefined
        if (this.gameState.activePlayerIds.includes(mover)) return undefined
        return takSpaceOf(this.gameState, action)
    })

    // The spaces of the action behind the state on screen, shaded on the board.
    lastMove: MoveSpaces | undefined = $derived.by(() => {
        const action = this.actions.at(-1)
        return isTakMove(action) ? moveSpacesOf(action) : undefined
    })

    takThreatIn(state: HydratedTakGameState): boolean {
        if (!this.takWarning || state.result !== undefined) return false
        const mover = state.activePlayerIds[0]
        if (mover === undefined) return false
        return state.threatensRoad(otherColor(state.colorOf(mover)))
    }

    komi: number = $derived(komiFromConfig(this.game.config))

    // Once a move is played its motion runs on the state it started from; taps wait for it.
    private get moving(): boolean {
        return this.updatingVisibleState
    }

    isEmptySpace(coords: OffsetCoordinates): boolean {
        return this.gameState.board.isEmpty(coords)
    }

    tapKind(coords: OffsetCoordinates): Tap['kind'] | 'lift' | 'place' | undefined {
        if (this.movePlan) return this.taps.find((tap) => sameSpace(tap.coords, coords))?.kind
        if (this.movable.some((space) => sameSpace(space, coords))) return 'lift'
        if (this.placing !== undefined && this.isEmptySpace(coords)) return 'place'
        return undefined
    }

    async chooseSpace(coords: OffsetCoordinates) {
        if (this.moving) return
        const kind = this.tapKind(coords)
        const size = this.gameState.board.size
        const key = spaceKey(size, coords)
        switch (kind) {
            case 'place': {
                const as = this.placing
                if (as === undefined) return
                await this.applyAction(this.createPlayerAction(PlacePiece, { coords, as }))
                return
            }
            case 'lift':
                this.select(liftStack(this.ownSelection, key))
                return
            case 'fewer': {
                if (this.movePlan && this.movePlan.carried <= 1) {
                    this.letGo()
                    return
                }
                this.select(addTap(this.ownSelection, key))
                return
            }
            case 'first':
            case 'here':
            case 'next':
            case 'along': {
                const selection = addTap(this.ownSelection, key)
                const plan = this.movePlan
                if (plan === undefined) return
                const board = this.gameState.board
                const next = settleForced(
                    board,
                    foldTaps(board, plan.from, selection.taps?.value ?? [])
                )
                if (isComplete(next)) {
                    // The hand stays where it is shown until the move plays: the last drop is
                    // the move's own motion.
                    const move = planMove(next)
                    await this.applyAction(
                        this.createPlayerAction(MoveStack, {
                            from: next.from,
                            direction: move.direction,
                            drops: move.drops
                        })
                    )
                    return
                }
                this.select(selection)
                return
            }
            default:
                this.letGo()
        }
    }

    // Tapping where there is nothing to choose puts the lifted stack back.
    letGo() {
        if (this.moving || this.movePlan === undefined) return
        this.select(liftStack(this.ownSelection, undefined))
    }

    override willUndo(action: GameAction): void {
        this.undoingMove = isMoveStack(action) ? action : undefined
        this.undoingPlacement = isPlacePiece(action) ? action.as : undefined
    }

    // The state being presented, as no more than its identity: nothing may show it before it is
    // published.
    get presenting(): object | undefined {
        return this.incomingGameState
    }

    // The move your own Undo takes back from `to`, with the taps that bring it back lifted, before
    // its last chosen drop. None when the view passes to the other player as the Undo lands.
    private restagedTaps(
        kind: TransitionKind,
        to: HydratedTakGameState
    ): { move: MoveStack; taps: number[] } | undefined {
        const move = this.undoingMove
        if (kind !== 'undo' || move === undefined || move.index !== to.actionCount) return undefined
        if (this.isViewingAsNonActivePlayer) return undefined
        const taps = tapsOf(to.board, move.from, { direction: move.direction, drops: move.drops })
        return { move, taps: restageTaps(to.board, move.from, taps) }
    }

    // The board your own Undo of a move lands on: the move lifted again.
    restagedBoard(kind: TransitionKind, to: HydratedTakGameState): ShownBoard | undefined {
        const restaged = this.restagedTaps(kind, to)
        if (restaged === undefined) return undefined
        return stagedBoard(to.board, foldTaps(to.board, restaged.move.from, restaged.taps))
    }

    // Undoing your move brings it back lifted, every drop made but the last, so Undo walks back
    // the way you came, one tap at a time. Undoing a wall or capstone chooses its kind again, a
    // stage the next Undo takes back.
    override beforeNewState({ kind }: PresentedTransition): void {
        if (kind === 'view-switch') this.moveInterrupter?.abandon()
        const incoming = this.incomingGameState
        const restaged = incoming ? this.restagedTaps(kind, incoming) : undefined
        const placement = this.undoingPlacement
        this.undoingMove = undefined
        this.undoingPlacement = undefined
        if (kind === 'undo' && placement !== undefined && !this.isViewingAsNonActivePlayer) {
            this.placement = choosePlacement({}, placement)
        }
        if (restaged === undefined || incoming === undefined) return
        this.selection = restagedSelection(
            spaceKey(incoming.board.size, restaged.move.from),
            restaged.taps
        )
        this.selectionOwner = restaged.move.playerId
    }

    private select(selection: TakSelection) {
        const change = () => {
            this.selection = selection
            this.selectionOwner = this.myPlayer?.id
        }
        if (this.moveInterrupter) this.moveInterrupter.restage(change)
        else change()
    }
}
