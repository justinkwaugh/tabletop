import { tick } from 'svelte'
import { SvelteMap } from 'svelte/reactivity'
import {
    assertExists,
    type Color,
    type GameAction,
    GameEngine,
    type GameState,
    type HydratedGameState
} from '@tabletop/common'
import {
    GameSession,
    hasManualStagedSelection,
    type LocalSelection,
    type PresentedTransition,
    type StagedSelectionState,
    undoableStagedSelection,
    getStagedSelectionValue,
    setStagedSelectionValue
} from '@tabletop/frontend-components'
import {
    carriesPlay,
    type Facing,
    isRoyalty,
    type MinionValues,
    type PyramidSize,
    type Space,
    TAROT_VIEW_DEFAULTS,
    type TableViewValues,
    type TarotViewValues
} from '@tabletop/card-territory'
import { CardFlights } from '../animators/cardFlights.svelte.js'
import { HandMotion } from '../animators/handMotion.svelte.js'
import { cardLayout, type CardLayout, tableFacing } from '../board/geometry.js'
import { bidAgainWords, type BidsShown, lastBidWords, ownBidWords } from '../words/bids.js'
import type { Describer } from '../words/describer.js'
import { cardRules, type CoinPlace, drawnAsMajor } from '../board/cardRules.js'
import type { CoinFace, SuitIcon } from '../board/icons.js'
import { LayoutMemory } from '../board/placement.js'
import { boardView, type BoardView } from '../board/view.js'
import { coinLook } from '../board/coinLook.svelte.js'
import { minimalLook } from '../board/minimalLook.svelte.js'
import { numberLook } from '../board/numberLook.svelte.js'
import type { HistoryRules } from '../history/historyEntries.js'
import { lastTold, type TurnTold } from '../history/lastTold.js'
import { type TurnRestart, turnRestart } from '../history/turnRestart.js'
import type { Phrase } from '../words/phrase.js'
import { arranged, loadHandOrder, saveHandOrder } from './handOrder.js'
import { placeBoard } from '../board/boardPlacement.js'
import {
    actionFaction,
    lastTurnMarks,
    NO_MARKS,
    recentTurns,
    type LastTurnMarks
} from '../board/lastTurns.js'
import { asPyramidColor, type PlacedPiece, type Remembered } from '../board/placement.js'
import type { PyramidColor } from '../board/pyramid.js'
import {
    spacesOnBoard,
    type TableBoard,
    type TablePyramid,
    territoryOn
} from '../board/tableBoard.js'
import { ranksAbove } from './minionChoosing.svelte.js'
import type { CornerNumbers } from '../board/indexFigures.js'
import type { StillInk } from '../animators/effects/drawnEffect.js'
import type { PowerScene, PowerShow } from '../animators/powerScene.js'
import { pyramidPalette } from '../board/pyramidPalette.svelte.js'

// A colour at the table, as the shared table reads it.
export interface TableFaction {
    readonly id: number
    readonly playerId: string
    readonly color: Color
    readonly hand?: number[]
    readonly handCount: number
    // Its sealed bid, where the viewer may see it, and whether it is in.
    readonly bid?: number
    readonly hasBid?: boolean
}

// What the shared table reads of a title's state: its colours, their hands, the piles and whose
// turn it is. Every card-territory title's state has these.
export interface TableState extends HydratedGameState {
    readonly factions: readonly TableFaction[]
    faction(factionId: number): TableFaction
    readonly discard: readonly number[]
    readonly deck: { readonly remaining: number }
    // The colour whose turn it is, if the game is in a turn.
    readonly turnFactionId?: number
    readonly actionCount: number
}

// Where a pyramid moved twice in one go stops between: the board as it stands there.
export type TwoLegStop = { pieceId: number; board: TableBoard }

// A card of a stack on the board: as the board draws it, and, face down, its face where the viewer
// may see it.
export type StackedCard = { cardId: number; face?: number }

// A pyramid whose facing is being picked, on the space it stands on or is going to.
export type FacingChoice = { pieceId?: number; space: Space; required: boolean }

// Cards in play, shown over the hand: the card played from the hand, if one was, and every card
// in play stacked in the order it came. Two cards of the hand played together for one power
// (`cards`, one of them `played`) are joined: their own coins give way to the power's, `joined`.
export type InPlay = { cards: number[]; played?: number; joined?: CoinFace }

// A pool of cards beside the hand to take from, such as bid cards waiting to be taken back.
export type CardPool = { label: string; cards: number[] }

// What the deck does when tapped now, if anything.
export type DeckAction = 'draw' | 'turnOver' | 'lay' | undefined

// The view menu's settings, as the shared table reads and writes them. With the tarot cards'
// settings, for the titles played with them (TAROT_VIEW_PREFERENCES), and Auto-pick minions, for
// the titles whose powers minions use (MINION_PREFERENCES); a title without them keeps neither,
// and reads as their defaults.
export interface TableViewPreferenceStore {
    readonly values: TableViewValues & Partial<TarotViewValues> & Partial<MinionValues>
    set(values: Partial<TableViewValues & TarotViewValues & MinionValues>): unknown
}

export type CardFaces = 'tarot' | 'light' | 'dark'

const NOTHING_WON: ReadonlyMap<string, PyramidColor> = new Map()
const NO_FACINGS: ReadonlyMap<number, Facing> = new Map()

const NO_CARDS: readonly number[] = []

// Cards of the hand staged to play (CardTableSession.stagedCards): by whom, for which colour, and
// the state they were staged in, by its action count.
type Stage = { playerId: string; factionId: number; cardIds: readonly number[]; at: number }

// A title's colour, as its own state has it.
export type FactionOf<U extends TableState> = U['factions'][number]

type LiftValues = { lifted: number; bid: number }
const LiftOrder = ['lifted', 'bid'] as const satisfies readonly (keyof LiftValues)[]

const BID_KEEPING_KINDS: ReadonlySet<PresentedTransition['kind']> = new Set([
    'other-action',
    'reconciliation',
    'undo'
])

// A choice made in stages, kept for the viewer who made it: another viewer at the same table,
// as in hotseat, starts with nothing chosen.
export class OwnSelection<V extends Record<string, unknown>> {
    private owner: string | undefined = $state(undefined)
    private value: StagedSelectionState<V> = $state({})

    constructor(private readonly viewer: () => string | undefined) {}

    get current(): StagedSelectionState<V> {
        return this.owner === this.viewer() ? this.value : {}
    }

