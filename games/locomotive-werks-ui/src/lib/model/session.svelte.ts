import {
    GameSession,
    undoableStagedSelection,
    type TitlePreferences
} from '@tabletop/frontend-components'
import {
    Develop,
    ExpandCapacity,
    KindPalette,
    LwPreferenceDefinition,
    type LwPreferences,
    MachineState,
    PassDevelopment,
    Ship,
    isAdjustMarket,
    isNewer,
    isPayTaxes,
    isShip,
    readLwSetup,
    type AdjustMarketMetadata,
    locomotiveData,
    type HydratedLwGameState,
    type LocomotiveId,
    type LwProjectedState,
    type NoSale,
    type PayTaxesMetadata,
    type Plant,
    type Shipment
} from '@tabletop/locomotive-werks'
import {
    CapacityStageOrder,
    DevelopStageOrder,
    ShipStageOrder,
    addCapacityStep,
    chooseLocomotive,
    keepsWerksOpen,
    mergeCapacitySteps,
    capacityPlan,
    plannedUnits,
    setAutoShip,
    saleChoice,
    setSaleAutoShip,
    toggleHeld,
    type CapacitySelection,
    type CapacityStep,
    type DevelopSelection,
    type ShipSelection
} from './selection.js'
import { sellingOrder, type OrderEntry } from '$lib/utils/sellingOrder.js'

export enum ReviewStage {
    Production = 'Production',
    Taxes = 'Taxes',
    MarketDemands = 'MarketDemands'
}

const REVIEW_STAGES = [ReviewStage.Production, ReviewStage.Taxes, ReviewStage.MarketDemands]

export type ProductionResult = { playerId: string; units: number; income: number }

// What the end of a round did, for the viewer to step through.
export type RoundReview = {
    round: number
    production: ProductionResult[]
    taxes: PayTaxesMetadata
    market: AdjustMarketMetadata
    marketActionId: string
}

export type UpgradeTarget = { locomotiveId: LocomotiveId; costPerUnit: number }

