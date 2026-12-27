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
    ChooseContract,
    declarationsFor,
    isEndHand,
    isSettleSlate,
    MachineState,
    CoiffeurJassPreferenceDefinition,
    Pass,
    PlayCard,
    trumpOfDeclaration,
    type Contract,
    type Declaration,
    type HandResult,
    type SlateResult,
    type HydratedCoiffeurJassGameState,
    type CoiffeurJassPreferences,
    type CoiffeurJassProjectedState
} from '@tabletop/coiffeur-jass'
import { CardPlaces } from '$lib/animators/cardPlaces.js'
import { DealAnimator } from '$lib/animators/dealAnimator.js'
import { CardFlights, type FlyingCard } from '$lib/animators/flights.js'
import { TrickAnimator } from '$lib/animators/trickAnimator.js'
import { shownTrickOf, type ShownTrick } from '$lib/utils/trickMotion.js'
import { scoreSheet, type ScoreSheet } from '$lib/utils/scoreSheet.js'
import { jokerKey, jokerPlays } from '$lib/utils/history.js'
import { sortHand } from '$lib/utils/handOrder.js'
import { wonCardCount } from '$lib/utils/wonCards.js'
import { cardNames, type CardNames, type CardStyle } from '$lib/utils/cardFaces.js'
import type { Names } from '$lib/utils/actionDescription.js'
import {
    ContractStageOrder,
    pickContract,
    pickedContractOf,
    pickedToPlay,
    pickToPlay,
    PlayStageOrder,
    type ContractSelection,
    type ContractSelectionValues,
    type PlaySelection,
    type PlaySelectionValues
} from './stagedSelection.js'

type SessionOptions = ConstructorParameters<
    typeof GameSession<CoiffeurJassProjectedState, HydratedCoiffeurJassGameState>
>[0]

export class CoiffeurJassGameSession extends GameSession<
    CoiffeurJassProjectedState,
    HydratedCoiffeurJassGameState
