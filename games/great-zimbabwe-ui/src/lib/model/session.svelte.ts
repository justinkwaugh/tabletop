import {
    GameSession,
    undoableStagedSelection,
    type PresentedTransition
} from '@tabletop/frontend-components'
import { RecordedHistory, assert, assertExists, type GameAction } from '@tabletop/common'
import {
    BUILDER_REBATE,
    Bid,
    playOrderSoFar,
    isBid,
    isEndTurn,
    isPassBid,
    isRaiseMonument,
    BuildMonument,
    CRAFTSMAN_TYPES,
    CRAFTSMEN,
    ChooseGod,
    ChooseSpecialist,
    CraftsmanBlock,
    CraftsmanType,
    EndTurn,
    GODS,
    GodId,
    HERD_GAIN,
    HUB_FEE,
    HydratedBuildMonument,
    HydratedZimbabweGameState,
    MachineState,
    MainAction,
    ORTHOGONAL_STEPS,
    PRICES,
    PassBid,
    PlanBlock,
    PlaceCraftsman,
    PlaceFirstMonument,
    PricingRight,
    RESOURCES,
    RaiseMonument,
    RaisesLeftOpen,
    Resource,
    Ritual,
    ajaOpen,
    SPECIALIST_IDS,
    SPECIALISTS,
    SetPrices,
    SpecialistId,
    UseSpecialist,
    availableTechnologyCard,
    buildBlock,
    builderActive,
    cattleAfterGift,
    cellId,
    cellPoint,
    cellsOf,
    chooseSpecialistBlock,
    craftsmanBlock,
    craftsmanCells,
    craftsmanSites,
    giverId,
    godBlock,
    grantedTechnology,
    heldTechnology,
    largestGift,
    minimumGift,
    monumentSites,
    nomadsActive,
    openStartCells,
    plainTable,
    planRaises,
    plannableMonuments,
    pricingRight,
    raisableMonuments,
    reachedResources,
    resourceKindsOf,
    raiseBlock,
    rebirthOpen,
    requirementWithGod,
    resourceTilesLeft,
    ritualPowers,
    standings,
    stockShare,
    sunMonuments,
    tableOf,
    technologyCard,
    technologyRequirementFor,
    tilesLeft,
    travelGod,
    useSpecialistBlock,
    usesThisTurn,
    type CellId,
    type ReachedResource,
    type CraftsmanSite,
    type Offer,
    type PowerAtWork,
    type Price,
    type Standing,
    type Table,
    type TechnologyCardId,
    type ZimbabweGameState
} from '@tabletop/great-zimbabwe'
import { latestPressFirst, type PressOrder } from './pressOrder.js'
import {
    PlanStageOrder,
    Tool,
    planPresses,
    selectedPicks,
    selectedSite,
    selectedSubject,
    selectedTool,
    siteKey,
    siteOf,
    withPick,
    withPlanPress,
    withSite,
    withSubject,
    withTool,
    ZimbabweStageOrder,
    type PlanSelection,
    type ZimbabweSelection
} from './selection.js'
import { plaqueArt } from '../utils/art.js'
import type { ShownCard } from '../utils/cardSheet.js'
import { actionStory, isCraftsmanType, isTracedOnMap, tracedPieces } from '../utils/describe.js'
import { historyGoods, type HistoryGood } from '../utils/historyGoods.js'
import { pieceColors, type PieceColors } from '../utils/palette.js'
import { monumentPress, pressedPlan } from '../utils/raisePlan.js'
import { PowerSense, powerNotes, type PowerNote, type Viewer } from '../utils/powers.js'
import { canTurnInPlace, pressedSite } from '../utils/tileTurns.js'
import { turnRestart, type TurnRestart } from '../utils/turnRestart.js'
import {
    craftsmanPart,
    partsOf,
    planRitual,
    ritualParts,
    resourcePart,
    type RitualPart
} from '../utils/ritualPlan.js'
import { GoodsAim, ritualTradeOff, type RitualTradeOff } from '../utils/ritualTradeOff.js'

type SessionOptions = ConstructorParameters<
    typeof GameSession<ZimbabweGameState, HydratedZimbabweGameState>
>[0]

export type CraftsmanChoice = {
    type: CraftsmanType
    block?: CraftsmanBlock | 'noSite'
    tilesLeft: number
    newRequirement?: number
}

// The cards where they stand beside the map. `show` answers whether they do.
export type CardsColumn = {
    show(): boolean
    leave(): void
}

export type TilePlacement = {
    type: CraftsmanType
    cell: CellId
    turned: boolean
    cells: CellId[]
    newRequirement?: number
    turnsInPlace: boolean
    reached: ReachedResource[]
    // Resources of other kinds in range, which Agwu Nsi lets it work in the placer's own rituals.
    workedInRituals: CellId[]
}

export type Seat = {
    playerId: string
    name: string
    plaque: string | undefined
    colors: PieceColors
    active: boolean
    points: number
    requirement: number
    margin: number
    cattle: number
}

export type RitualView = {
    monumentCell: CellId
    level: number
    goodsNeeded: number
    goods: Offer[]
    // Yemoja's player may raise another player's monument.
    ownerId?: string
    cost: number
    fromPlaque: number
    // Ekwensu's plaque must pay at least what the player cannot, and may pay up to its share.
    plaque?: { least: number; most: number; ownerId: string }
    returned: number
    hubFees: number
    notes: PowerNote[]
    used: ReadonlySet<RitualPart>
    chosen: ReadonlySet<RitualPart>
    avoided: ReadonlySet<RitualPart>
    choices: ReadonlySet<RitualPart>
    spare: ReadonlySet<RitualPart>
    tradeOff?: RitualTradeOff
}

export type PlannedRitual = {
    monumentCell: CellId
    level: number
    // Yemoja's player may raise another player's monument.
    ownerId?: string
    // None when the monument is not raised with the others.
    goods: Offer[]
    cost: number
    block?: PlanBlock
}

