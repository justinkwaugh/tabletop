import { GameSession, undoableStagedSelection } from '@tabletop/frontend-components'
import { RecordedHistory, assertExists, type GameAction } from '@tabletop/common'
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
    DEFAULT_AUTOPASS_STOPS,
    SetAutopass,
    declaredAutopass,
    type Autopass,
    type AutopassStop,
    Revolt,
    SellLand,
    SkipEridu,
    UseDer,
    UseHarvest,
    WaterworkKind,
    allocationProblem,
    assimilableNations,
    nationController,
    assimilationRange,
    availableEra,
    forecastWith,
    invasionForecast,
    invasionRisk,
    InvasionRisk,
    type InvasionForecast,
    barahshumTargets,
    buyBlock,
    calahSites,
    canAffordCard,
    cardPrice,
    crewDiggingBudget,
    currentKingdomId,
    deciderOf,
    forcedSaleBlock,
    crewPayment,
    type CrewPayment,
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
    canFinishPath,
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
    usableWater,
    pumpRoom,
    type DiggingBudget,
    Terrain,
    type HexId,
    type CanalId,
    type KingdomId,
    type UrGameState,
    type WaterFrame,
    type WaterTargets
} from '@tabletop/ur-1830-bc'
import {
    Tool,
    selectedPicks,
    buildOf,
    buildToolFor,
    isNationId,
    isWaterworkKind,
    selectedTarget,
    selectedTool,
    toolChosen,
    withPicks,
    withTarget,
    withTool,
    withoutTarget,
    UrStageOrder,
    type UrSelection
} from './selection.js'
import { tracedAreas, tracedCanals } from '../utils/trace.js'
import { describeAction } from '../utils/describe.js'

type SessionOptions = ConstructorParameters<typeof GameSession<UrGameState, HydratedUrGameState>>[0]

// How a hex answers a press, and how the board marks it.
export enum HexMark {
    Buy = 'buy',
    Sell = 'sell',
    // A place to build where the waterwork would make a Southern invasion more likely.
    RiskySite = 'riskySite',
    // Land of the same type as the land picked to sell, which the same sale can add.
    SellMore = 'sellMore',
    // Land picked to sell.
    ForSale = 'forSale',
    Picked = 'picked',
    Path = 'path',
    Next = 'next',
    Site = 'site',
    Irrigate = 'irrigate',
    Pump = 'pump',
    // Land chosen to irrigate, and a pump's own land, which it always irrigates.
    Watered = 'watered',
    OwnLand = 'ownLand',
    Remove = 'remove'
}

// While it rains the forecast is moot: the water on the river shows what happens.
const UNFORECAST = new Set<MachineState>([
    MachineState.FlowingWater,
    MachineState.DistributingWater,
    MachineState.EndOfGame
])
const RISK_ORDER = [InvasionRisk.None, InvasionRisk.Possible, InvasionRisk.Certain]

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
    // The water that can be used here; the rest goes back the way it came.
    usable: number
    // The pumps that could use more water on top of what is placed.
    room: Map<HexId, number>
    problem?: string
}

// A moment of the history: its actions, the position just after them, and where they happened.
export type HistoryMap = {
    actions: GameAction[]
    state: HydratedUrGameState
    trace: HexId[]
    canals: CanalId[]
    // The state whose turn it was, for its waterworks' colour.
    kingdomId?: KingdomId
}

export type Spotlight = { kingdomId: KingdomId } | { nationId: NationId }

export class UrGameSession extends GameSession<UrGameState, HydratedUrGameState> {
    private selection: UrSelection = $state({})
    spotlight: Spotlight | undefined = $state()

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

    dividingNations = $derived(
        this.gameState.machineState === MachineState.DividingNations ||
            this.gameState.machineState === MachineState.NationAuction
    )

    treatyNationId = $derived(this.gameState.division ? treatyNationId(this.gameState) : undefined)

    treatyPrice = $derived(
        this.treatyNationId ? treatyPrice(this.gameState, this.treatyNationId) : undefined
    )

