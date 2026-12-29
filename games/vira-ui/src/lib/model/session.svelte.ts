import {
    GameSession,
    undoableStagedSelection,
    type AnimationContext,
    type PresentedTransition,
    type TitlePreferences
} from '@tabletop/frontend-components'
import { assertExists, type GameAction } from '@tabletop/common'
import {
    ActionType,
    Bid,
    DeclareMisar,
    Discard,
    Exchange,
    isEndHand,
    MachineState,
    NameTrump,
    Pass,
    PlayCard,
    sameBid,
    Stand,
    Surrender,
    TurnAgain,
    Upgrade,
    ViraPreferenceDefinition,
    type ContractBid,
    type HandResult,
    type HydratedViraGameState,
    type Settlement,
    type Suit,
    type ViraPreferences,
    type ViraProjectedState
} from '@tabletop/vira'
import { CardPlaces } from '$lib/animators/cardPlaces.js'
import { DealAnimator } from '$lib/animators/dealAnimator.js'
import { ExchangeAnimator } from '$lib/animators/exchangeAnimator.js'
import { CardFlights, type FlyingCard } from '$lib/animators/flights.js'
import { TurnedAnimator } from '$lib/animators/turnedAnimator.js'
import { TrickAnimator } from '$lib/animators/trickAnimator.js'
import type { Names } from '$lib/utils/actionDescription.js'
import { sortHand } from '$lib/utils/handOrder.js'
import { shownTrickOf, type ShownTrick } from '$lib/utils/trickMotion.js'
import { wonTrickCount } from '$lib/utils/wonCards.js'
import { consultableActionIds, mayConsultDiscards } from '$lib/utils/consulting.js'
import {
    BidStageOrder,
    CardsStageOrder,
    chosenCardsOf,
    pickBid,
    pickedBidOf,
    pickedToPlay,
    pickToPlay,
    PlayStageOrder,
    toggleCard,
    type BidSelection,
    type BidSelectionValues,
    type CardsSelection,
    type CardsSelectionValues,
    type PlaySelection,
    type PlaySelectionValues
} from './stagedSelection.js'
import { turnRestart, type TurnRestart } from './turnRestart.js'

type SessionOptions = ConstructorParameters<
    typeof GameSession<ViraProjectedState, HydratedViraGameState>
>[0]

// The cards a player chooses from their hand, and how many: an exchange draws as many from the
// stock, omköp needs at least one, a discard an exact number. In gask the declarer chooses the
// cards to keep before taking the stock, and the rest are discarded.
export type CardChoice = {
    kind: 'exchange' | 'omkop' | 'discard' | 'keep'
    min: number
    max: number
}

export class ViraGameSession extends GameSession<ViraProjectedState, HydratedViraGameState> {
    readonly preferences: TitlePreferences<typeof ViraPreferences> =
        this.createPreferences(ViraPreferenceDefinition)

    readonly handHighToLow: boolean = $derived(this.preferences.values.handHighToLow)
    // "Don't clear tricks": a won trick stays on the table until the next lead.
    readonly keepTricks: boolean = $derived(this.preferences.values.keepTricks)
    // "Lift card under pointer": the card under the mouse rises and opens, as a picked one does.
    readonly liftsOnHover: boolean = $derived(this.preferences.values.liftOnHover)
    readonly playsOnClick: boolean = $derived(this.preferences.values.playOnClick)
    readonly bidsOnClick: boolean = $derived(this.preferences.values.bidOnClick)
    readonly classicCards: boolean = $derived(this.preferences.values.classicCards)

    readonly names: Names = $derived({
        name: (playerId: string) => this.getPlayerName(playerId)
    })

    private readonly canAct = $derived(this.isPlayable && !this.isViewingHistory && this.isMyTurn)

    // Until the first card is led a player may look at the cards they discarded: in the history, and by
    // their seat. History View never shows them.
    readonly consultingDiscards = $derived(
        !this.isViewingHistory && mayConsultDiscards(this.gameState)
    )

    readonly consultableActionIds: ReadonlySet<string> = $derived(
        consultableActionIds(this.actions, this.myPlayer?.id, this.consultingDiscards)
    )

