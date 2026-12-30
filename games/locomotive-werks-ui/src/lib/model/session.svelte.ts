import { GameSession, undoableStagedSelection } from '@tabletop/frontend-components'
import {
    Develop,
    ExpandCapacity,
    MachineState,
    PassDevelopment,
    Ship,
    finalStandings,
    isAdjustMarket,
    isNewer,
    isPayTaxes,
    planCapacity,
    readLwSetup,
    locomotiveData,
    taxSummary,
    type HydratedLwGameState,
    type LocomotiveId,
    type LwProjectedState,
    type MarketStep,
    type NoSale,
    type PayTaxesMetadata,
    type Plant,
    type Shipment,
    type Standing,
    type TaxSummary
} from '@tabletop/locomotive-werks'
import { tick } from 'svelte'
import {
    CapacityStageOrder,
    DevelopStageOrder,
    ShipStageOrder,
    addCapacityStep,
    chooseLocomotive,
    chooseUpgradeSource,
    clearUpgradeSource,
    goOnToSelling,
    mergeCapacitySteps,
    capacityPlan,
    sameStep,
    setAutoShip,
    saleChoice,
    setSaleAutoShip,
    toggleHeld,
    upgradeSource,
    type CapacitySelection,
    type CapacityStep,
    type DevelopSelection,
    type ShipSelection
} from './selection.js'
import { seatPaint, type SeatPaint } from '$lib/definitions/palette.js'
import { KindPalette } from '$lib/utils/locomotives.js'
import { phaseOrder, sellingOrder, type OrderEntry } from '$lib/utils/sellingOrder.js'
import { lastMoveUndo, type UndoBlock } from '$lib/utils/undoBlock.js'
import { waitingTurn, type WaitingTurn } from '$lib/utils/waiting.js'
import { loadRoundEndSeen, roundEndSeenKey, saveRoundEndSeen } from './roundEndSeen.js'

// What the end of a round did, read from its Taxes and Market Demands records.
export type RoundEnd = {
    round: number
    taxes: TaxSummary
    market: MarketStep[]
}

// A player's cash after taxes, round 1 to the last.
export type CashLine = { playerId: string; cash: number[] }

// How the game ended, read from its last Taxes record and the final standings, with each player's
// cash round by round when the game's Taxes records can tell it.
export type GameOver = {
    round: number
    taxes: TaxSummary
    standings: Standing[]
    cashByRound: CashLine[] | undefined
}

// Each player's cash after taxes, round by round, in the standings' order, read from the game's
// Taxes records: one a round, the last leaving everyone on their final cash. Undefined when the
// records cannot tell it (a round's record unread, or a player missing from one), so that no line
// is drawn from a guess.
function cashByRound(
    records: (PayTaxesMetadata | undefined)[],
    standings: Standing[],
    rounds: number
): CashLine[] | undefined {
    if (records.length !== rounds) {
        return undefined
    }
    const lines: CashLine[] = []
    for (const standing of standings) {
        const cash: number[] = []
        for (const record of records) {
            const payment = record?.payments.find((paid) => paid.playerId === standing.playerId)
            if (!payment) {
                return undefined
            }
            cash.push(payment.cash)
        }
        if (cash.at(-1) !== standing.cash) {
            return undefined
        }
        lines.push({ playerId: standing.playerId, cash })
    }
    return lines
}

// The werks columns' Player Order before and after the viewer pressed past a round's end.
export type WerksMove = { from: string[]; to: string[] }

// A locomotive the viewer may develop, at its development cost.
export type DevelopLine = { locomotiveId: LocomotiveId; cost: number; affordable: boolean }

// A buy or upgrade button: the step one press plans, what that press costs, and whether the plan
// so far leaves room for it.
export type CapacityOption = { step: CapacityStep; cost: number; possible: boolean }

// An Invoice line: every press of the same step, in the order first pressed.
export type InvoiceLine = { step: CapacityStep; count: number; cost: number }

