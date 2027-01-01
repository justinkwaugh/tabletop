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
    Announce,
    Bid,
    CallKing,
    ChooseContract,
    ChooseTalonHalf,
    GiveUp,
    isDealHand,
    isEndHand,
    KoenigrufenPreferenceDefinition,
    LayAway,
    layAwayCandidates,
    MachineState,
    Pass,
    PlayCard,
    SayMeinSpiel,
    trischakenTalonByTrick,
    trullRules,
    isCalledKing,
    type BidChoice,
    type Bonus,
    type CalledKing,
    type DoubleTarget,
    type HandResult,
    type HydratedKoenigrufenGameState,
    type KoenigrufenPreferences,
    type KoenigrufenProjectedState
} from '@tabletop/koenigrufen'
import {
    CardFlights,
    DealAnimator,
    shownTrickOf,
    TrickAnimator,
    type ShownTrick,
    type WonCount
} from '@tabletop/card-games-ui'
import { TablePlaces } from '$lib/animators/tablePlaces.js'
import { TalonAnimator } from '$lib/animators/talonAnimator.js'
import { dealOrder, ToTalon } from '$lib/utils/dealOrder.js'
import { TalonPlace, talonViewOf, type TalonView } from '$lib/utils/talonView.js'
import {
    CardHeight,
    chosenDeck,
    deckChoices,
    type CardDeck,
    type CardStyle
} from '$lib/utils/cardStyle.js'
import { scoreSheet, type ScoreSheet } from '$lib/utils/scoreSheet.js'
import { sortHand } from '$lib/utils/handOrder.js'
import type { TableRules } from '$lib/utils/contractText.js'
import { wonPile } from '$lib/utils/wonCards.js'
import { timingWarnings, type TimingWarning } from '$lib/utils/bonusTiming.js'
import {
    announcementSections,
    chosenItems,
    type AnnouncementSection
} from '$lib/utils/announcementRows.js'
import { panelFacts, type PanelFacts } from '$lib/utils/panelFacts.js'
import { bonusKey, doubleKey } from '$lib/utils/announcementText.js'
import {
    AnnouncementStageOrder,
    chosenAnnouncements,
    chosenToLayAway,
    LayAwayStageOrder,
    pickedToPlay,
    pickToPlay,
    PlayStageOrder,
    toggleAnnouncement,
    toggleLayAway,
    type AnnouncementSelection,
    type AnnouncementSelectionValues,
    type LayAwaySelectionValues,
    type PlaySelectionValues,
    type LayAwaySelection,
    type PlaySelection
} from './stagedSelection.js'

type SessionOptions = ConstructorParameters<
    typeof GameSession<KoenigrufenProjectedState, HydratedKoenigrufenGameState>
>[0]

export class KoenigrufenGameSession extends GameSession<
    KoenigrufenProjectedState,
    HydratedKoenigrufenGameState