export enum PlanCattle {
    // What the gift in hand would leave, the player's plaque counted.
    AfterGift = 'afterGift',
    // What the gifts given so far leave, the player's plaque counted.
    AfterGifts = 'afterGifts',
    Held = 'held',
    // What the player holds now, a round's revenues and gifts before the turn planned for.
    RoundBefore = 'roundBefore'
}

// What raising the monuments the player has pressed would take on a turn of their own. Looked
// at before that turn, and never sent.
export type RaisePlanView = {
    rituals: PlannedRitual[]
    // The map as it travels on the player's own turn.
    table: Table
    cost: number
    returned: number
    // False when the search stopped early: cheaper goods may exist.
    cheapest: boolean
    // The turn planned for is in the round after this one.
    nextRound: boolean
    cattle: number
    cattleFrom: PlanCattle
    used: ReadonlySet<RitualPart>
    avoided: ReadonlySet<RitualPart>
}

export type PriceChoice = {
    cardId: TechnologyCardId
    type: CraftsmanType
    current: Price
    chosen: Price
    allowed: Price[]
}

export type GodInHand = {
    godId: GodId
    cardId?: TechnologyCardId
}

const PLAQUE_PICK = 'plaque='
const GOODS_PICK = 'goods='
const GIFT_PICK = 'gift='

const PLACING_SPECIALISTS: Partial<Record<SpecialistId, Tool>> = {
    [SpecialistId.Shaman]: Tool.Shaman,
    [SpecialistId.RainCeremony]: Tool.Rain
}

// The map as it stood once an action was done, with the pieces the action touched. A ritual
// lists its goods, and `traced` is the one whose making the map draws.
export type HistoryMap = {
    action: GameAction
    state: HydratedZimbabweGameState
    pieces: CellId[][]
    goods: HistoryGood[]
    traced?: HistoryGood
}

export class ZimbabweGameSession extends GameSession<ZimbabweGameState, HydratedZimbabweGameState> {
    private selection: ZimbabweSelection = $state({})
    cardsOpen = $state(false)
    aidOpen = $state(false)
    cardsColumn: CardsColumn | undefined = undefined
    shownCard: ShownCard | undefined = $state()

    // The plan is for the player's next turn of Religion and Culture, which `turn` names: it is
    // gone once that turn begins, and it is nobody else's.
    private keptPlan: { turn: string; selection: PlanSelection } = $state.raw({
        turn: '',
        selection: {}
    })
    private readonly presses: PressOrder

