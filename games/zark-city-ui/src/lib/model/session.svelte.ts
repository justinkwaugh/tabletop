import {
    getStagedSelectionValue,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type TitlePreferences
} from '@tabletop/frontend-components'
import type { GameAction } from '@tabletop/common'
import {
    Facing,
    neighbours,
    PyramidSize,
    PYRAMID_SIZES,
    resized,
    type Space,
    spaceOf
} from '@tabletop/card-territory'
import {
    CardTableSession,
    type CardPool,
    type DeckAction,
    type FacingChoice,
    type HistoryRules,
    type InPlay,
    type PowerScene,
    type PowerShow,
    type StillInk,
    type TableBoard,
    type BidsShown
} from '@tabletop/card-territory-ui'
import {
    ActionType,
    Attack,
    attackPoints,
    Bid,
    biddable,
    MachineState,
    Build,
    Discard,
    DrawCard,
    DRAW_MORE,
    DrawMore,
    drawsChange,
    Fly,
    Grow,
    Hatch,
    type HydratedFaction,
    type HydratedZarkCityGameState,
    isAce,
    isAttack,
    isBid,
    isNumberCard,
    isRevealBids,
    Move,
    paysFor,
    PlaceStarter,
    type Pyramid,
    Spawn,
    STOCK,
    type ZarkCityPreferences,
    ZarkCityPreferenceDefinition,
    type ZarkCityProjectedState
} from '@tabletop/zark-city'
import { type AttackOffer, attackOffer, pickedWith } from '$lib/model/attackPicks.js'
import { powerShowOf } from '$lib/board/powerShow.js'
import { marqueeAtRest } from '$lib/board/flavours/marquee.js'
import { nearWinFrames } from '$lib/board/flavours/nearWin.js'
import { wonIn } from '$lib/board/flavours/won.js'
import { describeAction, describeMove } from '$lib/history/describe.js'
import { zarkCityHistory } from '$lib/history/historyEntries.js'

// What the player is part way through choosing: cards picked from the hand, a pyramid of theirs,
// a card to fly from, or an attack's target.
type ChoiceValues = { cards: number[]; piece: number; from: string; victim: number }
const ChoiceOrder = [
    'cards',
    'piece',
    'from',
    'victim'
] as const satisfies readonly (keyof ChoiceValues)[]

export function spaceKey(space: Space): string {
    return `${space.x},${space.y}`
}

function parseKey(key: string): Space {
    const [x = 0, y = 0] = key.split(',').map(Number)
    return { x, y }
}

export class ZarkCityGameSession extends CardTableSession<
    ZarkCityProjectedState,
    HydratedZarkCityGameState
