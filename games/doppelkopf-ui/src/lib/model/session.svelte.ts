import { assertExists, type GameAction } from '@tabletop/common'
import {
    ActionType,
    Announce,
    AtAnyTime,
    DeclineArmut,
    NormalRanking,
    PassArmut,
    ReturnArmut,
    TakeArmut,
    type Pig,
    DoppelkopfPreferenceDefinition,
    isAnnounce,
    isEndHand,
    GameKind,
    isSolo,
    isTrump,
    MachineState,
    PlayCard,
    Reserve,
    reservationGroup,
    type Call,
    type DoppelkopfPreferences,
    type DoppelkopfProjectedState,
    type HandResult,
    type HydratedDoppelkopfGameState,
    type Reservation,
    type Side
} from '@tabletop/doppelkopf'
import {
    GameSession,
    undoableStagedSelection,
    type AnimationContext,
    type PresentedTransition,
    type TitlePreferences
} from '@tabletop/frontend-components'
import { CardPlaces } from '$lib/animators/cardPlaces.js'
import { DealAnimator } from '$lib/animators/dealAnimator.js'
import { CardFlights, type FlyingCard } from '$lib/animators/flights.js'
import { TrickAnimator } from '$lib/animators/trickAnimator.js'
import { sortHand } from '$lib/utils/handOrder.js'
import { panelFacts, type PanelFacts } from '$lib/utils/panelFacts.js'
import { scoreSheet, type ScoreSheet } from '$lib/utils/scoreSheet.js'
import { shownTrickOf, type ShownTrick } from '$lib/utils/trickMotion.js'
import {
    caughtFoxes,
    silentHochzeitKnown,
    wonCardCount,
    type CaughtFox
} from '$lib/utils/wonCards.js'
import {
    pickedToPlay,
    pickToPlay,
    PlayStageOrder,
    type PlaySelection,
    type PlaySelectionValues
} from './stagedSelection.js'

const ArmutCount = 3

type SessionOptions = ConstructorParameters<
    typeof GameSession<DoppelkopfProjectedState, HydratedDoppelkopfGameState>
>[0]

export class DoppelkopfGameSession extends GameSession<
    DoppelkopfProjectedState,
    HydratedDoppelkopfGameState
