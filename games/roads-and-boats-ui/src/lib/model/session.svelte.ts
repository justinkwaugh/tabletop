import { MediaQuery } from 'svelte/reactivity'
import { GameEngine, type GameAction, type PlayerAction } from '@tabletop/common'
import {
    GameSession,
    undoableStagedSelection,
    type PlannedStep,
    type PresentedTransition
} from '@tabletop/frontend-components'
import {
    ActionType,
    HydratedRoadsAndBoatsGameState,
    MachineState,
    Phase,
    amongOthers,
    claimsAgainst,
    heldUpBy,
    holdersOf,
    isAtWork,
    isPaused,
    producersOn,
    simultaneousGroupId,
    tileOf,
    type Claims,
    type Holders,
    type HydratedRoadsAndBoatsPlayerState,
    type Land,
    type RoadsAndBoatsProjectedState,
    type TileId
} from '@tabletop/roads-and-boats'
import type { AidTab } from '$lib/aid/tabs.js'
import { BoardAnimator } from '$lib/animators/boardAnimator.svelte.js'
import { TurnHerald } from '$lib/animators/turnHerald.svelte.js'
import { turnYield, type Yielded } from '$lib/history/turnYield.js'
import { goesUntold, haltsHistory, sinceLastHalt } from '$lib/history/historyStops.js'
import { AuctionDesk } from './auctionDesk.svelte.js'
import { followUp, isArrival, type Afterwards } from './afterwards.js'
import { CargoDesk } from './cargoDesk.svelte.js'
import { ConstructionDesk } from './constructionDesk.svelte.js'
import { DroughtDesk } from './droughtDesk.svelte.js'
import { ExchangeDesk } from './exchangeDesk.svelte.js'
import { FloodDesk } from './floodDesk.svelte.js'
import { HomeDesk } from './homeDesk.svelte.js'
import { Kept } from './kept.svelte.js'
import { MapDesk } from './mapDesk.svelte.js'
import { MomentDesk } from './momentDesk.svelte.js'
import { MovementDesk } from './movementDesk.svelte.js'
import { OrderDesk } from './orderDesk.svelte.js'
import { isSetup, phaseOf, playerAtTable, turnOf } from './progress.js'
import { PlanDesk } from './planDesk.svelte.js'
import { PlantDesk } from './plantDesk.svelte.js'
import { ProductionDesk } from './productionDesk.svelte.js'
import { TradeDesk } from './tradeDesk.svelte.js'
import { WonderDesk } from './wonderDesk.svelte.js'
import type { Barred, UndoTable } from './playedAgain.js'
import { inHand, restaged } from './restaged.js'
import { sceneAside, sceneOf, type Scene } from './scene.js'
import { spoilerOf } from './spoiler.js'
import { transporterUndo, type TransporterUndo } from './transporterUndo.js'
import { turnRestart, type TurnRestart } from './turnRestart.js'
import { undoReach } from './undoReach.js'
import {
    STAGES,
    chooseStage,
    pushStage,
    reviseStage,
    type Crossing,
    type Selection,
    type SelectionValues,
    type Stage
} from './stagedSelection.js'

type SessionOptions = ConstructorParameters<
    typeof GameSession<RoadsAndBoatsProjectedState, HydratedRoadsAndBoatsGameState>
>[0]

// Bricks are laid one player after the other, also those that are planned while everybody is busy.
const IN_TURN: ReadonlySet<ActionType> = new Set([ActionType.BuyBrick, ActionType.PassWonder])

export type Submission = PlayerAction & { type: ActionType }

export class RoadsAndBoatsGameSession extends GameSession<
    RoadsAndBoatsProjectedState,
    HydratedRoadsAndBoatsGameState