> {
    readonly preferences: TitlePreferences<typeof ZarkCityPreferences> = this.createPreferences(
        ZarkCityPreferenceDefinition
    )

    protected viewPreferences() {
        return this.preferences
    }

    // ---- Who is acting ----

    // Each player has one colour.
    myFaction: HydratedFaction | undefined = $derived(this.myFactions[0])

    // The game waits on a colour for its bid, its starting card, or its turn.
    protected awaits(faction: HydratedFaction): boolean {
        return this.gameState.activePlayerIds.includes(faction.playerId)
    }

    get bidding(): boolean {
        return this.gameState.machineState === MachineState.Bidding
    }

    protected override get biddableWords(): string {
        return 'your starting card'
    }

    protected bidsShownBy(action: GameAction): BidsShown | undefined {
        return isRevealBids(action) ? action.metadata : undefined
    }

    protected describeAction(action: GameAction): string | undefined {
        return describeAction(action, (factionId) => this.factionLabel(factionId))
    }

    get historyRules(): HistoryRules {
        return zarkCityHistory(this.gameState.turnFactionId)
    }

    moveWords(action: GameAction): string {
        return describeMove(action, (factionId) => this.factionLabel(factionId))
    }

    canBid = $derived(this.canAct(ActionType.Bid))
    canPlaceStarter = $derived(this.canAct(ActionType.PlaceStarter))
    canDrawCard = $derived(this.canAct(ActionType.DrawCard))
    canDrawMore = $derived(this.canAct(ActionType.DrawMore))
    canDiscard = $derived(this.canAct(ActionType.Discard))
    canHatch = $derived(this.canAct(ActionType.Hatch))
    // The turn's options with pyramids on the board.
    canOption = $derived(this.canAct(ActionType.Grow))

    // ---- The selection ----

    private selection = this.ownSelection<ChoiceValues>(ChoiceOrder)

    picks: number[] = $derived(
        getStagedSelectionValue<ChoiceValues, 'cards'>(this.selection.current, 'cards') ?? []
    )
    selectedPiece: number | undefined = $derived(
        getStagedSelectionValue<ChoiceValues, 'piece'>(this.selection.current, 'piece')
    )
    private flyFromKey: string | undefined = $derived(
        getStagedSelectionValue<ChoiceValues, 'from'>(this.selection.current, 'from')
    )
    victim: number | undefined = $derived(
        getStagedSelectionValue<ChoiceValues, 'victim'>(this.selection.current, 'victim')
    )

    // What the cards picked are for: a bid, a discard, a card to build, an ace to fly, or face
    // cards and aces to spend on an attack.
    pickedFor: 'bid' | 'discard' | 'build' | 'fly' | 'attack' | undefined = $derived.by(() => {
        if (this.canBid) return 'bid'
        if (this.canDiscard) return 'discard'
        const [first] = this.picks
        if (first === undefined || (!this.canOption && !this.canHatch)) return undefined
        if (isNumberCard(first)) return 'build'
        if (this.picks.length === 1 && isAce(first) && this.victim === undefined) return 'fly'
        return 'attack'
    })

    excess: number = $derived(this.myFaction ? this.gameState.excess(this.myFaction.id) : 0)

    pickable(cardId: number): boolean {
        const faction = this.myFaction
        if (!faction || !this.choosing) return false
        if (this.picks.includes(cardId)) return true
        if (this.canBid) return biddable(faction).includes(cardId) && this.picks.length === 0
        if (this.canDiscard) return this.picks.length < this.excess
        if (!this.canOption && !this.canHatch) return false
        const [first] = this.picks
        if (first === undefined && isAce(cardId) && this.canFly) return true
        if (isNumberCard(cardId)) return first === undefined && this.buildable.length > 0
        if (first !== undefined && isNumberCard(first)) return false
        if (attackPoints(cardId) === 0) return false
        return this.pickedWith(cardId) !== undefined
    }

    // The cards an attack would spend with another picked, unless it would not be needed.
    private pickedWith(cardId: number): number[] | undefined {
        return pickedWith(
            this.picks,
            cardId,
            this.myFaction?.knownHand() ?? [],
            this.inReach.map(({ id }) => STOCK.sizeOf(id))
        )
    }

    tapHandCard(cardId: number) {
        if (!this.pickable(cardId)) return
        this.putDownLift()
        // Choosing the card is the bid.
        if (this.canBid) {
            this.bid(cardId)
            return
        }
        const picks = this.picks.includes(cardId)
            ? this.picks.filter((pick) => pick !== cardId)
            : isNumberCard(cardId) && !this.canDiscard
              ? [cardId]
              : this.canDiscard
                ? [...this.picks, cardId]
                : (this.pickedWith(cardId) ?? [cardId])
        this.selection.set(pushStagedSelectionValue({}, ChoiceOrder, 'cards', picks))
    }

    letGo() {
        this.selection.set({})
        this.putDownLift()
    }

    // ---- Spaces and pieces marked ----

    // Where a card of the board may fly: beside another, leaving none cut off.
    private landingsFrom(from: Space): Space[] {
        const board = this.gameState.board
        return board.wastelands().filter((space) => board.canFly(from, space))
    }

    // The player's cards an ace may fly.
    private flyable: readonly Space[] = $derived.by(() => {
        const faction = this.myFaction
        const board = this.gameState.board
        if (!faction || !this.canOption) return []
        return board.territories.filter(
            (t) => board.occupies(faction.id, t) && this.landingsFrom(t).length > 0
        )
    })
    canFly: boolean = $derived(this.flyable.length > 0)

    // Where a number card may be built: beside a card the player occupies, or anywhere to hatch.
    private buildable: readonly Space[] = $derived.by(() => {
        const board = this.gameState.board
        if (this.canHatch) return board.wastelands()
        return this.myFaction && this.canOption ? board.buildSpaces(this.myFaction.id) : []
    })

    // Where a card may be laid: a starting card or a hatch beside any card, a build beside one
    // the player occupies, a flown card beside another.
    openings: ReadonlySet<string> = $derived.by(() => {
        if (!this.myFaction) return new Set()
        if (this.canPlaceStarter) {
            return new Set(this.gameState.board.wastelands().map(spaceKey))
        }
        if (this.pickedFor === 'build') return new Set(this.buildable.map(spaceKey))
        if (this.pickedFor === 'fly' && this.flyFromKey) {
            const spaces = this.landingsFrom(parseKey(this.flyFromKey))
            return new Set(spaces.map(spaceKey))
        }
        return new Set()
    })

    // Cards to tap: the player's cards to fly from, or cards beside a selected pyramid to move to.
    cardTargets: ReadonlySet<string> = $derived.by(() => {
        const faction = this.myFaction
        const board = this.gameState.board
        if (!faction) return new Set()
        if (this.pickedFor === 'fly' && !this.flyFromKey) {
            return new Set(this.flyable.map(spaceKey))
        }
        const piece =
            this.selectedPiece === undefined ? undefined : board.pyramid(this.selectedPiece)
        if (piece) {
            return new Set(this.movesOf(piece).map(spaceKey))
        }
        return new Set()
    })

    // The cards beside a pyramid, for it to move onto.
    private movesOf(piece: Space): Space[] {
        const board = this.gameState.board
        return neighbours(piece).filter((space) => board.territoryAt(space))
    }

    selectedSpace: string | undefined = $derived(this.flyFromKey)

    // Another colour's pyramids in reach of an attack, on or beside a card the player occupies.
    private inReach: readonly Pyramid[] = $derived.by(() => {
        const faction = this.myFaction
        const board = this.gameState.board
        if (!faction || !this.canOption) return []
        return board.pyramids
            .filter((piece) => STOCK.factionOf(piece.id) !== faction.id)
            .filter((piece) => board.reaches(faction.id, piece))
    })

    // What the cards picked can attack, and what they want for it.
    attackOffer: AttackOffer = $derived(
        attackOffer(
            this.picks,
            this.myFaction?.knownHand() ?? [],
            this.inReach.map(({ id }) => STOCK.sizeOf(id))
        )
    )

    // Those in reach that the cards picked pay for: an ace alone pays for a small.
    private attackTargets: ReadonlySet<number> = $derived.by(() => {
        const attacking =
            this.pickedFor === 'attack' || (this.pickedFor === 'fly' && !this.flyFromKey)
        if (!attacking) return new Set()
        return new Set(
            this.inReach
                .filter((piece) => paysFor(this.picks, STOCK.sizeOf(piece.id)))
                .map((piece) => piece.id)
        )
    })

    // The pyramids to tap: those of the player's own that can grow, spawn beside or move; or another colour's
    // within reach to attack with the cards picked, an ace alone among them.
    pieceTargets: ReadonlySet<number> = $derived.by(() => {
        const faction = this.myFaction
        const board = this.gameState.board
        if (!faction || !this.canOption) return new Set()
        if (this.pickedFor === 'attack' || this.pickedFor === 'fly') return this.attackTargets
        if (this.picks.length > 0) return new Set()
        return new Set(
            board
                .piecesOf(faction.id)
                .filter(
                    (piece) =>
                        this.canSpawn || this.canGrow(piece.id) || this.movesOf(piece).length > 0
                )
                .map((piece) => piece.id)
        )
    })

    tapPiece(pieceId: number) {
        if (!this.choosing) return
        this.putDownLift()
        if (this.attackTargets.has(pieceId)) {
            this.selection.set(
                setStagedSelectionValue(
                    this.selection.current,
                    ChoiceOrder,
                    'victim',
                    pieceId,
                    'manual'
                )
            )
            return
        }
        if (this.picks.length === 0 && this.pieceTargets.has(pieceId)) {
            this.selection.set(setStagedSelectionValue({}, ChoiceOrder, 'piece', pieceId, 'manual'))
            return
        }
        const piece = this.gameState.board.pyramid(pieceId)
        if (piece) this.tapSpace(spaceOf(piece))
    }

    tapSpace(space: Space) {
        const faction = this.myFaction
        if (!faction || !this.choosing) return
        const key = spaceKey(space)
        const [card] = this.picks
        if (this.openings.has(key)) {
            if (this.canPlaceStarter) {
                this.act(
                    this.createPlayerAction(PlaceStarter, {
                        factionId: faction.id,
                        ...spaceOf(space)
                    })
                )
            } else if (this.pickedFor === 'build' && card !== undefined) {
                const kind = this.gameState.hasPyramids(faction.id) ? Build : Hatch
                this.act(
                    this.createPlayerAction(kind, {
                        factionId: faction.id,
                        cardId: card,
                        ...spaceOf(space)
                    })
                )
            } else if (this.pickedFor === 'fly' && card !== undefined && this.flyFromKey) {
                this.act(
                    this.createPlayerAction(Fly, {
                        factionId: faction.id,
                        aceId: card,
                        from: parseKey(this.flyFromKey),
                        to: spaceOf(space)
                    })
                )
            }
            return
        }
        if (this.cardTargets.has(key)) {
            if (this.pickedFor === 'fly') {
                this.selection.set(
                    setStagedSelectionValue(
                        this.selection.current,
                        ChoiceOrder,
                        'from',
                        key,
                        'manual'
                    )
                )
            } else if (this.selectedPiece !== undefined) {
                this.act(
                    this.createPlayerAction(Move, {
                        factionId: faction.id,
                        pieceId: this.selectedPiece,
                        ...spaceOf(space)
                    })
                )
            }
        }
    }

    // ---- The panel's buttons ----

    private canGrow(pieceId: number): boolean {
        const faction = this.myFaction
        const larger = resized(STOCK.sizeOf(pieceId), 1)
        return (
            faction !== undefined &&
            larger !== undefined &&
            this.gameState.board.freePiece(faction.id, larger) !== undefined
        )
    }

    // Whether the stash has a small pyramid, to spawn on any card the player occupies.
    private canSpawn: boolean = $derived(
        this.myFaction !== undefined &&
            this.gameState.board.freePiece(this.myFaction.id, PyramidSize.Small) !== undefined
    )

    canMoveSelected: boolean = $derived(
        this.selectedPiece !== undefined && this.cardTargets.size > 0
    )
    canGrowSelected: boolean = $derived(
        this.selectedPiece !== undefined && this.canGrow(this.selectedPiece)
    )
    canSpawnSelected: boolean = $derived(this.selectedPiece !== undefined && this.canSpawn)

    grow() {
        const faction = this.myFaction
        if (faction && this.selectedPiece !== undefined && this.canGrowSelected) {
            this.act(
                this.createPlayerAction(Grow, {
                    factionId: faction.id,
                    pieceId: this.selectedPiece
                })
            )
        }
    }

    spawn() {
        const faction = this.myFaction
        const piece =
            this.selectedPiece === undefined
                ? undefined
                : this.gameState.board.pyramid(this.selectedPiece)
        if (faction && piece && this.canSpawnSelected) {
            this.act(this.createPlayerAction(Spawn, { factionId: faction.id, ...spaceOf(piece) }))
        }
    }

    // The sizes the player may convert the attacked pyramid to.
    convertSizes: PyramidSize[] = $derived.by(() => {
        const faction = this.myFaction
        if (!faction || this.victim === undefined) return []
        const most = STOCK.sizeOf(this.victim)
        return PYRAMID_SIZES.filter(
            (size) => size <= most && this.gameState.board.freePiece(faction.id, size) !== undefined
        )
    })

    attack(convertTo?: PyramidSize) {
        const faction = this.myFaction
        const victim = this.victim
        if (!faction || victim === undefined) return
        this.act(
            this.createPlayerAction(Attack, {
                factionId: faction.id,
                pieceId: victim,
                cardIds: this.picks,
                ...(convertTo === undefined ? {} : { convertTo }),
                ...(drawsChange(this.picks, victim) ? { revealsInfo: true } : {})
            })
        )
    }

    bid(cardId: number) {
        const faction = this.myFaction
        if (faction && this.canBid) {
            this.act(
                this.createPlayerAction(Bid, {
                    factionId: faction.id,
                    cardId,
                    simultaneousGroupId: this.bidRoundId
                })
            )
        }
    }

    readyToDiscard: boolean = $derived(
        this.canDiscard && this.choosing && this.picks.length === this.excess
    )
    override get discardLabel(): string | undefined {
        return this.readyToDiscard ? 'Discard them' : undefined
    }
    override discardChosen() {
        const faction = this.myFaction
        if (faction && this.readyToDiscard) {
            this.act(
                this.createPlayerAction(Discard, { factionId: faction.id, cardIds: this.picks })
            )
        }
    }

    drawCard() {
        const faction = this.myFaction
        if (faction && this.canDrawCard) {
            this.act(
                this.createPlayerAction(DrawCard, { factionId: faction.id, revealsInfo: true })
            )
        }
    }

    drawMore() {
        const faction = this.myFaction
        if (faction && this.canDrawMore) {
            if (this.liftedCards === 0) this.selection.set({})
            // With nothing left to draw it is a pass, which shows no card.
            if (this.drawRoom === 0) {
                this.act(this.createPlayerAction(DrawMore, { factionId: faction.id }))
                return
            }
            if (!this.liftedToDraw(this.drawRoom)) return
            this.act(
                this.createPlayerAction(DrawMore, { factionId: faction.id, revealsInfo: true })
            )
        }
    }

    // The marquee left round the power block that won.
    private winningFrame: readonly StillInk[] | undefined = $derived.by(() => {
        const won = wonIn(this.gameState, this.layout, this.view)
        return won && marqueeAtRest(won, this.view)
    })

    // The city and the crane go up behind a card (board/flavours).
    override readonly headroom = 68

    nearWins: boolean = $derived(this.preferences.values.nearWins)
    toggleNearWins() {
        this.preferences.set({ nearWins: !this.nearWins })
    }
    private nearFrames: readonly StillInk[] | undefined = $derived(
        this.nearWins && !this.gameState.result
            ? nearWinFrames(this.gameState, this.myFaction?.id, this.layout, this.view)
            : undefined
    )

    override get frames(): readonly StillInk[] | undefined {
        return this.winningFrame ?? this.nearFrames
    }

    // ---- What the shared hand and piles read ----

    // No card stays in play over the hand: a card built goes straight to the board, and cards
    // spent go straight to the discards.
    inPlayOf(_state: HydratedZarkCityGameState, _actions: readonly GameAction[]): InPlay {
        return { cards: [] }
    }

    readonly cardsInPlay: number[] = []

    boardCardIds(state: HydratedZarkCityGameState): number[] {
        return state.board.territories.map((territory) => territory.cardId)
    }

    override spentCards(action: GameAction): readonly number[] {
        return isAttack(action) ? action.cardIds : super.spentCards(action)
    }

    tradeIn(_action: GameAction): undefined {
        return undefined
    }

    poolOf(_state: HydratedZarkCityGameState): CardPool | undefined {
        return undefined
    }

    // Hand cards the player may tap now.
    tappableHand: ReadonlySet<number> = $derived.by(() => {
        const hand = this.myFaction?.hand ?? []
        return new Set(hand.filter((cardId) => this.pickable(cardId)))
    })
    // Raised above the rest: the cards that may be chosen for a bid or a discard.
    offeredHand: ReadonlySet<number> = $derived(
        this.canBid || this.canDiscard ? this.tappableHand : new Set<number>()
    )
    readonly offeredDiscards: ReadonlySet<number> = new Set()
    readonly pickedCard = undefined
    readonly recallLimit = 0
    readonly canTakePool = false
    // No card is played from the hand to use its powers, so none is staged (the shared
    // session's playsFrom): a card built goes straight to the board, and cards spent straight to
    // the discards.
    protected clearPlay() {
        this.selection.set({})
    }

    protected takesCard(_action: GameAction): boolean {
        return false
    }

    protected readonly usingCardPowers = false

    // How many cards a draw takes: as many as are left, the discards among them.
    drawRoom: number = $derived(
        Math.min(this.canDrawMore ? DRAW_MORE : 1, this.gameState.drawableCount())
    )

    // The deck gives the card every turn starts with, and three more for the turn's action.
    deckAction: DeckAction = $derived(
        (this.canDrawCard || this.canDrawMore) && this.choosing && this.drawRoom > 0
            ? 'draw'
            : undefined
    )

    tapDeck() {
        if (this.deckAction !== 'draw') return
        if (this.canDrawCard) this.drawCard()
        else this.drawMore()
    }

    cardLetter(_cardId: number, _fromDiscard?: boolean): string | undefined {
        return undefined
    }

    tapDiscard(_cardId: number) {}

    tapPoolCard(_cardId: number) {}

    // ---- What the shared board reads ----

    boardOf(state: ZarkCityProjectedState): TableBoard {
        return state.board
    }

    pieceFactionOf(pieceId: number): number {
        return STOCK.factionOf(pieceId)
    }

    pieceSizeOf(pieceId: number): PyramidSize {
        return STOCK.sizeOf(pieceId)
    }

    // A turn is the actions its colour takes; the bids and the bids shown take none.
    override actionFactionOf(action: GameAction): number | undefined {
        if (isBid(action) || isRevealBids(action)) return undefined
        return super.actionFactionOf(action)
    }

    powerShowOf(
        action: GameAction,
        scene: PowerScene<HydratedZarkCityGameState>
    ): PowerShow | undefined {
        return powerShowOf(action, scene)
    }

    // The spaces to tap: where a card may be laid, and the cards to fly from or move to.
    spaceTargets: ReadonlySet<string> = $derived(new Set([...this.openings, ...this.cardTargets]))

    // Every space a card may be laid, so those past the board's edge are drawn too.
    markedSpaces: Space[] = $derived([...this.openings].map(parseKey))

    readonly markedMinion = undefined
    readonly cardSpaces: ReadonlyMap<string, string> = new Map()
    readonly facingFor: FacingChoice | undefined = undefined
    readonly facingOptional = false
    readonly facingChoices: readonly Facing[] = []

    chooseFacing(_facing: Facing | undefined) {}
}