> {
    readonly preferences: TitlePreferences<typeof DoppelkopfPreferences> = this.createPreferences(
        DoppelkopfPreferenceDefinition
    )

    // Each block of the hand runs from low to high, left to right, in place of high to low.
    readonly handLowToHigh: boolean = $derived(this.preferences.values.handLowToHigh)
    // "To play cards: one click": a click plays a card at once, in place of picking it first.
    readonly playsOnClick: boolean = $derived(this.preferences.values.playOnClick)
    // "Lift card under pointer": the hovered card in the hand rises and opens up.
    readonly liftsOnHover: boolean = $derived(this.preferences.values.liftOnHover)
    // "Don't clear tricks": a won trick stays on the table until the next lead.
    readonly keepTricks: boolean = $derived(this.preferences.values.keepTricks)

    readonly highlightTrumps: boolean = $derived(this.preferences.values.highlightTrumps)

    private readonly atTable = $derived(this.isPlayable && !this.isViewingHistory)

    private playSelection: PlaySelection = $state({})

    // The cards picked to pass or give back in an Armut, besides the trumps that must go.
    private armutPicks: string[] = $state([])

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection<PlaySelectionValues>(
                PlayStageOrder,
                () => this.playSelection,
                (selection) => (this.playSelection = selection)
            )
        )
        this.localSelections.register({
            hasManual: () => this.armutPicks.length > 0,
            undo: () => {
                if (this.armutPicks.length === 0) {
                    return false
                }
                this.armutPicks = this.armutPicks.slice(0, -1)
                return true
            },
            clear: () => {
                this.armutPicks = []
            }
        })
    }

    // An announcement changes nothing about the card a player has picked.
    protected override keepsLocalSelections({ kind, actions }: PresentedTransition): boolean {
        return (
            (kind === 'own-action' || kind === 'other-action') &&
            actions.length > 0 &&
            actions.every(isAnnounce)
        )
    }

    readonly machineState = $derived(this.gameState.machineState)

    readonly myHand: string[] = $derived(
        sortHand(this.myPlayerState?.hand ?? [], this.handLowToHigh, this.gameState.ranking())
    )

    // Seats from mine round the table in turn order; the board draws them clockwise from my seat.
    readonly seatsFromMe: string[] = $derived.by(() => {
        const order = this.gameState.turnManager.turnOrder
        const start = Math.max(order.indexOf(this.myPlayer?.id ?? ''), 0)
        return [...order.slice(start), ...order.slice(0, start)]
    })

    // ----- Reservations -----

    readonly availableReservations: Reservation[] = $derived(
        this.atTable && this.isMyTurn && this.validActionTypes.includes(ActionType.Reserve)
            ? this.gameState.availableReservations(this.myPlayerId())
            : []
    )

    // The hands left are all compulsory solos, and this one is mine.
    readonly mustPlaySolo: boolean = $derived(
        this.machineState === MachineState.Reserving &&
            this.myPlayer !== undefined &&
            this.gameState.forcedSoloistId() === this.myPlayer.id
    )

    // ----- Armut -----

    private readonly offered = (type: ActionType) =>
        this.atTable && this.isMyTurn && this.validActionTypes.includes(type)

    // Passing three cards with every trump, or giving back any three.
    readonly armutStep: 'pass' | 'return' | undefined = $derived(
        this.offered(ActionType.PassArmut)
            ? 'pass'
            : this.offered(ActionType.ReturnArmut)
              ? 'return'
              : undefined
    )

    readonly asksMeArmut: boolean = $derived(this.offered(ActionType.TakeArmut))

    private readonly armutTrumps: string[] = $derived(
        this.armutStep === 'pass'
            ? this.myHand.filter((cardId) => isTrump(cardId, NormalRanking))
            : []
    )

    // Room for picks beside the trumps that must go: none when three trumps already fill it.
    private readonly armutRoom: number = $derived(ArmutCount - this.armutTrumps.length)

    readonly armutChoosable: string[] = $derived(
        this.armutStep === undefined || this.armutRoom <= 0
            ? []
            : this.myHand.filter((cardId) => !this.armutTrumps.includes(cardId))
    )

    readonly armutChosen: string[] = $derived([
        ...this.armutTrumps,
        ...this.armutPicks.filter((cardId) => this.armutChoosable.includes(cardId))
    ])

    readonly armutReady: boolean = $derived(this.armutChosen.length === ArmutCount)

    // A fourth pick lets the first one go.
    toggleArmutCard(cardId: string) {
        if (!this.armutChoosable.includes(cardId)) {
            return
        }
        if (this.armutPicks.includes(cardId)) {
            this.armutPicks = this.armutPicks.filter((picked) => picked !== cardId)
            return
        }
        this.armutPicks = [...this.armutPicks, cardId].slice(-this.armutRoom)
    }

    async passArmut() {
        if (this.armutStep === 'pass' && this.armutReady) {
            await this.applyAction(
                this.createPlayerAction(PassArmut, { cardIds: [...this.armutChosen] })
            )
        }
    }

    async returnArmut() {
        if (this.armutStep === 'return' && this.armutReady) {
            await this.applyAction(
                this.createPlayerAction(ReturnArmut, {
                    cardIds: [...this.armutChosen],
                    revealsInfo: true
                })
            )
        }
    }

    async takeArmut() {
        await this.applyAction(this.createPlayerAction(TakeArmut, { revealsInfo: true }))
    }

    async declineArmut() {
        await this.applyAction(this.createPlayerAction(DeclineArmut, {}))
    }

    // Each deal shown, a hand dealt again after five nines or a declined Armut among them.
    readonly dealKey: number = $derived(this.gameState.dealCount)

    // ----- Schweine -----

    // "Declare": playing the first of a pair declares Schweine or Hyperschweine; on again for each
    // deal.
    declaresPigs = $derived.by(() => {
        void this.dealKey
        return true
    })

    // What I could declare with a card in my hand now.
    readonly declarablePig: Pig | undefined = $derived.by(() => {
        const me = this.myPlayer?.id
        if (!this.atTable || me === undefined || this.machineState !== MachineState.Playing) {
            return undefined
        }
        return this.myHand
            .map((cardId) => this.gameState.declarablePig(me, cardId))
            .find((pig) => pig !== undefined)
    })

    // ----- Sides and announcements -----

    readonly mySide: Side | undefined = $derived(
        this.myPlayer && this.myPlayerState?.hand
            ? this.gameState.sideOf(this.myPlayer.id)
            : undefined
    )

    readonly availableCalls: Call[] = $derived(
        this.atTable && this.validActionTypes.includes(ActionType.Announce)
            ? this.gameState.availableCalls(this.myPlayerId())
            : []
    )

    // ----- Play -----

    readonly playableCards: string[] = $derived(
        this.atTable && this.isMyTurn && this.validActionTypes.includes(ActionType.PlayCard)
            ? this.gameState.legalPlays(this.myPlayerId())
            : []
    )

    readonly pickedCard: string | undefined = $derived.by(() => {
        const picked = pickedToPlay(this.playSelection)
        return picked !== undefined && this.playableCards.includes(picked) ? picked : undefined
    })

    // The trick an animated transition shows (a won trick while it is shown and taken), so arriving
    // cards are drawn before the state swap. Held apart from the setting, which may change while
    // the transition plays; the swap ends it.
    private transitionTrick: ShownTrick | undefined = $state()

    // The trick on the table.
    readonly shownTrick: ShownTrick = $derived(
        this.transitionTrick ?? shownTrickOf(this.gameState, this.keepTricks)
    )

    readonly cardPlaces = new CardPlaces()

    // Cards crossing the table, drawn only while they fly.
    flyingCards: FlyingCard[] = $state([])

    readonly cardFlights = new CardFlights(this.cardPlaces, {
        show: (cards) => {
            this.flyingCards = [...this.flyingCards, ...cards]
        },
        clear: () => {
            this.flyingCards = []
        },
        isViewer: (playerId) => this.myPlayer?.id === playerId
    })

    readonly trickAnimator = new TrickAnimator(this.cardPlaces, this.cardFlights, {
        present: (trick) => {
            this.transitionTrick = trick
        },
        keepsTricks: () => this.keepTricks
    })

    readonly dealAnimator = new DealAnimator(this.cardPlaces, this.cardFlights)

    readonly lastHandResult: HandResult | undefined = $derived(
        this.actions.findLast(isEndHand)?.metadata
    )

    // Hands finished in the state on screen: every deal so far but the one being played. A called
    // game ends with that hand unfinished.
    readonly handsFinished: number = $derived(
        this.machineState === MachineState.EndOfGame
            ? this.gameState.dealNumber()
            : this.gameState.dealNumber() - 1
    )

    readonly scoreSheet: ScoreSheet = $derived(
        scoreSheet(this.actions, this.gameState.players, this.handsFinished)
    )

    // The table is clear between hands until the next hand's first card, and once the last hand is
    // over.
    readonly showsHandSummary = $derived(
        this.lastHandResult !== undefined &&
            (this.machineState === MachineState.EndOfGame ||
                (this.gameState.tricks.length === 0 && !this.gameState.trick?.plays.length))
    )

    readonly canUndo = $derived(
        this.atTable && (this.hasLocalSelection || Boolean(this.undoableAction))
    )

    myPlayerId(): string {
        assertExists(this.myPlayer, 'Only a seated player acts')
        return this.myPlayer.id
    }

    wonCardsOf(playerId: string): number {
        return wonCardCount(this.gameState, playerId, this.keepTricks)
    }

    // Foxes in a player's pile, as far as this viewer can tell whose they were; none in a solo,
    // where foxes do not score.
    foxesCaughtBy(playerId: string): CaughtFox[] {
        const state = this.gameState
        const kind = state.contract?.kind
        const settled = state.hochzeitSettled()
        const me = this.myPlayer?.id
        const solo =
            (kind !== undefined && isSolo(kind)) ||
            (settled !== undefined && settled.partnerId === undefined) ||
            (kind === GameKind.Normal && silentHochzeitKnown(state, me, this.myHand))
        if (solo) {
            return []
        }
        const sideOf = (id: string) =>
            state.publicSideOf(id) ?? (id === me ? this.mySide : undefined)
        return caughtFoxes(state, playerId, sideOf, this.keepTricks)
    }

    panelFactsOf(playerId: string): PanelFacts {
        return panelFacts(
            this.gameState,
            playerId,
            playerId === this.myPlayer?.id ? this.mySide : undefined
        )
    }

    setHandLowToHigh(lowToHigh: boolean) {
        this.preferences.set({ handLowToHigh: lowToHigh })
    }

    setPlayOnClick(oneClick: boolean) {
        this.preferences.set({ playOnClick: oneClick })
    }

    setLiftOnHover(lift: boolean) {
        this.preferences.set({ liftOnHover: lift })
    }

    setHighlightTrumps(highlight: boolean) {
        this.preferences.set({ highlightTrumps: highlight })
    }

    setKeepTricks(keep: boolean) {
        this.preferences.set({ keepTricks: keep })
    }

    override async onGameStateChange(change: {
        to: HydratedDoppelkopfGameState
        from?: HydratedDoppelkopfGameState
        action?: GameAction
        animationContext: AnimationContext
    }) {
        await Promise.all([
            this.trickAnimator.onGameStateChange(change),
            this.dealAnimator.onGameStateChange(change)
        ])
    }

    async reserve(reservation?: Reservation) {
        await this.applyAction(
            this.createPlayerAction(Reserve, {
                reservation,
                simultaneousGroupId: reservationGroup(this.gameState)
            })
        )
    }

    async announce(call: Call) {
        await this.applyAction(this.createPlayerAction(Announce, { ...AtAnyTime, call }))
    }

    highlightsCard(cardId: string): boolean {
        return this.highlightTrumps && isTrump(cardId, this.gameState.ranking())
    }

    // The first click picks a card; a second click on the same card plays it.
    async pickOrPlay(cardId: string) {
        if (!this.playableCards.includes(cardId)) {
            return
        }
        if (this.playsOnClick || this.pickedCard === cardId) {
            await this.playCard(cardId)
            return
        }
        this.handMayShift = true
        this.playSelection = pickToPlay(cardId)
    }

    // Whether the hand may slide as a card opens for a look, after the player picks or focuses
    // one. Every new state stops it, so the hand lays out a dealt or played card at once and its
    // cards move only with the animators.
    handMayShift = $state(false)

    override beforeNewState(transition: PresentedTransition) {
        super.beforeNewState(transition)
        this.handMayShift = false
        this.transitionTrick = undefined
        this.trickAnimator.settle()
    }

    async playCard(cardId: string) {
        const declares =
            this.declaresPigs &&
            this.gameState.declarablePig(this.myPlayerId(), cardId) !== undefined
        await this.applyAction(
            this.createPlayerAction(PlayCard, { cardId, ...(declares ? { declares } : {}) })
        )
    }
}