    constructor(options: SessionOptions) {
        super(options)
        this.presses = latestPressFirst(
            undoableStagedSelection(
                ZimbabweStageOrder,
                () => this.selection,
                (selection) => (this.selection = selection)
            ),
            undoableStagedSelection(
                PlanStageOrder,
                () => this.planSelection,
                (selection) => this.keepPlan(selection)
            )
        )
        this.localSelections.register(this.presses.selection)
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

    nameOf(playerId: string | undefined): string {
        return playerId ? this.getPlayerName(playerId) : ''
    }

    table = $derived(tableOf(this.gameState))

    viewer: Viewer = $derived({
        playerId: this.myPlayerId,
        nameOf: (playerId: string | undefined) => this.nameOf(playerId)
    })

    standings: Standing[] = $derived(standings(this.gameState))

    private seatOrder: string[] = $derived.by(() => {
        const state = this.gameState
        return state.generosity ? playOrderSoFar(state.generosity) : state.turnManager.turnOrder
    })

    seats: Seat[] = $derived(
        this.seatOrder.map((playerId) => {
            const color = this.colors.getPlayerColor(playerId)
            const standing = this.standings.find((each) => each.playerId === playerId)
            assertExists(standing, `Player ${playerId} has a standing`)
            return {
                playerId,
                name: this.nameOf(playerId),
                plaque: plaqueArt(color),
                colors: pieceColors(color),
                active: this.gameState.activePlayerIds.includes(playerId),
                points: standing.victoryPoints,
                requirement: standing.requirement,
                margin: standing.margin,
                cattle: this.gameState.cattle(playerId)
            }
        })
    )

    private subject = $derived(this.myStep ? selectedSubject(this.selection) : undefined)
    private site = $derived(this.myStep ? selectedSite(this.selection) : undefined)
    private picks = $derived(this.myStep ? selectedPicks(this.selection) : [])

    private chosenTool = $derived.by(() => {
        const tool = this.myStep ? selectedTool(this.selection) : undefined
        const needsSubject = tool === Tool.Craftsman || tool === Tool.Raise || tool === Tool.God
        return needsSubject && this.subject === undefined ? undefined : tool
    })

    // Obatala's second monument is in hand without a press. It is no stage of the selection, so
    // Undo takes back the monument built.
    anotherMonument = $derived.by(
        () => this.myStep && this.mainAction === MainAction.Monument && this.canBuildMonument
    )

    tool = $derived.by(() => this.chosenTool ?? (this.anotherMonument ? Tool.Monument : undefined))

    craftsmanType = $derived(
        this.tool === Tool.Craftsman && isCraftsmanType(this.subject) ? this.subject : undefined
    )

    chooseMonumentTool() {
        this.selection = this.tool === Tool.Monument ? {} : withTool({}, Tool.Monument)
    }

    chooseCraftsman(type: CraftsmanType) {
        this.selection =
            this.craftsmanType === type
                ? {}
                : withSubject(withTool({}, Tool.Craftsman, 'auto'), type)
    }

    choosePricesTool() {
        this.selection = this.tool === Tool.Prices ? {} : withTool({}, Tool.Prices)
    }

    openStarts: CellId[] = $derived(
        this.acting(MachineState.FirstMonuments) ? openStartCells(this.gameState) : []
    )

    giverId = $derived(giverId(this.gameState))

    giving = $derived(
        this.acting(MachineState.Generosity) && this.gameState.generosity !== undefined
    )

    minimumGift = $derived(
        this.gameState.generosity ? minimumGift(this.gameState.generosity) : undefined
    )

    // The bid to beat, and who made it. Bids and passes run unbroken through a Generosity, so the
    // last bid in that run is the highest; before the history arrives the bidder is not known.
    highBid: { amount: number; playerId?: string } | undefined = $derived.by(() => {
        const amount = this.gameState.generosity?.highestGift ?? 0
        if (amount === 0) return undefined
        const bid = this.actions.findLast((action) => !isPassBid(action))
        return { amount, playerId: isBid(bid) && bid.amount === amount ? bid.playerId : undefined }
    })

    largestGift = $derived(
        this.giving && this.myPlayerId ? largestGift(this.gameState, this.myPlayerId) : 0
    )

    // Aja's player may lay this gift on her card.
    ajaOpen = $derived(
        this.giving && this.myPlayerId !== undefined && ajaOpen(this.gameState, this.myPlayerId)
    )

    giftAmount: number = $derived.by(() => {
        const least = this.minimumGift ?? 1
        const pick = this.picks.findLast((each) => each.startsWith(GIFT_PICK))
        const wanted = pick === undefined ? least : Number(pick.slice(GIFT_PICK.length))
        return Math.min(Math.max(wanted, least), Math.max(this.largestGift, least))
    })

    chooseGift(amount: number) {
        if (!this.giving) return
        this.selection = withPick(this.selection, `${GIFT_PICK}${amount}`)
        this.presses.pressed('passing')
    }

    giftNotes(amount: number): PowerNote[] {
        const playerId = this.myPlayerId
        if (!this.giving || !playerId) return []
        const cattle = stockShare(this.gameState, playerId, amount)
        return cattle > 0
            ? powerNotes(
                  [{ godId: GodId.Elegua, playerId, cattle }],
                  this.viewer,
                  PowerSense.Offered
              )
            : []
    }

    cattleAfterGift(amount: number, toAja = false): number | undefined {
        const playerId = this.myPlayerId
        if (!this.giving || !playerId) return undefined
        return cattleAfterGift(this.gameState, playerId, amount, toAja)
    }

    give(amount: number, toAja = false) {
        this.send(this.createPlayerAction(Bid, { amount, ...(toAja ? { toAja: true } : {}) }))
    }

    passGift() {
        this.send(this.createPlayerAction(PassBid, {}))
    }

    culture = $derived(this.acting(MachineState.ReligionAndCulture))

    private turn = $derived(this.culture ? this.gameState.turn : undefined)

    mainAction: MainAction | undefined = $derived(this.turn?.mainAction)

    canTakeCard = $derived(this.turn !== undefined && !this.turn.cardChosen)

    canBuildMonument = $derived(
        this.culture &&
            this.myPlayerId !== undefined &&
            HydratedBuildMonument.canBuild(this.gameState, this.myPlayerId)
    )

    monumentBlock: string | undefined = $derived(
        this.culture && this.myPlayerId !== undefined
            ? buildBlock(this.gameState, this.myPlayerId)
            : undefined
    )

    craftsmanTypes: CraftsmanType[] = $derived(
        CRAFTSMAN_TYPES.filter((type) => {
            const godId = CRAFTSMEN[type].grantedBy
            return godId === undefined || this.gameState.godsInPlay.includes(godId)
        })
    )

    private sitesByType: Map<CraftsmanType, CraftsmanSite[]> = $derived.by(() => {
        const sites = new Map<CraftsmanType, CraftsmanSite[]>()
        const playerId = this.myPlayerId
        if (!this.culture || !playerId) return sites
        for (const type of this.craftsmanTypes) {
            if (craftsmanBlock(this.gameState, playerId, type) !== undefined) continue
            sites.set(type, craftsmanSites(this.gameState, type, this.table))
        }
        return sites
    })

    private newRequirement(type: CraftsmanType): number | undefined {
        const playerId = this.myPlayerId
        if (!playerId || heldTechnology(this.gameState, playerId, type)) return undefined
        const card = availableTechnologyCard(this.gameState, type)
        return card ? technologyRequirementFor(this.gameState, playerId, card) : undefined
    }

    craftsmanChoices: CraftsmanChoice[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!this.culture || !playerId) return []
        return this.craftsmanTypes.map((type) => {
            const sites = this.sitesByType.get(type)
            const block =
                craftsmanBlock(this.gameState, playerId, type) ??
                (sites?.length === 0 ? ('noSite' as const) : undefined)
            return {
                type,
                block,
                tilesLeft: tilesLeft(this.gameState, type),
                newRequirement: this.newRequirement(type)
            }
        })
    })

    private craftsmanSiteOptions: CraftsmanSite[] = $derived(
        this.craftsmanType ? (this.sitesByType.get(this.craftsmanType) ?? []) : []
    )

    placement: TilePlacement | undefined = $derived.by(() => {
        const type = this.craftsmanType
        if (!type || this.site === undefined) return undefined
        const { cell, turned } = siteOf(this.site)
        const cells = craftsmanCells(type, cell, turned)
        return {
            type,
            cell,
            turned,
            cells,
            newRequirement: this.newRequirement(type),
            turnsInPlace: canTurnInPlace(type, this.craftsmanSiteOptions, { cell, turned }),
            reached: reachedResources(this.gameState, this.table, type, cells),
            workedInRituals: this.workedInRituals(type, cells)
        }
    })

    private workedInRituals(type: CraftsmanType, cells: readonly CellId[]): CellId[] {
        const playerId = this.myPlayerId
        if (!playerId || !this.gameState.adores(playerId, GodId.AgwuNsi)) return []
        const { board, transport, range } = this.table
        const own = resourceKindsOf(type)
        return RESOURCES.filter((resource) => !own.includes(resource)).flatMap((resource) =>
            transport.cellsInRange(cells, board.resourceCells(resource), range)
        )
    }

    private pressCraftsmanSite(pressed: CellId) {
        const type = this.craftsmanType
        if (!type) return
        const next = pressedSite(type, this.craftsmanSiteOptions, pressed, this.placement)
        if (!next) return
        this.selection = withSite(this.selection, siteKey(next.cell, next.turned))
    }

    placeCraftsman(price?: Price) {
        const placement = this.placement
        assertExists(placement, 'A craftsman is placed from the tile in hand')
        this.send(
            this.createPlayerAction(PlaceCraftsman, {
                craftsmanType: placement.type,
                cell: placement.cell,
                turned: placement.turned,
                ...(price !== undefined ? { price } : {})
            })
        )
    }

    raisable: ReadonlySet<CellId> = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!this.culture || !playerId || !this.canAct) return new Set<CellId>()
        return new Set(raisableMonuments(this.gameState, playerId).map((monument) => monument.cell))
    })

    // Kept apart from `ritual`: none of it changes as the player presses.
    private rite = $derived.by(() => {
        const playerId = this.myPlayerId
        if (this.tool !== Tool.Raise || this.subject === undefined || !playerId) return undefined
        const monument = this.gameState.monumentAt(this.subject)
        if (!monument || raiseBlock(this.gameState, playerId, monument) !== undefined) {
            return undefined
        }
        const ritual = new Ritual(this.gameState, playerId, monument, this.table)
        const offers = ritual.offers()
        const raises = new RaisesLeftOpen(this.gameState, playerId, ritual, monument)
        const leftOpenWithoutPresses = raises.anyOthers
            ? raises.leftOpen(raises.keepingOpen(offers, []) ?? [])
            : []
        return {
            playerId,
            monument,
            ritual,
            offers,
            parts: ritualParts(ritual, offers),
            raises,
            leftOpenWithoutPresses
        }
    })

    private goodsInHand = $derived.by(() => {
        const rite = this.rite
        if (!rite) return undefined
        const cheapest = planRitual(rite.ritual, rite.offers, this.partPicks)
        if (!cheapest.offers || !rite.raises.anyOthers) return { plan: cheapest }
        const keepingOpen = planRitual(
            rite.ritual,
            rite.offers,
            this.partPicks,
            rite.raises.keepingOpen
        )
        assertExists(keepingOpen.offers, 'Goods that keep monuments open exist with the cheapest')
        const aim = this.goodsAim
        const tradeOff = ritualTradeOff({
            ritual: rite.ritual,
            raises: rite.raises,
            aim,
            cheapest: cheapest.offers,
            keepingOpen: keepingOpen.offers,
            leftOpenWithoutPresses: rite.leftOpenWithoutPresses
        })
        return { plan: aim === GoodsAim.Cheapest ? cheapest : keepingOpen, tradeOff }
    })

    ritual: RitualView | undefined = $derived.by(() => {
        const rite = this.rite
        const inHand = this.goodsInHand
        if (!rite || !inHand) return undefined
        const { plan, tradeOff } = inHand
        const goods = plan.offers
        if (!goods) return undefined
        const cost = goods.reduce((total, offer) => total + offer.cost, 0)
        const most = rite.ritual.plaqueShare(goods)
        const least = Math.max(0, cost - this.gameState.cattle(rite.playerId))
        const fromPlaque = Math.min(Math.max(this.plaquePick ?? most, least), most)
        const plaqueOwnerId = this.gameState.adoredGod(GodId.Ekwensu)?.playerId
        const lost = goods.reduce((total, offer) => total + offer.lost, 0) - fromPlaque
        const hubs = goods.reduce(
            (total, offer) => total + offer.delivery.hubs.length + offer.delivery.inputHubs.length,
            0
        )
        const used = new Set(goods.flatMap(partsOf))
        const powers = ritualPowers(
            this.gameState,
            rite.playerId,
            rite.monument,
            goods.map((offer) => offer.good),
            fromPlaque,
            this.table
        )
        return {
            monumentCell: rite.monument.cell,
            level: rite.monument.level,
            goodsNeeded: rite.ritual.goodsNeeded,
            goods,
            ...(rite.monument.playerId !== this.myPlayerId
                ? { ownerId: rite.monument.playerId }
                : {}),
            cost,
            fromPlaque,
            ...(most > 0 && plaqueOwnerId !== undefined
                ? { plaque: { least, most, ownerId: plaqueOwnerId } }
                : {}),
            returned: cost - fromPlaque - lost,
            hubFees: hubs * HUB_FEE,
            notes: powerNotes(powers, this.viewer),
            used,
            chosen: new Set(plan.chosen),
            avoided: new Set(plan.avoided),
            choices: new Set([...rite.parts.usable].filter((part) => !used.has(part))),
            spare: new Set([...rite.parts.spare].filter((part) => used.has(part))),
            ...(tradeOff ? { tradeOff } : {})
        }
    })

    private partPicks = $derived(
        this.picks.filter((pick) => !pick.startsWith(PLAQUE_PICK) && !pick.startsWith(GOODS_PICK))
    )

    private goodsAim: GoodsAim = $derived.by(() => {
        const pick = this.picks.findLast((each) => each.startsWith(GOODS_PICK))
        return (
            Object.values(GoodsAim).find((aim) => pick === `${GOODS_PICK}${aim}`) ??
            GoodsAim.KeepOpen
        )
    })

    aimGoods(aim: GoodsAim) {
        if (!this.ritual?.tradeOff || aim === this.goodsAim) return
        this.selection = withPick(this.selection, `${GOODS_PICK}${aim}`)
    }

    private plaquePick: number | undefined = $derived.by(() => {
        const pick = this.picks.findLast((each) => each.startsWith(PLAQUE_PICK))
        return pick === undefined ? undefined : Number(pick.slice(PLAQUE_PICK.length))
    })

    takeFromPlaque(amount: number) {
        const plaque = this.ritual?.plaque
        if (!plaque || amount < plaque.least || amount > plaque.most) return
        this.selection = withPick(this.selection, `${PLAQUE_PICK}${amount}`)
    }

    private partAt(cell: CellId): RitualPart {
        const craftsman = this.gameState.craftsmen.find((held) => cellsOf(held).includes(cell))
        return craftsman ? craftsmanPart(craftsman.id) : resourcePart(cell)
    }

    private pressRitualPart(cell: CellId) {
        const ritual = this.ritual
        if (!ritual) return
        if (this.raisable.has(cell)) {
            this.selection =
                cell === ritual.monumentCell
                    ? {}
                    : withSubject(withTool({}, Tool.Raise, 'auto'), cell)
            return
        }
        const part = this.partAt(cell)
        if (ritual.choices.has(part) || ritual.spare.has(part)) {
            this.selection = withPick(this.selection, part)
        }
    }

    raiseMonument() {
        const ritual = this.ritual
        assertExists(ritual, 'A monument is raised from the ritual in hand')
        this.send(
            this.createPlayerAction(RaiseMonument, {
                cell: ritual.monumentCell,
                goods: ritual.goods.map((offer) => offer.good),
                ...(ritual.fromPlaque > 0 ? { fromPlaque: ritual.fromPlaque } : {})
            })
        )
    }

    // The turn of Religion and Culture the player may plan for: their next one, counted in
    // rounds. Nothing is planned on that turn itself, where the rituals are in hand. A player
    // who has played this round plans for the round after.
    private planTurn: { key: string; nextRound: boolean } | undefined = $derived.by(() => {
        const playerId = this.myPlayerId
        const state = this.gameState
        if (!playerId || this.isViewingHistory || state.result || this.gameCall !== undefined) {
            return undefined
        }
        const round = state.rounds.series.length
        if (state.machineState === MachineState.Generosity) {
            return { key: `${playerId}:${round}`, nextRound: false }
        }
        if (state.machineState !== MachineState.ReligionAndCulture) return undefined
        const turnPlayerId = state.turnPlayerId()
        if (turnPlayerId === undefined || turnPlayerId === playerId) return undefined
        const order = state.turnManager.turnOrder
        const nextRound = order.indexOf(playerId) < order.indexOf(turnPlayerId)
        return { key: `${playerId}:${nextRound ? round + 1 : round}`, nextRound }
    })

    private planSelection: PlanSelection = $derived(
        this.keptPlan.turn === this.planTurn?.key ? this.keptPlan.selection : {}
    )

    private keepPlan(selection: PlanSelection) {
        if (this.planTurn) this.keptPlan = { turn: this.planTurn.key, selection }
    }

    // Monuments the player may take into the plan or out of it.
    planOpen: ReadonlySet<CellId> = $derived.by(() => {
        const playerId = this.myPlayerId
        if (this.planTurn === undefined || !playerId) return new Set<CellId>()
        return new Set(
            plannableMonuments(this.gameState, playerId).map((monument) => monument.cell)
        )
    })

    private planCattle(playerId: string, nextRound: boolean) {
        const state = this.gameState
        if (nextRound) return { cattle: state.cattle(playerId), cattleFrom: PlanCattle.RoundBefore }
        if (this.giving) {
            return {
                cattle: cattleAfterGift(state, playerId, this.giftAmount),
                cattleFrom: PlanCattle.AfterGift
            }
        }
        return state.generosity
            ? { cattle: cattleAfterGift(state, playerId, 0), cattleFrom: PlanCattle.AfterGifts }
            : { cattle: state.cattle(playerId), cattleFrom: PlanCattle.Held }
    }

    // Kept apart from `raisePlan`: the gift's stepper changes none of it.
    private plannedRaises = $derived.by(() => {
        const playerId = this.myPlayerId
        const turn = this.planTurn
        if (!playerId || !turn || this.planOpen.size === 0) return undefined
        const pressed = pressedPlan(planPresses(this.planSelection))
        const plan = planRaises(
            this.gameState,
            playerId,
            pressed.cells.filter((cell) => this.planOpen.has(cell)),
            {
                allows: (offer) => !partsOf(offer).some((part) => pressed.avoided.has(part)),
                nextRound: turn.nextRound
            }
        )
        return { playerId, plan, avoided: pressed.avoided, nextRound: turn.nextRound }
    })

    raisePlan: RaisePlanView | undefined = $derived.by(() => {
        const planned = this.plannedRaises
        if (!planned) return undefined
        const { playerId, plan, avoided, nextRound } = planned
        const goods = plan.raises.flatMap((raise) => raise.goods ?? [])
        const cost = goods.reduce((total, offer) => total + offer.cost, 0)
        const lost = goods.reduce((total, offer) => total + offer.lost, 0)
        return {
            rituals: plan.raises.map((raise) => ({
                monumentCell: raise.monument.cell,
                level: raise.monument.level,
                ...(raise.monument.playerId !== playerId
                    ? { ownerId: raise.monument.playerId }
                    : {}),
                goods: raise.goods ?? [],
                cost: (raise.goods ?? []).reduce((total, offer) => total + offer.cost, 0),
                ...(raise.block !== undefined ? { block: raise.block } : {})
            })),
            table: plan.table,
            cost,
            returned: cost - lost,
            cheapest: plan.cheapest,
            nextRound,
            ...this.planCattle(playerId, nextRound),
            used: new Set(goods.flatMap(partsOf)),
            avoided
        }
    })

    private pressPlan(cell: CellId) {
        const plan = this.raisePlan
        if (!plan) return
        const part = this.partAt(cell)
        if (this.planOpen.has(cell)) {
            this.keepPlan(withPlanPress(this.planSelection, monumentPress(cell)))
        } else if (plan.used.has(part) || plan.avoided.has(part)) {
            this.keepPlan(withPlanPress(this.planSelection, part))
        } else {
            return
        }
        this.presses.pressed('lasting')
    }

    clearPlan() {
        this.keepPlan({})
    }

    // Said once above the cards, so no card repeats it as its own block.
    cardNote: string | undefined = $derived(
        this.turn?.cardChosen ? 'You have taken your card for this turn.' : undefined
    )

    godNote: string | undefined = $derived.by(() => {
        const godId = this.myPlayerId ? this.gameState.godOf(this.myPlayerId) : undefined
        return godId && this.culture
            ? `You already adore ${GODS[godId].name}. You may adore only one god.`
            : undefined
    })

    godChoices = $derived(
        this.gameState.godsInPlay.map((godId) => {
            const playerId = this.myPlayerId
            const mine = this.culture && playerId !== undefined
            const block = mine ? godBlock(this.gameState, playerId, godId) : undefined
            const general = this.cardNote !== undefined || this.godNote !== undefined
            return {
                godId,
                ownerId: this.gameState.adoredGod(godId)?.playerId,
                block: general ? undefined : block,
                requirement: mine ? requirementWithGod(this.gameState, playerId, godId) : undefined,
                canTake: mine && block === undefined
            }
        })
    )

    specialistChoices = $derived(
        SPECIALIST_IDS.map((id) => {
            const playerId = this.myPlayerId
            const mine = this.culture && playerId !== undefined
            const ownerId = this.gameState.specialist(id)?.playerId
            const owned = ownerId !== undefined && ownerId === playerId
            const block = !mine
                ? undefined
                : owned
                  ? useSpecialistBlock(this.gameState, playerId, id)
                  : chooseSpecialistBlock(this.gameState, playerId, id)
            const general = !owned && this.cardNote !== undefined
            return {
                id,
                ownerId,
                block: general ? undefined : block,
                canUse: mine && block === undefined,
                used: this.culture ? usesThisTurn(this.gameState, id) : 0,
                uses: SPECIALISTS[id].usesPerTurn
            }
        })
    )

    ownSpecialists = $derived(
        this.specialistChoices.filter(
            (choice) => choice.ownerId !== undefined && choice.ownerId === this.myPlayerId
        )
    )

    canTakeAnyCard = $derived(
        this.godChoices.some((choice) => choice.canTake) ||
            this.specialistChoices.some((choice) => choice.canUse && choice.ownerId === undefined)
    )

    showCards() {
        if (!this.cardsColumn?.show()) this.cardsOpen = true
    }

    private leaveCards() {
        this.cardsOpen = false
        this.cardsColumn?.leave()
    }

    takeGod(godId: GodId) {
        this.leaveCards()
        const cells = this.sunCellsFor(godId)
        if (cells.length > 1 || grantedTechnology(godId) !== undefined) {
            this.selection = withSubject(withTool({}, Tool.God, 'auto'), godId)
            return
        }
        const [cell] = cells
        this.send(this.createPlayerAction(ChooseGod, { godId, ...(cell ? { cell } : {}) }))
    }

    private sunCellsFor(godId: GodId): CellId[] {
        const playerId = this.myPlayerId
        if (godId !== GodId.Anyanwu || !playerId) return []
        return sunMonuments(this.gameState, playerId).map((monument) => monument.cell)
    }

    godInHand: GodInHand | undefined = $derived.by(() => {
        if (this.tool !== Tool.God || !this.isGodId(this.subject)) return undefined
        const cardId = grantedTechnology(this.subject)
        return { godId: this.subject, ...(cardId !== undefined ? { cardId } : {}) }
    })

    private isGodId(value: string | undefined): value is GodId {
        return value !== undefined && value in GODS
    }

    sunCells: ReadonlySet<CellId> = $derived(
        new Set(this.godInHand && this.canAct ? this.sunCellsFor(this.godInHand.godId) : [])
    )

    takeGodAtPrice(price: Price) {
        const god = this.godInHand
        assert(god?.cardId !== undefined, 'A god is priced when it brings a technology card')
        this.send(this.createPlayerAction(ChooseGod, { godId: god.godId, price }))
    }

    workSpecialist(id: SpecialistId) {
        this.leaveCards()
        const tool = PLACING_SPECIALISTS[id]
        if (tool === undefined) {
            this.sendSpecialist(id, {})
            return
        }
        this.selection = this.tool === tool ? {} : withTool({}, tool)
    }

    placingWith(id: SpecialistId): boolean {
        const tool = PLACING_SPECIALISTS[id]
        return tool !== undefined && this.tool === tool
    }

    private sendSpecialist(id: SpecialistId, placement: { cells?: CellId[]; resource?: Resource }) {
        const owned = this.gameState.specialist(id)?.playerId === this.myPlayerId
        this.send(
            owned
                ? this.createPlayerAction(UseSpecialist, { specialistId: id, ...placement })
                : this.createPlayerAction(ChooseSpecialist, { specialistId: id, ...placement })
        )
    }

    shamanCell = $derived(this.tool === Tool.Shaman ? this.site : undefined)

    shamanResources = $derived(
        RESOURCES.map((resource) => ({
            resource,
            left: resourceTilesLeft(this.gameState, resource)
        }))
    )

    layResource(resource: Resource) {
        const cell = this.shamanCell
        assertExists(cell, 'A resource is laid on the square the shaman holds')
        this.sendSpecialist(SpecialistId.Shaman, { cells: [cell], resource })
    }

    rainCell = $derived(this.tool === Tool.Rain ? this.site : undefined)

    private emptyBeside(cell: CellId): CellId[] {
        const from = cellPoint(cell)
        return ORTHOGONAL_STEPS.map((step) =>
            cellId({ x: from.x + step.x, y: from.y + step.y })
        ).filter((beside) => this.table.board.isEmptyLand(beside))
    }

    pricing: PricingRight | undefined = $derived(
        this.culture && this.myPlayerId ? pricingRight(this.gameState, this.myPlayerId) : undefined
    )

    priceChoices: PriceChoice[] = $derived.by(() => {
        const playerId = this.myPlayerId
        const right = this.pricing
        if (!playerId || right === undefined) return []
        const chosen = new Map(
            this.picks.map((pick) => {
                const [cardId, price] = pick.split('=')
                return [cardId, Number(price)] as const
            })
        )
        return this.gameState.technologiesOf(playerId).map((technology) => {
            const wanted = chosen.get(technology.cardId)
            return {
                cardId: technology.cardId,
                type: technologyCard(technology.cardId).type,
                current: technology.price,
                chosen: PRICES.find((price) => price === wanted) ?? technology.price,
                allowed: PRICES.filter(
                    (price) => right === PricingRight.Any || price >= technology.price
                )
            }
        })
    })

    priceChanges = $derived(
        this.priceChoices
            .filter((choice) => choice.chosen !== choice.current)
            .map((choice) => ({ cardId: choice.cardId, price: choice.chosen }))
    )

    choosePrice(cardId: TechnologyCardId, price: Price) {
        if (this.tool !== Tool.Prices) return
        this.selection = withPick(this.selection, `${cardId}=${price}`)
    }

    setPrices() {
        if (this.priceChanges.length === 0) return
        this.send(this.createPlayerAction(SetPrices, { prices: this.priceChanges }))
    }

    endTurn() {
        this.send(this.createPlayerAction(EndTurn, {}))
    }

    private turnPowers: PowerAtWork[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!this.culture || !playerId) return []
        if (this.tool === Tool.Raise || this.tool === Tool.Prices || this.tool === Tool.God) {
            return []
        }
        const state = this.gameState
        const powers: PowerAtWork[] = []
        if (this.canBuildMonument) {
            if (rebirthOpen(state, playerId)) powers.push({ godId: GodId.Oya, playerId })
            else if (this.mainAction === MainAction.Monument) {
                powers.push({ godId: GodId.Obatala, playerId })
            }
            if (nomadsActive(state)) powers.push({ specialistId: SpecialistId.Nomads, playerId })
        }
        const herded = usesThisTurn(state, SpecialistId.Herd)
        if (herded > 0) {
            powers.push({
                specialistId: SpecialistId.Herd,
                playerId,
                cattle: herded * (SPECIALISTS[SpecialistId.Herd].cost + HERD_GAIN)
            })
        }
        const placing = this.craftsmanChoices.filter((choice) => choice.block === undefined)
        if (builderActive(state) && placing.length > 0) {
            powers.push({ specialistId: SpecialistId.Builder, playerId, cattle: BUILDER_REBATE })
        }
        const lowered = placing.some(
            (choice) =>
                choice.newRequirement !== undefined &&
                availableTechnologyCard(state, choice.type)?.requirement !== choice.newRequirement
        )
        if (lowered) powers.push({ godId: GodId.Gu, playerId })
        const others = [...this.raisable].some(
            (cell) => state.monumentAt(cell)?.playerId !== playerId
        )
        if (others && this.tool === undefined) powers.push({ godId: GodId.Yemoja, playerId })
        if (this.placement && this.placement.workedInRituals.length > 0) {
            powers.push({ godId: GodId.AgwuNsi, playerId })
        }
        const godId = travelGod(state)
        const type = this.craftsmanType
        if (godId !== undefined && type !== undefined) {
            const plain = craftsmanSites(state, type, plainTable(state))
            if (plain.length < this.craftsmanSiteOptions.length) powers.push({ godId, playerId })
        }
        return powers
    })

    turnNotes: PowerNote[] = $derived(powerNotes(this.turnPowers, this.viewer, PowerSense.Offered))

    priceNotes: PowerNote[] = $derived.by(() => {
        const playerId = this.myPlayerId
        return playerId && this.pricing === PricingRight.Any
            ? powerNotes([{ godId: GodId.Dziva, playerId }], this.viewer, PowerSense.Offered)
            : []
    })

    cardsAtWork: ReadonlySet<string> = $derived.by(() => {
        const turn = this.gameState.turn
        const playerId = this.gameState.turnPlayerId()
        const paid =
            turn && playerId !== undefined
                ? powerNotes(
                      turn.specialistsUsed.map((specialistId) => ({
                          specialistId,
                          playerId
                      })),
                      this.viewer
                  )
                : []
        const shown = [
            ...(this.ritual?.notes ?? []),
            ...this.turnNotes,
            ...(this.tool === Tool.Prices ? this.priceNotes : []),
            ...this.giftNotes(this.giftAmount)
        ]
        return new Set([...paid, ...shown].map((note) => note.key))
    })

    siteCells: ReadonlySet<CellId> = $derived.by(() => {
        if (!this.canAct) return new Set<CellId>()
        if (this.openStarts.length > 0) return new Set(this.openStarts)
        const type = this.craftsmanType
        switch (this.tool) {
            case Tool.Monument:
                return new Set(monumentSites(this.gameState, this.table.board))
            case Tool.Craftsman:
                return new Set(
                    type
                        ? this.craftsmanSiteOptions.flatMap((site) =>
                              craftsmanCells(type, site.cell, site.turned)
                          )
                        : []
                )
            case Tool.Shaman:
                return new Set(this.table.board.emptyLandCells())
            case Tool.Rain:
                if (this.rainCell !== undefined) return new Set<CellId>()
                return new Set(
                    this.table.board
                        .emptyLandCells()
                        .filter((cell) => this.emptyBeside(cell).length > 0)
                )
            default:
                return new Set<CellId>()
        }
    })

    rainEnds: ReadonlySet<CellId> = $derived(
        new Set(this.rainCell !== undefined && this.canAct ? this.emptyBeside(this.rainCell) : [])
    )

    pressCell(cell: CellId) {
        if (this.raisePlan) {
            this.pressPlan(cell)
            return
        }
        if (!this.canAct) return
        if (this.acting(MachineState.FirstMonuments)) {
            if (this.siteCells.has(cell)) {
                this.send(this.createPlayerAction(PlaceFirstMonument, { cell }))
            }
            return
        }
        if (!this.culture) return
        switch (this.tool) {
            case Tool.Monument:
                if (this.siteCells.has(cell)) {
                    this.send(this.createPlayerAction(BuildMonument, { cell }))
                }
                return
            case Tool.Craftsman:
                this.pressCraftsmanSite(cell)
                return
            case Tool.Shaman:
                if (this.siteCells.has(cell)) this.selection = withSite(this.selection, cell)
                return
            case Tool.Rain:
                if (this.rainCell !== undefined && this.rainEnds.has(cell)) {
                    this.sendSpecialist(SpecialistId.RainCeremony, { cells: [this.rainCell, cell] })
                } else if (this.siteCells.has(cell)) {
                    this.selection = withSite(this.selection, cell)
                }
                return
            case Tool.Raise:
                this.pressRitualPart(cell)
                return
            case Tool.God:
                if (this.godInHand && this.sunCells.has(cell)) {
                    this.send(
                        this.createPlayerAction(ChooseGod, { godId: this.godInHand.godId, cell })
                    )
                }
                return
            case Tool.Prices:
                return
            default:
                if (this.raisable.has(cell)) {
                    this.selection = withSubject(withTool({}, Tool.Raise, 'auto'), cell)
                }
        }
    }

    private cellsOfParts(pressed: (part: RitualPart) => boolean): CellId[] {
        return [
            ...this.gameState.craftsmen
                .filter((craftsman) => pressed(craftsmanPart(craftsman.id)))
                .flatMap((craftsman) => cellsOf(craftsman)),
            ...[...this.table.board.squares.values()]
                .filter((square) => pressed(resourcePart(square.cell)))
                .map((square) => square.cell)
        ]
    }

    pressCells: ReadonlySet<CellId> = $derived.by(() => {
        const plan = this.raisePlan
        if (plan) {
            const parts = plan.rituals.length > 0 ? [...plan.used, ...plan.avoided] : []
            return new Set([...this.planOpen, ...this.cellsOfParts((part) => parts.includes(part))])
        }
        const cells = new Set<CellId>([...this.siteCells, ...this.rainEnds, ...this.sunCells])
        if (!this.canAct) return cells
        if (this.tool === undefined || this.tool === Tool.Raise) {
            for (const cell of this.raisable) cells.add(cell)
        }
        const ritual = this.ritual
        if (!ritual) return cells
        for (const cell of this.cellsOfParts(
            (part) => ritual.choices.has(part) || ritual.spare.has(part)
        )) {
            cells.add(cell)
        }
        return cells
    })

    // True while the position on screen was put there in silence, which no listener saw: what
    // settles by itself in the layout stays still for it.
    restoredSilently = $state(false)

    override beforeNewState(transition: PresentedTransition) {
        this.restoredSilently = transition.intent === 'silent'
    }

    override shouldAutoStepAction(action: GameAction, next?: GameAction) {
        return isEndTurn(action) || super.shouldAutoStepAction(action, next)
    }

    latestStoriedAction: GameAction | undefined = $derived(
        this.actions.findLast((action) => actionStory(action) !== undefined)
    )

    historyStep: GameAction | undefined = $derived(
        this.isViewingHistory ? this.latestStoriedAction : undefined
    )

    historyTrace: CellId[][] = $derived(
        this.historyStep
            ? tracedPieces(this.historyStep, (craftsmanId) =>
                  cellsOf(this.gameState.craftsman(craftsmanId))
              )
            : []
    )

    // Opened on a state shown, and gone as soon as another is.
    private historyMapOpened = $state.raw<{
        shown: HydratedZimbabweGameState
        map: HistoryMap
    }>()

    historyMap: HistoryMap | undefined = $derived(
        this.historyMapOpened?.shown === this.gameState ? this.historyMapOpened.map : undefined
    )

    showsOnMap(action: GameAction): boolean {
        return isTracedOnMap(action)
    }

    showHistoryMap(action: GameAction) {
        const recorded = new RecordedHistory(this.gameState.dehydrate(), this.actions)
        const state = this.runtime.hydrator.hydrateState(recorded.after(action.id))
        this.historyMapOpened = {
            shown: this.gameState,
            map: {
                action,
                state,
                pieces: tracedPieces(action, (craftsmanId) =>
                    cellsOf(state.craftsman(craftsmanId))
                ),
                goods: isRaiseMonument(action) ? historyGoods(action, state) : []
            }
        }
    }

    traceHistoryGood(good: HistoryGood) {
        const opened = this.historyMapOpened
        if (!opened?.map.goods.includes(good)) return
        this.historyMapOpened = {
            ...opened,
            map: { ...opened.map, traced: opened.map.traced === good ? undefined : good }
        }
    }

    closeHistoryMap() {
        this.historyMapOpened = undefined
    }

    turnRestart: TurnRestart | undefined = $derived.by(() => {
        if (this.isViewingHistory) return undefined
        const reach = this.actions.length - this.undoableActions({ stopAtReveal: false }).length
        return turnRestart(this.actions, reach, this.undoableAction)
    })

    restartTurn() {
        if (!this.turnRestart || this.busy) return
        void this.undoCommittedAction(this.turnRestart.target)
    }

    private send(action: Parameters<typeof this.applyAction>[0]) {
        if (!this.canAct) return
        void this.applyAction(action)
    }
}