> {
    readonly preferences: TitlePreferences<typeof KoenigrufenPreferences> = this.createPreferences(
        KoenigrufenPreferenceDefinition
    )

    readonly cardStyle: CardStyle = $derived({
        uniformPips: this.preferences.values.uniformPips,
        deck: chosenDeck(this.preferences.values)
    })

    // Each block of the hand runs from high to low, left to right, in place of low to high.
    readonly handHighToLow: boolean = $derived(this.preferences.values.handHighToLow)
    // "To play cards: one click": a click plays a card at once, in place of picking it first.
    readonly playsOnClick: boolean = $derived(this.preferences.values.playOnClick)
    // "Lift card under pointer": the hovered card in the hand rises and opens up.
    readonly liftsOnHover: boolean = $derived(this.preferences.values.liftOnHover)
    // "Don't clear tricks": a won trick stays on the table until the next lead.
    readonly keepTricks: boolean = $derived(this.preferences.values.keepTricks)

    private readonly canAct = $derived(this.isPlayable && !this.isViewingHistory && this.isMyTurn)

    private layAwaySelection: LayAwaySelection = $state({})
    private playSelection: PlaySelection = $state({})
    private announcementSelection: AnnouncementSelection = $state({})

    // Undo takes back a picked card, then the latest announcement choice, then the latest card
    // chosen to lay away, before it undoes an action. Every new state clears them.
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
            undoableStagedSelection<AnnouncementSelectionValues>(
                AnnouncementStageOrder,
                () => this.announcementSelection,
                (selection) => (this.announcementSelection = selection)
            )
        )
        this.localSelections.register(
            undoableStagedSelection<LayAwaySelectionValues>(
                LayAwayStageOrder,
                () => this.layAwaySelection,
                (selection) => (this.layAwaySelection = selection)
            )
        )
    }

    // Whose seat is lit. A played card lights the next seat as it sets off.
    shownActiveIds: string[] = $derived(this.gameState.activePlayerIds)

    readonly machineState = $derived(this.gameState.machineState)

    readonly myHand: string[] = $derived(
        sortHand(this.myPlayerState?.hand ?? [], this.handHighToLow)
    )

    // Another player's hand, sorted like mine, once an ouvert game has laid the hands open.
    openHand(playerId: string): string[] | undefined {
        const hand = this.gameState.handsShown
            ? this.gameState.getPlayerState(playerId).hand
            : undefined
        return hand === undefined ? undefined : sortHand(hand, this.handHighToLow)
    }

    // Seats from mine round the table in turn order; the board draws them clockwise from my seat.
    readonly seatsFromMe: string[] = $derived.by(() => {
        const order = this.gameState.turnManager.turnOrder
        const start = Math.max(order.indexOf(this.myPlayer?.id ?? ''), 0)
        return [...order.slice(start), ...order.slice(0, start)]
    })

    // ----- Auction -----

    readonly canSayMeinSpiel = $derived(this.canTake(ActionType.SayMeinSpiel))
    readonly canPass = $derived(this.canTake(ActionType.Pass))
    readonly biddableChoices: BidChoice[] = $derived(
        this.canTake(ActionType.Bid) ? this.gameState.biddableChoices(this.myPlayerId()) : []
    )
    readonly nameableChoices: BidChoice[] = $derived(
        this.canTake(ActionType.ChooseContract) ? this.gameState.nameableChoices() : []
    )

    // ----- King and talon -----

    readonly callableKings: CalledKing[] = $derived(
        this.canTake(ActionType.CallKing) ? this.gameState.callableKings(this.myPlayerId()) : []
    )
    readonly canChooseTalonHalf = $derived(this.canTake(ActionType.ChooseTalonHalf))
    readonly canGiveUp = $derived(this.canTake(ActionType.GiveUp))
    // The game's value, which declarer pays each opponent on giving up or wins from each alone.
    readonly isLayingAway = $derived(this.canTake(ActionType.LayAway))
    readonly layAwayCount: number = $derived(
        this.isLayingAway ? this.gameState.contractDefinition().talonCards : 0
    )
    readonly chosenToLayAway: string[] = $derived(
        this.isLayingAway ? chosenToLayAway(this.layAwaySelection) : []
    )
    readonly layAwayChoices: string[] = $derived(
        this.isLayingAway
            ? layAwayCandidates(
                  this.myHand,
                  this.chosenToLayAway,
                  this.layAwayCount,
                  this.gameState.contractDefinition().layAway
              )
            : []
    )
    readonly canConfirmLayAway = $derived(
        this.isLayingAway && this.chosenToLayAway.length === this.layAwayCount
    )

    // ----- Announcements -----

    readonly isAnnouncing = $derived(this.canTake(ActionType.Announce))
    readonly announceableBonuses: Bonus[] = $derived(
        this.isAnnouncing ? this.gameState.announceableBonuses(this.myPlayerId()) : []
    )
    readonly doubleTargets: DoubleTarget[] = $derived(
        this.isAnnouncing ? this.gameState.doubleTargets(this.myPlayerId()) : []
    )
    readonly chosenAnnouncementKeys: string[] = $derived(
        chosenAnnouncements(this.announcementSelection)
    )
    readonly chosenBonuses: Bonus[] = $derived(
        this.announceableBonuses.filter((bonus) =>
            this.chosenAnnouncementKeys.includes(bonusKey(bonus))
        )
    )
    readonly chosenDoubles: DoubleTarget[] = $derived(
        this.doubleTargets.filter((target) =>
            this.chosenAnnouncementKeys.includes(doubleKey(target))
        )
    )
    readonly canConfirmAnnouncement: boolean = $derived(this.isAnnouncing)
    readonly announcementSections: AnnouncementSection[] = $derived(
        this.isAnnouncing
            ? announcementSections(
                  this.announceableBonuses,
                  this.doubleTargets,
                  this.gameState.knownAnnouncements(),
                  this.gameState.contractDefinition(),
                  { name: (id) => this.getPlayerName(id) },
                  this.myPlayer?.id
              )
            : []
    )
    readonly chosenAnnouncementItems: string[] = $derived(
        chosenItems(this.announcementSections, this.chosenAnnouncementKeys)
    )

    // ----- Play -----

    readonly playableCards: string[] = $derived(
        this.canTake(ActionType.PlayCard) ? this.gameState.legalPlays(this.myPlayerId()) : []
    )

    // Cards whose play now decides a bird or King ultimo, on my turn to play.
    readonly timingWarnings: TimingWarning[] = $derived.by(() => {
        const state = this.gameState
        if (this.playableCards.length === 0 || state.contract === undefined) {
            return []
        }
        const me = this.myPlayerId()
        const called = state.contract.calledKing
        const declarers = me === state.contract.declarerId
        return timingWarnings({
            definition: state.contractDefinition(),
            hand: this.myHand,
            playable: this.playableCards,
            tricksDone: state.tricks.length,
            side: state.sideOf(me),
            calledKing:
                called === undefined
                    ? undefined
                    : this.myHand.find((cardId) => isCalledKing(called, cardId, declarers)),
            announced: state.announcements?.bonuses ?? []
        })
    })

    readonly pickedCard: string | undefined = $derived.by(() => {
        const picked = pickedToPlay(this.playSelection)
        return picked !== undefined && this.playableCards.includes(picked) ? picked : undefined
    })

    // The trick on the table. Each animated transition sets it to the trick it shows (a won trick
    // while it is shown and taken), so arriving cards are drawn before the state swap.
    shownTrick: ShownTrick = $derived(shownTrickOf(this.gameState, this.keepTricks))
    // The state that trick belongs to: a history step can show it while the table is in the auction.
    shownTrickState: HydratedKoenigrufenGameState = $derived(this.gameState)

    // House rules this game was created with, for what the table says about the contracts.
    readonly tableRules: TableRules = $derived({
        talonByTrick: trischakenTalonByTrick(this.game.config),
        ...trullRules(this.game.config)
    })

    readonly cardPlaces = new TablePlaces()

    readonly cardFlights = new CardFlights(
        this.cardPlaces,
        { cardHeight: CardHeight, seatCard: 37, handCard: 112 },
        (playerId) => this.myPlayer?.id === playerId
    )

    readonly trickAnimator = new TrickAnimator<HydratedKoenigrufenGameState>(
        this.cardPlaces,
        this.cardFlights,
        {
            present: (trick, state) => {
                this.shownTrick = trick
                this.shownTrickState = state
            },
            keepsTricks: () => this.keepTricks,
            dealOf: (state) => state.dealNumber(),
            light: (playerIds) => {
                this.shownActiveIds = playerIds
            }
        }
    )

    // The talon as the table shows it. The talon animator sets it to the talon a transition ends on,
    // so the halves are drawn before the state swap to turn over in place.
    talonView: TalonView = $derived(talonViewOf(this.gameState))

    readonly talonAnimator = new TalonAnimator(this.cardPlaces, this.cardFlights, {
        presentTalon: (view) => {
            this.talonView = view
        }
    })

    readonly dealAnimator = new DealAnimator<HydratedKoenigrufenGameState>(
        this.cardPlaces,
        this.cardFlights,
        {
            dealOf: (state, action) =>
                isDealHand(action)
                    ? {
                          dealerId: state.dealerId,
                          packets: dealOrder(state.turnManager.turnOrder, state.dealerId)
                      }
                    : undefined,
            // The new talon is dealt face down to the middle of the table.
            placeOf: (to) => {
                const element =
                    to === ToTalon ? this.cardPlaces.talonSlotElement(TalonPlace.Middle) : undefined
                return element && { element }
            }
        }
    )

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

    // The table is clear between hands while the next auction runs, and once the last hand is over.
    readonly showsHandSummary = $derived(
        this.lastHandResult !== undefined &&
            (this.machineState === MachineState.Bidding ||
                this.machineState === MachineState.EndOfGame)
    )

    readonly canUndo = $derived(
        this.isPlayable &&
            !this.isViewingHistory &&
            (this.hasLocalSelection || Boolean(this.undoableAction))
    )

    canTake(type: ActionType): boolean {
        return this.canAct && this.validActionTypes.includes(type)
    }

    myPlayerId(): string {
        assertExists(this.myPlayer, 'Only a seated player acts')
        return this.myPlayer.id
    }

    wonPileOf(playerId: string): WonCount {
        return wonPile(this.gameState, playerId, this.keepTricks)
    }

    panelFactsOf(playerId: string): PanelFacts {
        return panelFacts(this.gameState, this.actions, playerId, this.myPlayer?.id, {
            name: (id) => this.getPlayerName(id)
        })
    }

    setUniformPips(uniformPips: boolean) {
        this.preferences.set({ uniformPips })
    }

    setDeck(deck: CardDeck) {
        this.preferences.set(deckChoices(deck))
    }

    setHandHighToLow(highToLow: boolean) {
        this.preferences.set({ handHighToLow: highToLow })
    }

    setPlayOnClick(oneClick: boolean) {
        this.preferences.set({ playOnClick: oneClick })
    }

    setLiftOnHover(lift: boolean) {
        this.preferences.set({ liftOnHover: lift })
    }

    setKeepTricks(keep: boolean) {
        this.preferences.set({ keepTricks: keep })
    }

    override async onGameStateChange(change: {
        to: HydratedKoenigrufenGameState
        from?: HydratedKoenigrufenGameState
        action?: GameAction
        animationContext: AnimationContext
    }) {
        await Promise.all([
            this.trickAnimator.onGameStateChange(change),
            this.talonAnimator.onGameStateChange(change),
            this.dealAnimator.onGameStateChange(change)
        ])
    }

    async sayMeinSpiel() {
        await this.applyAction(this.createPlayerAction(SayMeinSpiel, {}))
    }

    async bid(choice: BidChoice) {
        await this.applyAction(this.createPlayerAction(Bid, { ...choice }))
    }

    async pass() {
        await this.applyAction(this.createPlayerAction(Pass, {}))
    }

    async chooseContract(choice: BidChoice) {
        await this.applyAction(this.createPlayerAction(ChooseContract, { ...choice }))
    }

    async callKing(king: CalledKing) {
        await this.applyAction(this.createPlayerAction(CallKing, { king }))
    }

    async chooseTalonHalf(cardIds: readonly string[]) {
        await this.applyAction(this.createPlayerAction(ChooseTalonHalf, { cardIds: [...cardIds] }))
    }

    async giveUp() {
        await this.applyAction(this.createPlayerAction(GiveUp, {}))
    }

    toggleLayAway(cardId: string) {
        if (this.chosenToLayAway.includes(cardId) || this.layAwayChoices.includes(cardId)) {
            this.layAwaySelection = toggleLayAway(this.layAwaySelection, cardId)
        }
    }

    async confirmLayAway() {
        await this.applyAction(
            this.createPlayerAction(LayAway, { cardIds: [...this.chosenToLayAway] })
        )
    }

    toggleAnnouncement(key: string) {
        this.announcementSelection = toggleAnnouncement(this.announcementSelection, key)
    }

    // Saying nothing passes.
    async confirmAnnouncement() {
        await this.applyAction(
            this.createPlayerAction(Announce, {
                bonuses: [...this.chosenBonuses],
                doubles: this.chosenDoubles.map((target) => ({ ...target }))
            })
        )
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
    // one. Every new state stops it, so the hand lays out a dealt, taken or played card at once
    // and its cards move only with the animators.
    handMayShift = $state(false)

    override beforeNewState(transition: PresentedTransition) {
        super.beforeNewState(transition)
        this.handMayShift = false
        this.trickAnimator.settle()
    }

    async playCard(cardId: string) {
        await this.applyAction(this.createPlayerAction(PlayCard, { cardId }))
    }
}