// What the selling box shows: the viewer's own selling turn; someone else selling while the
// viewer's sales are left to the engine; or someone else selling while the viewer has nothing
// left to sell this Production.
export enum SellView {
    Turn = 'Turn',
    Auto = 'Auto',
    Nothing = 'Nothing'
}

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

    readonly preferences: TitlePreferences<typeof LwPreferences> =
        this.createPreferences(LwPreferenceDefinition)

    kindPalette: KindPalette = $derived(this.preferences.values.kindPalette)

    colorBlind = $derived(this.kindPalette === KindPalette.ColorBlind)

    setColorBlind(colorBlind: boolean) {
        this.preferences.set({
            kindPalette: colorBlind ? KindPalette.ColorBlind : KindPalette.Standard
        })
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

    // The viewer's own turn in the live game: the action panel shows its choices, and keeps them
    // on show while a press saves.
    myLiveTurn = $derived(this.isMyTurn && !this.isViewingHistory && !this.gameState.result)

    // Nothing may be pressed while a press is saving, or while the session is otherwise busy.
    canAct = $derived(this.myLiveTurn && !this.busy)

    private actingIn(machineState: MachineState): boolean {
        return this.myLiveTurn && this.gameState.machineState === machineState
    }

    override async undo() {
        if (this.busy) return
        await super.undo()
    }

    // The last finished round, from the shipments of that round to its Market Demands. The game
    // goes on without waiting: each viewer steps through it in their own time.
    private latestReview: RoundReview | undefined = $derived.by(() => {
        const actions = this.actions
        const marketIndex = actions.findLastIndex((action) => isAdjustMarket(action))
        const market = actions[marketIndex]
        const taxesIndex = actions.findLastIndex((action) => isPayTaxes(action))
        const taxes = actions[taxesIndex]
        if (!isAdjustMarket(market) || !market.metadata || !isPayTaxes(taxes) || !taxes.metadata) {
            return undefined
        }
        const roundStart =
            actions.slice(0, taxesIndex).findLastIndex((action) => isAdjustMarket(action)) + 1
        const ships = actions.slice(roundStart, taxesIndex).filter(isShip)
        const production = taxes.metadata.payments.map(({ playerId }) => {
            const records = ships
                .filter((ship) => ship.playerId === playerId)
                .flatMap((ship) => ship.metadata?.shipments ?? [])
            return {
                playerId,
                units: records.reduce((sum, record) => sum + record.units, 0),
                income: records.reduce((sum, record) => sum + record.income, 0)
            }
        })
        return {
            round: this.gameState.round() - 1,
            production,
            taxes: taxes.metadata,
            market: market.metadata,
            marketActionId: market.id
        }
    })

    private reviewId = $derived(this.latestReview?.marketActionId)

    private finishedReviewId: string | undefined = $state()

    reviewStage: ReviewStage = $derived(resetWith(this.reviewId, ReviewStage.Production))

    // The review shows in the live game until the viewer steps past Market Demands or skips it.
    roundReview: RoundReview | undefined = $derived(
        this.isViewingHistory || this.gameState.result || this.reviewId === this.finishedReviewId
            ? undefined
            : this.latestReview
    )

    advanceReview() {
        const next = REVIEW_STAGES[REVIEW_STAGES.indexOf(this.reviewStage) + 1]
        if (next) {
            this.reviewStage = next
        } else {
            this.finishReview()
        }
    }

    finishReview() {
        this.finishedReviewId = this.reviewId
    }

    displayName(playerId: string): string {
        return playerId === this.myPlayerId ? 'You' : this.getPlayerName(playerId)
    }

    // Locomotive Development

    developTargets: LocomotiveId[] = $derived.by(() => {
        const playerId = this.myPlayerId
        return playerId && this.actingIn(MachineState.Developing)
            ? this.gameState.developable(playerId)
            : []
    })

    // The locomotive chosen in the action panel, waiting for Develop to be pressed, since a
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

    async develop(locomotiveId: LocomotiveId) {
        if (this.canAct && this.developTargets.includes(locomotiveId)) {
            // The picker closes at once, so it does not cover the Initial Orders die being rolled.
            this.developSelection = {}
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
    private plan = $derived(this.expanding ? capacityPlan(this.capacitySelection) : undefined)

    capacitySteps: CapacityStep[] = $derived(this.plan?.steps ?? [])

    private stepCost(step: CapacityStep): number {
        return step.from
            ? this.gameState.shiftCost(step.from, step.locomotiveId)
            : locomotiveData(step.locomotiveId).productionCost
    }

    plannedSpend: number = $derived(
        this.capacitySteps.reduce((sum, step) => sum + this.stepCost(step), 0)
    )

    plannedCash: number = $derived(this.myCash - this.plannedSpend)

    // Each werk's units once the planned steps are made.
    plannedUnits: Map<LocomotiveId, number> = $derived(
        plannedUnits(this.myPlants, this.capacitySteps)
    )

    upgradeTargets(from: LocomotiveId): UpgradeTarget[] {
        return this.myPlants
            .filter((plant) => isNewer(plant.locomotiveId, from))
            .map((plant) => ({
                locomotiveId: plant.locomotiveId,
                costPerUnit: this.gameState.shiftCost(from, plant.locomotiveId)
            }))
    }

    canPlan(step: CapacityStep): boolean {
        return (
            this.expanding &&
            keepsWerksOpen(this.plannedUnits, step) &&
            this.stepCost(step) <= this.plannedCash
        )
    }

    planStep(step: CapacityStep) {
        if (this.canAct && this.canPlan(step)) {
            this.capacitySelection = addCapacityStep(this.capacitySelection, step)
        }
    }

    // Ticked beside Done buying and sent with it; Undo takes the tick back like a planned step.
    autoShip: boolean = $derived(this.plan?.autoShip ?? false)

    setAutoShip(autoShip: boolean) {
        if (this.canAct && this.expanding && autoShip !== this.autoShip) {
            this.capacitySelection = setAutoShip(this.capacitySelection, autoShip)
        }
    }

    // Submits the whole plan, in the order it was made, as the turn's one action.
    async finishExpanding() {
        if (!this.canAct) return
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

    sellingOrder: OrderEntry[] = $derived(
        this.liveSelling ? sellingOrder(this.gameState, this.actions, this.buyAndShip) : []
    )

    myAutoShip: boolean = $derived(
        this.myPlayerId ? this.gameState.findPlayerState(this.myPlayerId)?.autoShip === true : false
    )

    // On someone else's selling turn, the viewer's own standing comes from the engine.
    sellView: SellView | undefined = $derived.by(() => {
        if (this.shipping) {
            return SellView.Turn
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

    // Why each of the viewer's werks cannot sell, when nothing can.
    unsellable: NoSale[] = $derived(
        this.sellView === SellView.Nothing && this.myPlayerId
            ? this.gameState.unsellable(this.myPlayerId)
            : []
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