// What the selling box shows: the viewer's own selling turn; someone else selling while the
// viewer's sales are left to the engine; someone else selling while the viewer has nothing left to
// sell this Production; or, under Buy and Ship, the viewer's own turn gone on to selling with
// nothing they can sell once they have bought, where a press passes.
export enum SellView {
    Turn = 'Turn',
    Auto = 'Auto',
    Nothing = 'Nothing',
    Pass = 'Pass'
}

// The header's UNDO: live, or greyed with what stops it reaching the viewer's last move (no reason
// while a press saves).
export type UndoButton = { live: boolean; block?: UndoBlock }

type SessionOptions = ConstructorParameters<
    typeof GameSession<LwProjectedState, HydratedLwGameState>
>[0]

// A writable derived built on this starts again from `value` whenever `dependency` changes.
function resetWith<V>(_dependency: unknown, value: V): V {
    return value
}

export class LwGameSession extends GameSession<LwProjectedState, HydratedLwGameState> {
    private shipSelection: ShipSelection = $state({})
    private capacitySelection: CapacitySelection = $state({})
    private developSelection: DevelopSelection = $state({})

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                DevelopStageOrder,
                () => this.developSelection,
                (selection) => (this.developSelection = selection)
            )
        )
        this.localSelections.register(
            undoableStagedSelection(
                CapacityStageOrder,
                () => this.capacitySelection,
                (selection) => (this.capacitySelection = selection)
            )
        )
        this.localSelections.register(
            undoableStagedSelection(
                ShipStageOrder,
                () => this.shipSelection,
                (selection) => (this.shipSelection = selection)
            )
        )
    }

    // The viewer's site-wide colour-blind palette preference, which the game has no control for.
    colorBlind = $derived(this.colors.colorBlind)

    kindPalette: KindPalette = $derived(
        this.colorBlind ? KindPalette.ColorBlind : KindPalette.Standard
    )

    // The seat's colours as the game draws them: the site's, except the one seat its colour-blind
    // palette would paint in a kind's own colour.
    seatPaint(playerId: string): SeatPaint {
        return seatPaint(
            this.colors.getPlayerUiColor(playerId),
            this.colors.getPlayerTextColorValue(playerId)
        )
    }

    // The state a shipment animation draws the board from, until the next state is shown.
    private boardStep: HydratedLwGameState | undefined = $derived(
        resetWith(this.gameState, undefined)
    )

    boardState: HydratedLwGameState = $derived(this.boardStep ?? this.gameState)

    showBoardStep(state: HydratedLwGameState) {
        this.boardStep = state
    }

    // The reel each rolling die shows, by die id, while the dice roll animation plays.
    reels: Record<string, number[]> = $state({})

    setReels(reels: Record<string, number[]>) {
        this.reels = reels
    }

    buyAndShip: boolean = $derived(readLwSetup(this.game.config).buyAndShip)

    myPlayerId = $derived(this.myPlayer?.id)

    // The last finished round, from its Taxes and Market Demands records. Market Demands ends a
    // round, so the state on show is the next round's.
    private latestRoundEnd: RoundEnd | undefined = $derived.by(() => {
        const actions = this.actions
        const marketIndex = actions.findLastIndex((action) => isAdjustMarket(action))
        const market = actions[marketIndex]
        const taxes = actions.slice(0, marketIndex).findLast((action) => isPayTaxes(action))
        if (!isAdjustMarket(market) || !market.metadata || !isPayTaxes(taxes) || !taxes.metadata) {
            return undefined
        }
        return {
            round: this.gameState.round() - 1,
            taxes: taxSummary(taxes.metadata),
            market: market.metadata.steps
        }
    })

    // The last round each seat pressed past in this session, under the storage key of its game
    // and seat: an exploration is a game of its own, so a press there leaves the live game's
    // summary alone. A storage write is not reactive, so presses are mirrored here.
    private seenRounds: Record<string, number> = $state({})

    // A seat's last press in one game: this session's own, else what storage kept from before.
    private pressedRound(gameId: string, playerId: string): number | undefined {
        const key = roundEndSeenKey(gameId, playerId)
        return key in this.seenRounds ? this.seenRounds[key] : loadRoundEndSeen(gameId, playerId)
    }

    // A seat's last press in the game on show. An exploration with no press of its own starts
    // from the game it was opened from, so a press made there before exploring carries over.
    private seenRound(playerId: string): number {
        const parentId = this.isExploring ? this.game.parentId : undefined
        return (
            this.pressedRound(this.game.id, playerId) ??
            (parentId === undefined ? undefined : this.pressedRound(parentId, playerId)) ??
            0
        )
    }

    // The summary shows a seat in the live game until it presses on. The game does not wait for
    // it; spectators and History View have no controls for it to stand in front of.
    roundEnd: RoundEnd | undefined = $derived.by(() => {
        const end = this.latestRoundEnd
        const playerId = this.myPlayerId
        if (!end || !playerId || this.isViewingHistory || this.gameState.result) {
            return undefined
        }
        return this.seenRound(playerId) >= end.round ? undefined : end
    })

    // The end of the game, once the state on show is over: the last round's taxes, the final
    // standings and, when the records tell it, each player's cash by round. The game ends only
    // after taxes, so the last Taxes record of the actions that led to it says the game is over.
    gameOver: GameOver | undefined = $derived.by(() => {
        const state = this.gameState
        if (!state.result) {
            return undefined
        }
        const records = this.actions
            .filter((action) => isPayTaxes(action))
            .map((action) => action.metadata)
        const last = records.at(-1)
        if (!last?.gameOver) {
            return undefined
        }
        const standings = finalStandings(state)
        return {
            round: state.round(),
            taxes: taxSummary(last),
            standings,
            cashByRound: cashByRound(records, standings, state.round())
        }
    })

    // The Player Order the werks columns and the sidebar cards follow: the state on show's, except
    // that while the summary is up they keep the order of the round that ended.
    werksOrder: string[] = $derived(
        this.roundEnd ? this.roundEnd.taxes.previousOrder : this.gameState.turnManager.turnOrder
    )

    private werksMoveListeners = new Set<(move: WerksMove) => void>()

    addWerksMoveListener(listener: (move: WerksMove) => void) {
        this.werksMoveListeners.add(listener)
    }

    removeWerksMoveListener(listener: (move: WerksMove) => void) {
        this.werksMoveListeners.delete(listener)
    }

    // The viewer's own press past the summary: not a game action. Once the new order is drawn, the
    // board is told how the werks moved.
    async acknowledgeRoundEnd() {
        const end = this.roundEnd
        const playerId = this.myPlayerId
        if (!end || !playerId || this.busy) {
            return
        }
        const from = this.werksOrder
        this.seenRounds = {
            ...this.seenRounds,
            [roundEndSeenKey(this.game.id, playerId)]: end.round
        }
        saveRoundEndSeen(this.game.id, playerId, end.round)
        await tick()
        const move = { from, to: this.werksOrder }
        for (const listener of this.werksMoveListeners) {
            listener(move)
        }
    }

    // The viewer's own turn in the live game: the action panel shows its choices, and keeps them
    // on show while a press saves. The round-end summary stands in front of it until the viewer
    // presses on, so until then nothing is offered, on the board or in the panel.
    myLiveTurn = $derived(
        this.isMyTurn && !this.isViewingHistory && !this.gameState.result && !this.roundEnd
    )

    // Nothing may be pressed while a press is saving, or while the session is otherwise busy.
    canAct = $derived(this.myLiveTurn && !this.busy)

    private actingIn(machineState: MachineState): boolean {
        return this.myLiveTurn && this.gameState.machineState === machineState
    }

    override async undo() {
        if (this.busy) return
        await super.undo()
    }

    // UNDO is live whenever a press would do something. Otherwise it stays greyed, saying why,
    // while it is the viewer's turn and they have a last move Undo cannot reach; a waiting seat sees
    // it only for a move this round. Hidden for spectators, in History View, after the game, for a
    // seat with no move, and in Admin or Exploration, where Undo reaches past a revealed die. In
    // hotseat play every seat may undo any seat's move, so only a revealed die stops it.
    undoButton: UndoButton | undefined = $derived.by(() => {
        if (this.hasLocalSelection || this.undoableAction) {
            return { live: !this.busy }
        }
        const playerId = this.myPlayerId
        if (
            !playerId ||
            this.isViewingHistory ||
            this.gameState.result ||
            ((this.isActingAdmin || this.isExploring) && !this.isViewingAsNonActivePlayer)
        ) {
            return undefined
        }
        const anySeat = this.game.hotseat && !this.isViewingAsNonActivePlayer
        const move = lastMoveUndo(this.actions, anySeat ? undefined : playerId)
        if (!move?.block) {
            return undefined
        }
        const roundStart = this.actions.findLastIndex((action) => isAdjustMarket(action)) + 1
        if (!this.isMyTurn && move.index < roundStart) {
            return undefined
        }
        return this.busy ? { live: false } : { live: false, block: move.block }
    })

    displayName(playerId: string): string {
        return playerId === this.myPlayerId ? 'You' : this.getPlayerName(playerId)
    }

    // Locomotive Development

    // One line per locomotive the viewer may develop, in chain order; those they cannot afford stay
    // in the list, greyed. Locomotives they own, or developed before, get no line.
    developLines: DevelopLine[] = $derived.by(() => {
        const playerId = this.myPlayerId
        return playerId && this.actingIn(MachineState.Developing)
            ? this.gameState.developOptions(playerId).map((option) => ({
                  locomotiveId: option.locomotive.id,
                  cost: option.locomotive.developmentCost,
                  affordable: option.affordable
              }))
            : []
    })

    developTargets: LocomotiveId[] = $derived(
        this.developLines.filter((line) => line.affordable).map((line) => line.locomotiveId)
    )

    // The cheapest locomotive the viewer may develop but cannot afford, and how far short of its
    // cost their cash falls: the board names it on its row, just out of reach.
    developShort: { locomotiveId: LocomotiveId; cost: number; short: number } | undefined =
        $derived.by(() => {
            const line = this.developLines
                .filter((candidate) => !candidate.affordable)
                .toSorted((a, b) => a.cost - b.cost)[0]
            return line
                ? {
                      locomotiveId: line.locomotiveId,
                      cost: line.cost,
                      short: line.cost - this.myCash
                  }
                : undefined
        })

    // The locomotive chosen on the board, waiting for Develop to be pressed, since a
    // development that rolls a die cannot be undone.
    chosenLocomotive: LocomotiveId | undefined = $derived.by(() => {
        const chosen = this.developSelection.locomotive?.value
        return chosen !== undefined && this.developTargets.includes(chosen) ? chosen : undefined
    })

    // The locomotive whose Initial Orders die developing the chosen one rolls, if it rolls one.
    chosenRollsFor: LocomotiveId | undefined = $derived(
        this.chosenLocomotive === undefined
            ? undefined
            : this.gameState.initialOrderRolledFor(this.chosenLocomotive)
    )

    chooseLocomotive(locomotiveId: LocomotiveId) {
        if (this.canAct && this.developTargets.includes(locomotiveId)) {
            this.developSelection =
                this.chosenLocomotive === locomotiveId
                    ? {}
                    : chooseLocomotive(this.developSelection, locomotiveId)
        }
    }

    // The choice stays on show, its confirm reading Saving…, until the new Game State clears it.
    async develop(locomotiveId: LocomotiveId) {
        if (this.canAct && this.developTargets.includes(locomotiveId)) {
            await this.applyAction(this.createPlayerAction(Develop, { locomotiveId }))
        }
    }

    async passDevelopment() {
        if (!this.canAct) return
        await this.applyAction(this.createPlayerAction(PassDevelopment, {}))
    }

    // Production Capacity

    expanding = $derived(this.actingIn(MachineState.ExpandingCapacity))

    myPlants: Plant[] = $derived(
        this.myPlayerId ? (this.gameState.findPlayerState(this.myPlayerId)?.plants ?? []) : []
    )

    myCash: number = $derived(
        this.myPlayerId ? (this.gameState.findPlayerState(this.myPlayerId)?.cash ?? 0) : 0
    )

    // The purchases planned so far this turn. Nothing is bought until Done buying.
    private purchasePlan = $derived(
        this.expanding ? capacityPlan(this.capacitySelection) : undefined
    )

    capacitySteps: CapacityStep[] = $derived(this.purchasePlan?.steps ?? [])

    // The state as the engine would leave it once the plan is made: its cash, werks and units, and
    // which purchase may follow.
    private planned: HydratedLwGameState | undefined = $derived(
        this.expanding && this.myPlayerId
            ? planCapacity(this.gameState, this.myPlayerId, mergeCapacitySteps(this.capacitySteps))
            : undefined
    )

    plannedCash: number = $derived(
        this.planned && this.myPlayerId
            ? this.planned.getPlayerState(this.myPlayerId).cash
            : this.myCash
    )

    plannedSpend: number = $derived(this.myCash - this.plannedCash)

    // Each werk's units once the plan is made; a werk the plan empties has none.
    plannedUnits: Map<LocomotiveId, number> = $derived.by(() => {
        const plants =
            this.planned && this.myPlayerId
                ? this.planned.getPlayerState(this.myPlayerId).plants
                : this.myPlants
        return new Map(
            this.myPlants.map((plant) => [
                plant.locomotiveId,
                plants.find((candidate) => candidate.locomotiveId === plant.locomotiveId)?.units ??
                    0
            ])
        )
    })

    private stepCost(step: CapacityStep): number {
        return step.from
            ? this.gameState.shiftCost(step.from, step.locomotiveId)
            : locomotiveData(step.locomotiveId).productionCost
    }

    canPlan(step: CapacityStep): boolean {
        const planned = this.planned
        const playerId = this.myPlayerId
        if (!planned || !playerId) {
            return false
        }
        return step.from
            ? planned.canShift(playerId, step.from, step.locomotiveId, 1)
            : planned.canBuyCapacity(playerId, step.locomotiveId, 1)
    }

    private option(step: CapacityStep): CapacityOption {
        return { step, cost: this.stepCost(step), possible: this.canPlan(step) }
    }

    // One buy per werk the viewer owned at the start of the turn, in board order.
    buyOptions: CapacityOption[] = $derived(
        this.expanding
            ? this.myPlants.map((plant) => this.option({ locomotiveId: plant.locomotiveId }))
            : []
    )

    // One upgrade per older werk into each newer werk the viewer owned at the start of the turn.
    upgradeOptions: CapacityOption[] = $derived(
        this.expanding
            ? this.myPlants.flatMap((from) =>
                  this.myPlants
                      .filter((to) => isNewer(to.locomotiveId, from.locomotiveId))
                      .map((to) =>
                          this.option({ locomotiveId: to.locomotiveId, from: from.locomotiveId })
                      )
              )
            : []
    )

    invoice: InvoiceLine[] = $derived.by(() => {
        const lines: InvoiceLine[] = []
        for (const step of this.capacitySteps) {
            const line = lines.find((candidate) => sameStep(candidate.step, step))
            if (line) {
                line.count += 1
                line.cost += this.stepCost(step)
            } else {
                lines.push({ step, count: 1, cost: this.stepCost(step) })
            }
        }
        return lines
    })

    planStep(step: CapacityStep) {
        if (this.canAct && this.canPlan(step) && !this.purchasePlan?.onToSelling) {
            this.capacitySelection = addCapacityStep(this.capacitySelection, step)
        }
    }

    // The werks the viewer can move a unit up from: those with a newer werk of theirs.
    upgradeSources: LocomotiveId[] = $derived([
        ...new Set(this.upgradeOptions.flatMap((option) => option.step.from ?? []))
    ])

    // An upgrade is two presses on the board: the werk to move a unit from, then the werk to move
    // it into. The first press is the capacity selection's last stage, not a planned step: Undo
    // takes it back, any press of the plan puts it down, and a new state clears it.
    upgradeFrom: LocomotiveId | undefined = $derived(
        this.expanding ? upgradeSource(this.capacitySelection) : undefined
    )

    upgradeTargets: CapacityOption[] = $derived(
        this.upgradeFrom === undefined
            ? []
            : this.upgradeOptions.filter((option) => option.step.from === this.upgradeFrom)
    )

    pickUpgradeFrom(locomotiveId: LocomotiveId) {
        if (
            this.canAct &&
            !this.purchasePlan?.onToSelling &&
            this.upgradeSources.includes(locomotiveId)
        ) {
            this.capacitySelection = chooseUpgradeSource(this.capacitySelection, locomotiveId)
        }
    }

    cancelUpgrade() {
        this.capacitySelection = clearUpgradeSource(this.capacitySelection)
    }

    // Ticked beside Done buying and sent with it; Undo takes the tick back like a planned step.
    autoShip: boolean = $derived(this.purchasePlan?.autoShip ?? false)

    setAutoShip(autoShip: boolean) {
        if (
            this.canAct &&
            this.expanding &&
            !this.purchasePlan?.onToSelling &&
            autoShip !== this.autoShip
        ) {
            this.capacitySelection = setAutoShip(this.capacitySelection, autoShip)
        }
    }

    // Under Buy and Ship the turn goes on to selling once the plan is made. When the engine says
    // nothing could sell then, it would pass the turn with the plan, so the box first goes on to
    // the selling stage here, and Done · pass sends the plan. Undo takes the press back.
    private passesAfterBuying: boolean = $derived(
        this.buyAndShip &&
            this.planned !== undefined &&
            this.myPlayerId !== undefined &&
            !this.planned.canShip(this.myPlayerId)
    )

    // Submits the whole plan, in the order it was made, as the turn's one action.
    async finishExpanding() {
        if (!this.canAct || !this.expanding) return
        if (this.passesAfterBuying && !this.purchasePlan?.onToSelling) {
            this.capacitySelection = goOnToSelling(this.capacitySelection)
            return
        }
        const purchases = mergeCapacitySteps(this.capacitySteps)
        await this.applyAction(
            this.createPlayerAction(ExpandCapacity, {
                purchases,
                ...(this.autoShip ? { autoShip: true } : {})
            })
        )
    }

    // Production

    shipping = $derived(this.actingIn(MachineState.Shipping))

    shipments: Shipment[] = $derived.by(() => {
        const playerId = this.myPlayerId
        return playerId && this.shipping ? this.gameState.shipments(playerId) : []
    })

    private sale = $derived(this.shipping ? saleChoice(this.shipSelection) : undefined)

    held: LocomotiveId[] = $derived(this.sale?.held ?? [])

    // Ticked beside Sell and sent with it; Undo takes the tick back like a hold.
    saleAutoShip: boolean = $derived(this.sale?.autoShip ?? false)

    setSaleAutoShip(autoShip: boolean) {
        if (this.canAct && this.shipping && autoShip !== this.saleAutoShip) {
            this.shipSelection = setSaleAutoShip(this.shipSelection, autoShip)
        }
    }

    plannedShipments: Shipment[] = $derived(
        this.shipments.filter((shipment) => !this.held.includes(shipment.locomotiveId))
    )

    shipmentOf(locomotiveId: LocomotiveId): Shipment | undefined {
        return this.shipments.find((shipment) => shipment.locomotiveId === locomotiveId)
    }

    toggleHold(locomotiveId: LocomotiveId) {
        if (
            this.canAct &&
            this.shipments.some((shipment) => shipment.locomotiveId === locomotiveId)
        ) {
            this.shipSelection = toggleHeld(this.shipSelection, locomotiveId)
        }
    }

    // The selling box, for whoever is selling now: the seller and the Player Order strip.

    private liveSelling = $derived(
        !this.isViewingHistory &&
            !this.gameState.result &&
            this.gameState.machineState === MachineState.Shipping
    )

    sellerId: string | undefined = $derived(
        this.liveSelling ? this.gameState.turnManager.currentTurn()?.playerId : undefined
    )

    // The Player Order strip: who has sold, sells now and is still to sell in a selling turn; who
    // has taken a turn, acts now and has one ahead in Development and Production Capacity.
    orderStrip: OrderEntry[] = $derived.by(() => {
        if (this.isViewingHistory || this.gameState.result) {
            return []
        }
        return this.liveSelling
            ? sellingOrder(this.gameState, this.actions, this.buyAndShip)
            : phaseOrder(this.gameState, this.actions, this.buyAndShip)
    })

    // Someone else's turn in Development, Production Capacity or Capacity & First Sale, for a
    // seated viewer with no other view on show: the waiting box. Selling in Production keeps the
    // waiting view.
    waiting: WaitingTurn | undefined = $derived.by(() => {
        const playerId = this.myPlayerId
        if (
            !playerId ||
            this.myLiveTurn ||
            this.isViewingHistory ||
            this.gameState.result ||
            this.roundEnd ||
            this.sellView
        ) {
            return undefined
        }
        return waitingTurn(this.gameState, this.actions, playerId, this.buyAndShip, this.orderStrip)
    })

    myAutoShip: boolean = $derived(
        this.myPlayerId ? this.gameState.findPlayerState(this.myPlayerId)?.autoShip === true : false
    )

    // On someone else's selling turn, the viewer's own standing comes from the engine.
    sellView: SellView | undefined = $derived.by(() => {
        if (this.shipping) {
            return SellView.Turn
        }
        if (this.purchasePlan?.onToSelling) {
            return SellView.Pass
        }
        const playerId = this.myPlayerId
        if (!this.liveSelling || !playerId || !this.gameState.findPlayerState(playerId)) {
            return undefined
        }
        if (this.gameState.canShip(playerId)) {
            return this.myAutoShip ? SellView.Auto : undefined
        }
        return this.gameState.hasSellingTurn(playerId, this.buyAndShip)
            ? undefined
            : SellView.Nothing
    })

    // The sales the engine will make for the viewer on their turn, as the dice stand.
    autoSales: Shipment[] = $derived(
        this.sellView === SellView.Auto && this.myPlayerId
            ? this.gameState.shipments(this.myPlayerId)
            : []
    )

    // Why each of the viewer's werks cannot sell, when nothing can: as the plan leaves them, when the
    // turn has gone on to selling under Buy and Ship.
    unsellable: NoSale[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!playerId) {
            return []
        }
        if (this.sellView === SellView.Pass && this.planned) {
            return this.planned.unsellable(playerId)
        }
        return this.sellView === SellView.Nothing ? this.gameState.unsellable(playerId) : []
    })

    // Why each of the viewer's werks with nothing to sell cannot, in their own selling turn as
    // well: the board says so on the werk's row.
    noSales: NoSale[] = $derived(
        this.shipping && this.myPlayerId
            ? this.gameState.unsellable(this.myPlayerId)
            : this.unsellable
    )

    async ship(shipments: Shipment[]) {
        if (!this.canAct) return
        await this.applyAction(
            this.createPlayerAction(Ship, {
                locomotiveIds: shipments.map((shipment) => shipment.locomotiveId),
                ...(this.saleAutoShip ? { autoShip: true } : {})
            })
        )
    }
}
