import {
    GameSession,
    undoableStagedSelection,
    type PresentedTransition
} from '@tabletop/frontend-components'
import type { GameAction } from '@tabletop/common'
import {
    AnswerPlayer,
    AskKind,
    AskPlayer,
    DeclineOffer,
    Assassinate,
    Bribe,
    BuyCard,
    BuyGift,
    CAPABILITY_CARDS,
    Campaign,
    Capability,
    CapabilityKind,
    type KeptCapability,
    ChangeRegime,
    ChooseLoyalty,
    Commerce,
    Conscript,
    Consolidate,
    CounterEspionage,
    DiscardCard,
    EMPIRES,
    EndTurn,
    FreePrisoner,
    GiveRupees,
    GiveUpPiece,
    HideCard,
    Imprison,
    KeepCards,
    LoseMinister,
    MODES,
    MachineState,
    PayDebt,
    PayKohINoor,
    AnswerPlan,
    OrderCapability,
    SUPPLY_RAID_COST,
    StandingOrder,
    commandable,
    PayOverhead,
    PieceKind,
    PlaceUnit,
    PlayCard,
    RecruitSpy,
    RecruitTribe,
    Reinforce,
    ShedHand,
    Side,
    SpecialAction,
    TakeBadal,
    TakeRupee,
    TargetKind,
    TaskKind,
    Tax,
    Terrorize,
    Travel,
    TrimTableau,
    UnitKind,
    WithdrawUnits,
    ActionType,
    ASSASSINATION_COST,
    REGIME_CHANGE_COST,
    WAZIRS,
    actingRank,
    asCapability,
    askProblem,
    assassinationProblem,
    augmentable,
    badalHolders,
    badalUsable,
    bribeCost,
    bribeProblem,
    buyProblem,
    cardActionProblem,
    cardDefinition,
    cardsByMode,
    connectionsOf,
    debtOptions,
    discardProblem,
    endTurnEndsGame,
    favorHolder,
    hasOwnSpyIn,
    isAnswerPlayer,
    isEndTurn,
    isOrderCapability,
    isFree,
    isPlacing,
    isWhereItGoes,
    kohINoorProblem,
    kohINoorShortage,
    loyaltyCard,
    lapsingCards,
    mustAct,
    overthrowOptions,
    playProblem,
    powerProblem,
    powerShortage,
    purchasePrice,
    releaseProblem,
    releaseShortage,
    rightmostDue,
    rulesOf,
    rupeeSources,
    sacrifices,
    sameMapUnit,
    samePiece,
    slotOf,
    sourcesFor,
    supremacyCheck,
    tollsIn,
    wazirIn,
    wazirsOf,
    type Ask,
    type Connection,
    type Empire,
    type HydratedPaxGameState,
    type MapUnit,
    type Mode,
    type PaxGameState,
    type Piece,
    type Region,
    type SpyPlace,
    type SpyPost,
    type SpyRemoval,
    type Task,
    type Unit,
    type TaskOf,
    type Target
} from '@tabletop/pax-pamir'
import { actionStory } from '../utils/describe.js'
import { seatTones, type PieceTones } from '../utils/palette.js'
import {
    campaignPlan,
    campaignState,
    sameSource,
    takingState,
    commercePlan,
    consolidatePlan,
    exposurePlan,
    soleDestination,
    soleOf,
    spyPlaces,
    taxPlan,
    travelPlan,
    type CampaignPlan,
    type ConsolidatePlan,
    type ExposurePlan,
    type TakingPlan,
    type TravelPlan
} from './plans.js'
import {
    overheadPlan,
    powerPlan,
    terrorState,
    withdrawPlan,
    type OverheadPlan,
    type PowerPlan,
    type WithdrawPlan
} from './khyberPlans.js'
import {
    PaxStageOrder,
    PressKind,
    latest,
    pressesOf,
    selectedLent,
    selectedPower,
    selectedPresses,
    selectedTool,
    toggledCards,
    withLent,
    withPower,
    withPress,
    withTool,
    type Lent,
    type PaxSelection,
    type Power,
    type Press,
    type RupeeSource,
    type Tool
} from './selection.js'
import { toppleEnds } from '../utils/topples.js'
import { turnRestart, type TurnRestart } from '../utils/turnRestart.js'

type SessionOptions = ConstructorParameters<
    typeof GameSession<PaxGameState, HydratedPaxGameState>
>[0]

export type Seat = {
    playerId: string
    name: string
    tones: PieceTones
    active: boolean
    mine: boolean
}

export type EmpireStrength = {
    empire: Empire
    units: number
    // Units of the regime's kind the other two empires have together.
    rivals: number
    missing: Mode[]
    supreme: boolean
}

export type SpecialChoice = { action: SpecialAction; free: boolean; problem?: string }

// Where the market stands: `show` answers whether it could be brought into view beside the map.
export type MarketColumn = { show(): boolean; leave(): void }

type PricedAsk = Exclude<Ask, { kind: AskKind.Intel }>