> {
    me: HydratedRoadsAndBoatsPlayerState | undefined = $derived(this.myPlayerState)
    machineState: MachineState = $derived(this.gameState.machineState)
    land: Land = $derived(this.gameState.land())

    over: boolean = $derived(this.gameState.result !== undefined || this.gameCall !== undefined)
    acting: boolean = $derived.by(
        () =>
            !this.isViewingHistory &&
            !this.over &&
            this.isMyTurn &&
            this.me !== undefined &&
            this.gameState.activePlayerIds.includes(this.me.playerId)
    )

    inSetup: boolean = $derived(isSetup(this.gameState))
    turn: number = $derived(turnOf(this.gameState))

    working: Phase | undefined = $derived(
        this.acting &&
            this.machineState === MachineState.Working &&
            this.me !== undefined &&
            isAtWork(this.gameState, this.me)
            ? this.me.phase
            : undefined
    )

    phase: Phase = $derived.by(() => {
        const { gameState, machineState, me } = this
        const waitsForOrder =
            machineState === MachineState.SettingOrder ||
            (me !== undefined && isPaused(gameState, me.playerId))
        return phaseOf(gameState, waitsForOrder ? undefined : me?.playerId)
    })

    get nextAtTable(): string | undefined {
        return playerAtTable(this.incomingGameState ?? this.gameState)
    }

    private decisionOf(
        state: HydratedRoadsAndBoatsGameState,
        playerId: string | undefined,
        acting: boolean = playerId !== undefined && state.activePlayerIds.includes(playerId)
    ): string {
        const phase = state.players.find((player) => player.playerId === playerId)?.phase
        return [state.turn, state.machineState, playerId, phase, acting].join()
    }

    decision: string = $derived(this.decisionOf(this.gameState, this.me?.playerId, this.acting))
    private readonly stored = new Kept<Selection>(() => this.decision)
    private chosenNow: Selection = $derived(this.isViewingHistory ? {} : (this.stored.value ?? {}))
    selection: Selection = $derived.by(() => {
        const { held, later, ...rest } = this.chosenNow
        return {
            ...rest,
            ...(held && this.isHeldUp(held.value) ? { held } : {}),
            ...(later && !this.wonder.isOwnTurn ? { later } : {})
        }
    })

    readonly cargo: CargoDesk
    readonly plant: PlantDesk
    readonly production: ProductionDesk
    readonly movement: MovementDesk
    readonly construction: ConstructionDesk
    readonly wonder: WonderDesk
    readonly exchange: ExchangeDesk
    readonly home: HomeDesk
    readonly drought: DroughtDesk
    readonly flood: FloodDesk
    readonly auction: AuctionDesk
    readonly order: OrderDesk
    readonly planning: PlanDesk
    readonly trade: TradeDesk
    readonly map: MapDesk
    readonly past: MomentDesk
    readonly animator: BoardAnimator
    readonly herald: TurnHerald

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                STAGES,
                () => this.selection,
                (selection) => this.select(selection)
            )
        )
        this.cargo = new CargoDesk(this)
        this.plant = new PlantDesk(this)
        this.production = new ProductionDesk(this)
        this.movement = new MovementDesk(this)
        this.construction = new ConstructionDesk(this)
        this.wonder = new WonderDesk(this)
        this.exchange = new ExchangeDesk(this)
        this.home = new HomeDesk(this)
        this.drought = new DroughtDesk(this)
        this.flood = new FloodDesk(this)
        this.auction = new AuctionDesk(this)
        this.order = new OrderDesk(this)
        this.planning = new PlanDesk(this)
        this.trade = new TradeDesk(this)
        this.map = new MapDesk(this)
        this.past = new MomentDesk(this)
        this.animator = new BoardAnimator(this, this.map)
        this.herald = new TurnHerald(this)
    }

    // What others do at the same time leaves this player's own choices alone.
    protected override keepsLocalSelections({ kind }: PresentedTransition): boolean {
        return kind === 'undo'
            ? !this.isUndoing
            : kind === 'other-action' || kind === 'reconciliation'
    }

    private isUndoing = false

    override async undoCommittedAction(
        target?: GameAction,
        kept?: readonly GameAction[]
    ): Promise<void> {
        if (this.isUndoing) return
        this.isUndoing = true
        try {
            await this.planning.undoAndTellWhatWent(async () => {
                await super.undoCommittedAction(target, kept)
                await this.waitForVisibleTransitionSettled()
            })
        } finally {
            this.isUndoing = false
        }
    }

    // What the player's own Undo puts back in their hand, until a state other than an Undo's is
    // presented: a hosted Undo presents twice.
    private returning: { playerId: string; index: number; selection: Selection } | undefined

    override willUndo(action: GameAction): void {
        const { playerId, index } = action
        const selection = this.selectionAfterUndo(action)
        this.returning =
            selection && playerId !== undefined && index !== undefined
                ? { playerId, index, selection }
                : undefined
    }

    private selectionAfterUndo(action: GameAction): Selection | undefined {
        if (this.takenBack !== undefined) return inHand(this.takenBack)
        return action.id === this.undoableAction?.id ? restaged(action) : undefined
    }

    override shouldAutoStepAction(action: GameAction, next?: GameAction): boolean {
        if (haltsHistory(action)) return false
        return goesUntold(action) || super.shouldAutoStepAction(action, next)
    }

    latestStep: GameAction[] = $derived(
        sinceLastHalt(this.actions, (action, next) => this.shouldAutoStepAction(action, next))
    )

    yielded: Yielded | undefined = $derived(
        turnYield(this.actions, this.isViewingHistory ? undefined : this.me?.playerId)
    )

    private underWay: { actionId: string; afterwards: Afterwards } | undefined

    // A Redo comes without the desk that did it first, so the Action itself says how to go on.
    private afterwardsOf(actions: readonly GameAction[]): Afterwards | undefined {
        const { underWay, incomingGameState } = this
        this.underWay = undefined
        if (underWay && actions.some(({ id }) => id === underWay.actionId)) {
            return underWay.afterwards
        }
        const own = actions.findLast(({ playerId }) => playerId === this.me?.playerId)
        return own && incomingGameState ? followUp(own, incomingGameState) : undefined
    }

    private goOn(actions: readonly GameAction[]) {
        const afterwards = this.afterwardsOf(actions)
        if (!afterwards) return
        const { tile, hand, shore } = afterwards
        const looks = tile !== undefined && hand === undefined
        if (looks) this.looking.keep({ tile })
        else this.looking.forget()
        if (hand === undefined) this.cargo.forget()
        else {
            const rested = this.cargo.rests && this.cargo.hand?.id === hand
            this.cargo.keep(hand, { shore, rests: rested || actions.some(isArrival) })
        }
    }

    override beforeNewState(transition: PresentedTransition): void {
        const { incomingGameState: incoming } = this
        const { kind, actions, intent } = transition
        if (intent === 'silent') this.herald.dismiss()
        if (!this.keepsLocalSelections(transition)) this.past.close()
        if (kind === 'undo' && this.isUndoing) return this.goBack(incoming)
        this.returning = undefined
        if (kind === 'own-action') {
            this.planning.dismissTakenOut()
            this.goOn(actions)
        }
        if (['own-action', 'other-action', 'reconciliation', 'undo'].includes(kind)) {
            this.leaveDecision(incoming)
        }
    }

    private goBack(incoming: HydratedRoadsAndBoatsGameState | undefined) {
        const { returning } = this
        if (!incoming || !returning || incoming.actionCount < returning.index) return
        if (!incoming.activePlayerIds.includes(returning.playerId)) return
        this.stored.keep(returning.selection, this.decisionOf(incoming, returning.playerId))
        this.cargo.forget()
    }

    // The same decision can come again in a turn; what was chosen before must not come with it.
    private leaveDecision(incoming: HydratedRoadsAndBoatsGameState | undefined) {
        const playerId = this.me?.playerId
        if (
            !incoming ||
            this.decisionOf(incoming, playerId) === this.decisionOf(this.gameState, playerId)
        ) {
            return
        }
        this.stored.forget()
        this.looking.forget()
        this.cargo.forget()
    }

    private select(selection: Selection) {
        this.stored.keep(selection)
    }

    chosen<S extends Stage>(stage: S): SelectionValues[S] | undefined {
        return this.selection[stage]?.value
    }

    choose<S extends Stage>(stage: S, value: SelectionValues[S] | undefined) {
        if (this.busy) return
        this.select(chooseStage(this.selection, stage, value))
    }

    push<S extends Stage>(stage: S, value: SelectionValues[S]) {
        if (this.busy) return
        this.select(pushStage(this.selection, stage, value))
    }

    revise<S extends Stage>(stage: S, value: SelectionValues[S] | undefined) {
        if (this.busy) return
        this.select(reviseStage(this.selection, stage, value))
    }

    // A phone on its side, with the width for the desk beside the map and no height to spare.
    private readonly lying = new MediaQuery('(height < 480px) and (orientation: landscape)')
    sideways: boolean = $derived(this.lying.current)
    private isNarrow: boolean = $state(false)
    compact: boolean = $derived(this.isNarrow || this.sideways)

    // As the container queries in the head: below this the ground lies over the map.
    measure(width: number | undefined) {
        this.isNarrow = width !== undefined && width < 780
    }

    isAidOpen: boolean = $state(false)
    aidTab: AidTab = $state('buildings')

    onStrip: boolean = $derived(this.compact && !this.sideways)
    mapFills: boolean = $state(false)
    // Elsewhere the history buttons stand above the table or in the side column.
    stepsInHead: boolean = $derived(this.sideways || (this.compact && this.mapFills))

    // Without a tile the player looks at none, whichever is suggested.
    private readonly looking = new Kept<{ tile?: TileId }>(() => this.decision)
    focus: TileId | undefined = $derived.by(() => {
        const { hand } = this.cargo
        if (hand) return tileOf(hand.place)
        return this.looking.value ? this.looking.value.tile : this.wantedFocus
    })
    private wantedFocus: TileId | undefined = $derived.by(() => {
        if (!this.acting) return undefined
        if (this.drought.open) return this.drought.tile
        if (this.flood.open) return this.flood.tile
        if (this.working === Phase.Production) return this.production.tile
        if (this.working === Phase.Building) return this.construction.onlyTile
        return undefined
    })

    scene: Scene | undefined = $derived.by(() => sceneOf(this))
    // Whether something else shows once the player is done looking at a tile.
    canLookAway: boolean = $derived.by(() => {
        if (this.focus === undefined) return false
        const aside = sceneAside(this)
        return this.onStrip || (aside !== undefined && aside.kind !== 'tile')
    })

    // How much of the map the ground and the slips on it cover, or will once they have flown up.
    groundHeight: number = $state(0)
    slipsHeight: number = $state(0)
    groundCover: number = $derived(this.onStrip && this.scene ? this.groundHeight : 0)
    stripCover: number = $derived(this.onStrip ? this.groundCover + this.slipsHeight : 0)

    lookAt(tile: TileId | undefined) {
        if (this.busy) return
        this.cargo.putAway()
        for (const stage of ['asking', 'held'] as const) {
            if (this.selection[stage]) this.choose(stage, undefined)
        }
        this.looking.keep({ tile })
    }

    // A plan leaves out that the others still have to play. Here they do.
    private contested: HydratedRoadsAndBoatsGameState = $derived.by(() => {
        if (this.gameState.planner === undefined) return this.gameState
        return new HydratedRoadsAndBoatsGameState(amongOthers(this.gameState.dehydrate()))
    })
    private claims: Claims | undefined = $derived(
        this.working !== undefined && this.me && this.gameState.playsTogether
            ? claimsAgainst(this.contested, this.me.playerId, this.land)
            : undefined
    )

    private comersOn(tiles: Iterable<TileId>): Holders {
        return this.claims ? holdersOf(this.claims, tiles) : { ahead: [], undecided: [] }
    }

    isContested({ uncontested, quiet }: Crossing): boolean {
        const { ahead, undecided } = this.comersOn(uncontested)
        const producers = this.me ? producersOn(this.contested, this.me.playerId, quiet) : []
        return ahead.length + undecided.length + producers.length > 0
    }

    // Who keeps the player from doing anything there. Nobody does while the player can plan it.
    holdersInTheWay(tiles: Iterable<TileId>): Holders {
        return this.mayPlanAhead ? { ahead: [], undecided: [] } : this.comersOn(tiles)
    }

    inTheWayOn(tiles: Iterable<TileId>): string[] {
        const { ahead, undecided } = this.holdersInTheWay(tiles)
        return [...ahead, ...undecided]
    }

    producersInTheWay(tiles: readonly TileId[]): string[] {
        return this.me && !this.mayPlanAhead
            ? producersOn(this.gameState, this.me.playerId, tiles)
            : []
    }

    isHeldUp(crossing: Crossing): boolean {
        return !this.mayPlanAhead && this.isContested(crossing)
    }

    waitsFor({ action, position }: PlannedStep<RoadsAndBoatsProjectedState>): readonly string[] {
        const { game, perspective } = this.actionTarget
        const engine = new GameEngine(this.runtime)
        return heldUpBy({ engine, game, state: position, perspective }, action)
    }

    spoilerOf(failed: GameAction): GameAction | undefined {
        const { me, plannedSteps } = this
        if (me === undefined) return undefined
        const { game, perspective } = this.actionTarget
        const engine = new GameEngine(this.runtime)
        const steps = plannedSteps.map(({ action }) => action)
        return spoilerOf(
            { engine, game, perspective, playerId: me.playerId },
            { played: this.recordedBeforePlan(), steps, failed }
        )
    }

    canAct(type: ActionType): boolean {
        return this.acting && this.validActionTypes.includes(type)
    }

    async submit(action: Submission, afterwards: Afterwards = { tile: this.focus }): Promise<void> {
        if (this.busy) return
        this.underWay = { actionId: action.id, afterwards }
        const group = IN_TURN.has(action.type) ? undefined : simultaneousGroupId(this.gameState)
        if (group !== undefined) action.simultaneousGroupId = group
        await this.applyAction(this.withSupersededAction(action))
    }

    colorOf(playerId?: string): string {
        return this.colors.getPlayerBgColorValue(playerId)
    }

    inkOn(playerId?: string): string {
        return this.colors.getPlayerTextColorValue(playerId)
    }

    protected override undoableActions(options: { stopAtReveal: boolean }): GameAction[] {
        const actions = super.undoableActions(options)
        if (this.me === undefined || !this.gameState.playsTogether) return actions
        const { state } = this.actionTarget
        return undoReach(this.undoTable(state), actions, this.me.playerId)
    }

    protected override ownUndoReach(
        liveActions: GameAction[],
        playerId: string
    ): number | undefined {
        const { state } = this.actionTarget
        const { playsTogether } = new HydratedRoadsAndBoatsGameState(state)
        const reach = playsTogether
            ? undoReach(this.undoTable(state), liveActions, playerId)
            : liveActions
        return super.ownUndoReach(reach, playerId)
    }

    private undoTable(state: RoadsAndBoatsProjectedState): UndoTable {
        const { runtime, actionTarget } = this
        const { game, perspective } = actionTarget
        const isPlanned = (action: GameAction) => this.isPlanned(action)
        return { runtime, game, state, perspective, isPlanned }
    }

    // Asked for one transporter at a time: what others did since has to be played again for it.
    undoOf(transporterId: string): TransporterUndo | Barred | undefined {
        const { me, plannedSteps: steps } = this
        if (this.working !== Phase.Movement || me === undefined || !this.canKeepOnUndo) {
            return undefined
        }
        const actions = super.undoableActions({ stopAtReveal: false })
        return transporterUndo(
            this.undoTable(this.gameState.dehydrate()),
            { playerId: me.playerId, actions, steps },
            transporterId
        )
    }

    private takenBack: string | undefined

    async takeBack(transporterId: string, { target, kept }: TransporterUndo) {
        if (this.busy) return
        this.takenBack = transporterId
        try {
            await this.undoCommittedAction(target, kept)
        } finally {
            this.takenBack = undefined
        }
    }

    turnRestart: TurnRestart | undefined = $derived.by(() => {
        if (!this.acting || this.me === undefined || !this.undoableAction) return undefined
        const reach = this.actions.length - this.undoableActions({ stopAtReveal: false }).length
        return turnRestart(this.actions, reach, this.me.playerId)
    })

    async restartTurn() {
        const target = this.turnRestart?.target
        if (target === undefined || this.busy) return
        await this.undoCommittedAction(target, [])
    }
}