    offerableNations: NationId[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!this.acting(MachineState.DividingNations) || !playerId) return []
        return laterNationIds(this.gameState).filter(
            (nationId) => this.gameState.money(playerId) >= minimumOffer(this.gameState, nationId)
        )
    })

    minimumOffer(nationId: NationId): number {
        return minimumOffer(this.gameState, nationId)
    }

    acquireNation() {
        const nationId = this.treatyNationId
        assertExists(nationId, 'Nations are being divided')
        this.send(this.createPlayerAction(AcquireNation, { nationId }))
    }

    offerForNation(nationId: NationId, amount: number) {
        this.send(this.createPlayerAction(OfferForNation, { nationId, amount }))
    }

    offerTarget = $derived(
        this.tool === Tool.Offer && isNationId(this.target) ? this.target : undefined
    )

    chooseOfferNation(nationId: NationId) {
        this.selection = withTarget(withTool(this.selection, Tool.Offer, 'auto'), nationId)
    }

    offerCeiling(nationId: NationId): number {
        if (!this.myPlayerId) return 0
        const top = this.gameState.nation(nationId).offers.at(-1)
        const own = top?.playerId === this.myPlayerId ? top.amount : 0
        return this.gameState.money(this.myPlayerId) + own
    }

    passNations() {
        this.send(this.createPlayerAction(PassNations, {}))
    }

    // The auction among the players holding offers on a nation when its turn comes.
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

    buyable: HexId[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!this.settling || !playerId || this.gameState.settlement?.turn.bought) return []
        return LAND_HEX_IDS.filter(
            (hexId) => buyBlock(this.gameState, playerId, hexId) === undefined
        )
    })

    // Der's free forest, if the viewer owns Der and has not bought this turn.
    derForests: HexId[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!this.settling || !playerId || !this.validActionTypes.includes('UseDer')) return []
        return LAND_HEX_IDS.filter(
            (hexId) =>
                landType(hexId) === Terrain.Forest &&
                buyBlock(this.gameState, playerId, hexId, { free: true }) === undefined
        )
    })

    // Land of the viewer's that one selling action could add to the current choice.
    sellable: HexId[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!playerId) return []
        const forced = this.acting(MachineState.StateTurn) && this.forcedToSell
        if (!this.settling && !forced) return []
        const picked = this.tool === Tool.Sell ? this.picks : []
        return LAND_HEX_IDS.filter((hexId) => {
            if (this.gameState.ownerOf(hexId) !== playerId || picked.includes(hexId)) return false
            const next = this.extendsSale(hexId) ? [...picked, hexId] : [hexId]
            return forced && this.turnKingdomId
                ? forcedSaleBlock(this.gameState, this.turnKingdomId, next) === undefined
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

    // The viewer's autopass, standing or stopped, which only they are shown.
    myAutopass: Autopass | undefined = $derived(
        this.myPlayerId && this.gameState.machineState === MachineState.Settlement
            ? declaredAutopass(this.gameState, this.myPlayerId)
            : undefined
    )

    autopassStanding = $derived(this.myAutopass !== undefined && !this.myAutopass.stopped)

    // Why the viewer's autopass stopped, told only on the turn it stopped at.
    autopassStoppedNow = $derived(
        this.isMyTurn &&
            this.myAutopass?.stoppedAtTurn === this.gameState.turnManager.currentTurn()?.start
            ? this.myAutopass?.stopped
            : undefined
    )

    // Declared in a turn the viewer has bought or sold in, it starts on their next turn.
    autopassStartsNextTurn = $derived(
        this.isMyTurn && this.gameState.settlement?.turn.acted === true
    )

    // The ticks for the next declaration, one set for both panels.
    autopassStops: AutopassStop[] = $state([...DEFAULT_AUTOPASS_STOPS])

    canSetAutopass = $derived(
        !this.isViewingHistory &&
            !this.busy &&
            this.gameCall === undefined &&
            this.validActionTypes.includes('SetAutopass')
    )

    showsAutopass = $derived(
        !this.isViewingHistory &&
            (this.validActionTypes.includes('SetAutopass') || this.autopassStanding)
    )

    // Declares an autopass with the given stops, replacing the viewer's last one, which it must
    // name (ADR 0008); no stops withdraws it. Unlike the turn's actions, a waiting player may
    // send it.
    setAutopass(stops: AutopassStop[] | undefined) {
        if (!this.canSetAutopass) return
        void this.applyAction(
            this.withSupersededAction(
                this.createPlayerAction(SetAutopass, {
                    outOfTurn: true,
                    supersedable: true,
                    // A plain copy: replaying a replacement clones it, and ticks may be $state.
                    ...(stops ? { stops: [...stops] } : {})
                })
            )
        )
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

    // Only areas from which a canal the crew may dig can still be finished.
    pathNext: HexId[] = $derived.by(() => {
        const budget = this.diggingBudget
        if (!budget) return []
        const last = this.picks.at(-1)
        if (last === undefined) {
            return HEX_IDS.filter((hexId) => canFinishPath(this.gameState, [hexId], budget))
        }
        return neighbours(last).filter(
            (hexId) =>
                !this.picks.includes(hexId) &&
                canFinishPath(this.gameState, [...this.picks, hexId], budget)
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

    // How the crew the state must hire would be paid for, while it must hire one.
    crewPayment: CrewPayment | undefined = $derived(
        this.needsCrew && this.turnKingdomId
            ? crewPayment(this.gameState, this.turnKingdomId)
            : undefined
    )

    forcedToSell = $derived(
        this.needsCrew &&
            this.turnKingdomId !== undefined &&
            !canAffordCard(this.gameState, this.turnKingdomId, CardUse.Crew)
    )

    // The waterwork being placed, from its card or from Calah.
    siteKind: WaterworkKind | undefined = $derived.by(() => {
        if (this.tool !== Tool.Calah) return buildOf(this.tool)?.kind
        return isWaterworkKind(this.target) ? this.target : undefined
    })

    sites: HexId[] = $derived.by(() => {
        const kingdomId = this.turnKingdomId
        const kind = this.siteKind
        if (!kingdomId || !kind || !this.acting(MachineState.StateTurn)) return []
        const candidates = this.tool === Tool.Calah ? calahSites() : HEX_IDS
        return candidates.filter(
            (hexId) => placementBlock(this.gameState, kingdomId, kind, hexId) === undefined
        )
    })

    // The water the coming rainy season can send to the sea, from the board as it stands; none
    // while it rains, when the water on the river shows it.
    invasion: InvasionForecast | undefined = $derived.by(() => {
        const state = this.gameState
        if (state.result !== undefined || UNFORECAST.has(state.machineState)) return undefined
        return invasionForecast(state)
    })

    invasionRisk: InvasionRisk = $derived(
        this.invasion ? invasionRisk(this.invasion) : InvasionRisk.None
    )

    // Sites where the waterwork being placed would make a Southern invasion more likely.
    riskySites: Map<HexId, InvasionRisk> = $derived.by(() => {
        const risky = new Map<HexId, InvasionRisk>()
        const kingdomId = this.turnKingdomId
        const kind = this.siteKind
        if (!kingdomId || !kind || this.invasionRisk === InvasionRisk.Certain) return risky
        const era = availableEra(this.gameState)
        for (const hexId of this.sites) {
            const risk = invasionRisk(forecastWith(this.gameState, { hexId, kingdomId, kind, era }))
            if (RISK_ORDER.indexOf(risk) > RISK_ORDER.indexOf(this.invasionRisk)) {
                risky.set(hexId, risk)
            }
        }
        return risky
    })

    chooseCard(use: CardUse) {
        const tool = buildToolFor(use)
        if (tool) this.chooseTool(tool)
        else this.hireCrew()
    }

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

    // The nation the state's monarch is naming a price for, chosen from the panel.
    assimilating = $derived(
        this.tool === Tool.Assimilate && isNationId(this.target) ? this.target : undefined
    )

    // Choosing among other players' nations: a step of its own, which Undo takes back.
    choosingOtherNation = $derived(
        this.tool === Tool.Assimilate &&
            this.assimilating === undefined &&
            toolChosen(this.selection)
    )

    // A nation of the monarch's own is chosen in one press; another's from that list.
    chooseAssimilation(nationId: NationId) {
        const base = this.choosingOtherNation
            ? this.selection
            : withTool(this.selection, Tool.Assimilate, 'auto')
        this.selection = withTarget(base, nationId)
    }

    // Who must agree the price, when it is not the monarch proposing it.
    assimilationAnswerer(nationId: NationId): string | undefined {
        const controller = nationController(this.gameState, nationId)
        return controller === this.myPlayerId ? undefined : controller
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
        // A pump irrigates its own land first, so that is never the player's choice.
        const own = targets.own && frame.amount > 0 ? [targets.own] : []
        const irrigate = [...own, ...this.picks.filter((hexId) => targets.lands.includes(hexId))]
        const counts = new Map<HexId, number>()
        for (const hexId of this.picks) {
            if (targets.pumps.includes(hexId)) counts.set(hexId, (counts.get(hexId) ?? 0) + 1)
        }
        const forward = [...counts].map(([hexId, amount]) => ({ hexId, amount }))
        const placed = irrigate.length + forward.reduce((total, entry) => total + entry.amount, 0)
        const usable = usableWater(this.gameState, frame)
        const room = new Map(
            targets.pumps.map((hexId) => [
                hexId,
                pumpRoom(this.gameState, frame, { irrigate, forward }, hexId)
            ])
        )
        const problem = allocationProblem(this.gameState, frame, { irrigate, forward })
        return {
            frame,
            targets,
            irrigate,
            forward,
            placed,
            usable,
            room,
            ...(problem ? { problem } : {})
        }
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

    // While history is shown, the latest step the scribe recorded: silent steps, such as a turn
    // ending by itself, leave the line and the map on the step before them.
    historyStep: { action: GameAction; text: string } | undefined = $derived.by(() => {
        if (!this.isViewingHistory) return undefined
        for (let index = this.actions.length - 1; index >= 0; index--) {
            const action = this.actions[index]
            const text = describeAction(action, (playerId) => this.nameOf(playerId))
            if (text !== undefined) return { action, text }
        }
        return undefined
    })

    // The areas that step happened in, outlined on the map, and the canals it dug, lit.
    historyTrace: HexId[] = $derived(
        this.historyStep ? [...new Set(tracedAreas(this.historyStep.action))] : []
    )
    historyCanals: CanalId[] = $derived(
        this.historyStep ? tracedCanals(this.historyStep.action) : []
    )

    // A moment of the history shown as the map stood just after it, opened from the history
    // panel. Opened on the position on screen, and gone as soon as another is shown.
    private historyMapOpened = $state.raw<{ shown: HydratedUrGameState; map: HistoryMap }>()

    historyMap: HistoryMap | undefined = $derived(
        this.historyMapOpened?.shown === this.gameState ? this.historyMapOpened.map : undefined
    )

    showsOnMap(action: GameAction): boolean {
        return tracedAreas(action).length > 0 || tracedCanals(action).length > 0
    }

    showHistoryMap(actions: GameAction[], kingdomId?: KingdomId) {
        const last = actions.at(-1)
        assertExists(last, 'A history step has its actions')
        const recorded = new RecordedHistory(this.gameState.dehydrate(), this.actions)
        this.historyMapOpened = {
            shown: this.gameState,
            map: {
                actions,
                state: this.runtime.hydrator.hydrateState(recorded.after(last.id)),
                trace: [...new Set(actions.flatMap(tracedAreas))],
                canals: actions.flatMap(tracedCanals),
                ...(kingdomId ? { kingdomId } : {})
            }
        }
    }

    closeHistoryMap() {
        this.historyMapOpened = undefined
    }

    marks: Map<HexId, HexMark> = $derived.by(() => {
        const marks = new Map<HexId, HexMark>()
        if (!this.canAct) return marks
        const set = (hexIds: readonly HexId[], mark: HexMark) => {
            for (const hexId of hexIds) marks.set(hexId, mark)
        }
        if (this.waterPlan) {
            const { targets, placed, usable, forward, room } = this.waterPlan
            // Once all the water that can be used is placed, only what holds some can be pressed,
            // to take it back; so too a pump that can use no more.
            const full = placed >= usable
            if (!full) {
                set(targets.lands, HexMark.Irrigate)
                set(
                    targets.pumps.filter((hexId) => (room.get(hexId) ?? 0) > 0),
                    HexMark.Pump
                )
            }
            set(
                forward.map((entry) => entry.hexId),
                HexMark.Pump
            )
            set(this.waterPlan.irrigate, HexMark.Watered)
            if (targets.own && this.waterPlan.irrigate.includes(targets.own)) {
                marks.set(targets.own, HexMark.OwnLand)
            }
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
            set([...this.riskySites.keys()], HexMark.RiskySite)
            return marks
        }
        if (this.tool === Tool.Barahshum) {
            set(this.barahshumTargets, HexMark.Site)
            return marks
        }
        set(this.buyable, HexMark.Buy)
        set(this.derForests, HexMark.Buy)
        for (const hexId of this.sellable) {
            marks.set(hexId, this.extendsSale(hexId) ? HexMark.SellMore : HexMark.Sell)
        }
        if (this.tool === Tool.Sell) set(this.picks, HexMark.ForSale)
        if (this.target && this.tool === Tool.Buy) marks.set(this.target, HexMark.Picked)
        return marks
    })

    chooseHex(hexId: HexId) {
        if (!this.canAct) return
        const mark = this.marks.get(hexId)
        if (mark === undefined) return
        if (this.waterPlan) {
            const full = this.waterPlan.placed >= this.waterPlan.usable
            const pumpFull = full || (this.waterPlan.room.get(hexId) ?? 0) === 0
            if (mark === HexMark.Watered || (mark === HexMark.Pump && pumpFull)) {
                // Takes back the land, or one of the units sent to the pump.
                const index = this.picks.lastIndexOf(hexId)
                this.selection = withPicks(
                    this.selection,
                    this.picks.filter((_, at) => at !== index)
                )
            } else if (!full && (mark === HexMark.Irrigate || mark === HexMark.Pump)) {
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
            case HexMark.RiskySite:
                this.placeAt(hexId)
                return
            case HexMark.Buy:
                // A plain purchase goes straight through; only Der's free forest is a choice.
                if (!this.derForests.includes(hexId)) {
                    this.buyLand(hexId)
                    return
                }
                this.selection = withTarget(withTool(this.selection, Tool.Buy, 'auto'), hexId)
                return
            case HexMark.Sell:
            case HexMark.SellMore:
                this.addSale(hexId)
                return
            case HexMark.ForSale:
                this.dropPick(hexId)
                return
            case HexMark.Picked:
                if (this.tool === Tool.Sell) this.dropPick(hexId)
                else this.selection = withoutTarget(this.selection)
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

    // One selling action sells land of one type: land of the picks' type joins them.
    private extendsSale(hexId: HexId): boolean {
        const first = this.tool === Tool.Sell ? this.picks[0] : undefined
        return first !== undefined && landType(first) === landType(hexId)
    }

    private addSale(hexId: HexId) {
        const base =
            this.tool === Tool.Sell ? this.selection : withTool(this.selection, Tool.Sell, 'auto')
        this.selection = withPicks(base, this.extendsSale(hexId) ? [...this.picks, hexId] : [hexId])
    }

    private dropPick(hexId: HexId) {
        this.selection = withPicks(
            this.selection,
            this.picks.filter((picked) => picked !== hexId)
        )
    }

    private placeAt(hexId: HexId) {
        const build = buildOf(this.tool)
        if (build) {
            this.send(this.createPlayerAction(BuyCard, { use: build.use, hexId }))
        } else if (this.tool === Tool.Calah && isWaterworkKind(this.target)) {
            this.send(this.createPlayerAction(DissolveCalah, { kind: this.target, hexId }))
        } else if (this.tool === Tool.Barahshum) {
            this.send(this.createPlayerAction(DissolveBarahshum, { hexId }))
        }
    }

    // One press sends one action; the staged choice is cleared when the new state arrives.
    private send(action: Parameters<typeof this.applyAction>[0]) {
        if (!this.canAct) return
        void this.applyAction(action)
    }
}