export class PaxGameSession extends GameSession<PaxGameState, HydratedPaxGameState> {
    private selection: PaxSelection = $state.raw({})
    // The card whose sheet is open, with everything it can do.
    sheetCardId: number | undefined = $state()
    sheetWazir: Region | undefined = $state()
    marketOpen = $state(false)
    aidOpen = $state(false)
    strengthOpen = $state(false)
    marketColumn: MarketColumn | undefined = undefined

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                PaxStageOrder,
                () => this.selection,
                (selection) => (this.selection = selection)
            )
        )
    }

    // An order for a capability changes nothing a player can be choosing among.
    protected override keepsLocalSelections({ kind, actions }: PresentedTransition): boolean {
        return (
            (kind === 'own-action' || kind === 'other-action') &&
            actions.length > 0 &&
            actions.every(isOrderCapability)
        )
    }

    rules = $derived(rulesOf(this.game.config))
    myPlayerId = $derived(this.myPlayer?.id)

    private underWay = $derived(
        !this.isViewingHistory && !this.gameState.result && this.gameCall === undefined
    )

    private myStep = $derived(this.isMyTurn && this.underWay)

    canAct = $derived(this.myStep && !this.busy)

    acting = $derived(this.myStep && this.gameState.machineState === MachineState.Acting)

    myState = $derived(
        this.myPlayerId ? this.gameState.findPlayerState(this.myPlayerId) : undefined
    )

    nameOf(playerId: string | undefined): string {
        return playerId ? this.getPlayerName(playerId) : ''
    }

    tonesOf(playerId: string): PieceTones {
        return seatTones(this.colors.getPlayerColor(playerId))
    }

    seats: Seat[] = $derived(
        this.gameState.turnManager.turnOrder.map((playerId) => ({
            playerId,
            name: this.nameOf(playerId),
            tones: this.tonesOf(playerId),
            active: this.gameState.activePlayerIds.includes(playerId),
            mine: playerId === this.myPlayerId
        }))
    )

    // The same, clockwise from the player's own.
    seatsFromMine: Seat[] = $derived.by(() => {
        const at = Math.max(
            0,
            this.seats.findIndex((seat) => seat.mine)
        )
        return [...this.seats.slice(at), ...this.seats.slice(0, at)]
    })

    // Loyalties are dark until all are declared.
    declared = $derived(this.gameState.machineState !== MachineState.ChoosingLoyalty)

    strengths: EmpireStrength[] = $derived(
        EMPIRES.map((empire) => {
            const { units, rivals, missing, supreme } = supremacyCheck(this.gameState, empire)
            return { empire, units, rivals, missing, supreme }
        })
    )

    // How the Topples that are gone ended, in order. The Actions tell, which come a moment after a
    // game opens.
    toppleEnds = $derived(toppleEnds(this.actions))

    supremeEmpire: Empire | undefined = $derived(
        this.strengths.find((strength) => strength.supreme)?.empire
    )

    favors: ReadonlyMap<Empire, string> = $derived.by(() => {
        if (!this.rules.favors || !this.declared) return new Map()
        return new Map(
            EMPIRES.flatMap((empire): [Empire, string][] => {
                const holder = favorHolder(this.gameState, empire)
                return holder ? [[empire, holder.playerId]] : []
            })
        )
    })

    // The task the table is waiting for, when it is this player's to settle.
    private task: Task | undefined = $derived(this.myStep ? this.gameState.tasks[0] : undefined)

    private taskOf<Kind extends TaskKind>(kind: Kind): TaskOf<Kind> | undefined {
        const matches = (task: Task | undefined): task is TaskOf<Kind> => task?.kind === kind
        return matches(this.task) ? this.task : undefined
    }

    special: Tool | undefined = $derived(this.acting ? selectedTool(this.selection) : undefined)
    // An action of a Wazir's still waiting for the card that hosts it.
    lent: Lent | undefined = $derived(
        this.acting && !this.special ? selectedLent(this.selection) : undefined
    )
    // A capability whose action or price is in hand.
    private inHand: Power | undefined = $derived(
        this.acting && !this.special ? selectedPower(this.selection) : undefined
    )
    presses: Press[] = $derived(this.myStep ? selectedPresses(this.selection) : [])

    private spentBadal = $derived(pressesOf(this.presses, PressKind.Badal).length)

    // The stars the action in hand has, with those of the Badal tokens spent on it.
    toolRank = $derived(
        this.special ? actingRank(this.gameState, this.special.cardId, this.spentBadal) : 0
    )

    // Badal tokens spent on the action in hand, and how many more could be.
    badal: { spent: number; usable: number } = $derived.by(() => {
        const { special, myPlayerId, spentBadal: spent } = this
        if (!special || !myPlayerId || !this.rules.badal) return { spent: 0, usable: 0 }
        const usable = badalUsable(this.gameState, myPlayerId, special.cardId) - spent
        return { spent, usable: this.campaign?.boosted ? usable - 1 : usable }
    })

    // A player's Badal tokens, without those spent on the action in hand.
    badalOf(playerId: string): number {
        const held = this.gameState.getPlayerState(playerId).badal ?? 0
        return playerId === this.myPlayerId ? held - this.badal.spent : held
    }

    // The tokens an action needs for what it does, which can be fewer than the player offered.
    private badalFor(cardId: number, used: number): { badal?: number } {
        const badal = Math.min(this.spentBadal, used - this.gameState.rankOf(cardId))
        return badal > 0 ? { badal } : {}
    }

    private using(action: SpecialAction): number | undefined {
        return this.special?.action === action ? this.special.cardId : undefined
    }

    // --- Choosing a tool

    specialsOf(cardId: number): SpecialChoice[] {
        const playerId = this.myPlayerId
        return cardDefinition(cardId).actions.map((action) => {
            const problem =
                playerId && this.acting
                    ? cardActionProblem(this.gameState, playerId, cardId, action)
                    : 'It is not your turn to act'
            return {
                action,
                free: isFree(this.gameState, action),
                ...(problem ? { problem } : {})
            }
        })
    }

    // The Wazirs of the regions a player rules, each with the card it has acted with this turn.
    wazirsOf(playerId: string) {
        return this.declared ? wazirsOf(this.gameState, playerId) : []
    }

    // The cards that can host a Wazir's action, and why there are none.
    hostsFor({ action, wazir }: Lent): { cardIds: number[]; problem?: string } {
        const playerId = this.myPlayerId
        const cards = this.myState?.tableau ?? []
        if (!playerId || !this.acting) return { cardIds: [], problem: 'It is not your turn to act' }
        if (cards.length === 0) return { cardIds: [], problem: 'You have no card to host it' }
        const tried = cards.map(({ cardId }) => ({
            cardId,
            problem: cardActionProblem(this.gameState, playerId, cardId, action, wazir)
        }))
        const cardIds = tried.filter((each) => !each.problem).map((each) => each.cardId)
        if (cardIds.length > 0) return { cardIds }
        const used = tried.every((each) => this.gameState.turn.used.includes(each.cardId))
        const problem = tried.find(
            (each) => used || !this.gameState.turn.used.includes(each.cardId)
        )?.problem
        return {
            cardIds,
            problem:
                used && wazirIn(this.gameState, wazir)?.hostId === undefined
                    ? 'All your cards have acted this turn'
                    : (problem ?? 'It cannot act now')
        }
    }

    // What a Wazir can do for the player now, with any card or with one.
    lentBy(wazir: Region, cardId?: number): SpecialChoice[] {
        return WAZIRS[wazir].actions.map((action) => {
            const { cardIds, problem } = this.hostsFor({ action, wazir })
            const own =
                cardId === undefined || cardIds.includes(cardId) || !this.myPlayerId
                    ? problem
                    : cardActionProblem(this.gameState, this.myPlayerId, cardId, action, wazir)
            return {
                action,
                free: isFree(this.gameState, action),
                ...(own ? { problem: own } : {})
            }
        })
    }

    // Takes a Wazir's action in hand, for a card or for one still to be chosen.
    startLent(lent: Lent, cardId?: number) {
        if (!this.canAct) return
        const { cardIds } = this.hostsFor(lent)
        if (cardIds.length === 0 || (cardId !== undefined && !cardIds.includes(cardId))) return
        const current = this.lent
        this.sheetCardId = undefined
        this.sheetWazir = undefined
        if (current?.action === lent.action && current.wazir === lent.wazir) {
            this.selection = {}
            return
        }
        this.selection = cardId === undefined ? withLent(lent) : withTool({ ...lent, cardId })
        this.leaveMarket()
    }

    mayUse(cardId: number, action: SpecialAction): boolean {
        return this.specialsOf(cardId).some((each) => each.action === action && !each.problem)
    }

    startSpecial(cardId: number, action: SpecialAction) {
        if (!this.canAct || !this.mayUse(cardId, action)) return
        const current = this.special
        this.sheetCardId = undefined
        if (current?.cardId === cardId && current.action === action && !current.wazir) {
            this.selection = {}
            return
        }
        this.selection = withTool({ action, cardId })
        this.leaveMarket()
    }

    // --- Capabilities

    capabilitiesOf(playerId: string) {
        return this.gameState.getPlayerState(playerId).capabilities ?? []
    }

    prisonersOf(playerId: string): readonly string[] {
        return this.gameState.getPlayerState(playerId).prisoners ?? []
    }

    // Whether a capability of the player's is one to use, by an action or by paying for it.
    hasPower(cardId: number): boolean {
        const capability = asCapability(cardId)
        if (capability === undefined || !this.myState) return false
        return capability === Capability.KohINoor
            ? !this.myState.commands(capability)
            : CAPABILITY_CARDS[capability].kind === CapabilityKind.Action
    }

    private inOwnTurn = $derived(this.underWay && this.gameState.turnPlayerId() === this.myPlayerId)

    // These hold through all of the player's turn, also while it waits for something else to be
    // done, so that the map does not move with every card played.
    readyPowers: readonly KeptCapability[] = $derived.by(() => {
        const { gameState, myPlayerId } = this
        if (!myPlayerId || !this.inOwnTurn) return []
        return this.capabilitiesOf(myPlayerId).filter(({ cardId }) => {
            if (!this.hasPower(cardId)) return false
            return cardId === Capability.KohINoor
                ? !kohINoorShortage(gameState, myPlayerId)
                : gameState.turn.actionsLeft > 0 && !powerShortage(gameState, myPlayerId, cardId)
        })
    })

    readyRelease = $derived(
        this.myPlayerId !== undefined &&
            this.inOwnTurn &&
            !releaseShortage(this.gameState, this.myPlayerId)
    )

    // Why the player cannot use a capability of theirs now, where it is one to be used.
    powerProblem({ capability, release }: Power): string | undefined {
        const playerId = this.myPlayerId
        if (!playerId || !this.acting) return 'It is not your turn to act'
        if (release) return releaseProblem(this.gameState, playerId)
        return capability === Capability.KohINoor
            ? kohINoorProblem(this.gameState, playerId)
            : powerProblem(this.gameState, playerId, capability)
    }

    power: PowerPlan | undefined = $derived.by(() => {
        const { inHand, myPlayerId } = this
        return inHand && myPlayerId
            ? powerPlan(this.gameState, myPlayerId, inHand, this.presses)
            : undefined
    })

    startPower(power: Power) {
        if (!this.canAct || this.powerProblem(power)) return
        const current = this.inHand
        this.sheetCardId = undefined
        if (current?.capability === power.capability && current.release === power.release) {
            this.selection = {}
            return
        }
        this.selection = withPower(power)
        this.leaveMarket()
        // Nothing about the jewel is left to choose unless two cards are level for the last rupee.
        if (power.capability === Capability.KohINoor && this.payees.length === 0) this.sendPower()
    }

    aimPower(aim: { region: Region } | { cardId: number }) {
        this.press(
            'region' in aim
                ? { kind: PressKind.Region, region: aim.region }
                : { kind: PressKind.Card, cardId: aim.cardId }
        )
        if (this.payees.length === 0) this.sendPower()
    }

    sendPower(payeeId?: number) {
        const { power } = this
        if (!power) return
        const { region, cardId, prisonerId, capability } = power
        const paid = payeeId === undefined ? {} : { payeeId }
        if (power.release) {
            if (prisonerId === undefined || cardId === undefined) return
            this.send(this.createPlayerAction(FreePrisoner, { prisonerId, targetId: cardId }))
        } else if (capability === Capability.KohINoor) {
            this.send(this.createPlayerAction(PayKohINoor, paid))
        } else if (capability === Capability.Conscription && region) {
            this.send(this.createPlayerAction(Conscript, { region }))
        } else if (capability === Capability.GhilzaiOutreach && region) {
            this.send(this.createPlayerAction(RecruitTribe, { region, ...paid }))
        } else if (capability === Capability.SpyRecruiter && cardId !== undefined) {
            this.send(this.createPlayerAction(RecruitSpy, { targetId: cardId, ...paid }))
        } else if (capability === Capability.Hiding && cardId !== undefined) {
            this.send(this.createPlayerAction(HideCard, { targetId: cardId, ...paid }))
        }
    }

    imprison(spy: SpyRemoval) {
        this.send(this.createPlayerAction(Imprison, { spy }))
    }

    sendTerror() {
        const terror = this.power?.terror
        if (!terror?.spy || terror.taking.left > 0) return
        this.send(
            this.createPlayerAction(Terrorize, { spy: terror.spy, takings: terror.taking.takings })
        )
    }

    press(press: Press) {
        if (!this.canAct) return
        this.selection = withPress(this.selection, press)
    }

    // --- Special actions in hand

    travel: TravelPlan | undefined = $derived.by(() => {
        if (this.using(SpecialAction.Travel) === undefined || !this.myPlayerId) return undefined
        return travelPlan(this.gameState, this.myPlayerId, this.toolRank, this.presses)
    })

    exposure: ExposurePlan | undefined = $derived.by(() => {
        if (this.using(SpecialAction.CounterEspionage) === undefined || !this.myPlayerId) {
            return undefined
        }
        return exposurePlan(this.gameState, this.myPlayerId, this.toolRank, this.presses)
    })

    taking: TakingPlan | undefined = $derived.by(() => {
        const commerce = this.using(SpecialAction.Commerce)
        if (commerce !== undefined) return commercePlan(this.gameState, this.toolRank, this.presses)
        const tax = this.using(SpecialAction.Tax)
        if (tax === undefined || !this.myPlayerId) return undefined
        const tool = { cardId: tax, rank: this.toolRank }
        return taxPlan(this.gameState, this.myPlayerId, tool, this.presses)
    })

    campaign: CampaignPlan | undefined = $derived.by(() => {
        const cardId = this.using(SpecialAction.Campaign)
        if (cardId === undefined || !this.myPlayerId) return undefined
        return campaignPlan(
            this.gameState,
            this.myPlayerId,
            { cardId, badal: this.spentBadal },
            this.rules.favors,
            this.presses
        )
    })

    consolidation: ConsolidatePlan | undefined = $derived.by(() => {
        const { special, myPlayerId } = this
        if (special?.action !== SpecialAction.Consolidate || !special.wazir) return undefined
        if (!myPlayerId) return undefined
        const tool = { rank: this.toolRank, wazir: special.wazir }
        return consolidatePlan(this.gameState, myPlayerId, tool, this.presses)
    })

    private purchasable: Unit[] = $derived(
        this.consolidation && !this.consolidation.problem
            ? this.consolidation.places.map(({ unit }) => unit)
            : []
    )

    buyUnit(unit: Unit) {
        this.press({ kind: PressKind.Unit, unit })
    }

    sendConsolidation() {
        const { special, consolidation: plan } = this
        if (!special?.wazir || !plan || plan.units.length === 0) return
        this.send(
            this.createPlayerAction(Consolidate, {
                cardId: special.cardId,
                wazir: special.wazir,
                ...this.badalFor(special.cardId, plan.units.length),
                units: plan.units,
                ...(plan.payeeId === undefined ? {} : { payeeId: plan.payeeId })
            })
        )
    }

    sendRegimeChange() {
        const { special } = this
        if (special?.action !== SpecialAction.RegimeChange || !special.wazir) return
        const { cardId, wazir } = special
        this.send(this.createPlayerAction(ChangeRegime, { cardId, wazir, ...this.payee() }))
    }

    // The region whose Wazir lends the action in hand, as the Actions name it.
    private lender() {
        return this.special?.wazir === undefined ? {} : { wazir: this.special.wazir }
    }

    // The card a bribe or an assassination is aimed at, or whose band a spy is about to take.
    aimedCardId: number | undefined = $derived(latest(this.presses, PressKind.Card)?.cardId)

    // Cards a bribe or an assassination could be aimed at, and why not where it could not.
    aims: { cardId: number; problem?: string }[] = $derived.by(() => {
        const playerId = this.myPlayerId
        const action = this.special?.action
        if (!playerId) return []
        const problemOf =
            action === SpecialAction.Bribe
                ? bribeProblem
                : action === SpecialAction.Assassinate
                  ? assassinationProblem
                  : undefined
        if (!problemOf) return []
        const cardIds = new Set(spyPlaces(this.gameState, playerId).map(({ cardId }) => cardId))
        return [...cardIds]
            .filter(
                (cardId) =>
                    action === SpecialAction.Assassinate ||
                    this.gameState.ownerOf(cardId)?.playerId !== playerId
            )
            .map((cardId) => {
                const problem = problemOf(this.gameState, playerId, cardId)
                return { cardId, ...(problem ? { problem } : {}) }
            })
    })

    private lastPress = $derived(this.presses.findLast((press) => press.kind !== PressKind.Badal))

    // A gift pressed whose last rupee is still to be placed.
    giftInHand: number | undefined = $derived.by(() => {
        const last = this.lastPress
        return last?.kind === PressKind.Gift ? last.gift : undefined
    })

    private marketCost = $derived.by(() => {
        if (this.giftInHand !== undefined) return this.giftInHand
        if (this.power) return this.power.cost
        if (this.using(SpecialAction.RegimeChange) !== undefined) return REGIME_CHANGE_COST
        if (this.aimedCardId === undefined) return 0
        if (this.using(SpecialAction.Bribe) !== undefined) {
            return bribeCost(this.gameState, this.aimedCardId)
        }
        return this.using(SpecialAction.Assassinate) !== undefined ? ASSASSINATION_COST : 0
    })

    // The market cards of which the player chooses one for the last rupee of that cost.
    payees: number[] = $derived(rightmostDue(this.gameState.market, this.marketCost).either)
    payeeId: number | undefined = $derived.by(() => {
        const since = this.presses.findLastIndex((press) => press.kind === PressKind.Card)
        const chosen = latest(this.presses.slice(since + 1), PressKind.Payee)?.cardId
        return this.payees.find((cardId) => cardId === chosen)
    })

    // A card pressed that has more than one place on it to choose between.
    openCardId: number | undefined = $derived.by(() => {
        const last = this.lastPress
        return last?.kind === PressKind.Card ? last.cardId : undefined
    })

    sendTravel() {
        const cardId = this.using(SpecialAction.Travel)
        if (cardId === undefined || !this.travel) return
        this.send(
            this.createPlayerAction(Travel, {
                cardId,
                ...this.lender(),
                ...this.badalFor(cardId, this.toolRank - this.travel.stepsLeft),
                legs: this.travel.legs
            })
        )
    }

    sendExposure() {
        const cardId = this.using(SpecialAction.CounterEspionage)
        if (cardId === undefined || !this.exposure) return
        const { removed } = this.exposure
        const spent = this.badalFor(cardId, removed.length)
        this.send(this.createPlayerAction(CounterEspionage, { cardId, ...spent, removed }))
    }

    sendTakings() {
        const special = this.special
        if (!special || !this.taking) return
        const { takings, taken } = this.taking
        const { cardId } = special
        const spent = this.badalFor(cardId, taken)
        this.send(
            special.action === SpecialAction.Tax
                ? this.createPlayerAction(Tax, { cardId, ...spent, takings })
                : this.createPlayerAction(Commerce, { cardId, ...spent, takings })
        )
    }

    sendBribe(side: Side) {
        const cardId = this.using(SpecialAction.Bribe)
        const targetId = this.aimedCardId
        if (cardId === undefined || targetId === undefined) return
        this.send(this.createPlayerAction(Bribe, { cardId, targetId, side, ...this.payee() }))
    }

    sendAssassination(takePrize: boolean) {
        const cardId = this.using(SpecialAction.Assassinate)
        const targetId = this.aimedCardId
        if (cardId === undefined || targetId === undefined) return
        this.send(
            this.createPlayerAction(Assassinate, {
                cardId,
                targetId,
                takePrize,
                ...(this.refugeId === undefined ? {} : { refugeId: this.refugeId }),
                ...this.payee()
            })
        )
    }

    // The cards an assassin's spy can go to with a Safe House, and the one chosen or left to it.
    refuges: number[] = $derived(
        this.using(SpecialAction.Assassinate) !== undefined &&
            this.myState?.commands(Capability.SafeHouse)
            ? this.myState.tableau.map(({ cardId }) => cardId)
            : []
    )
    refugeId: number | undefined = $derived(
        latest(this.presses, PressKind.Refuge)?.cardId ?? soleOf(this.refuges)
    )

    private payee() {
        return this.payeeId === undefined ? {} : { payeeId: this.payeeId }
    }

    pressGift(gift: number) {
        if (rightmostDue(this.gameState.market, gift).either.length > 0) {
            this.press({ kind: PressKind.Gift, gift })
        } else this.sendGift(gift)
    }

    sendGift(gift: number, payeeId?: number) {
        const cardId = this.using(SpecialAction.Gift)
        if (cardId === undefined) return
        this.send(
            this.createPlayerAction(BuyGift, {
                cardId,
                gift,
                ...(payeeId === undefined ? {} : { payeeId })
            })
        )
    }

    sendRupees(receiverId: string, rupees: number) {
        const cardId = this.using(SpecialAction.Gift)
        if (cardId === undefined) return
        const spent = this.badalFor(cardId, rupees)
        this.send(this.createPlayerAction(GiveRupees, { cardId, ...spent, receiverId, rupees }))
    }

    sendCampaign() {
        const cardId = this.using(SpecialAction.Campaign)
        const plan = this.campaign
        if (cardId === undefined || !plan) return
        const { from, to, armies, tribes, targets, defender, payeeId, tribeLosses } = plan
        const { chosen: tribesLost, least } = tribeLosses
        // The Russian Favor's rupee is spent only on the unit it adds.
        const boosted = plan.boosted && targets.length > this.gameState.rankOf(cardId)
        const moves = to !== undefined
        const attacks = targets.length > 0
        this.send(
            this.createPlayerAction(Campaign, {
                cardId,
                ...this.lender(),
                ...(moves || attacks ? { from } : {}),
                ...(moves ? { to } : {}),
                ...(moves && armies > 0 ? { armies } : {}),
                ...(moves && tribes > 0 ? { tribes } : {}),
                ...(moves && payeeId !== undefined ? { payeeId } : {}),
                ...(boosted ? { boosted } : {}),
                ...this.badalFor(cardId, targets.length - (boosted ? 1 : 0)),
                ...(attacks ? { defender, targets } : {}),
                ...(tribesLost > least ? { tribesLost } : {})
            })
        )
    }

    // --- Standard actions, from a card's sheet

    // Where a card lies: in the market, in a tableau, or in a hand.
    placeOf(cardId: number) {
        const { market, players } = this.gameState
        const slot = slotOf(market, cardId)
        const ownerId = this.gameState.ownerOf(cardId)?.playerId
        const holderId = players.find((player) => player.hand.includes(cardId))?.playerId
        const keeperId = players.find((player) =>
            player.capabilities?.some((each) => each.cardId === cardId)
        )?.playerId
        // The tableau card a capability is tucked behind.
        const hostId = players
            .flatMap(({ tableau }) => tableau)
            .find(({ augments }) => augments?.includes(cardId))?.cardId
        return {
            slot,
            ownerId,
            holderId,
            keeperId,
            hostId,
            inMyTableau: ownerId !== undefined && ownerId === this.myPlayerId,
            inMyHand: holderId !== undefined && holderId === this.myPlayerId
        }
    }

    priceOf(cardId: number): number | undefined {
        const slot = slotOf(this.gameState.market, cardId)
        return slot && purchasePrice(this.gameState.market, this.gameState.regime, slot)
    }

    buyProblem(cardId: number): string | undefined {
        if (!this.myPlayerId || !this.acting) return 'It is not your turn to act'
        return buyProblem(this.gameState, this.myPlayerId, cardId)
    }

    playProblem(cardId: number): string | undefined {
        if (!this.myPlayerId || !this.acting) return 'It is not your turn to act'
        return playProblem(this.gameState, this.myPlayerId, cardId)
    }

    tolls(cardId: number) {
        if (!this.myPlayerId) return []
        return tollsIn(this.gameState, this.myPlayerId, cardDefinition(cardId).region)
    }

    // A Headline comes to pass unless it is sabotaged, and a Capability is kept unless it goes to
    // a card of the tableau for a star.
    buy(cardId: number, use: { augments?: number; sabotaged?: true } = {}) {
        this.send(this.createPlayerAction(BuyCard, { cardId, ...use }))
        this.leaveMarket()
    }

    augmentable: number[] = $derived(this.myState ? augmentable(this.myState) : [])

    discardProblem: string | undefined = $derived(
        this.myPlayerId ? discardProblem(this.gameState, this.myPlayerId) : undefined
    )

    play(cardId: number, side: Side) {
        this.send(this.createPlayerAction(PlayCard, { cardId, side }))
    }

    discard(cardId: number) {
        this.send(this.createPlayerAction(DiscardCard, { cardId }))
    }

    mustAct = $derived(this.acting && !!this.myPlayerId && mustAct(this.gameState, this.myPlayerId))

    // Cards that are discarded from the market if the turn ends now, and whether that ends the game.
    lapsing: number[] = $derived(lapsingCards(this.gameState.market).map(({ card }) => card.cardId))
    endingEndsGame = $derived(endTurnEndsGame(this.gameState))

    endTurn() {
        if (this.mustAct) return
        this.send(this.createPlayerAction(EndTurn, {}))
    }

    // What players who refused this turn offered to settle for, and the lower prices they have not
    // refused yet.
    offers = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!this.acting || !playerId) return []
        return this.gameState.turn.offers.map((ask) => ({
            ask,
            problem: askProblem(this.gameState, playerId, ask),
            lower: ask.kind === AskKind.Intel ? [] : this.lowerAsks(ask)
        }))
    })

    // The same request for each lower price that has not been refused.
    lowerAsks<Priced extends PricedAsk>(ask: Priced): Priced[] {
        const playerId = this.myPlayerId
        if (!playerId) return []
        return Array.from({ length: ask.rupees }, (_, rupees) => ({ ...ask, rupees })).filter(
            (each) => !askProblem(this.gameState, playerId, each)
        )
    }

    ask(ask: Ask) {
        this.send(this.createPlayerAction(AskPlayer, { ask }))
    }

    declineOffer(ask: Ask) {
        this.send(this.createPlayerAction(DeclineOffer, { ask }))
    }

    // Players with a spy whose word would serve in a region where this player has none.
    informersIn(region: Region): string[] {
        const playerId = this.myPlayerId
        if (!playerId || hasOwnSpyIn(this.gameState, playerId, region)) return []
        return this.gameState
            .playersAfter(playerId)
            .filter((other) => other !== playerId && hasOwnSpyIn(this.gameState, other, region))
    }

    // --- Settling what an action left open

    choosingLoyalty = $derived(
        this.myStep && this.gameState.machineState === MachineState.ChoosingLoyalty
    )

    loyaltyChoices = $derived.by(() => {
        const dealt = this.myState?.dealt
        return dealt === undefined ? [] : loyaltyCard(dealt).sides
    })

    chooseLoyalty(empire: Empire) {
        this.send(this.createPlayerAction(ChooseLoyalty, { empire }))
    }

    placing = $derived(isPlacing(this.task) ? this.task : undefined)

    private movable: Piece[] = $derived(
        this.placing ? sourcesFor(this.gameState, this.placing) : []
    )

    // A unit that stands where the card would place one: the way to leave them all as they are.
    private placedAlready: Piece | undefined = $derived.by(() => {
        const task = this.placing
        if (task?.kind === TaskKind.PlaceBought) {
            return this.movable.find((piece) => samePiece(piece, task.to))
        }
        if (task?.kind !== TaskKind.Place) return undefined
        return this.movable.find((piece) => isWhereItGoes(piece, task))
    })

    // Units worth moving. A road that leads from the region can still go to another connection.
    private worthMoving: Piece[] = $derived.by(() => {
        const task = this.placing
        if (task?.kind === TaskKind.PlaceBought) {
            return this.movable.filter((piece) => !samePiece(piece, task.to))
        }
        return this.movable.filter(
            (piece) =>
                piece.kind === PieceKind.Road ||
                task?.kind !== TaskKind.Place ||
                !isWhereItGoes(piece, task)
        )
    })

    placeSources: Piece[] = $derived(this.onPressedCard(this.worthMoving))

    mayLeaveUnits = $derived(this.placedAlready !== undefined)

    leaveUnits() {
        const moved = this.placedAlready
        if (!moved) return
        this.send(
            this.createPlayerAction(PlaceUnit, {
                moved,
                ...(moved.kind === PieceKind.Road && this.needsRoad
                    ? { connection: moved.connection }
                    : {})
            })
        )
    }

    movedPiece: Piece | undefined = $derived(
        this.placing ? latest(this.presses, PressKind.Piece)?.piece : undefined
    )

    private needsRoad = $derived(
        this.placing?.kind === TaskKind.Place && this.placing.unit === UnitKind.Road
    )

    openConnections: ReadonlySet<Connection> = $derived.by(() => {
        if (this.canAct && this.purchasable.length > 0) {
            return new Set(
                this.purchasable.flatMap((unit) =>
                    unit.kind === PieceKind.Road ? [unit.connection] : []
                )
            )
        }
        const task = this.placing
        const ready = this.placeSources.length === 0 || this.movedPiece !== undefined
        if (!this.canAct || task?.kind !== TaskKind.Place || !this.needsRoad || !ready) {
            return new Set<Connection>()
        }
        const { movedPiece } = this
        const from = movedPiece?.kind === PieceKind.Road ? movedPiece.connection : undefined
        return new Set(
            connectionsOf(cardDefinition(task.cardId).region).filter(
                (connection) => connection !== from
            )
        )
    })

    placeRoad(connection: Connection) {
        if (!this.openConnections.has(connection)) return
        if (this.consolidation) {
            this.buyUnit({ kind: PieceKind.Road, connection })
            return
        }
        this.send(
            this.createPlayerAction(PlaceUnit, {
                connection,
                ...(this.movedPiece ? { moved: this.movedPiece } : {})
            })
        )
    }

    debt = $derived(this.taskOf(TaskKind.Debt))

    private owable: Piece[] = $derived(
        this.debt && this.myPlayerId ? debtOptions(this.gameState, this.myPlayerId) : []
    )
    debtPieces: Piece[] = $derived(this.onPressedCard(this.owable))

    givingUp = $derived(this.taskOf(TaskKind.GiveUp) !== undefined)
    sacrifices: Piece[] = $derived(
        this.givingUp && this.myPlayerId ? sacrifices(this.gameState, this.myPlayerId) : []
    )

    // A card can hold more than one piece to choose: spies on it and on its bands, or, for a debt,
    // the card itself. Pressing it leaves only those.
    private onPressedCard(pieces: Piece[]): Piece[] {
        const cardId = latest(this.presses, PressKind.Card)?.cardId
        const there = pieces.filter((piece) => 'cardId' in piece && piece.cardId === cardId)
        return there.length > 0 ? there : pieces
    }

    private piecesOnCards = $derived(
        [...this.worthMoving, ...this.owable, ...this.sacrifices].filter(
            (piece) => 'cardId' in piece
        )
    )

    choosePiece(piece: Piece) {
        if (!this.canAct) return
        if (this.debt) this.send(this.createPlayerAction(PayDebt, { piece }))
        else if (this.givingUp) this.send(this.createPlayerAction(GiveUpPiece, { piece }))
        else if (this.needsRoad) this.press({ kind: PressKind.Piece, piece })
        else if (this.placing) this.send(this.createPlayerAction(PlaceUnit, { moved: piece }))
    }

    overthrow = $derived(this.taskOf(TaskKind.Overthrow))
    keeping = $derived(this.taskOf(TaskKind.Keep) !== undefined)
    shedding = $derived(this.taskOf(TaskKind.Shed) !== undefined)
    // How many cards of the hand a Headline takes.
    dropping: number | undefined = $derived(this.taskOf(TaskKind.Drop)?.count)
    trimming = $derived(this.taskOf(TaskKind.Trim) !== undefined)
    answering = $derived(this.taskOf(TaskKind.Answer))

    // Those a Badal token can come from, once the bank has none.
    avenging = $derived(
        this.taskOf(TaskKind.Avenge) && this.myPlayerId
            ? badalHolders(this.gameState, this.myPlayerId)
            : undefined
    )

    takeBadal(fromPlayerId?: string) {
        this.send(
            this.createPlayerAction(TakeBadal, fromPlayerId === undefined ? {} : { fromPlayerId })
        )
    }

    earned = $derived.by(() => {
        if (!this.taskOf(TaskKind.Rupee) || !this.myPlayerId) return undefined
        return rupeeSources(this.gameState, this.myPlayerId)
    })

    // The capability a rupee comes of, where it is not two discards.
    earnedBy = $derived(this.taskOf(TaskKind.Rupee)?.capability)

    takeRupee(source: RupeeSource) {
        this.send(
            this.createPlayerAction(
                TakeRupee,
                'cardId' in source
                    ? { fromCardId: source.cardId }
                    : { fromPlayerId: source.playerId }
            )
        )
    }

    // The cards that stay after a failed Topple: the only one of a mode, or the one pressed.
    kept: { mode: Mode; cardIds: number[]; chosen?: number }[] = $derived.by(() => {
        const player = this.myState
        if (!this.keeping || !player) return []
        const cards = cardsByMode(player)
        return MODES.flatMap((mode) => {
            const cardIds = cards.get(mode) ?? []
            if (cardIds.length === 0) return []
            const pressed = this.presses.findLast(
                (press) => press.kind === PressKind.Card && cardIds.includes(press.cardId)
            )
            const chosen =
                cardIds.length === 1
                    ? cardIds[0]
                    : pressed?.kind === PressKind.Card
                      ? pressed.cardId
                      : undefined
            return [{ mode, cardIds, ...(chosen !== undefined ? { chosen } : {}) }]
        })
    })

    // The kinds with a choice in them. When there is only one, choosing its card settles the purge.
    contested = $derived(this.kept.filter(({ cardIds }) => cardIds.length > 1))

    keepCards(last?: number) {
        const cardIds = this.kept.flatMap(({ cardIds, chosen }) => {
            const stays = last !== undefined && cardIds.includes(last) ? last : chosen
            return stays === undefined ? [] : [stays]
        })
        if (cardIds.length < this.kept.length) return
        this.send(this.createPlayerAction(KeepCards, { cardIds }))
    }

    shed: number[] = $derived(
        this.shedding || this.dropping !== undefined ? toggledCards(this.presses) : []
    )

    shedHand() {
        if (!this.shedding && this.dropping !== this.shed.length) return
        this.send(this.createPlayerAction(ShedHand, { cardIds: this.shed }))
    }

    withdrawing: WithdrawPlan | undefined = $derived.by(() => {
        const task = this.taskOf(TaskKind.Withdraw)
        return task && withdrawPlan(this.gameState, task, this.presses)
    })

    withdraws(unit: MapUnit): boolean {
        return (
            this.canAct && !!this.withdrawing?.standing.some((each) => sameMapUnit(each.unit, unit))
        )
    }

    withdraw(unit: MapUnit) {
        this.press({ kind: PressKind.Withdraw, unit })
    }

    sendWithdrawal() {
        const plan = this.withdrawing
        if (!plan || plan.left > 0) return
        this.send(this.createPlayerAction(WithdrawUnits, { units: plan.units }))
    }

    reinforcing = $derived(this.taskOf(TaskKind.Reinforce))

    reinforce(count: number) {
        this.send(this.createPlayerAction(Reinforce, { count }))
    }

    overhead: OverheadPlan | undefined = $derived(
        this.taskOf(TaskKind.Overhead) && this.myPlayerId
            ? overheadPlan(this.gameState, this.myPlayerId, this.presses)
            : undefined
    )

    sendOverhead() {
        const plan = this.overhead
        if (!plan || plan.kept.length !== plan.count) return
        const { kept, payeeId } = plan
        this.send(
            this.createPlayerAction(PayOverhead, {
                kept,
                ...(payeeId === undefined ? {} : { payeeId })
            })
        )
    }

    answer(agreed: boolean, asking?: number) {
        this.send(
            this.createPlayerAction(AnswerPlayer, {
                agreed,
                ...(asking === undefined ? {} : { asking })
            })
        )
    }

    // Another player's plan the table is waiting on, for the player to stop or let pass.
    interrupting = $derived.by(() => {
        const task = this.taskOf(TaskKind.Interrupt)
        const plan = this.gameState.held
        if (!task || !plan || !this.myPlayerId) return undefined
        const { capability } = task
        const raid = capability === Capability.SupplyRaid
        return {
            capability,
            plan,
            payees: raid ? rightmostDue(this.gameState.market, SUPPLY_RAID_COST).either : [],
            spies: raid ? [] : spyPlaces(this.gameState, this.myPlayerId)
        }
    })

    letPass() {
        this.send(this.createPlayerAction(AnswerPlan, { stopped: false }))
    }

    stopPlan(price: { payeeId?: number; spy?: SpyPlace } = {}) {
        this.send(this.createPlayerAction(AnswerPlan, { stopped: true, ...price }))
    }

    // --- Orders for a capability, given in anybody's turn

    takesOrders(cardId: number): boolean {
        const capability = asCapability(cardId)
        return (
            capability !== undefined &&
            this.myPlayerId !== undefined &&
            commandable(this.gameState, this.myPlayerId).includes(capability)
        )
    }

    mayOrder = $derived(
        !this.isViewingHistory &&
            !this.busy &&
            this.validActionTypes.includes(ActionType.OrderCapability)
    )

    orderFor(capability: Capability): StandingOrder {
        return this.myState?.orderFor(capability) ?? StandingOrder.None
    }

    giveOrder(capability: Capability, order: StandingOrder) {
        if (!this.mayOrder || this.orderFor(capability) === order) return
        void this.applyAction(
            this.createPlayerAction(OrderCapability, { capability, order, outOfTurn: true })
        )
    }

    // --- Pressing a card, wherever it lies

    pressableCards: ReadonlySet<number> = $derived.by(() => {
        if (!this.canAct) return new Set<number>()
        if (this.lent) return new Set(this.hostsFor(this.lent).cardIds)
        if (this.power) return new Set(this.power.cardIds)
        if (this.consolidation) {
            return new Set(
                this.purchasable.flatMap((unit) =>
                    unit.kind === PieceKind.Spy ? [unit.cardId] : []
                )
            )
        }
        if (this.travel) {
            const { held, movable, destinations } = this.travel
            return new Set(
                held ? destinations.map(({ place }) => place.cardId) : movable.map((p) => p.cardId)
            )
        }
        if (this.exposure) return new Set(this.exposure.exposed.map(({ spy }) => spy.cardId))
        if (this.taking) {
            const { left, sources } = this.taking
            return new Set(
                left === 0
                    ? []
                    : sources.flatMap(({ source, rupees }) =>
                          'cardId' in source && rupees > 0 ? [source.cardId] : []
                      )
            )
        }
        if (this.aims.length > 0) {
            return new Set(this.aims.filter((aim) => !aim.problem).map((aim) => aim.cardId))
        }
        if (this.interrupting) return new Set(this.interrupting.spies.map((spy) => spy.cardId))
        if (this.overthrow) return new Set(overthrowOptions(this.gameState, this.overthrow))
        if (this.earned) return new Set(this.earned.cardIds)
        if (this.placing || this.debt || this.givingUp) {
            return new Set(this.piecesOnCards.map(({ cardId }) => cardId))
        }
        const mine = this.myState
        if (!mine) return new Set<number>()
        if (this.keeping) return new Set(this.contested.flatMap(({ cardIds }) => cardIds))
        if (this.trimming) return new Set(mine.tableau.map(({ cardId }) => cardId))
        if (this.shedding) return new Set(mine.hand)
        if (this.dropping !== undefined) {
            return new Set(this.shed.length < this.dropping ? mine.hand : this.shed)
        }
        return new Set<number>()
    })

    chosenCards: ReadonlySet<number> = $derived.by(() => {
        if (this.keeping) {
            return new Set(
                this.kept.flatMap(({ chosen }) => (chosen === undefined ? [] : [chosen]))
            )
        }
        if (this.shedding || this.dropping !== undefined) return new Set(this.shed)
        if (this.power) {
            const { cardId, terror } = this.power
            const chosen = terror
                ? [terror.spy?.cardId, ...terror.taking.takings.map((taking) => taking.cardId)]
                : [cardId]
            return new Set(chosen.filter((each) => each !== undefined))
        }
        if (this.placing || this.debt) {
            // The card the spies go to, and the one whose pieces are being chosen among.
            const task = this.placing
            const goal =
                task?.kind === TaskKind.Place && task.unit === UnitKind.Spy
                    ? task.cardId
                    : undefined
            const pressed = latest(this.presses, PressKind.Card)?.cardId
            return new Set([goal, pressed].filter((cardId) => cardId !== undefined))
        }
        if (this.travel?.held) return new Set([this.travel.held.cardId])
        const taxed = this.taking?.takings.map(({ cardId }) => cardId) ?? []
        const chosen = [...taxed, this.special?.cardId, this.special ? this.aimedCardId : undefined]
        return new Set(chosen.filter((cardId) => cardId !== undefined))
    })

    // What the player is choosing among, so that other cards step back.
    choosingCards = $derived(
        this.pressableCards.size > 0 ||
            (this.taking?.taken ?? 0) > 0 ||
            this.power?.terror !== undefined ||
            this.consolidation !== undefined
    )

    pressCard(cardId: number) {
        if (!this.pressableCards.has(cardId)) {
            this.sheetCardId = cardId
            return
        }
        const { travel, exposure, lent, purchasable } = this
        const spot = purchasable.find(
            (unit) => unit.kind === PieceKind.Spy && unit.cardId === cardId
        )
        if (lent) {
            this.selection = withTool({ ...lent, cardId }, this.selection)
        } else if (this.power) {
            this.pressPowerCard(this.power, cardId)
        } else if (spot) {
            this.buyUnit(spot)
        } else if (travel) {
            const place = travel.held
                ? soleDestination(travel.destinations, cardId)
                : soleOf(travel.movable.filter((each) => each.cardId === cardId))
            if (place) this.pressSpyPlace(place)
            else this.press({ kind: PressKind.Card, cardId })
        } else if (exposure) {
            const spy = soleOf(exposure.exposed.filter((each) => each.spy.cardId === cardId))
            if (spy) this.press({ kind: PressKind.ExposeSpy, spy: spy.spy })
            else this.press({ kind: PressKind.Card, cardId })
        } else if (this.taking) {
            this.press({ kind: PressKind.Rupee, source: { cardId } })
        } else if (this.interrupting) {
            const spy = soleOf(this.interrupting.spies.filter((each) => each.cardId === cardId))
            if (spy) this.stopPlan({ spy })
            else this.press({ kind: PressKind.Card, cardId })
        } else if (this.overthrow) {
            this.send(this.createPlayerAction(LoseMinister, { cardId }))
        } else if (this.earned) {
            this.takeRupee({ cardId })
        } else if (this.keeping && this.contested.length === 1) {
            this.keepCards(cardId)
        } else if (this.trimming) {
            this.send(this.createPlayerAction(TrimTableau, { cardId }))
        } else if (this.placing || this.debt || this.givingUp) {
            const piece = soleOf(this.piecesOnCards.filter((each) => each.cardId === cardId))
            if (piece) this.choosePiece(piece)
            else this.press({ kind: PressKind.Card, cardId })
        } else {
            this.press({ kind: PressKind.Card, cardId })
        }
    }

    private pressPowerCard({ terror, prey, capability, release }: PowerPlan, cardId: number) {
        if (terror) {
            if (terror.spy) {
                this.press({ kind: PressKind.Rupee, source: { cardId } })
                return
            }
            const place = soleOf(terror.places.filter((each) => each.cardId === cardId))
            this.press(
                place ? { kind: PressKind.PickSpy, place } : { kind: PressKind.Card, cardId }
            )
        } else if (capability === Capability.Dungeon && !release) {
            const only = soleOf(prey.filter(({ spy }) => spy.cardId === cardId))
            if (only) this.imprison(only.spy)
            else this.press({ kind: PressKind.Card, cardId })
        } else this.aimPower({ cardId })
    }

    pressSpyPlace(place: SpyPlace) {
        this.press({
            kind: this.travel?.held ? PressKind.PostSpy : PressKind.PickSpy,
            place
        })
    }

    // The table with what the player has planned so far already done.
    shownState: HydratedPaxGameState = $derived.by(() => {
        if (this.travel) return this.travel.state
        if (this.exposure) return this.exposure.state
        if (this.consolidation) return this.consolidation.state
        if (this.withdrawing) return this.withdrawing.state
        if (this.power?.terror && this.myPlayerId) {
            return terrorState(this.gameState, this.myPlayerId, this.power.terror)
        }
        if (this.taking && this.taking.taken > 0 && this.myPlayerId) {
            return takingState(this.gameState, this.myPlayerId, this.taking)
        }
        const plan = this.campaign
        const changes = plan !== undefined && (plan.to !== undefined || plan.targets.length > 0)
        return changes && this.myPlayerId
            ? campaignState(this.gameState, this.myPlayerId, plan)
            : this.gameState
    })

    rupeesOf(playerId: string): number {
        return this.shownState.getPlayerState(playerId).rupees
    }

    // What Tax or Commerce has taken from a market card, and what is still on it.
    takingFrom(cardId: number): { rupees: number; taken: number } | undefined {
        const taking = this.taking ?? this.power?.terror?.taking
        return taking?.sources.find(({ source }) => sameSource(source, { cardId }))
    }

    spiesOn(cardId: number): { playerId: string; post: SpyPost }[] {
        return this.shownState.ownerOf(cardId)?.tableauCard(cardId)?.spies ?? []
    }

    // --- Pressing the map

    pressableRegions: ReadonlySet<Region> = $derived.by(() => {
        if (this.power && this.canAct) return new Set(this.power.regions)
        const plan = this.campaign
        if (!plan || !this.canAct) return new Set<Region>()
        return new Set([...plan.musters, ...(plan.targets.length > 0 ? [] : plan.reachable)])
    })

    pressRegion(region: Region) {
        if (!this.pressableRegions.has(region)) return
        if (this.power) this.aimPower({ region })
        else this.press({ kind: PressKind.Region, region })
    }

    strikes: Target[] = $derived(this.canAct ? (this.campaign?.available ?? []) : [])

    strikesArmy(region: Region, empire: Empire): boolean {
        return (
            this.campaign?.place === region &&
            this.campaign.defender === empire &&
            this.strikes.some((target) => target.kind === TargetKind.Army)
        )
    }

    strikesTribe(region: Region, playerId: string): boolean {
        return (
            this.campaign?.place === region &&
            this.strikes.some(
                (target) => target.kind === TargetKind.Tribe && target.playerId === playerId
            )
        )
    }

    strikesRoad(connection: Connection): boolean {
        return this.strikes.some(
            (target) => target.kind === TargetKind.Road && target.connection === connection
        )
    }

    strike(target: Target) {
        this.press({ kind: PressKind.Strike, target })
    }

    // --- Around the table

    openMarket() {
        if (!this.marketColumn?.show()) this.marketOpen = true
    }

    private leaveMarket() {
        this.marketOpen = false
        this.marketColumn?.leave()
    }

    restoredSilently = $state(false)

    override beforeNewState(transition: PresentedTransition) {
        this.restoredSilently = transition.intent === 'silent'
        // What the others do leaves the player reading.
        if (transition.kind !== 'other-action' && transition.kind !== 'reconciliation') {
            this.sheetCardId = undefined
            this.sheetWazir = undefined
        }
    }

    override shouldAutoStepAction(action: GameAction, next?: GameAction) {
        return (
            isEndTurn(action) ||
            isOrderCapability(action) ||
            action.type === ActionType.RefreshMarket ||
            super.shouldAutoStepAction(action, next)
        )
    }

    latestStoriedAction: GameAction | undefined = $derived(
        this.actions.findLast((action) => actionStory(action) !== undefined)
    )

    // The answer to what the player asked a moment ago, until they do something else.
    latestAnswer: AnswerPlayer | undefined = $derived.by(() => {
        const last = this.actions.at(-1)
        return this.acting && isAnswerPlayer(last) ? last : undefined
    })

    historyStep: GameAction | undefined = $derived(
        this.isViewingHistory ? this.latestStoriedAction : undefined
    )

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
        this.sheetCardId = undefined
        this.sheetWazir = undefined
        void this.applyAction(action)
    }
}
