import {
    GameSession,
    undoableStagedSelection,
    type PresentedTransition,
    type TitlePreferences
} from '@tabletop/frontend-components'
import { assertExists, type BoundingBox, type GameAction, type Point } from '@tabletop/common'
import {
    ActionType,
    Axis,
    Board,
    BonusKind,
    CEO,
    CampaignKind,
    FoodChainPreferenceDefinition,
    ChooseOrder,
    ChooseReserve,
    CollectDrinks,
    DRINKS,
    EMPLOYEES,
    EndTurn,
    EmployeeType,
    FREEZER_SIZE,
    Good,
    Hire,
    LayPark,
    LayRoad,
    MachineState,
    Module,
    MoveRestaurant,
    PARK_TILES,
    PIZZA_RADIO_TURNS,
    PassCoffeeShop,
    PassFirstRestaurant,
    PaySalaries,
    PlaceCampaign,
    PlaceCoffeeShop,
    PlaceFirstRestaurant,
    PlaceFreeMailbox,
    PlaceGarden,
    PlaceHouse,
    PlaceMapTile,
    PlaceOfframp,
    PlacePizzaRadio,
    PlaceRestaurant,
    Produce,
    ROAD_TILES,
    ROTATIONS,
    STOCK_GOODS,
    Side,
    SkipBonus,
    StoreGoods,
    SubmitStructure,
    TILE_MIDDLE,
    TILE_SIZE,
    Train,
    WORK_STEPS,
    WorkStep,
    airplaneBerth,
    airplaneSites,
    availableEmployees,
    campaignTile,
    draftLowersPrices,
    draftPrice,
    draftTraining,
    takesTraining,
    turnTraining,
    type TrainingRoom,
    excess,
    buyerRange,
    capacityOf,
    capacityPossible,
    campaignFootprint,
    campaignSites,
    campaignTilesLeft,
    cellKey,
    coffeeShopBuilder,
    coffeeShopDue,
    coffeeShopSites,
    coffeeShopsLeft,
    deliveriesTo,
    drinksFrom,
    drinksPerSource,
    employeeDefinition,
    firstRestaurantSites,
    flightOptions,
    freeMailboxSites,
    freezerProblem,
    gardenCells,
    gardenSites,
    goodsTotal,
    hiresLeft,
    houseNumbersLeft,
    houseSites,
    isDeveloperCard,
    isLobbyistCard,
    isManager,
    isServeDinner,
    joinProblem,
    isMarketeerCard,
    isRestaurantCard,
    isRouteBuyerCard,
    isSupplierCard,
    liesOffTheMap,
    managedRestaurantSites,
    mapTileProblem,
    mapTileSlots,
    marketeerRoads,
    mayMoveRestaurants,
    mayPassFirstRestaurant,
    mayPlaceKind,
    mayReach,
    noGoods,
    offrampSites,
    openPositions,
    openSlotsAmong,
    parkCells,
    parkSites,
    parkTilesLeft,
    payableGoods,
    paydayProblem,
    pizzaRadioSites,
    placementProblem,
    priceRange,
    rectCells,
    restaurantCells,
    restaurantsLeft,
    secondCampaign,
    roadCells,
    roadRouteOptions,
    roadSites,
    roadTilesLeft,
    routeBuyer,
    routeDrinksPerSource,
    rulesOf,
    salaryBill,
    sameCell,
    startingStructure,
    stillToChoose,
    structureFit,
    trainees,
    trainingTargets,
    trainingsLeft,
    unitPrice,
    waitressesAmong,
    waitressesPossible,
    unspent,
    uses,
    HOUSE_SIZE,
    MilestoneId,
    type Bonus,
    type CampaignTile,
    type CoffeeShop,
    type CoffeeShopDue,
    type Delivery,
    type Marketing,
    type ParkPlan,
    type PlacedTile,
    type RoadPlan,
    type SecondCampaign,
    type DrinkSource,
    type Employee,
    type Flight,
    type Capacity,
    type FoodChainPreferences,
    type FoodChainProjectedState,
    type Goods,
    type HydratedFoodChainGameState,
    type HydratedFoodChainPlayerState,
    type PriceRange,
    type Rules,
    type SalaryBill,
    type StructureFit,
    type DinnerReport,
    type Sale,
    type TrainingTarget
} from '@tabletop/food-chain-magnate'
import { chainOf, type Chain } from '../utils/chains.js'
import { tell } from '../utils/describe.js'
import { dinnerQuiet } from '../utils/dinnerSummary.js'
import { planAfterPress, planSite, sitePlan, type RoutePlan } from '../utils/drinkRoutes.js'
import { exactly, type Span } from '../utils/staff.js'
import {
    MARGIN,
    SQUARE,
    TILE,
    corner,
    planeSquares,
    mapFrame,
    outOfTownLayout,
    outOfTownSide,
    type OutOfTown,
    type OutOfTownLayout
} from '../utils/geometry.js'
import { capacityToday, priceNotes, workdayOf, type PriceNote } from '../utils/today.js'
import { reserveView, type ReserveView } from '../utils/reserve.js'
import { turnRestart, type TurnRestart } from '../utils/turnRestart.js'
import {
    openWork,
    restagedWork,
    stepWithWork,
    workSetup,
    type WorkSetup
} from '../utils/workDay.js'
import {
    DraftStageOrder,
    GARDEN_ITEM,
    NEW_RESTAURANT_ITEM,
    WorkStageOrder,
    draftPresses,
    houseItem,
    houseOfItem,
    keeping,
    selected,
    selectionOutlives,
    withDraft,
    withPress,
    withStage,
    withStep,
    type DraftSelection,
    type WorkSelection
} from './selection.js'
import { dinnerSeenKey, loadDinnerSeen, saveDinnerSeen } from './dinnerSeen.js'

type SessionOptions = ConstructorParameters<
    typeof GameSession<FoodChainProjectedState, HydratedFoodChainGameState>
>[0]

// While another chain's structure lies face down, only the most of each good its cards would
// allow is known.
export type Making = { capacity: Capacity } | { atMost: Goods }

export type Spot = {
    key: string
    anchor: Point
    cells: Point[]
}

export type Ghost =
    | { kind: 'restaurant'; cell: Point; entrance: Point; chain: Chain; soon: boolean }
    | { kind: 'campaign'; tile: number; cell: Point; turned: boolean; good: Good }
    | { kind: 'airplane'; tile: number; flight: Flight; good: Good; second?: Good }
    | { kind: 'out-of-town'; tile: number; good: Good }
    | { kind: 'house'; house: number; cell: Point; garden: Side }
    | { kind: 'garden'; house: number; cells: Point[] }
    | { kind: 'offramp'; cells: Point[] }
    | { kind: 'coffee-shop'; cell: Point; chain: Chain }
    | { kind: 'road'; road: RoadPlan }
    | { kind: 'park'; park: ParkPlan }
    | { kind: 'map-tile'; tile: PlacedTile }

// Where the mark for a flight stands: the square off the map beside its middle row or column.
export type EdgeTarget = { axis: Axis; index: number; fromEnd: boolean; cell: Point }

// Who places a campaign: a marketeer at work, or a milestone that gives one.
export type CampaignJob = 'marketeer' | 'second' | 'mailbox' | 'radio'

export type HouseQuote = Delivery & { price: PriceRange; waitresses: Span }
export type HouseQuotes = { house: number; quotes: HouseQuote[] }

export type LobbyPiece = {
    item: string
    kind: 'road' | 'park'
    name: string
    cells: readonly Point[]
    left: number
}

const ROAD_NAMES: Record<string, string> = {
    short: 'Short road',
    long: 'Long road',
    corner: 'Corner'
}

const PARK_NAMES: Record<string, string> = {
    strip: 'Long park',
    tee: 'T park',
    ell: 'L park'
}

export type DrinkOption = {
    key: string
    sources: DrinkSource[]
    from?: Point
    road?: Point[]
    flight?: Point[]
    drinks: Goods
}

export type FreezerItem = { key: string; good: Good; thrown: boolean }

export type StepInfo = {
    step: WorkStep
    name: string
    short: string
    open: number
    passed: boolean
    current: boolean
}

export type KitchenTicket = {
    employee: Employee
    amount: number
    goods: readonly Good[]
    chosen?: Good
}

const STEP_NAMES: Record<WorkStep, string> = {
    [WorkStep.Recruit]: 'Hire',
    [WorkStep.Train]: 'Train',
    [WorkStep.Marketing]: 'Advertise',
    [WorkStep.Supplies]: 'Kitchen',
    [WorkStep.Houses]: 'Build',
    [WorkStep.Lobbying]: 'Lobby',
    [WorkStep.Restaurants]: 'Expand'
}

const SHORT_STEP_NAMES: Partial<Record<WorkStep, string>> = {
    [WorkStep.Marketing]: 'Ads'
}

const SIDES: readonly Side[] = [Side.North, Side.East, Side.South, Side.West]

const AFTER_DINNER: readonly MachineState[] = [
    MachineState.Payday,
    MachineState.CleanUp,
    MachineState.Restructuring,
    MachineState.OrderOfBusiness,
    MachineState.EndOfGame
]

export class FoodChainGameSession extends GameSession<
    FoodChainProjectedState,
    HydratedFoodChainGameState