    readonly myDiscards: readonly string[] = $derived.by(() => {
        const me = this.myPlayer?.id
        if (!this.consultingDiscards || me === undefined) {
            return []
        }
        return this.gameState.getPlayerState(me).discards ?? []
    })

    private playSelection: PlaySelection = $state({})
    private bidSelection: BidSelection = $state({})
    private cardsSelection: CardsSelection = $state({})

    // Undo takes back a picked card or bid, or the latest card chosen to discard, before it undoes
    // an action.
    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection<PlaySelectionValues>(
                PlayStageOrder,
                () => this.playSelection,
                (selection) => (this.playSelection = selection)
            )
        )
        this.localSelections.register(
            undoableStagedSelection<BidSelectionValues>(
                BidStageOrder,
                () => this.bidSelection,
                (selection) => (this.bidSelection = selection)
            )
        )
        this.localSelections.register(
            undoableStagedSelection<CardsSelectionValues>(
                CardsStageOrder,
                () => this.cardsSelection,
                (selection) => (this.cardsSelection = selection)
            )
        )
    }

    readonly machineState = $derived(this.gameState.machineState)

    readonly myHand: string[] = $derived(
        sortHand(this.myPlayerState?.hand ?? [], this.gameState.trump, this.handHighToLow)
    )

    // Seats from mine round the table in turn order; the board draws them clockwise from my seat.
    readonly seatsFromMe: string[] = $derived.by(() => {
        const order = this.gameState.turnManager.turnOrder
        const start = Math.max(order.indexOf(this.myPlayer?.id ?? ''), 0)
        return [...order.slice(start), ...order.slice(0, start)]
    })

    readonly declarerId: string | undefined = $derived(this.gameState.declarerId)

    readonly playableCards: string[] = $derived(
        this.canTake(ActionType.PlayCard) ? this.gameState.legalPlays(this.myPlayerId()) : []
    )

    readonly pickedCard: string | undefined = $derived.by(() => {
        const picked = pickedToPlay(this.playSelection)
        return picked !== undefined && this.playableCards.includes(picked) ? picked : undefined
    })

    readonly biddableBids: ContractBid[] = $derived(
        this.canTake(ActionType.Bid)
            ? this.gameState.auctionRules().biddable(this.myPlayerId())
            : []
    )

    // Straight after the auction the declarer of a solo or köpmisär keeps it or upgrades it on the
    // same table: the bid won is among these.
    readonly upgradeBids: ContractBid[] = $derived(
        this.canTake(ActionType.Upgrade) ? this.gameState.upgrades() : []
    )

    // The cells the player may click in the bid menu.
    readonly tableBids: ContractBid[] = $derived(
        this.upgradeBids.length > 0 ? this.upgradeBids : this.biddableBids
    )

    readonly pickedBid: ContractBid | undefined = $derived.by(() => {
        const picked = pickedBidOf(this.bidSelection)
        return picked !== undefined && this.tableBids.some((bid) => sameBid(bid, picked))
            ? picked
            : undefined
    })

    readonly trumpChoices: Suit[] = $derived(
        this.canTake(ActionType.NameTrump) ? this.gameState.trumpChoices() : []
    )

    readonly cardChoice: CardChoice | undefined = $derived.by(() => {
        if (this.canTake(ActionType.Discard)) {
            if (this.gameState.choosesCardsToKeep()) {
                const keep = this.gameState.keeps()
                return { kind: 'keep', min: keep, max: keep }
            }
            const due = this.gameState.discardsDue()
            return { kind: 'discard', min: due, max: due }
        }
        if (!this.canTake(ActionType.Exchange)) {
            return undefined
        }
        const { min, max } = this.gameState.exchangeLimits(this.myPlayerId())
        return {
            kind: this.machineState === MachineState.Deciding ? 'omkop' : 'exchange',
            min,
            max
        }
    })

    readonly chosenCards: string[] = $derived.by(() => {
        const hand = this.myHand
        return this.cardChoice === undefined
            ? []
            : chosenCardsOf(this.cardsSelection).filter((cardId) => hand.includes(cardId))
    })

    // Over a gök: the low guards the player should hold to pass, and those they hold.
    readonly lowGuardsToPass: { needed: number; held: number; guards: string[][] } | undefined =
        $derived(
            this.canTake(ActionType.Pass)
                ? this.gameState.lowGuardsToPass(this.myPlayerId())
                : undefined
        )

    // What the declarer would pay to surrender now, and before exchanging again.
    readonly surrenderCost: Settlement | undefined = $derived(
        this.canTake(ActionType.Surrender) ? this.gameState.surrenderSettlement() : undefined
    )

    readonly omkopCost: number | undefined = $derived(
        this.cardChoice?.kind === 'omkop' || this.canTake(ActionType.TurnAgain)
            ? this.gameState.omkopRate()
            : undefined
    )

    // The trick an animated transition shows (a won trick while it is shown and taken), so arriving
    // cards are drawn before the state swap. Held apart from the setting, which may change while
    // the transition plays; the swap ends it.
    private transitionTrick: ShownTrick | undefined = $state()

    // The trick on the table.
    readonly shownTrick: ShownTrick = $derived(
        this.transitionTrick ?? shownTrickOf(this.gameState, this.keepTricks)
    )

    readonly cardPlaces = new CardPlaces()

    // Cards crossing the table in a deal, drawn only while they fly.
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

    // My discards as an animated transition leaves them, so each has its place in the row to land in
    // before the state swap, which ends it.
    private transitionDiscards: readonly string[] | undefined = $state()

    // The cards in the row beside my hand; History View never shows them.
    readonly shownDiscards: readonly string[] = $derived(
        this.isViewingHistory ? [] : (this.transitionDiscards ?? this.myDiscards)
    )

    readonly exchangeAnimator = new ExchangeAnimator(this.cardPlaces, this.cardFlights, {
        presentDiscards: (cardIds) => {
            this.transitionDiscards = cardIds
        }
    })

    // The cards turned up for trumps in the middle of the table. The turned-card animator sets them
    // before the state swap, so they can fly in from the stock.
    shownTurned: string[] = $derived(this.gameState.turned)

    readonly turnedAnimator = new TurnedAnimator(this.cardPlaces, {
        present: (cardIds) => {
            this.shownTurned = cardIds
        }
    })

    readonly lastHandResult: HandResult | undefined = $derived(
        this.actions.findLast(isEndHand)?.metadata
    )

    // The summary of the hand just over shows until the next hand's first bid, and at the end.
    readonly showsHandSummary = $derived(
        this.lastHandResult !== undefined &&
            ((this.machineState === MachineState.Bidding &&
                this.gameState.auction.high === undefined) ||
                this.machineState === MachineState.EndOfGame)
    )

    // Closing the summary hides it until the next hand ends.
    private closedSummaryDeal: number | undefined = $state()

    readonly openSummary: HandResult | undefined = $derived(
        this.showsHandSummary && this.lastHandResult?.record.deal !== this.closedSummaryDeal
            ? this.lastHandResult
            : undefined
    )

    closeSummary() {
        this.closedSummaryDeal = this.lastHandResult?.record.deal
    }

    readonly canUndo = $derived(
        this.isPlayable &&
            !this.isViewingHistory &&
            (this.hasLocalSelection || Boolean(this.undoableAction))
    )

    // Undoes a declarer's whole turn at once, where it is more than the one action Undo takes back.
    readonly turnRestart: TurnRestart | undefined = $derived(
        this.canUndo ? turnRestart(this.actions, this.undoableTargets) : undefined
    )

    async restartTurn() {
        const target = this.turnRestart?.target
        if (target !== undefined) {
            await this.undoCommittedAction(target)
        }
    }

    canTake(type: ActionType): boolean {
        return this.canAct && this.validActionTypes.includes(type)
    }

    myPlayerId(): string {
        assertExists(this.myPlayer, 'Only a seated player acts')
        return this.myPlayer.id
    }

    wonTricksOf(playerId: string): number {
        return wonTrickCount(this.gameState, playerId, this.keepTricks)
    }

    setHandHighToLow(highToLow: boolean) {
        this.preferences.set({ handHighToLow: highToLow })
    }

    setKeepTricks(keep: boolean) {
        this.preferences.set({ keepTricks: keep })
    }

    setPlayOnClick(oneClick: boolean) {
        this.preferences.set({ playOnClick: oneClick })
    }

    setBidOnClick(oneClick: boolean) {
        this.preferences.set({ bidOnClick: oneClick })
    }

    setClassicCards(classic: boolean) {
        this.preferences.set({ classicCards: classic })
    }

    setLiftOnHover(lift: boolean) {
        this.preferences.set({ liftOnHover: lift })
    }

    override async onGameStateChange(change: {
        to: HydratedViraGameState
        from?: HydratedViraGameState
        action?: GameAction
        animationContext: AnimationContext
    }) {
        await Promise.all([
            this.trickAnimator.onGameStateChange(change),
            this.dealAnimator.onGameStateChange(change),
            this.exchangeAnimator.onGameStateChange(change),
            this.turnedAnimator.onGameStateChange(change)
        ])
    }

    // Whether the hand may slide as a card opens for a look, after the player picks or focuses
    // one. Every new state stops it, so the hand lays out a dealt, taken or played card at once
    // and its cards move only with the animators.
    handMayShift = $state(false)

    override beforeNewState(transition: PresentedTransition) {
        super.beforeNewState(transition)
        this.handMayShift = false
        this.transitionTrick = undefined
        this.transitionDiscards = undefined
        this.trickAnimator.settle()
    }

    // A click on a card in the hand: chooses it for a discard or exchange, or picks or plays it.
    async clickCard(cardId: string) {
        if (this.cardChoice) {
            this.chooseCard(cardId)
            return
        }
        await this.pickOrPlay(cardId)
    }

    // Choosing a card again takes it back out; no more are chosen than may be.
    chooseCard(cardId: string) {
        const choice = this.cardChoice
        if (choice === undefined || !this.myHand.includes(cardId)) {
            return
        }
        if (!this.chosenCards.includes(cardId) && this.chosenCards.length >= choice.max) {
            return
        }
        this.handMayShift = true
        this.cardsSelection = toggleCard(this.cardsSelection, cardId)
    }

    // The first click picks a card and a second on the same card plays it, unless one click plays.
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

    // The first click in the bid menu picks a bid and a second on it bids, unless one click bids.
    // The same goes for the upgrade.
    async pickOrBid(bid: ContractBid) {
        if (!this.tableBids.some((offered) => sameBid(offered, bid))) {
            return
        }
        const picked = this.pickedBid
        if (this.bidsOnClick || (picked !== undefined && sameBid(picked, bid))) {
            await (this.upgradeBids.length > 0 ? this.upgrade(bid) : this.bid(bid))
            return
        }
        this.bidSelection = pickBid(bid)
    }

    async bid(bid: ContractBid) {
        await this.applyAction(this.createPlayerAction(Bid, { bid }))
    }

    async upgrade(bid: ContractBid) {
        await this.applyAction(this.createPlayerAction(Upgrade, { bid }))
    }

    async turnAgain() {
        await this.applyAction(this.createPlayerAction(TurnAgain, {}))
    }

    async pass() {
        await this.applyAction(this.createPlayerAction(Pass, {}))
    }

    async nameTrump(suit: Suit) {
        await this.applyAction(this.createPlayerAction(NameTrump, { suit }))
    }

    async declareMisar() {
        await this.applyAction(this.createPlayerAction(DeclareMisar, {}))
    }

    // In gask the cards chosen are those kept; the rest of the hand is discarded.
    async discardChosen() {
        const chosen = this.chosenCards
        const cardIds =
            this.cardChoice?.kind === 'keep'
                ? this.myHand.filter((cardId) => !chosen.includes(cardId))
                : chosen
        await this.applyAction(this.createPlayerAction(Discard, { cardIds }))
    }

    async exchangeChosen() {
        await this.applyAction(
            this.createPlayerAction(Exchange, { cardIds: this.chosenCards, revealsInfo: true })
        )
    }

    async stand() {
        await this.applyAction(this.createPlayerAction(Stand, {}))
    }

    async surrender() {
        await this.applyAction(this.createPlayerAction(Surrender, {}))
    }

    async playCard(cardId: string) {
        await this.applyAction(this.createPlayerAction(PlayCard, { cardId }))
    }
}