> {
    readonly preferences: TitlePreferences<typeof CoiffeurJassPreferences> = this.createPreferences(
        CoiffeurJassPreferenceDefinition
    )

    readonly handHighToLow: boolean = $derived(this.preferences.values.handHighToLow)
    // "Don't clear tricks": a won trick stays on the table until the next lead.
    readonly keepTricks: boolean = $derived(this.preferences.values.keepTricks)
    // Swiss or French suits and indices, on the cards and in every text that names a card or suit.
    readonly cardStyle: CardStyle = $derived(this.preferences.values.cardStyle)
    readonly cardNames: CardNames = $derived(cardNames(this.cardStyle))
    // "One click" plays a card at once, in place of picking it first.
    readonly playsOnClick: boolean = $derived(this.preferences.values.playOnClick)
    // "Lift card under pointer": the card under the mouse rises and opens, as a picked one does.
    readonly liftsOnHover: boolean = $derived(this.preferences.values.liftOnHover)
    readonly names: Names = $derived({
        name: (playerId: string) => this.getPlayerName(playerId),
        cards: this.cardNames
    })

    private readonly canAct = $derived(this.isPlayable && !this.isViewingHistory && this.isMyTurn)

    private playSelection: PlaySelection = $state({})
    private contractSelection: ContractSelection = $state({})

    // Undo takes back a picked card or contract before it undoes an action.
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
            undoableStagedSelection<ContractSelectionValues>(
                ContractStageOrder,
                () => this.contractSelection,
                (selection) => (this.contractSelection = selection)
            )
        )
    }

    readonly machineState = $derived(this.gameState.machineState)

    readonly declaration: Declaration | undefined = $derived(this.gameState.declaration)

    readonly myHand: string[] = $derived(
        sortHand(
            this.myPlayerState?.hand ?? [],
            this.declaration && trumpOfDeclaration(this.declaration),
            this.handHighToLow
        )
    )

    // Seats from mine round the table in turn order; the board draws them clockwise from my seat.
    readonly seatsFromMe: string[] = $derived.by(() => {
        const order = this.gameState.turnManager.turnOrder
        const start = Math.max(order.indexOf(this.myPlayer?.id ?? ''), 0)
        return [...order.slice(start), ...order.slice(0, start)]
    })

    readonly playableCards: string[] = $derived(
        this.canTake(ActionType.PlayCard) ? this.gameState.legalPlays(this.myPlayerId()) : []
    )

    readonly choosableContracts: Contract[] = $derived(
        this.canTake(ActionType.ChooseContract)
            ? this.gameState.remainingContracts(this.myPlayerId())
            : []
    )

    readonly pickedContract: Contract | undefined = $derived.by(() => {
        const picked = pickedContractOf(this.contractSelection)
        return picked !== undefined && this.choosableContracts.includes(picked) ? picked : undefined
    })

    readonly pickedCard: string | undefined = $derived.by(() => {
        const picked = pickedToPlay(this.playSelection)
        return picked !== undefined && this.playableCards.includes(picked) ? picked : undefined
    })

    // The trick on the table. Each animated transition sets it to the trick it shows (a won trick
    // while it is shown and taken), so arriving cards are drawn before the state swap.
    shownTrick: ShownTrick = $derived(shownTrickOf(this.gameState, this.keepTricks))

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
            this.shownTrick = trick
        },
        keepsTricks: () => this.keepTricks
    })

    readonly dealAnimator = new DealAnimator(this.cardPlaces, this.cardFlights)

    readonly lastHandResult: HandResult | undefined = $derived(
        this.actions.findLast(isEndHand)?.metadata
    )

    // How each Joker on the score sheet was played, known once the history of its hand is loaded.
    readonly jokerPlays: Map<string, Declaration> = $derived(jokerPlays(this.actions))

    jokerPlay(playerId: string, contract: Contract): Declaration | undefined {
        return this.jokerPlays.get(jokerKey(playerId, contract))
    }

    // The tied rows, as they were settled after the last deal, and the cards cut for them.
    readonly slateSettlement: SlateResult | undefined = $derived(
        this.actions.findLast(isSettleSlate)?.metadata
    )

    // Hands finished in the state on screen: every deal so far but the one being played. A called
    // game ends with that hand unfinished.
    readonly handsFinished: number = $derived(
        this.gameState.roundManager.series.filter((round) => round.end !== undefined).length
    )

    readonly scoreSheet: ScoreSheet = $derived(
        scoreSheet(this.gameState.contracts, this.gameState.players, this.gameState.settled)
    )

    // The summary shows while the next contract is chosen, until its first card, and once the last
    // hand is over.
    readonly showsHandSummary = $derived(
        this.lastHandResult !== undefined &&
            (this.machineState === MachineState.ChoosingContract ||
                (this.machineState === MachineState.Playing &&
                    this.gameState.tricks.length === 0 &&
                    (this.gameState.trick?.plays.length ?? 0) === 0) ||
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

    wonCardsOf(playerId: string): number {
        return wonCardCount(this.gameState, playerId, this.keepTricks)
    }

    setHandHighToLow(highToLow: boolean) {
        this.preferences.set({ handHighToLow: highToLow })
    }

    setKeepTricks(keep: boolean) {
        this.preferences.set({ keepTricks: keep })
    }

    setCardStyle(style: CardStyle) {
        this.preferences.set({ cardStyle: style })
    }

    setPlayOnClick(oneClick: boolean) {
        this.preferences.set({ playOnClick: oneClick })
    }

    setLiftOnHover(lift: boolean) {
        this.preferences.set({ liftOnHover: lift })
    }

    override async onGameStateChange(change: {
        to: HydratedCoiffeurJassGameState
        from?: HydratedCoiffeurJassGameState
        action?: GameAction
        animationContext: AnimationContext
    }) {
        await Promise.all([
            this.trickAnimator.onGameStateChange(change),
            this.dealAnimator.onGameStateChange(change)
        ])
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

    // Whether the hand may slide as a card opens for a look, after the player picks or focuses
    // one. Every new state stops it, so the hand lays out a dealt, taken or played card at once
    // and its cards move only with the animators.
    handMayShift = $state(false)

    override beforeNewState(transition: PresentedTransition) {
        super.beforeNewState(transition)
        this.handMayShift = false
    }

    // A contract played only one way is chosen at once; a Joker, Slalom or Gustav is picked first,
    // and chosen with its declaration.
    async pickOrChooseContract(contract: Contract) {
        if (!this.choosableContracts.includes(contract)) {
            return
        }
        const [only, ...others] = declarationsFor(contract)
        if (only !== undefined && others.length === 0) {
            await this.chooseContract(contract, only)
            return
        }
        this.contractSelection = pickContract(contract)
    }

    async declare(declaration: Declaration) {
        assertExists(this.pickedContract, 'A contract is picked before it is declared')
        await this.chooseContract(this.pickedContract, declaration)
    }

    async chooseContract(contract: Contract, declaration: Declaration) {
        await this.applyAction(this.createPlayerAction(ChooseContract, { contract, declaration }))
    }

    async pass() {
        await this.applyAction(this.createPlayerAction(Pass, {}))
    }

    async playCard(cardId: string) {
        await this.applyAction(this.createPlayerAction(PlayCard, { cardId }))
    }
}