> {
    private static spotKey(...parts: (string | number | boolean)[]): string {
        return parts.join('|')
    }

    private static flightMiddle(planeWidth: number): number {
        return Math.floor((planeWidth - 1) / 2)
    }

    private work: WorkSelection = $state({})
    // A draft belongs to one decision: it reads as empty in any other.
    private draft: { decision: string; selection: DraftSelection } = $state.raw({
        decision: '',
        selection: {}
    })

    shownCard: EmployeeType | typeof CEO | undefined = $state()
    reserveShown = $state(false)
    shownMilestone: MilestoneId | undefined = $state()

    private unfoldedChecks: string[] = $state([])

    checkUnfolded(playerId: string): boolean {
        return this.unfoldedChecks.includes(playerId)
    }

    toggleCheck(playerId: string) {
        this.unfoldedChecks = this.checkUnfolded(playerId)
            ? this.unfoldedChecks.filter((id) => id !== playerId)
            : [...this.unfoldedChecks, playerId]
    }

    openCompany: string | undefined = $state()

    toggleCompany(playerId: string) {
        this.openCompany = this.openCompany === playerId ? undefined : playerId
    }

    aidOpen: 'milestones' | 'staff' | 'modules' | undefined = $state()
    shownDinner: string | undefined = $state()

    readonly preferences: TitlePreferences<typeof FoodChainPreferences> = this.createPreferences(
        FoodChainPreferenceDefinition
    )

    dinnerNoteFolded = $derived(this.preferences.values.dinnerNoteFolded)

    // A folded note has no list to read a delivery from, so the map lets go of the one on show.
    setDinnerNoteFolded(dinnerNoteFolded: boolean) {
        if (dinnerNoteFolded) this.shownDelivery = undefined
        this.preferences.set({ dinnerNoteFolded })
    }

    constructor(options: SessionOptions) {
        super(options)
        const work = undoableStagedSelection(
            WorkStageOrder,
            () => this.work,
            (selection) => (this.work = selection)
        )
        this.localSelections.register({
            ...work,
            undo: () => {
                const popped = work.undo()
                if (popped) this.keepStepsLeft()
                return popped
            }
        })
        this.localSelections.register(
            undoableStagedSelection(
                DraftStageOrder,
                () => this.draftSelection,
                (selection) => this.keepDraft(selection)
            )
        )
    }

    protected override keepsLocalSelections(transition: PresentedTransition): boolean {
        return selectionOutlives(transition.kind)
    }

    myPlayerId = $derived(this.myPlayer?.id)

    me: HydratedFoodChainPlayerState | undefined = $derived(
        this.myPlayerId ? this.gameState.getPlayerState(this.myPlayerId) : undefined
    )

    private myStep = $derived(
        this.isMyTurn &&
            !this.isViewingHistory &&
            !this.gameState.result &&
            this.gameCall === undefined
    )

    canAct = $derived(this.myStep && !this.busy)

    reserve: ReserveView = $derived(
        reserveView(this.gameState, this.me, this.uses(Module.ReservePrices))
    )

    acting(state: MachineState): boolean {
        return this.myStep && this.gameState.machineState === state
    }

    nameOf(playerId: string | undefined): string {
        return playerId ? this.getPlayerName(playerId) : ''
    }

    rules: Rules = $derived(rulesOf(this.game.config))

    board: Board = $derived(new Board(this.gameState))

    uses(module: Module): boolean {
        return uses(this.rules, module)
    }

    outOfTown: OutOfTown = $derived({
        rural: this.uses(Module.RuralMarketeers),
        guides: this.uses(Module.GourmetCritics)
    })

    // A square off the map takes a press only once the drawing has grown to hold it.
    private beyond: Point[] = $derived.by(() => [
        ...this.gameState.offramps.flatMap((offramp) => offramp.cells),
        ...this.gameState.campaigns.flatMap((campaign) =>
            campaign.flight
                ? planeSquares(
                      this.board,
                      campaign.flight,
                      campaignTile(campaign.tile).width,
                      campaign.secondGood !== undefined
                  )
                : []
        ),
        ...(this.ghost?.kind === 'airplane'
            ? planeSquares(
                  this.board,
                  this.ghost.flight,
                  campaignTile(this.ghost.tile).width,
                  this.ghost.second !== undefined
              )
            : []),
        ...this.spots.flatMap((spot) => spot.cells.filter((cell) => !this.board.contains(cell)))
    ])

    frame: BoundingBox = $derived(mapFrame(this.board, this.beyond))

    // The room the table has on screen, which decides the side the out-of-town pieces lie on.
    boardRoomWidth = $state(0)
    boardRoomHeight = $state(0)

    // What the out-of-town pieces keep clear of: the map tiles with the row of squares around
    // them where airplanes stand, and whatever lies or may be put further out.
    private taken: BoundingBox[] = $derived([
        ...this.gameState.tiles.map((tile) => ({
            x: tile.column * TILE - MARGIN,
            y: tile.row * TILE - MARGIN,
            width: TILE + 2 * MARGIN,
            height: TILE + 2 * MARGIN
        })),
        ...this.beyond.map((cell) => ({ ...corner(cell), width: SQUARE, height: SQUARE }))
    ])

    outOfTownLayout: OutOfTownLayout = $derived(
        outOfTownLayout(
            this.frame,
            this.taken,
            this.outOfTown,
            outOfTownSide(this.frame, this.taken, this.outOfTown, {
                width: this.boardRoomWidth,
                height: this.boardRoomHeight
            })
        )
    )

    tableBox: BoundingBox = $derived(this.outOfTownLayout.table)

    private willReach(milestone: MilestoneId): boolean {
        return this.me !== undefined && mayReach(this.gameState, this.me, milestone, this.rules)
    }

    chain(playerId: string | undefined): Chain {
        const player = this.gameState.players.find((seat) => seat.playerId === playerId)
        return chainOf(player?.color)
    }

    round = $derived(this.gameState.rounds.series.length)

    private decision = $derived(`${this.round}/${this.gameState.machineState}/${this.myPlayerId}`)

    private draftSelection: DraftSelection = $derived(
        this.draft.decision === this.decision ? this.draft.selection : {}
    )

    private keepDraft(selection: DraftSelection) {
        this.draft = { decision: this.decision, selection }
    }

    private pressed: string[] | undefined = $derived(draftPresses(this.draftSelection))

    private press(presses: string[]) {
        this.keepDraft(withDraft(this.draftSelection, presses))
    }

    placingFirst = $derived(this.acting(MachineState.FirstRestaurants))

    mayPass = $derived(
        this.placingFirst &&
            this.myPlayerId !== undefined &&
            mayPassFirstRestaurant(this.gameState, this.myPlayerId)
    )

    passFirstRestaurant() {
        this.send(this.createPlayerAction(PassFirstRestaurant, {}))
    }

    chooseReserve(amount: number) {
        const action = this.createPlayerAction(ChooseReserve, { amount })
        action.simultaneousGroupId = `reserve`
        this.send(action)
    }

    restructuring = $derived(this.acting(MachineState.Restructuring))

    available: Employee[] = $derived(this.me ? availableEmployees(this.gameState, this.me) : [])

    private startingStructure: string[] = $derived(
        this.me ? startingStructure(this.gameState, this.me) : []
    )

    structureCarried = $derived(this.restructuring && this.startingStructure.length > 0)

    structure: string[] = $derived(
        this.restructuring ? (this.pressed ?? this.startingStructure) : []
    )

    private structureTypes: EmployeeType[] = $derived(
        this.structure.flatMap((id) => {
            const employee = this.available.find((candidate) => candidate.id === id)
            return employee ? [employee.type] : []
        })
    )

    ceoSlots = $derived(this.gameState.ceoSlotsOf(this.me))

    structureFit: StructureFit = $derived(structureFit(this.structureTypes, this.ceoSlots))

    // A manager sent to the beach leaves the staff it had room for, and the player says who
    // follows.
    structureExcess = $derived(excess(this.structureFit))

    structureTraining: TrainingRoom = $derived(
        this.restructuring && this.me
            ? draftTraining(this.gameState, this.me, this.structure)
            : { trainings: 0, taken: 0 }
    )

    structureBlock(employeeId: string): string | undefined {
        if (!this.me) return 'You are watching'
        const joining = this.available.find((candidate) => candidate.id === employeeId)
        if (!joining) return 'That employee cannot go to work'
        return joinProblem(this.structureTypes, joining.type, this.ceoSlots)
    }

    toggleWorker(employeeId: string) {
        if (!this.restructuring) return
        if (this.structure.includes(employeeId)) {
            this.press(this.structure.filter((id) => id !== employeeId))
        } else if (!this.structureBlock(employeeId)) {
            this.press([...this.structure, employeeId])
        }
    }

    addWorker(type: EmployeeType) {
        const next = this.available.find(
            (employee) => employee.type === type && !this.structure.includes(employee.id)
        )
        if (next) this.toggleWorker(next.id)
    }

    removeWorker(type: EmployeeType) {
        const last = this.available.findLast(
            (employee) => employee.type === type && this.structure.includes(employee.id)
        )
        if (last) this.toggleWorker(last.id)
    }

    fillStructure() {
        if (!this.restructuring) return
        const slots = (employee: Employee) => employeeDefinition(employee.type).slots ?? 0
        const order = [
            ...this.available
                .filter((employee) => isManager(employee.type))
                .sort((a, b) => slots(b) - slots(a)),
            ...this.available.filter((employee) => !isManager(employee.type))
        ]
        const working = [...this.structure]
        const types = [...this.structureTypes]
        for (const employee of order) {
            if (working.includes(employee.id)) continue
            if (!joinProblem(types, employee.type, this.ceoSlots)) {
                working.push(employee.id)
                types.push(employee.type)
            }
        }
        if (working.length !== this.structure.length) this.press(working)
    }

    submitStructure() {
        if (!this.structureFit.fits) return
        const action = this.createPlayerAction(SubmitStructure, { working: this.structure })
        action.simultaneousGroupId = `structure-${this.round}`
        this.send(action)
    }

    openPositions: number[] = $derived(openPositions(this.gameState))

    chooseOrder(position: number) {
        this.send(this.createPlayerAction(ChooseOrder, { position }))
    }

    working = $derived(this.acting(MachineState.Working))

    private turn = $derived(this.working ? this.gameState.turn : undefined)

    private openIn(step: WorkStep): number {
        const me = this.me
        const turn = this.turn
        return me && turn ? openWork(this.gameState, me, turn, step) : 0
    }

    // What a milestone reached this turn lets the chain place before it does anything else.
    bonus: Bonus | undefined = $derived(this.turn?.bonus)

    // What the second campaign of the first campaign manager used takes from the first.
    secondCampaign: SecondCampaign | undefined = $derived.by(() => {
        const bonus = this.bonus
        return bonus?.kind === BonusKind.Campaign
            ? secondCampaign(this.gameState, bonus)
            : undefined
    })

    private daySteps: readonly WorkStep[] = $derived(
        WORK_STEPS.filter((step) => step !== WorkStep.Lobbying || this.uses(Module.Lobbyists))
    )

    steps: StepInfo[] = $derived.by(() => {
        const turn = this.turn
        if (!turn) return []
        const reached = WORK_STEPS.indexOf(turn.step)
        const shown = this.workStep
        return this.daySteps.map((step) => {
            const passed = WORK_STEPS.indexOf(step) < reached
            return {
                step,
                name: STEP_NAMES[step],
                short: SHORT_STEP_NAMES[step] ?? STEP_NAMES[step],
                open: passed ? 0 : this.openIn(step),
                passed,
                current: step === shown
            }
        })
    })

    workStep: WorkStep | undefined = $derived.by(() => {
        const turn = this.turn
        if (!turn || turn.bonus) return undefined
        const reached = WORK_STEPS.indexOf(turn.step)
        const chosen = selected(this.work, 'step')
        if (chosen !== undefined && WORK_STEPS.indexOf(chosen) >= reached) return chosen
        return this.stepWithWork
    })

    private stepWithWork: WorkStep | undefined = $derived(
        this.me && this.turn ? stepWithWork(this.gameState, this.me, this.turn) : undefined
    )

    // Moving on is a stage Undo takes back; the step already on show needs none.
    showStep(step: WorkStep) {
        const turn = this.turn
        if (!turn || WORK_STEPS.indexOf(step) < WORK_STEPS.indexOf(turn.step)) return
        this.work = step === this.stepWithWork ? {} : withStep(this.work, step)
        this.keepStepsLeft()
    }

    // Every step left lies before the one on screen, so returning to a step, by Undo or by the
    // rail, forgets it and those after it.
    private leaving: { decision: string; steps: WorkStep[] } = $state({ decision: '', steps: [] })

    stepsLeft: WorkStep[] = $derived(
        this.leaving.decision === this.decision ? this.leaving.steps : []
    )

    moveOn(step: WorkStep) {
        const shown = this.steps.findIndex((info) => info.current)
        if (shown >= 0 && this.steps[shown].open > 0) {
            const steps = this.steps
                .slice(0, shown + 1)
                .filter((info) => !info.passed && info.open > 0)
                .map((info) => info.step)
            this.leaving = { decision: this.decision, steps }
        }
        this.showStep(step)
    }

    private keepStepsLeft() {
        const shown = this.workStep ? WORK_STEPS.indexOf(this.workStep) : -1
        const steps = this.stepsLeft.filter((step) => WORK_STEPS.indexOf(step) < shown)
        this.leaving = { decision: this.decision, steps }
    }

    // True while the position on screen was put there in silence: what settles by itself in the
    // layout stays still for it.
    restoredSilently = $state(false)

    // Kept until a state other than an Undo's is presented: a hosted Undo presents twice.
    private undoing: { setup: WorkSetup; index: number } | undefined

    // Restart turn undoes the whole day, and leaves nothing set up.
    override willUndo(action: GameAction): void {
        const setup = action.id === this.undoableAction?.id ? workSetup(action) : undefined
        this.undoing =
            setup !== undefined && action.index !== undefined
                ? { setup, index: action.index }
                : undefined
    }

    // Undoing an action of the working day keeps its step on the table with the employee who
    // took it chosen again. Not when the view passes to another seat.
    override beforeNewState({ kind, intent }: PresentedTransition): void {
        this.restoredSilently = intent === 'silent'
        this.dinnerPointedAt = undefined
        if (kind !== 'undo') {
            this.undoing = undefined
            return
        }
        const incoming = this.incomingGameState
        const undoing = this.undoing
        if (!incoming || !undoing || undoing.index !== incoming.actionCount) return
        if (this.isViewingAsNonActivePlayer || !this.myPlayerId) return
        if (incoming.machineState !== MachineState.Working || !incoming.turn) return
        if (!incoming.activePlayerIds.includes(this.myPlayerId)) return
        const player = incoming.getPlayerState(this.myPlayerId)
        this.work = restagedWork(incoming, player, incoming.turn, undoing.setup)
    }

    endTurn() {
        this.send(this.createPlayerAction(EndTurn, {}))
    }

    skipBonus() {
        if (this.bonus) this.send(this.createPlayerAction(SkipBonus, {}))
    }

    choosingAfterMe: string[] = $derived(
        this.gameState.order ? stillToChoose(this.gameState).slice(1) : []
    )

    hiresLeft = $derived(this.me && this.turn ? hiresLeft(this.me) : 0)

    hiredToday: Employee[] = $derived.by(() => {
        const me = this.me
        if (!me || !this.turn) return []
        return me.hired.map((id) => me.employee(id))
    })

    hirable: { type: EmployeeType; stock: number; borrowed: boolean }[] = $derived.by(() => {
        const me = this.me
        const turn = this.turn
        if (!me || !turn) return []
        const spare = trainingsLeft(me, turn) > turn.mustTrain.length
        const offered = EMPLOYEES.filter(
            (employee) => employee.entry && this.gameState.inPlay(employee.type)
        )
        return offered.map((employee) => {
            const stock = this.gameState.stockOf(employee.type)
            return {
                type: employee.type,
                stock,
                borrowed: stock === 0 && spare && employee.trainsTo.length > 0
            }
        })
    })

    hireToTrain: { spare: number; cannot: EmployeeType[] } | undefined = $derived.by(() => {
        const me = this.me
        const turn = this.turn
        if (!me || !turn || this.hiresLeft === 0) return undefined
        const room = turnTraining(this.gameState, me, turn)
        const spare = room.trainings - room.taken
        if (spare <= 0) return undefined
        const cannot = this.hirable
            .filter((offer) => offer.stock > 0 || offer.borrowed)
            .map((offer) => offer.type)
            .filter((type) => !takesTraining(this.gameState, me, type, spare))
        return { spare, cannot }
    })

    hire(employee: EmployeeType) {
        this.send(this.createPlayerAction(Hire, { employee }))
    }

    trainingsLeft = $derived(this.me && this.turn ? trainingsLeft(this.me, this.turn) : 0)

    mustTrain: string[] = $derived((this.turn?.mustTrain ?? []).map((hire) => hire.employeeId))

    trainees: Employee[] = $derived(
        this.me && this.turn ? trainees(this.gameState, this.me, this.turn) : []
    )

    trainee: Employee | undefined = $derived.by(() => {
        if (this.workStep !== WorkStep.Train) return undefined
        const id = selected(this.work, 'subject')
        return this.trainees.find((employee) => employee.id === id)
    })

    trainingTargets: TrainingTarget[] = $derived(
        this.me && this.turn && this.trainee
            ? trainingTargets(this.gameState, this.me, this.turn, this.trainee)
            : []
    )

    chooseTrainee(employeeId: string) {
        this.pickSubject(WorkStep.Train, employeeId)
    }

    train(target: TrainingTarget) {
        if (!this.trainee || target.problem) return
        this.send(
            this.createPlayerAction(Train, { employeeId: this.trainee.id, steps: target.steps })
        )
    }

    private pickSubject(step: WorkStep, employeeId: string) {
        if (this.workStep !== step) return
        const withStep = selected(this.work, 'step') === step ? this.work : {}
        const current = selected(this.work, 'subject')
        this.work =
            current === employeeId
                ? withStep.step
                    ? { step: withStep.step }
                    : {}
                : withStage(withStep, 'subject', employeeId)
    }

    private subjectIn(step: WorkStep, candidates: Employee[]): Employee | undefined {
        if (this.workStep !== step) return undefined
        const id = selected(this.work, 'subject')
        const chosen = candidates.find((employee) => employee.id === id)
        return chosen ?? (candidates.length === 1 ? candidates[0] : undefined)
    }

    private item = $derived(selected(this.work, 'item'))
    private site = $derived(selected(this.work, 'site'))

    // Whether what is being placed is an errand of its own rather than a step of the day.
    private errand = $derived.by(
        () => this.bonus !== undefined || this.placingRadio || this.coffeeShop?.errand === true
    )

    private withItem(item: string): WorkSelection | undefined {
        if (this.errand) return withStage({}, 'item', item)
        if (this.coffeeShop && this.workStep === WorkStep.Train) {
            return withStage(this.stepBase, 'item', item)
        }
        const subject = this.actor
        if (!subject) return undefined
        const base = withStage(this.stepBase, 'subject', subject.id, this.subjectSource)
        return withStage(base, 'item', item)
    }

    chooseItem(item: string) {
        this.work = this.withItem(item) ?? this.work
    }

    // A campaign's good and length do not depend on its tile, so another tile keeps them.
    chooseTile(tile: CampaignTile) {
        const next = this.withItem(String(tile.number))
        if (next) this.work = keeping(next, this.work, ['good', 'length'])
    }

    private placeAt(site: string) {
        this.work = keeping(withStage(this.work, 'site', site), this.work, ['length'])
    }

    private stepBase: WorkSelection = $derived(this.work.step ? { step: this.work.step } : {})

    private subjectSource: 'auto' | 'manual' = $derived(this.work.subject?.source ?? 'auto')

    actor: Employee | undefined = $derived.by(() => {
        switch (this.workStep) {
            case WorkStep.Marketing:
                return this.marketeer
            case WorkStep.Supplies:
                return this.buyer
            case WorkStep.Houses:
                return this.developer
            case WorkStep.Lobbying:
                return this.lobbyist
            case WorkStep.Restaurants:
                return this.manager
            default:
                return undefined
        }
    })

    chooseActor(employeeId: string) {
        if (this.workStep) this.pickSubject(this.workStep, employeeId)
    }

    marketeers: Employee[] = $derived(
        this.me && this.turn ? unspent(this.gameState, this.me, isMarketeerCard) : []
    )

    marketeer: Employee | undefined = $derived.by(() => {
        const second = this.secondCampaign
        if (second) {
            return this.me?.employees.find((employee) => employee.id === second.employeeId)
        }
        return this.subjectIn(WorkStep.Marketing, this.marketeers)
    })

    placingRadio = $derived(this.acting(MachineState.PizzaRadios))

    // The house whose map tile the next pizza radio goes on.
    radioHouse: number | undefined = $derived(
        this.placingRadio ? this.gameState.pizzaRadios[0]?.house : undefined
    )

    campaignJob: CampaignJob | undefined = $derived.by(() => {
        if (this.placingRadio) return 'radio'
        const bonus = this.bonus
        if (bonus?.kind === BonusKind.Campaign) return 'second'
        if (bonus?.kind === BonusKind.Mailbox) return 'mailbox'
        if (bonus) return undefined
        return this.workStep === WorkStep.Marketing && this.marketeer ? 'marketeer' : undefined
    })

    private marketing: Marketing | undefined = $derived(
        this.marketeer ? employeeDefinition(this.marketeer.type).marketing : undefined
    )

    campaignTiles: CampaignTile[] = $derived.by(() => {
        const left = campaignTilesLeft(this.gameState)
        const marketing = this.marketing
        switch (this.campaignJob) {
            case 'marketeer': {
                if (!marketing) return []
                // Giant billboards are printed alike and all reach the same place, so one
                // stands for however many are left.
                const giant = left.find((tile) => tile.kind === CampaignKind.GiantBillboard)
                return left.filter(
                    (tile) =>
                        mayPlaceKind(marketing, tile.kind) &&
                        (tile.kind !== CampaignKind.GiantBillboard || tile === giant)
                )
            }
            case 'second':
                return left.filter((tile) => tile.kind === this.secondCampaign?.kind)
            case 'mailbox': {
                // Only the mailboxes that fit in the block are worth offering.
                const restaurantId = this.bonus?.restaurantId
                const fits = new Set(
                    restaurantId === undefined
                        ? []
                        : freeMailboxSites(this.gameState, this.board, restaurantId).map(
                              (site) => site.tile
                          )
                )
                return left.filter((tile) => fits.has(tile.number))
            }
            case 'radio': {
                const house = this.radioHouse
                const fits = new Set(
                    house === undefined
                        ? []
                        : pizzaRadioSites(this.gameState, this.board, house).map(
                              (site) => site.tile
                          )
                )
                return left.filter((tile) => fits.has(tile.number))
            }
            default:
                return []
        }
    })

    // The number on a pizza radio decides nothing but its place in the order, so the lowest is
    // taken unless another is chosen. A rural marketeer has the one giant billboard to place.
    campaignTile: CampaignTile | undefined = $derived.by(() => {
        const chosen = this.campaignTiles.find((tile) => String(tile.number) === this.item)
        if (chosen) return chosen
        const [first, ...others] = this.campaignTiles
        const sole = others.length === 0 && first?.kind === CampaignKind.GiantBillboard
        return this.campaignJob === 'radio' || sole ? first : undefined
    })

    // A milestone's campaign advertises what the milestone says.
    campaignGoodFixed: Good | undefined = $derived.by(() => {
        if (this.campaignJob === 'radio') return Good.Pizza
        return this.campaignJob === 'second' ? this.secondCampaign?.good : undefined
    })

    campaignGood: Good | undefined = $derived(
        this.campaignGoodFixed ?? (this.campaignTile ? selected(this.work, 'good') : undefined)
    )

    chooseGood(good: Good) {
        if (!this.campaignTile || this.campaignGoodFixed !== undefined) return
        this.work = keeping(withStage(this.work, 'good', good), this.work, [
            'second',
            'site',
            'length'
        ])
    }

    // The first airplane a brand manager places in the turn of the milestone carries two goods.
    mayAdvertiseTwo = $derived(
        this.campaignJob === 'marketeer' &&
            this.campaignTile?.kind === CampaignKind.Airplane &&
            this.marketeer?.type === EmployeeType.BrandManager &&
            ((this.turn?.twoGoodAirplane ?? false) ||
                this.willReach(MilestoneId.FirstBrandManagerUsed))
    )

    secondGood: Good | undefined = $derived.by(() => {
        const second = this.mayAdvertiseTwo ? selected(this.work, 'second') : undefined
        return second === this.campaignGood ? undefined : second
    })

    chooseSecondGood(good: Good) {
        if (!this.mayAdvertiseTwo || this.campaignGood === undefined) return
        const base = { ...this.work }
        delete base.second
        this.work =
            this.secondGood === good
                ? base
                : keeping(withStage(this.work, 'second', good), this.work, ['site', 'length'])
    }

    eternal = $derived(this.me?.has(MilestoneId.FirstBillboard) ?? false)

    // Placing a first billboard makes the campaign itself eternal.
    willBeEternal = $derived.by(() => {
        const kind = this.campaignTile?.kind
        switch (this.campaignJob) {
            case 'mailbox':
                return true
            case 'radio':
                return false
            case 'second':
                return this.eternal
            default:
                return (
                    this.eternal ||
                    kind === CampaignKind.GiantBillboard ||
                    (kind === CampaignKind.Billboard &&
                        this.willReach(MilestoneId.FirstBillboard)) ||
                    (kind === CampaignKind.Radio &&
                        ((this.me?.has(MilestoneId.FirstBrandDirectorUsed) ?? false) ||
                            (this.marketeer?.type === EmployeeType.BrandDirector &&
                                this.willReach(MilestoneId.FirstBrandDirectorUsed))))
                )
        }
    })

    // A milestone's campaign runs as long as the milestone says.
    campaignLengthFixed: number | undefined = $derived.by(() => {
        if (this.campaignJob === 'radio') return PIZZA_RADIO_TURNS
        return this.campaignJob === 'second' ? this.secondCampaign?.turns : undefined
    })

    maxLength = $derived(this.campaignLengthFixed ?? this.marketing?.maxDuration ?? 1)

    campaignLength = $derived(
        this.campaignLengthFixed ??
            Math.min(this.maxLength, selected(this.work, 'length') ?? this.maxLength)
    )

    chooseLength(length: number) {
        if (this.campaignLengthFixed !== undefined) return
        if (length < 1 || length > this.maxLength) return
        this.work = withStage(this.work, 'length', length)
    }

    // A gourmet guide and a giant billboard lie beside the map, so there is no square to choose.
    campaignOffMap = $derived(
        this.campaignTile !== undefined && liesOffTheMap(this.campaignTile.kind)
    )

    private campaignPlacements: { cell: Point; turned: boolean }[] = $derived.by(() => {
        const tile = this.campaignTile
        const marketing = this.marketing
        const playerId = this.myPlayerId
        if (!tile || !playerId || this.campaignGood === undefined) return []
        if (tile.kind === CampaignKind.Airplane || this.campaignOffMap) return []
        const bonus = this.bonus
        if (this.campaignJob === 'mailbox') {
            if (bonus?.restaurantId === undefined) return []
            return freeMailboxSites(this.gameState, this.board, bonus.restaurantId).filter(
                (site) => site.tile === tile.number
            )
        }
        if (this.campaignJob === 'radio') {
            if (this.radioHouse === undefined) return []
            return pizzaRadioSites(this.gameState, this.board, this.radioHouse)
                .filter((site) => site.tile === tile.number)
                .map((site) => ({ cell: site.cell, turned: false }))
        }
        if (!marketing) return []
        const roads = marketeerRoads(this.gameState, this.board, playerId)
        const turns = tile.width === tile.height ? [false] : [false, true]
        return turns.flatMap((turned) =>
            campaignSites(this.gameState, this.board, marketing, roads, tile.number, turned).map(
                (cell) => ({ cell, turned })
            )
        )
    })

    private campaignSpots: Spot[] = $derived.by(() => {
        const tile = this.campaignTile
        if (!tile) return []
        return this.campaignPlacements.map(({ cell, turned }) => {
            const { width, height } = campaignFootprint(tile, turned)
            return {
                key: FoodChainGameSession.spotKey(cellKey(cell), turned),
                anchor: cell,
                cells: rectCells(cell, width, height)
            }
        })
    })

    private flights: Flight[] = $derived.by(() => {
        const tile = this.campaignTile
        const marketing = this.marketing
        if (!tile || !marketing || this.campaignGood === undefined) return []
        if (this.campaignJob !== 'marketeer' || tile.kind !== CampaignKind.Airplane) return []
        return airplaneSites(this.gameState, this.board, marketing, tile.number)
    })

    // Marked at the row or column the plane's middle passes over, so a wide plane has no marks at
    // the ends of an edge where it could only be pushed sideways.
    edgeTargets: EdgeTarget[] = $derived.by(() => {
        const tile = this.campaignTile
        if (!tile) return []
        const middle = FoodChainGameSession.flightMiddle(tile.width)
        return this.flights.flatMap((flight) => {
            const index = flight.start + middle
            const [cell] = airplaneBerth(this.board, { ...flight, start: index }, 1)
            return cell ? [{ axis: flight.axis, index, fromEnd: flight.fromEnd, cell }] : []
        })
    })

    pressEdge(target: EdgeTarget) {
        const tile = this.campaignTile
        if (!tile || !this.canAct) return
        const start = target.index - FoodChainGameSession.flightMiddle(tile.width)
        const flight = this.flights.find(
            (candidate) =>
                candidate.axis === target.axis &&
                candidate.fromEnd === target.fromEnd &&
                candidate.start === start
        )
        if (!flight) return
        this.placeAt(
            FoodChainGameSession.spotKey('flight', flight.axis, flight.start, flight.fromEnd)
        )
    }

    private flight: Flight | undefined = $derived.by(() => {
        const site = this.site
        if (!site?.startsWith('flight|')) return undefined
        return this.flights.find(
            (flight) =>
                FoodChainGameSession.spotKey(
                    'flight',
                    flight.axis,
                    flight.start,
                    flight.fromEnd
                ) === site
        )
    })

    startCampaign() {
        const tile = this.campaignTile
        const good = this.campaignGood
        const spot = this.spot
        if (!tile || good === undefined) return
        const lies = spot ? { cell: spot.anchor, turned: spot.key.endsWith('|true') } : undefined
        if (this.campaignJob === 'mailbox') {
            if (lies) {
                this.send(
                    this.createPlayerAction(PlaceFreeMailbox, { tile: tile.number, good, ...lies })
                )
            }
            return
        }
        if (this.campaignJob === 'radio') {
            if (lies) {
                this.send(
                    this.createPlayerAction(PlacePizzaRadio, { tile: tile.number, cell: lies.cell })
                )
            }
            return
        }
        const marketeer = this.marketeer
        if (!marketeer) return
        const common = {
            employeeId: marketeer.id,
            tile: tile.number,
            good,
            duration: this.campaignLength
        }
        if (this.flight) {
            const second = this.secondGood
            this.send(
                this.createPlayerAction(PlaceCampaign, {
                    ...common,
                    flight: this.flight,
                    ...(second === undefined ? {} : { secondGood: second })
                })
            )
        } else if (this.campaignOffMap) {
            this.send(this.createPlayerAction(PlaceCampaign, common))
        } else if (lies) {
            this.send(this.createPlayerAction(PlaceCampaign, { ...common, ...lies }))
        }
    }

    // The highway offramp a first giant billboard brings.
    placingOfframp = $derived(this.bonus?.kind === BonusKind.Offramp)

    private offrampSpots: Spot[] = $derived(
        this.placingOfframp
            ? offrampSites(this.gameState, this.board).map((cells) => ({
                  key: cells.map(cellKey).join(';'),
                  anchor: cells[0],
                  cells
              }))
            : []
    )

    placeOfframp() {
        const spot = this.spot
        if (this.placingOfframp && spot) {
            this.send(this.createPlayerAction(PlaceOfframp, { cells: spot.cells }))
        }
    }

    // The map tile a first lobbyist adds to the town.
    placingMapTile = $derived(this.bonus?.kind === BonusKind.MapTile)

    spareTiles: number[] = $derived(this.placingMapTile ? this.gameState.spareTiles : [])

    spareTile: number | undefined = $derived(
        this.spareTiles.find((tileId) => String(tileId) === this.item)
    )

    chooseSpareTile(tileId: number) {
        this.chooseItem(String(tileId))
    }

    private mapTilePlans: PlacedTile[] = $derived.by(() => {
        const tileId = this.spareTile
        if (tileId === undefined) return []
        return mapTileSlots(this.gameState, this.board).flatMap((slot) =>
            ROTATIONS.map((rotation) => ({ ...slot, tileId, rotation })).filter(
                (tile) => !mapTileProblem(this.gameState, this.board, tile)
            )
        )
    })

    private mapTileSpots: Spot[] = $derived(
        this.mapTilePlans.map((tile) => {
            const origin = { x: tile.column * TILE_SIZE, y: tile.row * TILE_SIZE }
            return {
                key: FoodChainGameSession.spotKey(tile.column, tile.row, tile.rotation),
                anchor: { x: origin.x + TILE_MIDDLE, y: origin.y + TILE_MIDDLE },
                cells: rectCells(origin, TILE_SIZE, TILE_SIZE)
            }
        })
    )

    private mapTilePlan: PlacedTile | undefined = $derived(
        this.mapTilePlans.find(
            (tile) =>
                FoodChainGameSession.spotKey(tile.column, tile.row, tile.rotation) === this.site
        )
    )

    placeMapTile() {
        const tile = this.mapTilePlan
        if (tile) this.send(this.createPlayerAction(PlaceMapTile, tile))
    }

    // A coffee shop to open: a training's in the Train step, the milestone's as an errand of
    // the clean-up.
    coffeeShop: (CoffeeShopDue & { errand: boolean }) | undefined = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!playerId || !this.myStep) return undefined
        if (coffeeShopBuilder(this.gameState) === playerId) {
            return { ranged: false, due: 1, errand: true }
        }
        const turn = this.turn
        if (!turn || turn.bonus) return undefined
        if (WORK_STEPS.indexOf(turn.step) > WORK_STEPS.indexOf(WorkStep.Train)) return undefined
        const due = coffeeShopDue(this.gameState, this.board, playerId, turn)
        return due ? { ...due, errand: false } : undefined
    })

    myCoffeeShops: CoffeeShop[] = $derived(
        this.myPlayerId ? this.gameState.coffeeShopsOf(this.myPlayerId) : []
    )

    // With every shop on the map, opening one means moving one.
    coffeeShopsLeft = $derived(
        this.myPlayerId ? coffeeShopsLeft(this.gameState, this.myPlayerId) : 0
    )

    private coffeeShopOnShow = $derived(
        this.coffeeShop !== undefined &&
            (this.coffeeShop.errand ||
                (this.workStep === WorkStep.Train && this.trainee === undefined))
    )

    movableShops: string[] = $derived(
        this.canAct && this.coffeeShopOnShow && this.coffeeShopsLeft === 0
            ? this.myCoffeeShops.map((shop) => shop.id)
            : []
    )

    movingShop: CoffeeShop | undefined = $derived(
        this.movableShops.length > 0
            ? this.myCoffeeShops.find((shop) => shop.id === this.item)
            : undefined
    )

    chooseShop(shopId: string) {
        this.chooseItem(shopId)
    }

    private coffeeSpots: Spot[] = $derived.by(() => {
        const playerId = this.myPlayerId
        const shop = this.coffeeShop
        if (!playerId || !shop || !this.coffeeShopOnShow) return []
        if (this.coffeeShopsLeft === 0 && !this.movingShop) return []
        return coffeeShopSites(
            this.gameState,
            this.board,
            playerId,
            shop.ranged,
            this.movingShop?.id
        ).map((cell) => ({ key: cellKey(cell), anchor: cell, cells: [cell] }))
    })

    // Whether there is anywhere at all to open the shop, or to move one to.
    coffeeShopPossible = $derived.by(() => {
        const playerId = this.myPlayerId
        const shop = this.coffeeShop
        if (!playerId || !shop) return false
        const moving = this.coffeeShopsLeft > 0 ? [undefined] : this.myCoffeeShops
        return moving.some(
            (candidate) =>
                coffeeShopSites(this.gameState, this.board, playerId, shop.ranged, candidate?.id)
                    .length > 0
        )
    })

    openCoffeeShop() {
        const spot = this.spot
        if (!this.coffeeShop || !spot) return
        const moving = this.movingShop
        this.send(
            this.createPlayerAction(PlaceCoffeeShop, {
                cell: spot.anchor,
                ...(moving ? { movingId: moving.id } : {})
            })
        )
    }

    passCoffeeShop() {
        if (this.coffeeShop?.errand) {
            this.send(this.createPlayerAction(PassCoffeeShop, {}))
        }
    }

    lobbyists: Employee[] = $derived(
        this.me && this.turn ? unspent(this.gameState, this.me, isLobbyistCard) : []
    )

    lobbyist: Employee | undefined = $derived(this.subjectIn(WorkStep.Lobbying, this.lobbyists))

    lobbyPieces: LobbyPiece[] = $derived([
        ...ROAD_TILES.map((tile) => ({
            item: `road:${tile.shape}`,
            kind: 'road' as const,
            name: ROAD_NAMES[tile.shape],
            cells: tile.cells,
            left: roadTilesLeft(this.gameState, tile.shape)
        })),
        ...PARK_TILES.map((tile) => ({
            item: `park:${tile.shape}`,
            kind: 'park' as const,
            name: PARK_NAMES[tile.shape],
            cells: tile.cells,
            left: parkTilesLeft(this.gameState, tile.shape)
        }))
    ])

    lobbyPiece: LobbyPiece | undefined = $derived(
        this.workStep === WorkStep.Lobbying
            ? this.lobbyPieces.find((piece) => piece.item === this.item)
            : undefined
    )

    chooseLobbyPiece(piece: LobbyPiece) {
        if (piece.left > 0) this.chooseItem(piece.item)
    }

    private lobbyRange = $derived(
        this.lobbyist ? (employeeDefinition(this.lobbyist.type).lobbying?.range ?? 0) : 0
    )

    private roadPlans: RoadPlan[] = $derived.by(() => {
        const playerId = this.myPlayerId
        const piece = this.lobbyPiece
        if (!playerId || !this.lobbyist || piece?.kind !== 'road') return []
        const tile = ROAD_TILES.find((candidate) => `road:${candidate.shape}` === piece.item)
        if (!tile) return []
        return roadSites(this.gameState, this.board, playerId, this.lobbyRange, tile.shape)
    })

    private parkPlans: ParkPlan[] = $derived.by(() => {
        const playerId = this.myPlayerId
        const piece = this.lobbyPiece
        if (!playerId || !this.lobbyist || piece?.kind !== 'park') return []
        const tile = PARK_TILES.find((candidate) => `park:${candidate.shape}` === piece.item)
        if (!tile) return []
        return parkSites(this.gameState, this.board, playerId, this.lobbyRange, tile.shape)
    })

    private static roadKey(road: RoadPlan): string {
        return FoodChainGameSession.spotKey(cellKey(road.cell), road.rotation)
    }

    private static parkKey(park: ParkPlan): string {
        return FoodChainGameSession.spotKey(cellKey(park.cell), park.rotation, park.flipped)
    }

    private lobbySpots: Spot[] = $derived([
        ...this.roadPlans.map((road) => ({
            key: FoodChainGameSession.roadKey(road),
            anchor: road.cell,
            cells: roadCells({ ...road, underConstruction: true })
        })),
        ...this.parkPlans.map((park) => ({
            key: FoodChainGameSession.parkKey(park),
            anchor: park.cell,
            cells: parkCells(park)
        }))
    ])

    private roadPlan: RoadPlan | undefined = $derived(
        this.roadPlans.find((road) => FoodChainGameSession.roadKey(road) === this.site)
    )

    private parkPlan: ParkPlan | undefined = $derived(
        this.parkPlans.find((park) => FoodChainGameSession.parkKey(park) === this.site)
    )

    lobby() {
        const lobbyist = this.lobbyist
        if (!lobbyist) return
        if (this.roadPlan) {
            this.send(
                this.createPlayerAction(LayRoad, { employeeId: lobbyist.id, ...this.roadPlan })
            )
        } else if (this.parkPlan) {
            this.send(
                this.createPlayerAction(LayPark, { employeeId: lobbyist.id, ...this.parkPlan })
            )
        }
    }

    suppliers: Employee[] = $derived(
        this.me && this.turn ? unspent(this.gameState, this.me, isSupplierCard) : []
    )

    buyers: Employee[] = $derived(
        this.me && this.turn ? unspent(this.gameState, this.me, isRouteBuyerCard) : []
    )

    private orders: Map<string, Good | undefined> = $derived.by(() => {
        const orders = new Map<string, Good | undefined>()
        if (this.workStep !== WorkStep.Supplies) return orders
        for (const entry of this.pressed ?? []) {
            const [employeeId, good] = entry.split('=')
            orders.set(
                employeeId,
                STOCK_GOODS.find((candidate) => candidate === good)
            )
        }
        return orders
    })

    tickets: KitchenTicket[] = $derived.by(() => {
        const me = this.me
        if (!me) return []
        return this.suppliers.map((employee) => {
            const definition = employeeDefinition(employee.type)
            const goods = definition.produces?.goods ?? DRINKS
            const amount =
                definition.produces?.amount ??
                (definition.buys && 'anyDrink' in definition.buys
                    ? drinksPerSource(me, definition.buys.anyDrink)
                    : 0)
            const pressed = this.orders.has(employee.id)
            const chosen = pressed
                ? this.orders.get(employee.id)
                : goods.length === 1
                  ? goods[0]
                  : undefined
            return { employee, amount, goods, ...(chosen ? { chosen } : {}) }
        })
    })

    order(employeeId: string, good: Good) {
        const ticket = this.tickets.find((candidate) => candidate.employee.id === employeeId)
        if (!ticket) return
        const entry = ticket.chosen === good ? `${employeeId}=` : `${employeeId}=${good}`
        this.press([...(this.pressed ?? []), entry])
    }

    kitchenOrders = $derived(
        this.tickets.flatMap((ticket) =>
            ticket.chosen ? [{ employeeId: ticket.employee.id, good: ticket.chosen }] : []
        )
    )

    produce() {
        if (this.kitchenOrders.length === 0) return
        this.send(this.createPlayerAction(Produce, { orders: this.kitchenOrders }))
    }

    buyer: Employee | undefined = $derived.by(() => {
        if (this.workStep !== WorkStep.Supplies) return undefined
        const id = selected(this.work, 'subject')
        return this.buyers.find((employee) => employee.id === id)
    })

    drinkOptions: DrinkOption[] = $derived.by(() => {
        const me = this.me
        const buyer = this.buyer
        if (!me || !buyer) return []
        const route = routeBuyer(employeeDefinition(buyer.type).buys)
        if (!route) return []
        const range = buyerRange(me, route)
        const each = routeDrinksPerSource(me, drinksPerSource(me, route.perSource))
        const keyOf = (sources: DrinkSource[]) =>
            sources
                .map((source) => cellKey(source.cell))
                .sort()
                .join(';')
        const options: DrinkOption[] = route.byAir
            ? flightOptions(this.gameState, this.board, me.playerId, range).map((option) => ({
                  key: keyOf(option.sources),
                  sources: option.sources,
                  flight: option.tiles,
                  drinks: drinksFrom(option.sources, each)
              }))
            : roadRouteOptions(this.gameState, this.board, me.playerId, range).map((option) => ({
                  key: keyOf(option.sources),
                  sources: option.sources,
                  from: option.from,
                  road: option.route,
                  drinks: drinksFrom(option.sources, each)
              }))
        return options.sort((a, b) => b.sources.length - a.sources.length)
    })

    private routePlan: RoutePlan = $derived(sitePlan(this.site))

    drinkOption: DrinkOption | undefined = $derived.by(() => {
        const options = this.drinkOptions
        return (
            options.find((option) => option.key === this.routePlan.key) ??
            (options.length === 1 ? options[0] : undefined)
        )
    })

    // The plan a press to leave a drink out was refused on. It stops applying as soon as the plan
    // changes.
    private refusedOn: string | undefined = $state()

    private routeMoment = $derived(`${this.buyer?.id}/${this.site}/${this.gameState.actionCount}`)

    routeRefused = $derived(this.refusedOn !== undefined && this.refusedOn === this.routeMoment)

    // Each press on a drink is one step of the plan, so Undo takes back the latest.
    pressSource(cell: Point) {
        if (!this.canAct) return
        const plan = { marks: this.routePlan.marks, key: this.drinkOption?.key }
        const next = planAfterPress(this.drinkOptions, plan, cell)
        if (!next) {
            this.refusedOn = this.routeMoment
            return
        }
        const site = planSite(next)
        if (site !== this.site) this.work = withPress(this.work, 'site', site)
    }

    sourceTargets: DrinkSource[] = $derived.by(() => {
        const seen = new Map<string, DrinkSource>()
        for (const option of this.drinkOptions) {
            for (const source of option.sources) seen.set(cellKey(source.cell), source)
        }
        return [...seen.values()]
    })

    collectDrinks() {
        const buyer = this.buyer
        const option = this.drinkOption
        if (!buyer || !option) return
        this.send(
            this.createPlayerAction(CollectDrinks, {
                employeeId: buyer.id,
                ...(option.road ? { road: option.road } : {}),
                ...(option.flight ? { flight: option.flight } : {})
            })
        )
    }

    developers: Employee[] = $derived(
        this.me && this.turn ? unspent(this.gameState, this.me, isDeveloperCard) : []
    )

    developer: Employee | undefined = $derived(this.subjectIn(WorkStep.Houses, this.developers))

    houseNumbers: number[] = $derived(houseNumbersLeft(this.gameState))

    // A house and its garden count as one lot of six squares in every rule, so which end the
    // garden lies at changes nothing: each lot is offered once, the house at its top or left end.
    private houseSpots = $derived(
        this.developer
            ? houseSites(this.gameState, this.board).filter(
                  (site) => site.garden === Side.South || site.garden === Side.East
              )
            : []
    )

    private gardenSpots = $derived(this.developer ? gardenSites(this.gameState, this.board) : [])

    mayBuildHouse = $derived(this.houseNumbers.length > 0 && this.houseSpots.length > 0)
    mayPlantGarden = $derived(this.gardenSpots.length > 0)

    buildingHouse: number | undefined = $derived(
        this.workStep === WorkStep.Houses ? houseOfItem(this.item) : undefined
    )

    plantingGarden = $derived(this.workStep === WorkStep.Houses && this.item === GARDEN_ITEM)

    chooseHouse(house: number) {
        this.chooseItem(houseItem(house))
    }

    chooseGarden() {
        this.chooseItem(GARDEN_ITEM)
    }

    build() {
        const developer = this.developer
        const spot = this.spot
        if (!developer || !spot) return
        if (this.buildingHouse !== undefined) {
            const [, garden] = spot.key.split('|')
            const side = SIDES.find((candidate) => candidate === garden)
            assertExists(side, 'A house has its garden on one side')
            this.send(
                this.createPlayerAction(PlaceHouse, {
                    employeeId: developer.id,
                    house: this.buildingHouse,
                    cell: spot.anchor,
                    garden: side
                })
            )
        } else if (this.plantingGarden) {
            const [house, garden] = spot.key.split('|')
            const side = SIDES.find((candidate) => candidate === garden)
            assertExists(side, 'A garden lies on one side')
            this.send(
                this.createPlayerAction(PlaceGarden, {
                    employeeId: developer.id,
                    house: Number(house),
                    side
                })
            )
        }
    }

    managers: Employee[] = $derived(
        this.me && this.turn ? unspent(this.gameState, this.me, isRestaurantCard) : []
    )

    manager: Employee | undefined = $derived(this.subjectIn(WorkStep.Restaurants, this.managers))

    restaurantsLeft = $derived(
        this.myPlayerId ? restaurantsLeft(this.gameState, this.myPlayerId) : 0
    )

    mayMove = $derived(
        this.manager !== undefined && mayMoveRestaurants(employeeDefinition(this.manager.type))
    )

    myRestaurants = $derived(this.myPlayerId ? this.gameState.restaurantsOf(this.myPlayerId) : [])

    placingRestaurant = $derived(
        this.workStep === WorkStep.Restaurants && this.item === NEW_RESTAURANT_ITEM
    )

    movingRestaurant = $derived(
        this.workStep === WorkStep.Restaurants
            ? this.myRestaurants.find((restaurant) => restaurant.id === this.item)
            : undefined
    )

    movable: string[] = $derived(
        this.canAct && this.workStep === WorkStep.Restaurants && this.mayMove
            ? this.myRestaurants.map((restaurant) => restaurant.id)
            : []
    )

    chooseNewRestaurant() {
        this.chooseItem(NEW_RESTAURANT_ITEM)
    }

    chooseMove(restaurantId: string) {
        this.chooseItem(restaurantId)
    }

    placeRestaurant() {
        const manager = this.manager
        const spot = this.spot
        if (!spot) return
        const [cell, entrance] = spot.key.split('|').map((part) => {
            const [x, y] = part.split(',').map(Number)
            return { x, y }
        })
        if (this.placingFirst) {
            this.send(this.createPlayerAction(PlaceFirstRestaurant, { cell, entrance }))
        } else if (manager && this.movingRestaurant) {
            this.send(
                this.createPlayerAction(MoveRestaurant, {
                    employeeId: manager.id,
                    restaurantId: this.movingRestaurant.id,
                    cell,
                    entrance
                })
            )
        } else if (manager && this.placingRestaurant) {
            this.send(
                this.createPlayerAction(PlaceRestaurant, { employeeId: manager.id, cell, entrance })
            )
        }
    }

    private restaurantSpots: Spot[] = $derived.by(() => {
        const playerId = this.myPlayerId
        if (!playerId) return []
        const sites = this.placingFirst
            ? firstRestaurantSites(this.gameState, this.board)
            : this.manager && (this.placingRestaurant || this.movingRestaurant)
              ? managedRestaurantSites(
                    this.gameState,
                    this.board,
                    playerId,
                    this.manager.id,
                    this.movingRestaurant?.id
                )
              : []
        return sites.map((site) => ({
            key: FoodChainGameSession.spotKey(cellKey(site.cell), cellKey(site.entrance)),
            anchor: site.entrance,
            cells: restaurantCells(site.cell)
        }))
    })

    spots: Spot[] = $derived.by(() => {
        if (!this.myStep) return []
        if (this.placingFirst) return this.restaurantSpots
        if (this.placingOfframp) return this.offrampSpots
        if (this.placingMapTile) return this.mapTileSpots
        if (this.campaignJob !== undefined && this.campaignJob !== 'marketeer') {
            return this.campaignSpots
        }
        if (this.coffeeShopOnShow) return this.coffeeSpots
        switch (this.workStep) {
            case WorkStep.Marketing:
                return this.campaignSpots
            case WorkStep.Lobbying:
                return this.lobbySpots
            case WorkStep.Houses:
                if (this.buildingHouse !== undefined) {
                    return this.houseSpots.map((site) => ({
                        key: FoodChainGameSession.spotKey(cellKey(site.cell), site.garden),
                        anchor: site.cell,
                        cells: [
                            ...rectCells(site.cell, HOUSE_SIZE, HOUSE_SIZE),
                            ...gardenCells(site.cell, site.garden)
                        ]
                    }))
                }
                if (this.plantingGarden) {
                    return this.gardenSpots.map((site) => {
                        const cells = gardenCells(this.board.house(site.house).cells[0], site.side)
                        return {
                            key: FoodChainGameSession.spotKey(site.house, site.side),
                            anchor: cells[0],
                            cells
                        }
                    })
                }
                return []
            case WorkStep.Restaurants:
                return this.restaurantSpots
            default:
                return []
        }
    })

    spot: Spot | undefined = $derived(this.spots.find((spot) => spot.key === this.site))

    turnable: Set<string> = $derived.by(() => {
        const turns = new Set<string>()
        const seen = new Set<string>()
        for (const spot of this.spots) {
            const key = cellKey(spot.anchor)
            if (seen.has(key)) turns.add(key)
            seen.add(key)
        }
        return turns
    })

    // Whether the piece in hand could lie another way on the square it is on.
    canTurn: boolean = $derived(
        this.spot !== undefined && this.turnable.has(cellKey(this.spot.anchor))
    )

    turnProblem: string | undefined = $derived.by(() => {
        const tile = this.campaignTile
        const marketing = this.marketing
        const playerId = this.myPlayerId
        const ghost = this.ghost
        if (!tile || !marketing || !playerId || ghost?.kind !== 'campaign') return undefined
        if (tile.width === tile.height || this.campaignJob === 'mailbox') return undefined
        return placementProblem(
            this.gameState,
            this.board,
            marketing,
            marketeerRoads(this.gameState, this.board, playerId),
            { tile: tile.number, cell: ghost.cell, turned: !ghost.turned }
        )
    })

    anchors: Point[] = $derived.by(() => {
        const seen = new Map<string, Point>()
        for (const spot of this.spots) seen.set(cellKey(spot.anchor), spot.anchor)
        return [...seen.values()]
    })

    pressCell(cell: Point) {
        if (!this.canAct || this.spots.length === 0) return
        const anchored = this.spots.filter((spot) => sameCell(spot.anchor, cell))
        const covering = this.spots.filter((spot) =>
            spot.cells.some((covered) => sameCell(covered, cell))
        )
        const candidates = anchored.length > 0 ? anchored : covering
        if (candidates.length === 0) return
        const at = candidates.findIndex((spot) => spot.key === this.site)
        const next = candidates[(at + 1) % candidates.length]
        this.placeAt(next.key)
    }

    ghost: Ghost | undefined = $derived.by(() => {
        const spot = this.spot
        if (this.flight && this.campaignTile && this.campaignGood !== undefined) {
            const second = this.secondGood
            return {
                kind: 'airplane',
                tile: this.campaignTile.number,
                flight: this.flight,
                good: this.campaignGood,
                ...(second === undefined ? {} : { second })
            }
        }
        if (this.campaignOffMap && this.campaignTile && this.campaignGood !== undefined) {
            return { kind: 'out-of-town', tile: this.campaignTile.number, good: this.campaignGood }
        }
        if (this.mapTilePlan) return { kind: 'map-tile', tile: this.mapTilePlan }
        if (this.roadPlan) return { kind: 'road', road: this.roadPlan }
        if (this.parkPlan) return { kind: 'park', park: this.parkPlan }
        if (!spot) return undefined
        if (this.placingOfframp) return { kind: 'offramp', cells: spot.cells }
        if (this.coffeeShopOnShow) {
            return { kind: 'coffee-shop', cell: spot.anchor, chain: this.chain(this.myPlayerId) }
        }
        if (this.placingFirst || this.workStep === WorkStep.Restaurants) {
            const [cell, entrance] = spot.key.split('|').map((part) => {
                const [x, y] = part.split(',').map(Number)
                return { x, y }
            })
            const soon =
                !this.placingFirst &&
                this.manager !== undefined &&
                !employeeDefinition(this.manager.type).restaurants?.opensAtOnce
            return { kind: 'restaurant', cell, entrance, chain: this.chain(this.myPlayerId), soon }
        }
        if (this.campaignTile && this.campaignGood !== undefined) {
            return {
                kind: 'campaign',
                tile: this.campaignTile.number,
                cell: spot.anchor,
                turned: spot.key.endsWith('|true'),
                good: this.campaignGood
            }
        }
        if (this.buildingHouse !== undefined) {
            const side = SIDES.find((candidate) => spot.key.endsWith(`|${candidate}`))
            assertExists(side, 'A house has its garden on one side')
            return { kind: 'house', house: this.buildingHouse, cell: spot.anchor, garden: side }
        }
        if (this.plantingGarden) {
            return { kind: 'garden', house: Number(spot.key.split('|')[0]), cells: spot.cells }
        }
        return undefined
    })

    ghostReach: number[] = $derived.by(() => {
        const ghost = this.ghost
        const playerId = this.myPlayerId
        if (!ghost || !playerId) return []
        if (ghost.kind === 'campaign') {
            return this.board
                .reach({
                    tile: ghost.tile,
                    playerId,
                    round: this.round,
                    good: ghost.good,
                    cell: ghost.cell,
                    turned: ghost.turned
                })
                .map((house) => house.house)
        }
        if (ghost.kind === 'airplane') {
            return this.board
                .reach({
                    tile: ghost.tile,
                    playerId,
                    round: this.round,
                    good: ghost.good,
                    flight: ghost.flight
                })
                .map((house) => house.house)
        }
        if (ghost.kind === 'out-of-town') {
            return this.board
                .reach({ tile: ghost.tile, playerId, round: this.round, good: ghost.good })
                .map((house) => house.house)
        }
        return []
    })

    payingSalaries = $derived(this.acting(MachineState.Payday))

    // A press on a food or drink that pays a salary is kept beside the employees let go, as the
    // one item pressed: its good and its place among the chain's stock of that good.
    private static readonly IN_KIND = 'kind:'

    private static payToken(good: Good, index: number): string {
        return `${FoodChainGameSession.IN_KIND}${good}:${index}`
    }

    private payPresses: string[] = $derived(this.payingSalaries ? (this.pressed ?? []) : [])

    fired: string[] = $derived(
        this.payPresses.filter((entry) => !entry.startsWith(FoodChainGameSession.IN_KIND))
    )

    // What the chain may hand over in place of a salary, with the first beer sold.
    payable: Goods = $derived(this.me ? payableGoods(this.me) : noGoods())

    payTokens: { good: Good; index: number; paying: boolean }[] = $derived(
        STOCK_GOODS.flatMap((good) =>
            Array.from({ length: this.payable[good] }, (_, index) => ({
                good,
                index,
                paying: this.payPresses.includes(FoodChainGameSession.payToken(good, index))
            }))
        )
    )

    paidInKind: Goods = $derived.by(() => {
        const paid = noGoods()
        for (const token of this.payTokens) {
            if (token.paying) paid[token.good] += 1
        }
        return paid
    })

    bill: SalaryBill | undefined = $derived(
        this.me ? salaryBill(this.me, this.fired, this.paidInKind) : undefined
    )

    paydayProblem: string | undefined = $derived(
        this.me && this.payingSalaries
            ? paydayProblem(this.gameState, this.me, this.fired, this.paidInKind)
            : undefined
    )

    toggleFired(employeeId: string) {
        if (!this.payingSalaries) return
        this.press(
            this.fired.includes(employeeId)
                ? this.payPresses.filter((id) => id !== employeeId)
                : [...this.payPresses, employeeId]
        )
    }

    payWith(good: Good, index: number) {
        if (!this.payingSalaries) return
        const entry = FoodChainGameSession.payToken(good, index)
        if (this.payPresses.includes(entry)) {
            this.press(this.payPresses.filter((pressed) => pressed !== entry))
            return
        }
        const room = (this.bill?.salaried ?? 0) - goodsTotal(this.paidInKind)
        if (room > 0 && index < this.payable[good]) this.press([...this.payPresses, entry])
    }

    paySalaries() {
        const inKind = this.paidInKind
        const action = this.createPlayerAction(PaySalaries, {
            fire: this.fired,
            ...(goodsTotal(inKind) > 0 ? { inKind } : {})
        })
        action.simultaneousGroupId = `payday-${this.round}`
        this.send(action)
    }

    storing = $derived(this.acting(MachineState.CleanUp))

    // Every item in stock is its own piece, so the one pressed is the one crossed out.
    private thrownItems: string[] = $derived(this.storing ? (this.pressed ?? []) : [])

    freezerItems: FreezerItem[] = $derived.by(() => {
        const goods = this.me?.goods
        if (!goods) return []
        const thrown = new Set(this.thrownItems)
        return STOCK_GOODS.filter((good) => good !== Good.Coffee).flatMap((good) =>
            Array.from({ length: goods[good] }, (_, index) => {
                const key = `${good}:${index}`
                return { key, good, thrown: thrown.has(key) }
            })
        )
    })

    kept: Goods = $derived.by(() => {
        const kept = noGoods()
        for (const item of this.freezerItems) if (!item.thrown) kept[item.good] += 1
        return kept
    })

    overFreezer = $derived(Math.max(0, goodsTotal(this.kept) - FREEZER_SIZE))

    freezerProblem: string | undefined = $derived(
        this.me && this.storing ? freezerProblem(this.me.goods, this.kept) : undefined
    )

    toggleThrown(key: string) {
        if (!this.storing) return
        if (this.thrownItems.includes(key)) {
            this.press(this.thrownItems.filter((item) => item !== key))
        } else if (this.freezerItems.some((item) => item.key === key)) {
            this.press([...this.thrownItems, key])
        }
    }

    storeGoods() {
        if (this.freezerProblem) return
        const action = this.createPlayerAction(StoreGoods, { keep: this.kept })
        action.simultaneousGroupId = `freezer-${this.round}`
        this.send(action)
    }

    private ownFaceDownStructure(playerId: string): string[] | undefined {
        if (playerId !== this.myPlayerId) return undefined
        return this.restructuring
            ? this.structure
            : this.gameState.getPlayerState(playerId).structure
    }

    workersOf(playerId: string): Employee[] | undefined {
        const player = this.gameState.getPlayerState(playerId)
        if (this.structuresOpen) return player.workers()
        return this.ownFaceDownStructure(playerId)?.map((id) => player.employee(id))
    }

    priceOf(playerId: string): PriceRange {
        const player = this.gameState.getPlayerState(playerId)
        if (this.structuresOpen) return exactly(unitPrice(this.gameState, player))
        const structure = this.ownFaceDownStructure(playerId)
        return structure
            ? exactly(draftPrice(this.gameState, player, structure, this.rules))
            : priceRange(this.gameState, player, this.rules)
    }

    priceNotesOf(playerId: string): PriceNote[] {
        const player = this.gameState.getPlayerState(playerId)
        const workers = this.workersOf(playerId)
        if (!workers) return []
        const lowered = this.structuresOpen
            ? player.has(MilestoneId.FirstToLowerPrices)
            : draftLowersPrices(this.gameState, player, workers, this.rules)
        return priceNotes(workers, lowered)
    }

    waitressesOf(playerId: string): Span {
        const workers = this.workersOf(playerId)
        if (workers) return exactly(waitressesAmong(workers))
        return {
            low: 0,
            high: waitressesPossible(this.gameState, this.gameState.getPlayerState(playerId))
        }
    }

    makingOf(playerId: string): Making | undefined {
        const player = this.gameState.getPlayerState(playerId)
        if (this.structuresOpen) {
            const workday = workdayOf(this.gameState, playerId)
            if (!workday || workday === 'done') return undefined
            return {
                capacity: capacityToday(this.gameState, this.board, player, workday, this.rules)
            }
        }
        const workers = this.workersOf(playerId)
        if (!workers) {
            return { atMost: capacityPossible(this.gameState, this.board, player, this.rules) }
        }
        const working = workers.map((employee) => employee.type)
        return { capacity: capacityOf(this.gameState, this.board, player, working, this.rules) }
    }

    openSlotsOf(playerId: string, workers: readonly Employee[]): number {
        return openSlotsAmong(this.gameState, this.gameState.getPlayerState(playerId), workers)
    }

    structuresOpen = $derived(this.gameState.machineState !== MachineState.Restructuring)

    latestDinner: GameAction | undefined = $derived(
        this.actions.findLast((action) => action.type === ActionType.ServeDinner)
    )

    // History View shows it the same way, as `actions` and the state follow the step on screen.
    dinner: { id: string; report: DinnerReport } | undefined = $derived.by(() => {
        if (!AFTER_DINNER.includes(this.gameState.machineState)) return undefined
        const action = this.latestDinner
        return isServeDinner(action) && action.metadata
            ? { id: action.id, report: action.metadata }
            : undefined
    })

    // A storage write is not reactive, so presses are mirrored here.
    private seenDinners: Record<string, string> = $state({})

    // A hotseat table reads the summary once, together.
    private dinnerSeat: string | undefined = $derived(
        this.myPlayerId === undefined ? undefined : this.game.hotseat ? 'table' : this.myPlayerId
    )

    private dinnerPressed(gameId: string, seat: string): string | undefined {
        const key = dinnerSeenKey(gameId, seat)
        return key in this.seenDinners ? this.seenDinners[key] : loadDinnerSeen(gameId, seat)
    }

    // The press is the reader's own and no game action, so nobody waits on it. The end of the game
    // has its own panel.
    dinnerNews: { id: string; report: DinnerReport } | undefined = $derived.by(() => {
        const dinner = this.dinner
        const seat = this.dinnerSeat
        if (!dinner || seat === undefined || this.isViewingHistory) return undefined
        if (this.gameState.result || this.gameState.machineState === MachineState.EndOfGame) {
            return undefined
        }
        if (dinnerQuiet(dinner.report)) return undefined
        return this.dinnerPressed(this.game.id, seat) === dinner.id ? undefined : dinner
    })

    dinnerPointedAt: string | undefined = $state()

    acknowledgeDinner() {
        const dinner = this.dinnerNews
        const seat = this.dinnerSeat
        if (!dinner || seat === undefined) return
        this.seenDinners = { ...this.seenDinners, [dinnerSeenKey(this.game.id, seat)]: dinner.id }
        saveDinnerSeen(this.game.id, seat, dinner.id)
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
            this.dinnerPointedAt = dinner.id
        }
    }

    // The delivery drawn on the map belongs to one dinnertime: it is gone with the next.
    private shownDelivery: { dinner: string; house: number } | undefined = $state()

    delivery: Sale | undefined = $derived.by(() => {
        const dinner = this.dinner
        const shown = this.shownDelivery
        if (!dinner || shown?.dinner !== dinner.id) return undefined
        return dinner.report.sales.find((sale) => sale.house === shown.house)
    })

    showDelivery(house: number) {
        const dinner = this.dinner
        if (!dinner) return
        this.shownDelivery =
            this.delivery?.house === house ? undefined : { dinner: dinner.id, house }
        this.askedHouse = undefined
    }

    // Nothing on the map is waiting for a press, so a press on a house is free to ask about it.
    mapIdle: boolean = $derived(
        this.spots.length === 0 &&
            this.edgeTargets.length === 0 &&
            this.sourceTargets.length === 0 &&
            this.movable.length === 0 &&
            this.movableShops.length === 0 &&
            this.ghost === undefined
    )

    // The house asked about: what an item would cost it at each chain as things stand, the
    // drive counted in, and the waitresses that would settle a tie. Both are ranges while a
    // chain's structure is still face down.
    private askedHouse: number | undefined = $state()

    houseQuotes: HouseQuotes | undefined = $derived.by(() => {
        const house = this.askedHouse
        if (house === undefined || !this.mapIdle) return undefined
        return {
            house,
            quotes: deliveriesTo(this.gameState, house).map((delivery) => ({
                ...delivery,
                price: this.priceOf(delivery.playerId),
                waitresses: this.waitressesOf(delivery.playerId)
            }))
        }
    })

    askHouse(house: number) {
        this.askedHouse = this.houseQuotes?.house === house ? undefined : house
        this.shownDelivery = undefined
    }

    historyStep: GameAction | undefined = $derived(
        this.isViewingHistory
            ? this.actions.findLast((action) => tell(action) !== undefined)
            : undefined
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
        void this.applyAction(action)
    }
}