    set(selection: StagedSelectionState<V>) {
        this.owner = this.viewer()
        this.value = selection
    }
}

// A card-territory title's game session: the view the player picks, the hand's order, the cards
// flying and the hand moving as a change plays, which every title's table shares; and what the
// shared hand, piles and board ask of the title, which it fills in.
// A suit a wild power could be used as: its coin, what it does, whether it could do anything now,
// and whether it is the one chosen.
export type SuitOption = {
    face: SuitIcon
    name: string
    usable: boolean
    chosen: boolean
    choose: () => void
}

// A card on top of the discard pile that may be taken back, with those over it: `take` takes them.
export type TakeBackOption = { cardId: number; take: () => void }

export abstract class CardTableSession<
    T extends GameState,
    U extends HydratedGameState<T> & T & TableState
> extends GameSession<T, U> {
    // The title's preferences, which hold the view menu's settings among its own.
    protected abstract viewPreferences(): TableViewPreferenceStore

    // Cards flying between the hand, the piles and the board as a change plays.
    readonly cardFlights = new CardFlights()

    // The cards by the hand moving as a change plays (animators/handMotion).
    readonly handMotion: HandMotion<U> = new HandMotion<U>(this)

    // Where each space's pyramids were last laid out on the board shown (board/placement.ts),
    // for this visit only.
    readonly layouts = new LayoutMemory()

    // Where each card sat in the hand of the faction it belongs to, kept here rather than by the
    // hand so a card in play keeps its place when the hand is drawn afresh, as on entering full
    // screen. Plain, not state: the hand writes it as it works out its places.
    readonly handHomes: Map<number, Map<number, number>> = new Map()

    // The order each of the viewer's hands is laid out in, as dragged along it: read from the
    // browser's storage the first time the hand shows, and kept there as it is laid out again.
    private handOrders = new SvelteMap<number, number[]>()
    private storedOrders = new Map<number, number[] | undefined>()

    arrangedHand(factionId: number, hand: readonly number[]): number[] {
        let order = this.handOrders.get(factionId)
        if (!order) {
            if (!this.storedOrders.has(factionId)) {
                this.storedOrders.set(
                    factionId,
                    loadHandOrder(this.game.typeId, this.game.id, factionId)
                )
            }
            order = this.storedOrders.get(factionId)
        }
        return arranged(order, hand)
    }

    // Lays the hand out in the order given, the cards it holds now.
    arrangeHand(factionId: number, order: readonly number[]) {
        const laid = [...order]
        this.handOrders.set(factionId, laid)
        saveHandOrder(this.game.typeId, this.game.id, factionId, laid)
    }

    flatBoard: boolean = $derived(this.viewPreferences().values.flatBoard)
    squareCards: boolean = $derived(this.viewPreferences().values.squareCards)
    turnedBoard: boolean = $derived(this.viewPreferences().values.turnedBoard)
    // What a tap on the discard pile does while the cards chosen are ready to go there; without it,
    // the tap looks through the pile.
    get discardLabel(): string | undefined {
        return undefined
    }
    discardChosen() {}
    // How far over the top row of cards a title's flavours reach, in the board's units, for the board
    // to keep in view where it can be no smaller for it.
    readonly headroom: number = 0
    // A title with faces of its own (cardRules.face) has no minimal ones, only their light and dark.
    plainFaces: boolean = $derived(
        cardRules.face === undefined && this.viewPreferences().values.plainFaces
    )
    darkFaces: boolean = $derived(this.viewPreferences().values.darkFaces)
    numberSize: number = $derived(this.viewPreferences().values.numberSize)
    uprightNumbers: boolean = $derived(this.viewPreferences().values.uprightIndices)
    // The cards' faces: the art, or the minimal faces or the title's own, light or dark.
    faces: CardFaces = $derived(
        this.plainFaces || cardRules.face ? (this.darkFaces ? 'dark' : 'light') : 'tarot'
    )
    // The tarot cards' settings, as the title keeps them.
    private tarotView: TarotViewValues = $derived({
        ...TAROT_VIEW_DEFAULTS,
        ...this.viewPreferences().values
    })
    pipNames: boolean = $derived(this.tarotView.pipNames)
    colorWash: boolean = $derived(this.tarotView.colorWash)
    cornerIndices: boolean = $derived(this.tarotView.cornerIndices)
    // The corner numbers shown, if any.
    cornerNumbers: CornerNumbers | undefined = $derived(
        this.cornerIndices ? (this.tarotView.romanIndices ? 'numerals' : 'figures') : undefined
    )
    // Whether the numerals the art prints are drawn larger over it.
    largeNumerals: boolean = $derived(this.tarotView.largeNumerals)
    namedNumerals: boolean = $derived(this.tarotView.namedNumerals)
    bannerNumerals: boolean = $derived(this.tarotView.bannerNumerals)
    coinSize: number = $derived(this.tarotView.coinSize)
    recentTurnMarks: boolean = $derived(this.viewPreferences().values.recentTurns)
    discardsInOrder: boolean = $derived(this.viewPreferences().values.discardsInOrder)

    view: BoardView = $derived(boardView(this.flatBoard))
    layout: CardLayout = $derived({
        ...cardLayout(this.squareCards, this.turnedBoard),
        dodge: minimalLook.dodge,
        plain: this.plainFaces,
        numberSize: this.numberSize,
        largeNumerals: this.largeNumerals,
        namedNumerals: this.namedNumerals
    })

    // The coins, the numbers, the minimal faces and the pyramids' colours follow the player's settings once the
    // table is drawn.
    followViewSettings() {
        minimalLook.preferences = this
        coinLook.preferences = this
        numberLook.preferences = this
        pyramidPalette.shown = this.colors
    }

    toggleFlatBoard() {
        this.viewPreferences().set({ flatBoard: !this.flatBoard })
    }

    toggleSquareCards() {
        this.viewPreferences().set({ squareCards: !this.squareCards })
    }

    toggleTurnedBoard() {
        this.viewPreferences().set({ turnedBoard: !this.turnedBoard })
    }

    // The minimal faces in place of the art, light or dark as last shown (light if never), or
    // the art again.
    toggleMinimalFaces() {
        this.viewPreferences().set({ plainFaces: !this.plainFaces })
    }

    // The minimal faces light or dark, or the art again when those already shown are picked.
    pickMinimalFaces(faces: 'light' | 'dark') {
        if (this.faces === faces) this.viewPreferences().set({ plainFaces: false })
        else this.viewPreferences().set({ plainFaces: true, darkFaces: faces === 'dark' })
    }

    showDiscardsInOrder(inOrder: boolean) {
        this.viewPreferences().set({ discardsInOrder: inOrder })
    }

    toggleDarkFaces() {
        this.viewPreferences().set({ darkFaces: !this.darkFaces })
    }

    toggleColorWash() {
        this.viewPreferences().set({ colorWash: !this.colorWash })
    }

    togglePipNames() {
        this.viewPreferences().set({ pipNames: !this.pipNames })
    }

    // The corner numbers, figures or numerals as last shown (figures if never), or none.
    toggleCornerIndices() {
        this.viewPreferences().set({ cornerIndices: !this.cornerIndices })
    }

    // The corner numbers as figures or numerals, or none when those already shown are picked.
    pickCornerNumbers(numbers: CornerNumbers) {
        if (this.cornerNumbers === numbers) this.viewPreferences().set({ cornerIndices: false })
        else {
            this.viewPreferences().set({
                cornerIndices: true,
                romanIndices: numbers === 'numerals'
            })
        }
    }

    toggleUprightNumbers() {
        this.viewPreferences().set({ uprightIndices: !this.uprightNumbers })
    }

    toggleNamedNumerals() {
        this.viewPreferences().set({ namedNumerals: !this.namedNumerals })
    }

    toggleBannerNumerals() {
        this.viewPreferences().set({ bannerNumerals: !this.bannerNumerals })
    }

    toggleLargeNumerals() {
        this.viewPreferences().set({ largeNumerals: !this.largeNumerals })
    }

    setNumberSize(size: number) {
        this.viewPreferences().set({ numberSize: size })
    }

    setCoinSize(size: number) {
        this.viewPreferences().set({ coinSize: size })
    }

    toggleRecentTurnMarks() {
        this.viewPreferences().set({ recentTurns: !this.recentTurnMarks })
    }

    // Every minion's targets offered at once, the minion acting picked, rather than the minion
    // chosen first (model/minionChoosing), in a title whose powers minions use.
    autoMinions: boolean = $derived(this.viewPreferences().values.autoMinions === true)

    toggleAutoMinions() {
        this.viewPreferences().set({ autoMinions: !this.autoMinions })
    }

    // While a new state is put on screen: whatever it moves has moved already, on the change's
    // timeline, or should not move at all, as on a silent swap; nothing by the hand eases to it
    // by a transition of its own.
    publishing = $state(false)

    override beforeNewState(transition: PresentedTransition) {
        super.beforeNewState(transition)
        if (this.keptStage) this.staged = { ...this.keptStage }
        this.keptStage = undefined
        if (this.keptBid !== undefined) this.liftBid(this.keptBid)
        this.keptBid = undefined
        if (transition.kind !== 'undo') this.restaging = undefined
        this.publishing = true
        void tick().then(() => (this.publishing = false))
    }

    override keepsLocalSelections({ kind }: PresentedTransition): boolean {
        const incoming = this.incomingGameState
        this.keptStage = incoming && this.stageFor(kind, incoming)
        // Others bid at the same time: theirs arriving, or taken back, leaves the card lifted.
        this.keptBid = BID_KEEPING_KINDS.has(kind) ? this.liftedBid : undefined
        return false
    }

    // ---- What the title tells the shared hand and piles ----

    // ---- Who is acting, the same in every title ----

    // The viewer's own colours, as the turn is decided (turnState): one each, or two where a
    // player plays two.
    myFactions: FactionOf<U>[] = $derived.by(() => {
        const playerId = this.myPlayer?.id
        if (playerId === undefined) return []
        return this.turnState.factions.filter(
            (faction): faction is FactionOf<U> => faction.playerId === playerId
        )
    })

    // The colour whose turn it is, if the game is in a turn.
    turnFaction: FactionOf<U> | undefined = $derived.by(() => {
        const factionId = this.turnState.turnFactionId
        return this.turnState.factions.find(
            (faction): faction is FactionOf<U> => faction.id === factionId
        )
    })

    // Whether the game waits on a colour to act now: its turn, or its part in something all do
    // at once, such as a bid.
    protected abstract awaits(faction: FactionOf<U>): boolean

    // ---- Bidding for turn order, sealed and all at once ----

    abstract get bidding(): boolean
    // The bids an action turned up, if it is the one that shows them.
    protected abstract bidsShownBy(action: GameAction): BidsShown | undefined
    // What may be bid, where not every card may.
    protected get biddableWords(): string {
        return 'a card'
    }

    awaitsBid(factionId: number): boolean {
        const faction = this.gameState.factions.find((each) => each.id === factionId)
        return this.bidding && faction !== undefined && this.awaits(faction)
    }

    // The bids of one round are one simultaneous group, so one sent as another arrives still
    // stands, and each may be taken back until all are in.
    protected get bidRoundId(): string {
        const rounds = this.actions.filter((action) => this.bidsShownBy(action) !== undefined)
        return `bids-${rounds.length}`
    }

    bidPrompt: string = $derived.by(() => {
        const last = this.shownActions
            .map((action) => this.bidsShownBy(action))
            .findLast((shown) => shown !== undefined)
        if (!last) return `Blind bid ${this.biddableWords} for turn order`
        const own = this.myFactions.map((faction) => faction.id)
        const why = bidAgainWords(last, own, (factionId) => this.factionLabel(factionId))
        return `${why}: blind bid ${this.biddableWords}`
    })

    // What each colour bid, from when the bidding is decided until every colour has acted since,
    // as players come back to the table at different times.
    bidsOnShow: ReadonlyMap<number, string> = $derived.by(() => {
        const rounds = this.shownActions.map((action) => this.bidsShownBy(action))
        const decided = rounds.findLastIndex((shown) => shown?.seats !== undefined)
        const acted = new Set(
            this.shownActions.slice(decided + 1).map((action) => this.actionFactionOf(action))
        )
        const factionIds = this.gameState.factions.map((faction) => faction.id)
        if (decided < 0 || factionIds.every((factionId) => acted.has(factionId))) return new Map()
        return lastBidWords(
            rounds.filter((shown) => shown !== undefined),
            factionIds
        )
    })

    // What the panel says while the viewer waits: their own sealed bid, or what last happened.
    waitingLine: string | TurnTold = $derived.by(() => {
        const ownBid = this.bidding ? ownBidWords(this.myFactions) : undefined
        return ownBid ?? this.lastLine ?? 'Bidding for turn order'
    })

    // The card a colour holds out over its hand, as one played is: its bid, until the bids are
    // shown. None where the viewer may not see it, which would tell a bid from holding back.
    heldOutOf(state: U, factionId: number): number | undefined {
        return state.faction(factionId).bid
    }
    // Whether the viewer is now to lay the card held out.
    get layingHeldOut(): boolean {
        return false
    }

    // Whether a colour is still in the game; the hand shown between turns is the first such.
    protected inGame(_faction: FactionOf<U>): boolean {
        return true
    }

    // The colour the viewer acts for now, if any: the first of theirs the game waits on.
    actingFaction: FactionOf<U> | undefined = $derived.by(() => {
        if (this.isViewingHistory || !this.isMyTurn) return undefined
        return this.myFactions.find((faction) => this.awaits(faction))
    })

    // Whether the viewer plays no colour, as a spectator.
    watching: boolean = $derived(this.myFactions.length === 0)

    private get watchedBetweenTurns(): FactionOf<U> | undefined {
        const colours = this.turnState.factions
            .filter((faction): faction is FactionOf<U> => faction !== undefined)
            .filter((faction) => this.inGame(faction))
        return colours.find((faction) => this.awaits(faction)) ?? colours[0]
    }

    private isMine(faction: FactionOf<U> | undefined): faction is FactionOf<U> {
        return faction !== undefined && this.myFactions.some((mine) => mine.id === faction.id)
    }

    // The hand along the bottom of the table: the acting colour's, or the viewer's next. One who
    // plays none is shown that of the colour whose turn it is, or that the game waits on.
    handOfTurn: FactionOf<U> | undefined = $derived.by(() => {
        if (this.watching) return this.turnFaction ?? this.watchedBetweenTurns
        if (this.actingFaction) return this.actingFaction
        if (this.isMine(this.turnFaction)) return this.turnFaction
        return this.myFactions.find((faction) => this.inGame(faction)) ?? this.myFactions[0]
    })
    // Or another of the viewer's own colours, its hand looked at from the tabs over the hand
    // where the viewer plays more than one: only to look at, until the viewer goes back to it,
    // the turn moves on, or the state shown changes.
    private lookedAt: { factionId: number; at: string } | undefined = $state()
    private get lookedAtKey(): string {
        return `${this.turnFaction?.id}:${this.gameState.machineState}:${this.isViewingHistory}`
    }
    shownHandFaction: FactionOf<U> | undefined = $derived.by(() => {
        const looked = this.lookedAt
        if (looked && looked.at === this.lookedAtKey) {
            const faction = this.myFactions.find((mine) => mine.id === looked.factionId)
            if (faction && faction.id !== this.handOfTurn?.id) return faction
        }
        return this.handOfTurn
    })
    // Whether the hand shown is one only looked at, not the one in play.
    lookingAtOtherHand: boolean = $derived(
        this.shownHandFaction !== undefined && this.shownHandFaction.id !== this.handOfTurn?.id
    )

    showHand(factionId: number) {
        this.lookedAt =
            factionId === this.handOfTurn?.id ? undefined : { factionId, at: this.lookedAtKey }
    }

    // A colour by its player's name, and its own colour where a player has two.
    factionLabel(factionId: number): string {
        const faction = this.gameState.faction(factionId)
        const name = this.getPlayerName(faction.playerId)
        const shared =
            this.gameState.factions.filter((each) => each.playerId === faction.playerId).length > 1
        return shared ? `${name} (${faction.color})` : name
    }

    // How the history and the waiting panel name colours and the way pyramids point.
    describer: Describer = $derived.by(() => {
        const faction = (factionId: number) => this.gameState.faction(factionId)
        const shared = (playerId: string) =>
            this.gameState.factions.filter((each) => each.playerId === playerId).length > 1
        const layout = this.layout
        return {
            factionName: (factionId) => this.factionLabel(factionId),
            possessive: (factionId) => {
                const { playerId, color } = faction(factionId)
                const name = this.getPlayerName(playerId)
                return shared(playerId) ? `${name}'s ${color}` : `${name}'s`
            },
            playerName: (playerId) => this.getPlayerName(playerId),
            samePlayer: (a, b) => faction(a).playerId === faction(b).playerId,
            colorOf: (factionId) => faction(factionId).color,
            factionOf: (playerId) => {
                const own = this.gameState.factions.find((each) => each.playerId === playerId)
                assertExists(own, `Player ${playerId} has a colour`)
                return own.id
            },
            tableFacing: (facing) => tableFacing(layout, facing)
        }
    })

    swatchOf(color: Color): string {
        return this.colors.getBgColorValue(color)
    }
    // What stands out written on a colour's swatch.
    swatchInkOf(color: Color): string {
        return this.colors.getTextColorValue(color)
    }

    // Whether the viewer may take an action of a type now, for the colour they act for, as the
    // turn is decided (turnState).
    protected canAct(type: string): boolean {
        return (
            !this.isViewingHistory &&
            this.actingFaction !== undefined &&
            this.turnActionTypes.includes(type)
        )
    }

    // A choice made in stages (frontend-components' staged selections), registered so Undo
    // steps back through it and a new state clears it, and kept for the viewer who made it.
    protected ownSelection<V extends Record<string, unknown>>(
        order: readonly Extract<keyof V, string>[]
    ): OwnSelection<V> {
        const selection = new OwnSelection<V>(() => this.myPlayer?.id)
        this.localSelections.register(
            undoableStagedSelection(
                order,
                () => selection.current,
                (state) => selection.set(state)
            )
        )
        this.titleChoices.push(() => hasManualStagedSelection(selection.current, order))
        return selection
    }
    // Whether each of the title's own choices has a stage Undo would take back.
    private readonly titleChoices: (() => boolean)[] = []

    // ---- Lifting the deck's top cards ----

    // A draw that spends the turn is chosen in two steps, as a card played is, as nothing takes it
    // back: the cards lifted off the pile, then drawn by a second tap.
    private lift = this.ownSelection<LiftValues>(LiftOrder)

    // How many cards are lifted off the pile, waiting to be drawn.
    get liftedCards(): number {
        return getStagedSelectionValue<LiftValues, 'lifted'>(this.lift.current, 'lifted') ?? 0
    }

    // Whether a draw of `count` cards may go ahead: the first tap only lifts them.
    protected liftedToDraw(count: number): boolean {
        if (this.liftedCards > 0) return true
        this.lift.set(setStagedSelectionValue({}, LiftOrder, 'lifted', count, 'manual'))
        return false
    }

    // The card lifted out of the hand to bid, while the viewer's bid is waited on.
    get liftedBid(): number | undefined {
        const cardId = getStagedSelectionValue<LiftValues, 'bid'>(this.lift.current, 'bid')
        const bidder = this.myFactions.find(
            (faction) => cardId !== undefined && faction.hand?.includes(cardId)
        )
        return bidder && this.awaitsBid(bidder.id) ? cardId : undefined
    }
    private keptBid: number | undefined

    private liftBid(cardId: number) {
        this.lift.set(setStagedSelectionValue({}, LiftOrder, 'bid', cardId, 'manual'))
    }

    // Whether a card may be bid: the first tap only lifts it, in place of another lifted.
    protected liftedToBid(cardId: number): boolean {
        if (this.liftedBid === cardId) return true
        this.liftBid(cardId)
        return false
    }

    protected putDownLift() {
        this.lift.set({})
    }

    // ---- Picking minions, the same in every title whose powers minions use ----

    // How a minion ranks for doing something several could: the largest, then the one on the
    // most valuable card (a major arcana, then royalty), then the lowest.
    protected minionRank(minion: number): number[] {
        const board = this.boardOf(this.gameState)
        const pyramid = board.pyramids.find((each) => each.id === minion)
        const card = pyramid && territoryOn(board, pyramid)
        const worth = card ? (drawnAsMajor(card.cardId) ? 3 : isRoyalty(card.cardId) ? 2 : 1) : 0
        return [this.pieceSizeOf(minion), worth, -minion]
    }

    // The strongest of several minions (minionRank).
    strongestMinion(minions: readonly number[]): number | undefined {
        let best: number | undefined
        for (const minion of minions) {
            if (best === undefined || ranksAbove(this.minionRank(minion), this.minionRank(best))) {
                best = minion
            }
        }
        return best
    }

    // Of two uses alike but for their minions, whether the first acts better: the one whose
    // pyramid acted on is its own minion, then the one with the stronger minions (minionRank,
    // summed).
    protected actsBetter(
        use: { minions: readonly number[]; acted?: number },
        than: { minions: readonly number[]; acted?: number }
    ): boolean {
        const rank = ({ minions, acted }: { minions: readonly number[]; acted?: number }) => {
            const ranks = minions.map((minion) => [
                minion === acted ? 1 : 0,
                ...this.minionRank(minion)
            ])
            return [0, 1, 2, 3].map((at) => ranks.reduce((sum, each) => sum + (each[at] ?? 0), 0))
        }
        return ranksAbove(rank(use), rank(than))
    }

    // ---- The action panel, the same in every title ----

    // Whether the game is over, by its end or a call or concession, shown as it stands now.
    ended: boolean = $derived(
        (this.gameState.result !== undefined || this.gameCall !== undefined) &&
            !this.isViewingHistory
    )
    // Whether the viewer has something to choose now.
    acting: boolean = $derived(
        !this.isViewingHistory && !this.ended && this.actingFaction !== undefined
    )
    // What an action did, in a line, or nothing for one not worth a line of its own.
    protected abstract describeAction(action: GameAction): string | undefined
    // A line of a turn in the history, after who takes it, with the turn's actions about it.
    protected abstract describeTurnStep(
        action: GameAction,
        turn: readonly GameAction[]
    ): Phrase | undefined
    // The actions behind the state shown.
    private shownActions: GameAction[] = $derived(this.actions.slice(0, this.gameState.actionCount))
    // While waiting: the last thing that happened, as shown, a turn by all it did so far.
    lastLine: string | TurnTold | undefined = $derived.by(() =>
        lastTold(this.shownActions, this.historyRules, {
            action: (action) => this.describeAction(action),
            step: (action, turn) => this.describeTurnStep(action, turn),
            coins: (action) => this.moveCoins(action)
        })
    )

    // Cards in play over the hand, as a state with the actions behind it shows them.
    abstract inPlayOf(state: U, actions: readonly GameAction[]): InPlay
    // The discard pile as it shows, without the cards in play.
    shownDiscardOf(state: U, inPlay: InPlay): number[] {
        return state.discard.filter((cardId) => !inPlay.cards.includes(cardId))
    }
    // The cards face up on the board, for a card flying to or from it.
    abstract boardCardIds(state: U): readonly number[]
    // The colours trading hands in an action, if it is a trade.
    abstract tradeIn(action: GameAction): { factionId: number; withId: number } | undefined
    // A pool of cards beside the hand, such as bid cards to take back.
    abstract poolOf(state: U): CardPool | undefined

    // What the viewer may tap by the hand now.
    abstract readonly offeredHand: ReadonlySet<number> | ReadonlyMap<number, unknown>
    abstract readonly offeredDiscards: ReadonlySet<number> | ReadonlyMap<number, unknown>
    // The hand's cards the title lets the viewer tap now; while the card just played is still
    // unused, every card may be tapped besides, to play in its place (playableCards).
    abstract readonly tappableHand: ReadonlySet<number>
    // The suits a wild power could be used as, while one is being used.
    get suitOptions(): readonly SuitOption[] {
        return []
    }
    // The cards that may be taken back off the top of the discard pile, the top one first, while a
    // power offers them: the hand shows them over the pile.
    get takeBacks(): readonly TakeBackOption[] {
        return []
    }
    // Every card of the deck the game is played with, for a title whose cards have pictures to
    // fetch.
    get deckInPlay(): readonly number[] {
        return []
    }
    abstract readonly picks: readonly number[]
    abstract readonly pickedCard: number | undefined
    // How many cards may be taken back from anywhere in the discard pile, by picking them there
    // (picks, tapDiscard) and then `recall`.
    abstract readonly recallLimit: number
    abstract readonly cardsInPlay: readonly number[]
    abstract readonly canTakePool: boolean
    abstract readonly deckAction: DeckAction
    abstract readonly drawRoom: number
    abstract cardLetter(cardId: number, fromDiscard?: boolean): string | undefined
    // Where a card by the hand counts as being, for the coins it shows: in the hand, unless the
    // title says it was turned over from the draw pile.
    coinPlaceInHand(_cardId: number, _inPlay: boolean): CoinPlace {
        return 'hand'
    }
    abstract tapHandCard(cardId: number): void
    abstract tapDiscard(cardId: number): void
    recall(): void {}
    abstract tapPoolCard(cardId: number): void
    abstract tapDeck(): void
    abstract letGo(): void

    // ---- Playing from the hand, the same in every title ----

    // A choice of the viewer's on its way to the server.
    protected sending = $state(false)
    // Whether the player is choosing: nothing of theirs on its way, and nothing playing out.
    choosing: boolean = $derived(!this.sending && !this.updatingVisibleState)

    // Sends a choice, the player waiting until it is on its way. The first thing done with a
    // staged card carries it (stagedCards).
    protected act(action: Parameters<typeof this.applyAction>[0]) {
        this.sending = true
        const staged = this.stagedCards
        const carried =
            staged.length > 0 && this.carrierTypes.has(action.type)
                ? { ...action, ...this.carriedFields(staged) }
                : action
        void this.applyAction(carried).finally(() => {
            this.sending = false
        })
    }

    // A title that plays cards from the hand to use their powers says how (the card staged to
    // play, below); by default none is. Whether a card of the hand is played from this state as
    // the turn's option, the action type doing so and the action playing a colour's card so.
    protected playsFrom(_state: U): boolean {
        return false
    }
    // Whether a card of the hand may be played on its own now, where the rules hold one back.
    protected mayPlay(_cardId: number): boolean {
        return true
    }
    protected readonly playType: string | undefined = undefined
    protected playAction(_factionId: number, _cardId: number): GameAction {
        throw Error('This title plays no card from the hand')
    }
    // A title that plays cards of the hand together, as Zarcana's pair discarded for a wild power,
    // says how besides: the action playing them, the fields of the first thing done with them that
    // carry them, and the cards an action carries.
    protected playTogether(factionId: number, cardIds: readonly number[]): GameAction {
        const [cardId, ...more] = cardIds
        if (cardId === undefined || more.length > 0) throw Error('This title plays one card')
        return this.playAction(factionId, cardId)
    }
    protected carriedFields(cardIds: readonly number[]): Record<string, unknown> {
        return { play: cardIds[0] }
    }
    protected carriedCards(action: GameAction): readonly number[] | undefined {
        return carriesPlay(action) ? [action.play] : undefined
    }
    // The cards an action takes out of its player's hand for all to see, which the hand's motion
    // needs where a shuffle hides them again at once.
    spentCards(action: GameAction): readonly number[] {
        return this.carriedCards(action) ?? []
    }
    // Whether an action takes cards back from the discard pile, which no shuffle then did.
    takesDiscards(_action: GameAction): boolean {
        return false
    }
    // The action types that may carry the play of the card staged (@tabletop/card-territory's
    // carriedPlayFields): what may be done first with a card played from the hand.
    protected readonly carrierTypes: ReadonlySet<string> = new Set()
    // Lets go of everything chosen for the card in play.
    protected abstract clearPlay(): void
    // Whether an action took up a card whose powers are used next (played it or activated it),
    // and whether such a card's powers are being used now.
    protected abstract takesCard(action: GameAction): boolean
    protected abstract readonly usingCardPowers: boolean

    // ---- The card staged to play ----

    // A card of the hand tapped to play, or several played together (playTogether): it rises out
    // of the hand and its powers are offered, but it is sent only with the first thing done with it
    // (carrierTypes), which carries it (carriedFields). Other players never see a card tried and put back. It holds only in the state it
    // was staged in, for the player who staged it.
    private staged: Stage | undefined = $state()

    stagedCards: readonly number[] = $derived.by(() => {
        const staged = this.staged
        const state = this.gameState
        if (!staged || this.isViewingHistory || staged.playerId !== this.myPlayer?.id) {
            return NO_CARDS
        }
        if (staged.at !== state.actionCount || state.turnFactionId !== staged.factionId) {
            return NO_CARDS
        }
        if (!this.playsFrom(state)) return NO_CARDS
        const hand = state.faction(staged.factionId).hand ?? []
        return staged.cardIds.every((cardId) => hand.includes(cardId)) ? staged.cardIds : NO_CARDS
    })

    // The card staged on its own, if one is.
    stagedCard: number | undefined = $derived(
        this.stagedCards.length === 1 ? this.stagedCards[0] : undefined
    )

    private readonly previewEngine = new GameEngine(this.runtime)

    // The shown state with the staged card played, and the actions that led there.
    private playPreview = $derived.by(() => {
        const cardIds = this.stagedCards
        const staged = this.staged
        if (cardIds.length === 0 || !staged) return undefined
        return this.withPlay(this.gameState, this.actions, staged.factionId, cardIds)
    })

    // A state and its actions with a card of the hand played, worked out here by the engine as
    // the player's own client applies an action (on the state projected for them, where hosted).
    private withPlay(
        state: U,
        actions: readonly GameAction[],
        factionId: number,
        cardIds: readonly number[]
    ) {
        const { game, perspective } = this.actionTarget
        try {
            const { processedActions, updatedState } = this.previewEngine.execute({
                action: this.playTogether(factionId, cardIds),
                state: state.dehydrate(),
                game,
                perspective
            })
            return {
                game,
                perspective,
                state: this.runtime.hydrator.hydrateState(updatedState),
                actions: [...actions, ...processedActions]
            }
        } catch {
            return undefined
        }
    }

    // The state the turn's choices are made in, and the actions that led to it: the state shown,
    // with the staged card played. The hand, the cards in play, the prompts and the title's
    // choices read these; the board draws the state shown.
    turnState: U = $derived(this.playPreview?.state ?? this.gameState)
    turnActions: GameAction[] = $derived(this.playPreview?.actions ?? this.actions)

    private turnActionTypes: string[] = $derived.by(() => {
        const preview = this.playPreview
        const player = this.myPlayer
        if (!preview || !player) return this.validActionTypes
        try {
            return this.previewEngine.getValidActionTypesForPlayer(
                preview.game,
                preview.state,
                player.id,
                { perspective: preview.perspective }
            )
        } catch {
            return []
        }
    })

    // Whether a card of the hand may be staged now, in the state shown.
    private canStage: boolean = $derived.by(
        () =>
            !this.isViewingHistory &&
            this.isMyTurn &&
            this.playType !== undefined &&
            this.playsFrom(this.gameState) &&
            this.validActionTypes.includes(this.playType)
    )

    // Stages a card of the hand, or cards played together, in place of any staged.
    protected stage(...cardIds: number[]) {
        const faction = this.actingFaction
        const player = this.myPlayer
        if (!faction || !player || !this.canStage) return
        const staged = this.stagedCards
        if (
            staged.length === cardIds.length &&
            cardIds.every((cardId) => staged.includes(cardId))
        ) {
            return
        }
        const hand = this.gameState.faction(faction.id).hand ?? []
        if (!cardIds.every((cardId) => hand.includes(cardId))) return
        const [only, ...more] = cardIds
        if (only !== undefined && more.length === 0 && !this.mayPlay(only)) return
        this.clearPlay()
        this.handMotion.restage(() => {
            this.staged = {
                playerId: player.id,
                factionId: faction.id,
                cardIds,
                at: this.gameState.actionCount
            }
        })
    }

    // Puts the staged card back in the hand.
    private unstage() {
        if (this.staged === undefined) return
        this.clearPlay()
        this.handMotion.restage(() => (this.staged = undefined))
    }

    // Undo puts a staged card back, once nothing chosen for it is left to take back: it gives way
    // to the title's own choices (ownSelection), whichever was registered first.
    private readonly stagedSelection = this.registered({
        hasManual: () => this.stagedCards.length > 0,
        undo: () => {
            if (this.stagedCards.length === 0) return false
            if (this.titleChoices.some((manual) => manual())) return false
            this.unstage()
            return true
        },
        clear: () => (this.staged = undefined)
    })

    private registered(selection: LocalSelection): LocalSelection {
        this.localSelections.register(selection)
        return selection
    }

    // Undo of the action that carried a card's play takes back only what was done with it: the
    // card, already seen, is staged again once the state before it shows, its powers offered as
    // before, and the next Undo puts it back. Kept until a state other than an Undo's shows (a
    // hosted Undo shows twice). A tap off puts the card down instead (putDownTakenCard).
    private restaging: Stage | undefined

    override willUndo(action: GameAction) {
        super.willUndo(action)
        const putDown = this.putDownOnUndo
        this.putDownOnUndo = false
        this.restaging = undefined
        const cardIds = this.carriedCards(action)
        if (putDown || !cardIds || action.index === undefined || !action.playerId) return
        const factionId = this.actionFactionOf(action)
        if (factionId === undefined) return
        this.restaging = {
            playerId: action.playerId,
            factionId,
            cardIds,
            at: action.index
        }
    }
    private putDownOnUndo = false

    // The card `to` shows staged once a change of `kind` leads there, if any: after an Undo of
    // the action that carried it, that card again (`restaging`); after a reconciliation that
    // leaves the position as it was, as when the host accepts the action before the card was
    // staged or the connection comes back, the card staged still. Only its player sees it staged
    // (stagedCard): at a hotseat table the seat shown follows the turn back once the state shows.
    private stageFor(kind: string, to: U): Stage | undefined {
        const stage =
            kind === 'undo' ? this.restaging : kind === 'reconciliation' ? this.staged : undefined
        return stage && to.actionCount === stage.at ? stage : undefined
    }

    // The stage the state being published keeps (stageFor), noted as the selections are let go.
    private keptStage: Stage | undefined

    // What the hand shows a change lead to: with the card the change leaves staged already out,
    // so it stays where it is rather than sinking and rising again.
    handTarget(kind: string, to: U, toActions: readonly GameAction[]) {
        const stage = this.stageFor(kind, to)
        const staged = stage && this.withPlay(to, toActions, stage.factionId, stage.cardIds)
        return staged
            ? { state: staged.state, actions: staged.actions }
            : { state: to, actions: [...toActions] }
    }

    // Whether the card out of the hand may be put back: it is staged, none of its powers used.
    canTakeBackPlay: boolean = $derived(this.stagedCards.length > 0)

    // Hand cards the viewer may tap now: the title's, or, while a card is staged, every one
    // that may be played, to stage in its place.
    playableCards: ReadonlySet<number> = $derived.by(() =>
        this.canTakeBackPlay
            ? new Set((this.actingFaction?.hand ?? []).filter((cardId) => this.mayPlay(cardId)))
            : this.tappableHand
    )

    // Puts the staged card back in the hand, as a drag of another card of the hand begins while
    // it is out, as a tap on that card would; a card dropped up out of the hand is then staged.
    putDownPlay() {
        if (this.updatingVisibleState) return
        this.unstage()
    }

    // The action that took up the card whose powers are being used, if Undo can reach it.
    protected cardTaken: GameAction | undefined = $derived.by(() => {
        if (!this.usingCardPowers) return undefined
        return this.undoableTargets.find(
            (action) => this.takesCard(action) || this.carriedCards(action) !== undefined
        )
    })

    // A tap away from every choice puts a staged card back; with none, it puts down the card
    // whose powers are being used, undoing back to before it was played or activated, so long as
    // Undo can still reach that far. Whether it did either.
    protected putDownTakenCard(): boolean {
        if (this.stagedCards.length > 0) {
            this.unstage()
            return true
        }
        if (this.cardTaken === undefined) return false
        this.clearPlay()
        this.putDownOnUndo = true
        void this.undoCommittedAction(this.cardTaken)
        return true
    }

    // ---- Taking a turn back ----

    // Whether a move of the viewer's that Undo can take back is being shown.
    showingOwnMove = $state(false)
    // Whether moves are shown at once, for an Undo pressed as one was being shown.
    hurrying = false
    // Ends the move being shown, set by the board that shows it.
    hurry: () => void = () => {}

    // Undo pressed over a move still being shown ends it and takes it back, once it is recorded; one
    // the host turned down is gone already.
    override async undo() {
        const shown = this.isViewingHistory ? undefined : this.incomingGameState
        if (shown && shown.actionCount > this.gameState.actionCount) {
            await this.endShownMove()
            if (this.gameState.actionCount < shown.actionCount) return
        }
        await super.undo()
    }

    private async endShownMove() {
        this.hurrying = true
        this.hurry()
        await this.idle()
        this.hurrying = false
    }

    // An $effect, as undo() waits on the shared session's `busy`, which is only state: no handler,
    // binding or attachment tells when it falls, and a $derived cannot resolve a promise.
    private idle(): Promise<void> {
        return new Promise((resolve) => {
            const stop = $effect.root(() => {
                $effect(() => {
                    if (this.busy) return
                    resolve()
                    queueMicrotask(() => stop())
                })
            })
        })
    }

    // What makes a turn, as the title's history lists them.
    abstract get historyRules(): HistoryRules
    // What a player's action did, in the history's words after their name, for the Undo and Redo
    // lists: said of every kind a player takes, those the history skips included.
    abstract moveWords(action: GameAction): string
    // The coins of the powers it used.
    moveCoins(_action: GameAction): CoinFace[] {
        return []
    }

    // The turn Restart turn takes back, if it would take back more than Undo.
    turnRestart: TurnRestart | undefined = $derived.by(() => {
        if (this.isViewingHistory) return undefined
        const reach = this.actions.length - this.undoableActions({ stopAtReveal: false }).length
        return turnRestart(this.actions, reach, this.undoableAction, this.historyRules)
    })

    // Back to before the turn's first move, a card played for it back in the hand.
    async restartTurn() {
        const target = this.turnRestart?.target
        if (target === undefined || this.busy) return
        this.clearPlay()
        this.putDownOnUndo = true
        await this.undoCommittedAction(target)
    }

    // ---- What the title tells the shared board ----

    // The board of a state, hydrated or as recorded.
    abstract boardOf(state: T): TableBoard
    // The cards lying on a space from the bottom up, in a title that lays cards on cards or face
    // down.
    stackAt(_state: U, _space: Space): readonly StackedCard[] {
        return []
    }
    // The cards lying under others on the board.
    coveredCards(state: U): readonly number[] {
        return this.boardOf(state).territories.flatMap((space) =>
            this.stackAt(state, space)
                .slice(0, -1)
                .map(({ cardId }) => cardId)
        )
    }
    // The space whose cards are laid out to look through (StackView), and where on screen from:
    // until the state shown changes.
    lookedThrough: { space: Space; from: DOMRect } | undefined = $derived.by(() => {
        void this.gameState
        return undefined
    })
    lookThrough(space: Space, from: DOMRect) {
        const again = this.lookedThrough
        const same = again && again.space.x === space.x && again.space.y === space.y
        this.lookedThrough = same ? undefined : { space, from }
    }
    closeStack() {
        this.lookedThrough = undefined
    }
    // Makes a choice that turns pyramids on the board, playing their turns: the board's own, while
    // it is drawn.
    turnNow: (change: () => void, showOf: (scene: PowerScene<U>) => PowerShow | undefined) => void =
        (change) => change()
    abstract pieceFactionOf(pieceId: number): number
    abstract pieceSizeOf(pieceId: number): PyramidSize
    // Whether an action ends its colour's turn, for the marks of the turns since the viewer's;
    // without it, a turn ends where the next colour acts.
    endsTurn?(action: GameAction): boolean
    // The colour an action is taken for, if any.
    actionFactionOf(action: GameAction): number | undefined {
        return actionFaction(action, this.gameState.factions)
    }
    // The flavour an action's power plays over the board, if it uses one.
    abstract powerShowOf(action: GameAction, scene: PowerScene<U>): PowerShow | undefined
    // Where a pyramid an action moves twice stops between its two moves, if it does.
    twoLegStopOf(_action: GameAction, _from: U): TwoLegStop | undefined {
        return undefined
    }

    pieceColorOf(state: U, pieceId: number): PyramidColor {
        return asPyramidColor(state.faction(this.pieceFactionOf(pieceId)).color)
    }

    // Every pyramid of a state where the board draws it, far ones first.
    placedPieces(state: U, remembered?: Remembered): PlacedPiece<TablePyramid>[] {
        return this.placedOn(this.turnedOn(this.boardOf(state), state), state, remembered)
    }

    // Pyramids the viewer is turning, shown as they will point before the turns are sent, by
    // the state they are turned on: a title's choice of several turns sent together.
    facingPreview(_state: U): ReadonlyMap<number, Facing> {
        return NO_FACINGS
    }

    private turnedOn(board: TableBoard, state: U): TableBoard {
        const preview = this.facingPreview(state)
        if (preview.size === 0) return board
        return {
            ...board,
            pyramids: board.pyramids.map((pyramid) => {
                const facing = preview.get(pyramid.id)
                return facing === undefined ? pyramid : { ...pyramid, facing }
            })
        }
    }

    // The pyramids of any board, such as one from before a turn, in a state's colours.
    placedOn(board: TableBoard, state: U, remembered?: Remembered): PlacedPiece<TablePyramid>[] {
        return placeBoard(
            board,
            {
                colorOf: (pieceId) => this.pieceColorOf(state, pieceId),
                sizeOf: (pieceId) => this.pieceSizeOf(pieceId)
            },
            this.layout,
            this.view,
            remembered
        )
    }

    // Every space a pyramid or territory could be sent to.
    spacesInPlayOf(state: U): Space[] {
        return spacesOnBoard(this.boardOf(state))
    }

    // What the turns since the viewer's own did on the board, to mark in each colour; nothing
    // while the marks are switched off.
    lastTurns: LastTurnMarks = $derived.by(() => {
        if (!this.recentTurnMarks) return NO_MARKS
        const turns = recentTurns(
            this.gameState.dehydrate(),
            this.actions,
            new Set(this.myFactions.map((faction) => faction.id)),
            this.gameState.factions.length,
            {
                boardOf: (state) => this.boardOf(state),
                toPlay: this.gameState.turnFactionId,
                factionOf: (action) => this.actionFactionOf(action),
                ...(this.endsTurn
                    ? { endsTurn: (action: GameAction) => this.endsTurn?.(action) === true }
                    : {})
            }
        )
        return lastTurnMarks(turns, this.boardOf(this.gameState), {
            factionOf: (pieceId) => this.pieceFactionOf(pieceId),
            sizeOf: (pieceId) => this.pieceSizeOf(pieceId)
        })
    })

    // What the viewer may choose on the board now.
    abstract readonly facingFor: FacingChoice | undefined
    abstract readonly facingOptional: boolean
    abstract readonly facingChoices: readonly Facing[]
    abstract chooseFacing(facing: Facing | undefined): void
    abstract tapSpace(space: Space): void
    abstract tapPiece(pieceId: number): void
    abstract readonly spaceTargets: ReadonlySet<string>
    abstract readonly markedSpaces: readonly Space[]
    abstract readonly selectedSpace: string | undefined
    abstract readonly selectedPiece: number | undefined
    abstract readonly pieceTargets: ReadonlySet<number>
    abstract readonly markedMinion: number | undefined
    // The letters on the board's cards a choice is picked by, by space.
    abstract readonly cardSpaces: ReadonlyMap<string, string>
    // The spaces that won the game, marked on the board, each in its winner's colour. A getter, not a
    // field, so a title's own (a $derived, an accessor) is not hidden by one on the instance.
    get wonSpaces(): ReadonlyMap<string, PyramidColor> {
        return NOTHING_WON
    }
    // What a title draws of its own round cards while the board is at rest, as round what won.
    get frames(): readonly StillInk[] | undefined {
        return undefined
    }
}
