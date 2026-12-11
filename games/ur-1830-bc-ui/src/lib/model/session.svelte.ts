import { GameSession, undoableStagedSelection } from '@tabletop/frontend-components'
import {
    AcquireNation,
    AnswerRequest,
    BidForNation,
    BidPrimogeniture,
    BuyCard,
    BuyLand,
    CardUse,
    DeclineNation,
    DigCanal,
    DissolveBarahshum,
    DissolveCalah,
    DistributeWater,
    ERIDU_BUDGET,
    EndSettlementTurn,
    EndStateTurn,
    HEX_IDS,
    HydratedUrGameState,
    KeepBarahshum,
    LAND_HEX_IDS,
    MachineState,
    NationId,
    OfferForNation,
    PassNations,
    PassSettlement,
    ProposeAssimilation,
    Revolt,
    SellLand,
    SkipEridu,
    UseDer,
    UseHarvest,
    WaterworkKind,
    allocationProblem,
    assimilableNations,
    assimilationRange,
    availableEra,
    barahshumTargets,
    buyBlock,
    calahSites,
    canAffordCard,
    cardPrice,
    crewDiggingBudget,
    currentKingdomId,
    deciderOf,
    forcedSaleBlock,
    idleCrews,
    landType,
    laterNationIds,
    minimumNationBid,
    minimumOffer,
    nationBidding,
    minimumPrimogenitureBid,
    needsCrew,
    PathBlock,
    neighbours,
    pathBlock,
    pathCost,
    pendingFrame,
    pendingHarvest,
    placementBlock,
    purchasePrice,
    removableWaterworks,
    saleBlock,
    salePrice,
    treatyNationId,
    treatyPrice,
    waterTargets,
    type DiggingBudget,
    type HexId,
    type KingdomId,
    type UrGameState,
    type WaterFrame,
    type WaterTargets
} from '@tabletop/ur-1830-bc'
import {
    Tool,
    selectedPicks,
    selectedTarget,
    selectedTool,
    withPicks,
    withTarget,
    withTool,
    withoutTarget,
    UrStageOrder,
    type UrSelection
} from './selection.js'

type SessionOptions = ConstructorParameters<typeof GameSession<UrGameState, HydratedUrGameState>>[0]

// How a hex answers a press, and how the board marks it.
export enum HexMark {
    Buy = 'buy',
    Sell = 'sell',
    Picked = 'picked',
    Path = 'path',
    Next = 'next',
    Site = 'site',
    Irrigate = 'irrigate',
    Pump = 'pump',
    Remove = 'remove'
}

const PATH_PROBLEM: Record<PathBlock, string> = {
    [PathBlock.TooShort]: 'Choose the areas the canal runs through.',
    [PathBlock.NotAdjacent]: 'Each area must border the one before it.',
    [PathBlock.Repeated]: 'The canal passes an area twice.',
    [PathBlock.NationLand]: 'Canals cannot be dug through a nation’s land.',
    [PathBlock.NoWater]: 'One end must reach a river, canal or reservoir.',
    [PathBlock.RiverToRiver]: 'A single canal cannot join two river areas.',
    [PathBlock.AlreadyDug]: 'That canal is already dug.',
    [PathBlock.JunctionInMiddle]: 'A canal can only meet water at its ends.',
    [PathBlock.TooLong]: 'The crew cannot dig that far.'
}

export type WaterPlan = {
    frame: WaterFrame
    targets: WaterTargets
    irrigate: HexId[]
    forward: { hexId: HexId; amount: number }[]
    placed: number
    problem?: string
}

