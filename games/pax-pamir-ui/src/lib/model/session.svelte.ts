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
    Campaign,
    ChooseLoyalty,
    Commerce,
    CounterEspionage,
    DiscardCard,
    EMPIRES,
    EndTurn,
    GiveRupees,
    KeepCards,
    LoseMinister,
    MODES,
    MachineState,
    PayDebt,
    PieceKind,
    PlaceUnit,
    PlayCard,
    ShedHand,
    Side,
    SpecialAction,
    TakeRupee,
    TargetKind,
    TaskKind,
    Tax,
    Travel,
    TrimTableau,
    UnitKind,
    ActionType,
    ASSASSINATION_COST,
    askProblem,
    assassinationProblem,
    bribeCost,
    bribeProblem,
    buyProblem,
    cardActionProblem,
    cardDefinition,
    cardsByMode,
    connectionsOf,
    debtOptions,
    endTurnEndsGame,
    favorHolder,
    hasOwnSpyIn,
    isAnswerPlayer,
    isEndTurn,
    isFree,
    isPlacing,
    isWhereItGoes,
    loyaltyCard,
    lapsingCards,
    mustAct,
    overthrowOptions,
    playProblem,
    purchasePrice,
    rightmostDue,
    rulesOf,
    rupeeSources,
    slotOf,
    sourcesFor,
    supremacyCheck,
    tollsIn,
    type Ask,
    type Connection,
    type Empire,
    type HydratedPaxGameState,
    type Mode,
    type PaxGameState,
    type Piece,
    type Region,
    type SpyPlace,
    type SpyPost,
    type Task,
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
    exposurePlan,
    soleDestination,
    soleOf,
    spyPlaces,
    taxPlan,
    travelPlan,
    type CampaignPlan,
    type ExposurePlan,
    type TakingPlan,
    type TravelPlan
} from './plans.js'
import {
    PaxStageOrder,
    PressKind,
    latest,
    selectedPresses,
    selectedTool,
    toggledCards,
    withPress,
    withTool,
    type PaxSelection,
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

    rules = $derived(rulesOf(this.game.config))
    myPlayerId = $derived(this.myPlayer?.id)

    private myStep = $derived(
        this.isMyTurn &&
            !this.isViewingHistory &&
            !this.gameState.result &&
            this.gameCall === undefined
    )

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
    presses: Press[] = $derived(this.myStep ? selectedPresses(this.selection) : [])

    private toolRank = $derived(this.special ? cardDefinition(this.special.cardId).rank : 0)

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

    mayUse(cardId: number, action: SpecialAction): boolean {
        return this.specialsOf(cardId).some((each) => each.action === action && !each.problem)
    }

    startSpecial(cardId: number, action: SpecialAction) {
        if (!this.canAct || !this.mayUse(cardId, action)) return
        const current = this.special
        this.sheetCardId = undefined
        if (current?.cardId === cardId && current.action === action) {
            this.selection = {}
            return
        }
        this.selection = withTool({ action, cardId })
        this.leaveMarket()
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
        if (commerce !== undefined) return commercePlan(this.gameState, commerce, this.presses)
        const tax = this.using(SpecialAction.Tax)
        if (tax === undefined || !this.myPlayerId) return undefined
        return taxPlan(this.gameState, this.myPlayerId, tax, this.presses)
    })

    campaign: CampaignPlan | undefined = $derived.by(() => {
        const cardId = this.using(SpecialAction.Campaign)
        if (cardId === undefined || !this.myPlayerId) return undefined
        return campaignPlan(
            this.gameState,
            this.myPlayerId,
            cardId,
            this.rules.favors,
            this.presses
        )
    })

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

    // A gift pressed whose last rupee is still to be placed.
    giftInHand: number | undefined = $derived.by(() => {
        const last = this.presses.at(-1)
        return last?.kind === PressKind.Gift ? last.gift : undefined
    })

    private marketCost = $derived.by(() => {
        if (this.giftInHand !== undefined) return this.giftInHand
        if (this.aimedCardId === undefined) return 0
        if (this.using(SpecialAction.Bribe) !== undefined) return bribeCost(this.aimedCardId)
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
        const last = this.presses.at(-1)
        return last?.kind === PressKind.Card ? last.cardId : undefined
    })

    sendTravel() {
        const cardId = this.using(SpecialAction.Travel)
        if (cardId === undefined || !this.travel) return
        this.send(this.createPlayerAction(Travel, { cardId, legs: this.travel.legs }))
    }

    sendExposure() {
        const cardId = this.using(SpecialAction.CounterEspionage)
        if (cardId === undefined || !this.exposure) return
        this.send(
            this.createPlayerAction(CounterEspionage, { cardId, removed: this.exposure.removed })
        )
    }

    sendTakings() {
        const special = this.special
        if (!special || !this.taking) return
        const { takings } = this.taking
        const { cardId } = special
        this.send(
            special.action === SpecialAction.Tax
                ? this.createPlayerAction(Tax, { cardId, takings })
                : this.createPlayerAction(Commerce, { cardId, takings })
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
            this.createPlayerAction(Assassinate, { cardId, targetId, takePrize, ...this.payee() })
        )
    }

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
        this.send(this.createPlayerAction(GiveRupees, { cardId, receiverId, rupees }))
    }

    sendCampaign() {
        const cardId = this.using(SpecialAction.Campaign)
        const plan = this.campaign
        if (cardId === undefined || !plan) return
        const { from, to, armies, targets, defender, payeeId } = plan
        // The Russian Favor's rupee is spent only on the unit it adds.
        const boosted = plan.boosted && targets.length > cardDefinition(cardId).rank
        const moves = to !== undefined
        const attacks = targets.length > 0
        this.send(
            this.createPlayerAction(Campaign, {
                cardId,
                ...(moves || attacks ? { from } : {}),
                ...(moves ? { to, armies } : {}),
                ...(moves && payeeId !== undefined ? { payeeId } : {}),
                ...(boosted ? { boosted } : {}),
                ...(attacks ? { defender, targets } : {})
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
        return {
            slot,
            ownerId,
            holderId,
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

    buy(cardId: number) {
        this.send(this.createPlayerAction(BuyCard, { cardId }))
        this.leaveMarket()
    }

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
        if (task?.kind !== TaskKind.Place) return undefined
        return this.movable.find((piece) => isWhereItGoes(piece, task))
    })

    // Units worth moving. A road that leads from the region can still go to another connection.
    private worthMoving: Piece[] = $derived.by(() => {
        const task = this.placing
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
                ...(moved.kind === PieceKind.Road ? { connection: moved.connection } : {})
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

    // A card can hold more than one piece to choose: spies on it and on its bands, or, for a debt,
    // the card itself. Pressing it leaves only those.
    private onPressedCard(pieces: Piece[]): Piece[] {
        const cardId = latest(this.presses, PressKind.Card)?.cardId
        const there = pieces.filter((piece) => 'cardId' in piece && piece.cardId === cardId)
        return there.length > 0 ? there : pieces
    }

    private piecesOnCards = $derived(
        [...this.worthMoving, ...this.owable].filter((piece) => 'cardId' in piece)
    )

    choosePiece(piece: Piece) {
        if (!this.canAct) return
        if (this.debt) this.send(this.createPlayerAction(PayDebt, { piece }))
        else if (this.needsRoad) this.press({ kind: PressKind.Piece, piece })
        else if (this.placing) this.send(this.createPlayerAction(PlaceUnit, { moved: piece }))
    }

    overthrow = $derived(this.taskOf(TaskKind.Overthrow))
    keeping = $derived(this.taskOf(TaskKind.Keep) !== undefined)
    shedding = $derived(this.taskOf(TaskKind.Shed) !== undefined)
    trimming = $derived(this.taskOf(TaskKind.Trim) !== undefined)
    answering = $derived(this.taskOf(TaskKind.Answer))

    earned = $derived.by(() => {
        if (!this.taskOf(TaskKind.Rupee) || !this.myPlayerId) return undefined
        return rupeeSources(this.gameState, this.myPlayerId)
    })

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

    shed: number[] = $derived(this.shedding ? toggledCards(this.presses) : [])

    shedHand() {
        if (!this.shedding) return
        this.send(this.createPlayerAction(ShedHand, { cardIds: this.shed }))
    }

    answer(agreed: boolean, asking?: number) {
        this.send(
            this.createPlayerAction(AnswerPlayer, {
                agreed,
                ...(asking === undefined ? {} : { asking })
            })
        )
    }

    // --- Pressing a card, wherever it lies

    pressableCards: ReadonlySet<number> = $derived.by(() => {
        if (!this.canAct) return new Set<number>()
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
        if (this.overthrow) return new Set(overthrowOptions(this.gameState, this.overthrow))
        if (this.earned) return new Set(this.earned.cardIds)
        if (this.placing || this.debt) {
            return new Set(this.piecesOnCards.map(({ cardId }) => cardId))
        }
        const mine = this.myState
        if (!mine) return new Set<number>()
        if (this.keeping) return new Set(this.contested.flatMap(({ cardIds }) => cardIds))
        if (this.trimming) return new Set(mine.tableau.map(({ cardId }) => cardId))
        if (this.shedding) return new Set(mine.hand)
        return new Set<number>()
    })

    chosenCards: ReadonlySet<number> = $derived.by(() => {
        if (this.keeping) {
            return new Set(
                this.kept.flatMap(({ chosen }) => (chosen === undefined ? [] : [chosen]))
            )
        }
        if (this.shedding) return new Set(this.shed)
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
    choosingCards = $derived(this.pressableCards.size > 0 || (this.taking?.taken ?? 0) > 0)

    pressCard(cardId: number) {
        if (!this.pressableCards.has(cardId)) {
            this.sheetCardId = cardId
            return
        }
        const { travel, exposure } = this
        if (travel) {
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
        } else if (this.overthrow) {
            this.send(this.createPlayerAction(LoseMinister, { cardId }))
        } else if (this.earned) {
            this.takeRupee({ cardId })
        } else if (this.keeping && this.contested.length === 1) {
            this.keepCards(cardId)
        } else if (this.trimming) {
            this.send(this.createPlayerAction(TrimTableau, { cardId }))
        } else if (this.placing || this.debt) {
            const piece = soleOf(this.piecesOnCards.filter((each) => each.cardId === cardId))
            if (piece) this.choosePiece(piece)
            else this.press({ kind: PressKind.Card, cardId })
        } else {
            this.press({ kind: PressKind.Card, cardId })
        }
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
        if (this.taking && this.taking.taken > 0 && this.myPlayerId) {
            return takingState(this.gameState, this.myPlayerId, this.taking)
        }
        const plan = this.campaign
        const changes = plan !== undefined && (plan.to !== undefined || plan.targets.length > 0)
        return changes ? campaignState(this.gameState, plan) : this.gameState
    })

    rupeesOf(playerId: string): number {
        return this.shownState.getPlayerState(playerId).rupees
    }

    // What Tax or Commerce has taken from a market card, and what is still on it.
    takingFrom(cardId: number): { rupees: number; taken: number } | undefined {
        return this.taking?.sources.find(({ source }) => sameSource(source, { cardId }))
    }

    spiesOn(cardId: number): { playerId: string; post: SpyPost }[] {
        return this.shownState.ownerOf(cardId)?.tableauCard(cardId)?.spies ?? []
    }

    // --- Pressing the map

    pressableRegions: ReadonlySet<Region> = $derived.by(() => {
        const plan = this.campaign
        if (!plan || !this.canAct) return new Set<Region>()
        return new Set([...plan.musters, ...(plan.targets.length > 0 ? [] : plan.reachable)])
    })

    pressRegion(region: Region) {
        if (this.pressableRegions.has(region)) this.press({ kind: PressKind.Region, region })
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
        }
    }

    override shouldAutoStepAction(action: GameAction, next?: GameAction) {
        return (
            isEndTurn(action) ||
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
        void this.applyAction(action)
    }
}