export class UrGameSession extends GameSession<UrGameState, HydratedUrGameState> {
    private selection: UrSelection = $state({})

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                UrStageOrder,
                () => this.selection,
                (selection) => (this.selection = selection)
            )
        )
    }

    myPlayerId = $derived(this.myPlayer?.id)

    private myStep = $derived(
        this.isMyTurn &&
            !this.isViewingHistory &&
            !this.gameState.result &&
            this.gameCall === undefined
    )

    canAct = $derived(this.myStep && !this.busy)

    acting(state: MachineState): boolean {
        return this.myStep && this.gameState.machineState === state
    }

    tool = $derived(this.myStep ? selectedTool(this.selection) : undefined)
    target = $derived(this.myStep ? selectedTarget(this.selection) : undefined)
    picks = $derived(this.myStep ? selectedPicks(this.selection) : [])

    nameOf(playerId: string | undefined): string {
        return playerId ? this.getPlayerName(playerId) : ''
    }

    // The state whose turn it is in the development phase, and whether the viewer rules it.
    turnKingdomId: KingdomId | undefined = $derived(
        this.gameState.development ? currentKingdomId(this.gameState) : undefined
    )

    // ── Dividing the nations ─────────────────────────────────────────────────────────────────

    treatyNationId = $derived(this.gameState.division ? treatyNationId(this.gameState) : undefined)

    treatyPrice = $derived(
        this.treatyNationId ? treatyPrice(this.gameState, this.treatyNationId) : undefined
    )

    offerableNations: NationId[] = $derived(
        this.acting(MachineState.DividingNations) && this.myPlayerId
            ? laterNationIds(this.gameState).filter(
                  (nationId) =>
                      this.gameState.money(this.myPlayerId ?? '') >=
                      minimumOffer(this.gameState, nationId)
              )
            : []
    )

    minimumOffer(nationId: NationId): number {
        return minimumOffer(this.gameState, nationId)
    }

    acquireNation() {
        const nationId = this.treatyNationId
        if (!nationId) return
        this.send(this.createPlayerAction(AcquireNation, { nationId }))
    }

    offerForNation(nationId: NationId, amount: number) {
        this.send(this.createPlayerAction(OfferForNation, { nationId, amount }))
    }

    passNations() {
        this.send(this.createPlayerAction(PassNations, {}))
    }

    // The auction for a nation several players offered the same for.
    nationAuction = $derived.by(() => {
        const auction = this.gameState.division?.auction
        if (!auction) return undefined
        const bidding = nationBidding(this.gameState)
        return {
            nationId: auction.nationId,
            highBid: bidding.highBid,
            highBidderId: bidding.highBidderId,
            bidderIds: bidding.remainingPlayerIds
        }
    })

    minimumNationBid = $derived(
        this.gameState.division?.auction ? minimumNationBid(this.gameState) : 0
    )

    bidForNation(amount: number) {
        this.send(this.createPlayerAction(BidForNation, { amount }))
    }

    declineNation() {
        this.send(this.createPlayerAction(DeclineNation, {}))
    }

    // ── Settlement ───────────────────────────────────────────────────────────────────────────

    settling = $derived(this.acting(MachineState.Settlement))

    buyable: HexId[] = $derived(
        this.settling && this.myPlayerId && !this.gameState.settlement?.turn.bought
            ? LAND_HEX_IDS.filter(
                  (hexId) => buyBlock(this.gameState, this.myPlayerId ?? '', hexId) === undefined
              )
            : []
    )

    // Der's free forest, if the viewer owns Der and has not bought this turn.
    derForests: HexId[] = $derived(
        this.settling && this.myPlayerId && this.validActionTypes.includes('UseDer')
            ? LAND_HEX_IDS.filter(
                  (hexId) =>
                      landType(hexId) === 'forest' &&
                      buyBlock(this.gameState, this.myPlayerId ?? '', hexId, { free: true }) ===
                          undefined
              )
            : []
    )

    // Land of the viewer's that one selling action could add to the current choice.
    sellable: HexId[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!playerId) return []
        const forced = this.acting(MachineState.StateTurn) && this.forcedToSell
        if (!this.settling && !forced) return []
        const picked = this.tool === Tool.Sell ? this.picks : []
        return LAND_HEX_IDS.filter((hexId) => {
            if (this.gameState.ownerOf(hexId) !== playerId || picked.includes(hexId)) return false
            const next =
                picked.length > 0 && landType(picked[0]) === landType(hexId)
                    ? [...picked, hexId]
                    : [hexId]
            return forced && this.turnKingdomId
                ? forcedSaleBlock(this.gameState, this.turnKingdomId, [hexId]) === undefined
                : saleBlock(this.gameState, playerId, next) === undefined
        })
    })

    saleProceeds = $derived(
        this.tool === Tool.Sell
            ? this.picks.reduce((total, hexId) => total + salePrice(this.gameState, hexId), 0)
            : 0
    )

    purchasePrice(hexId: HexId): number {
        return purchasePrice(this.gameState, hexId)
    }

    buyLand(hexId: HexId) {
        this.send(this.createPlayerAction(BuyLand, { hexId }))
    }

    useDer(hexId: HexId) {
        this.send(this.createPlayerAction(UseDer, { hexId }))
    }

    sellPicked() {
        if (this.picks.length === 0) return
        this.send(this.createPlayerAction(SellLand, { hexIds: this.picks }))
    }

    minimumPrimogenitureBid = $derived(minimumPrimogenitureBid(this.gameState))

    bidPrimogeniture(amount: number) {
        this.send(this.createPlayerAction(BidPrimogeniture, { amount }))
    }

    passSettlement() {
        this.send(this.createPlayerAction(PassSettlement, {}))
    }

    endSettlementTurn() {
        this.send(this.createPlayerAction(EndSettlementTurn, {}))
    }

    // ── Development ──────────────────────────────────────────────────────────────────────────

    // The crews that may still dig, or Eridu's diggers.
    diggingBudget: DiggingBudget | undefined = $derived.by(() => {
        if (this.acting(MachineState.EriduDigging)) return ERIDU_BUDGET
        if (!this.acting(MachineState.StateTurn) || !this.turnKingdomId) return undefined
        const crewId = this.tool === Tool.Dig ? this.target : undefined
        const crew = idleCrews(this.gameState, this.turnKingdomId).find(
            (candidate) => candidate.id === crewId
        )
        return crew ? crewDiggingBudget(crew) : undefined
    })

    idleCrews = $derived(
        this.acting(MachineState.StateTurn) && this.turnKingdomId
            ? idleCrews(this.gameState, this.turnKingdomId)
            : []
    )

    pathProblem: string | undefined = $derived.by(() => {
        if (!this.diggingBudget || this.picks.length < 2)
            return 'Choose the areas the canal runs through.'
        const block = pathBlock(this.gameState, this.picks, this.diggingBudget)
        return block ? PATH_PROBLEM[block] : undefined
    })

    pathCost = $derived(this.picks.length >= 2 ? pathCost(this.gameState, this.picks) : undefined)

    // Every area the canal could run through next, on its way to a canal the rules allow.
    pathNext: HexId[] = $derived.by(() => {
        const budget = this.diggingBudget
        if (!budget) return []
        const open = (path: HexId[]) => {
            const block = pathBlock(this.gameState, path, budget)
            return block === undefined || block === PathBlock.NoWater
        }
        const last = this.picks.at(-1)
        if (last === undefined) {
            return HEX_IDS.filter((hexId) => neighbours(hexId).some((next) => open([hexId, next])))
        }
        return neighbours(last).filter(
            (hexId) => !this.picks.includes(hexId) && open([...this.picks, hexId])
        )
    })

    chooseCrew(crewId: string) {
        this.selection = withTarget(withTool(this.selection, Tool.Dig), crewId)
    }

    digCanal() {
        if (this.pathProblem !== undefined) return
        const crewId = this.acting(MachineState.StateTurn) ? this.target : undefined
        this.send(
            this.createPlayerAction(DigCanal, {
                path: this.picks,
                ...(crewId ? { crewId } : {})
            })
        )
    }

    skipEridu() {
        this.send(this.createPlayerAction(SkipEridu, {}))
    }

    cardEra = $derived(availableEra(this.gameState))

    cardPrice(use: CardUse): number {
        return cardPrice(this.cardEra, use)
    }

    canAffordCard(use: CardUse): boolean {
        return (
            this.turnKingdomId !== undefined &&
            canAffordCard(this.gameState, this.turnKingdomId, use)
        )
    }

    needsCrew = $derived(
        this.turnKingdomId !== undefined &&
            this.gameState.machineState === MachineState.StateTurn &&
            needsCrew(this.gameState, this.turnKingdomId)
    )

    forcedToSell = $derived(
        this.needsCrew &&
            this.turnKingdomId !== undefined &&
            !canAffordCard(this.gameState, this.turnKingdomId, CardUse.Crew)
    )

    sites: HexId[] = $derived.by(() => {
        const kingdomId = this.turnKingdomId
        if (!kingdomId || !this.acting(MachineState.StateTurn)) return []
        const kind =
            this.tool === Tool.Reservoir
                ? WaterworkKind.Reservoir
                : this.tool === Tool.Pump ||
                    (this.tool === Tool.Calah && this.target === WaterworkKind.Pump)
                  ? WaterworkKind.Pump
                  : this.tool === Tool.Calah && this.target === WaterworkKind.Reservoir
                    ? WaterworkKind.Reservoir
                    : undefined
        if (!kind) return []
        const candidates = this.tool === Tool.Calah ? calahSites() : HEX_IDS
        return candidates.filter(
            (hexId) => placementBlock(this.gameState, kingdomId, kind, hexId) === undefined
        )
    })

    chooseTool(tool: Tool) {
        this.selection = withTool(this.selection, tool)
    }

    chooseCalahKind(kind: WaterworkKind) {
        this.selection = withTarget(withTool(this.selection, Tool.Calah), kind)
    }

    hireCrew() {
        this.send(this.createPlayerAction(BuyCard, { use: CardUse.Crew }))
    }

    endStateTurn() {
        this.send(this.createPlayerAction(EndStateTurn, {}))
    }

    revolt() {
        this.send(this.createPlayerAction(Revolt, {}))
    }

    barahshumTargets: HexId[] = $derived(
        this.tool === Tool.Barahshum ? barahshumTargets(this.gameState) : []
    )

    keepBarahshum() {
        this.send(this.createPlayerAction(KeepBarahshum, {}))
    }

    assimilable: NationId[] = $derived(
        this.acting(MachineState.StateTurn) && this.turnKingdomId
            ? assimilableNations(this.gameState, this.turnKingdomId)
            : []
    )

    assimilationRange(nationId: NationId) {
        return assimilationRange(nationId)
    }

    proposeAssimilation(nationId: NationId, price: number) {
        this.send(this.createPlayerAction(ProposeAssimilation, { nationId, price }))
    }

    answerRequest(accept: boolean) {
        this.send(this.createPlayerAction(AnswerRequest, { accept }))
    }

    // ── Rainy season ─────────────────────────────────────────────────────────────────────────

    waterPlan: WaterPlan | undefined = $derived.by(() => {
        if (!this.acting(MachineState.DistributingWater)) return undefined
        const { frame } = pendingFrame(this.gameState)
        const targets = waterTargets(this.gameState, frame)
        const irrigable = targets.own ? [targets.own, ...targets.lands] : targets.lands
        const irrigate = this.picks.filter((hexId) => irrigable.includes(hexId))
        const counts = new Map<HexId, number>()
        for (const hexId of this.picks) {
            if (targets.pumps.includes(hexId)) counts.set(hexId, (counts.get(hexId) ?? 0) + 1)
        }
        const forward = [...counts].map(([hexId, amount]) => ({ hexId, amount }))
        const placed = irrigate.length + forward.reduce((total, entry) => total + entry.amount, 0)
        const problem = allocationProblem(this.gameState, frame, { irrigate, forward })
        return { frame, targets, irrigate, forward, placed, ...(problem ? { problem } : {}) }
    })

    waterDeciderId = $derived(
        this.gameState.machineState === MachineState.DistributingWater
            ? deciderOf(this.gameState, pendingFrame(this.gameState).frame)
            : undefined
    )

    distributeWater() {
        const plan = this.waterPlan
        if (!plan || plan.problem) return
        this.send(
            this.createPlayerAction(DistributeWater, {
                hexId: plan.frame.hexId,
                irrigate: plan.irrigate,
                forward: plan.forward
            })
        )
    }

    pendingHarvest = $derived(this.gameState.harvests ? pendingHarvest(this.gameState) : undefined)

    removable: HexId[] = $derived(
        this.acting(MachineState.ChoosingHarvestUse) &&
            this.pendingHarvest &&
            this.pendingHarvest.amount > 0
            ? removableWaterworks(this.gameState, this.pendingHarvest.kingdomId).map(
                  (waterwork) => waterwork.hexId
              )
            : []
    )

    useHarvest(store: boolean, removeHexId?: HexId) {
        this.send(
            this.createPlayerAction(UseHarvest, { store, ...(removeHexId ? { removeHexId } : {}) })
        )
    }

    storeHarvest() {
        if (this.removable.length <= 1) {
            this.useHarvest(true, this.removable[0])
            return
        }
        this.chooseTool(Tool.Store)
    }

    // ── The board ────────────────────────────────────────────────────────────────────────────

    marks: Map<HexId, HexMark> = $derived.by(() => {
        const marks = new Map<HexId, HexMark>()
        if (!this.canAct) return marks
        const set = (hexIds: readonly HexId[], mark: HexMark) => {
            for (const hexId of hexIds) marks.set(hexId, mark)
        }
        if (this.waterPlan) {
            const { targets } = this.waterPlan
            set(targets.own ? [targets.own, ...targets.lands] : targets.lands, HexMark.Irrigate)
            set(targets.pumps, HexMark.Pump)
            set(this.waterPlan.irrigate, HexMark.Picked)
            return marks
        }
        if (this.tool === Tool.Store) {
            set(this.removable, HexMark.Remove)
            return marks
        }
        if (this.diggingBudget) {
            set(this.pathNext, HexMark.Next)
            set(this.picks, HexMark.Path)
            return marks
        }
        if (this.sites.length > 0) {
            set(this.sites, HexMark.Site)
            return marks
        }
        if (this.tool === Tool.Barahshum) {
            set(this.barahshumTargets, HexMark.Site)
            return marks
        }
        set(this.buyable, HexMark.Buy)
        set(this.derForests, HexMark.Buy)
        set(this.sellable, HexMark.Sell)
        if (this.tool === Tool.Sell) set(this.picks, HexMark.Picked)
        if (this.target && this.tool === Tool.Buy) marks.set(this.target, HexMark.Picked)
        return marks
    })

    chooseHex(hexId: HexId) {
        if (!this.canAct) return
        const mark = this.marks.get(hexId)
        if (mark === undefined) return
        if (this.waterPlan) {
            if (mark === HexMark.Picked) {
                this.selection = withPicks(
                    this.selection,
                    this.picks.filter((picked) => picked !== hexId)
                )
            } else if (mark === HexMark.Irrigate || mark === HexMark.Pump) {
                this.selection = withPicks(withTool(this.selection, Tool.Water, 'auto'), [
                    ...this.picks,
                    hexId
                ])
            }
            return
        }
        switch (mark) {
            case HexMark.Remove:
                this.useHarvest(true, hexId)
                return
            case HexMark.Next:
            case HexMark.Path:
                this.extendPath(hexId)
                return
            case HexMark.Site:
                this.placeAt(hexId)
                return
            case HexMark.Buy:
                this.selection = withTarget(withTool(this.selection, Tool.Buy, 'auto'), hexId)
                return
            case HexMark.Sell:
                this.addSale(hexId)
                return
            case HexMark.Picked:
                if (this.tool === Tool.Sell) {
                    this.selection = withPicks(
                        this.selection,
                        this.picks.filter((picked) => picked !== hexId)
                    )
                } else {
                    this.selection = withoutTarget(this.selection)
                }
                return
        }
    }

    private extendPath(hexId: HexId) {
        const base =
            this.tool === Tool.Dig ? this.selection : withTool(this.selection, Tool.Dig, 'auto')
        if (this.picks.at(-1) === hexId) {
            this.selection = withPicks(base, this.picks.slice(0, -1))
            return
        }
        this.selection = withPicks(base, [...this.picks, hexId])
    }

    private addSale(hexId: HexId) {
        const sameType =
            this.tool === Tool.Sell &&
            this.picks.length > 0 &&
            landType(this.picks[0]) === landType(hexId)
        const base =
            this.tool === Tool.Sell ? this.selection : withTool(this.selection, Tool.Sell, 'auto')
        this.selection = withPicks(base, sameType ? [...this.picks, hexId] : [hexId])
    }

    private placeAt(hexId: HexId) {
        switch (this.tool) {
            case Tool.Reservoir:
                this.send(this.createPlayerAction(BuyCard, { use: CardUse.Reservoir, hexId }))
                return
            case Tool.Pump:
                this.send(this.createPlayerAction(BuyCard, { use: CardUse.Pump, hexId }))
                return
            case Tool.Calah:
                if (this.target === WaterworkKind.Pump || this.target === WaterworkKind.Reservoir) {
                    this.send(this.createPlayerAction(DissolveCalah, { kind: this.target, hexId }))
                }
                return
            case Tool.Barahshum:
                this.send(this.createPlayerAction(DissolveBarahshum, { hexId }))
                return
        }
    }

    // One press sends one action; the staged choice is cleared when the new state arrives.
    private send(action: Parameters<typeof this.applyAction>[0]) {
        if (!this.canAct) return
        void this.applyAction(action)
    }
}
