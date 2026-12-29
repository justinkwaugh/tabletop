import type { PresentedTransition, TitlePreferences } from '@tabletop/frontend-components'
import { hasManualStagedSelection } from '@tabletop/frontend-components'
import { assertExists, type GameAction } from '@tabletop/common'
import { Facing, FACINGS, type Space, spaceOf } from '@tabletop/card-territory'
import {
    CardTableSession,
    type CardPool,
    type CoinFace,
    type CoinPlace,
    type DeckAction,
    type FacingChoice,
    type HistoryRules,
    type InPlay,
    alikeUses,
    distinctUses,
    MinionChoosing,
    pieceTargetKey,
    type PowerScene,
    type PowerShow,
    type PyramidColor,
    spacesWon,
    spaceTargetKey,
    targetPiece,
    targetSpace,
    type TableBoard,
    type BidsShown,
    type StackedCard,
    type SuitOption,
    type TakeBackOption
} from '@tabletop/card-territory-ui'
import {
    ActionType,
    ActivateTerritory,
    Bid,
    CallEnd,
    DiscardForWild,
    DrawCards,
    drawsLeft,
    EndTurn,
    type HydratedFaction,
    HydratedActivateTerritory,
    type HydratedZarcanaGameState,
    isFaceDown,
    isPayTribute,
    carriesWildPair,
    isDiscardForWild,
    isRevealBids,
    isBid,
    isActivateTerritory,
    isPlayCard,
    isScoreGame,
    isUsePower,
    legalUses,
    MachineState,
    Pass,
    PayTribute,
    PlayCard,
    Power,
    type PowerUse,
    recallable,
    revealsCards,
    Reorient,
    restrictionsOf,
    SUIT_POWERS,
    type SuitPower,
    usedPower,
    sameSuit,
    SkipPower,
    Start,
    STOCK,
    TurnOverCard,
    UseKind,
    UsePower,
    type ZarcanaPreferences,
    ZarcanaPreferenceDefinition,
    type ZarcanaProjectedState
} from '@tabletop/zarcana'
import { faceDownKey } from '$lib/board/cardFaces.js'
import { devilShow, powerShowOf } from '$lib/board/powerShow.js'
import { winnersOf } from '$lib/board/winners.js'
import { inPlayOf } from './inPlay.js'
import { bidsShownBy, describeAction, describeMove } from '$lib/history/describe.js'
import { zarcanaHistory } from '$lib/history/historyEntries.js'
import { actionCoins } from '$lib/history/useCoins.js'
import { saysTheSame, territoryName, type UseChoice, useChoice } from './useChoices.js'
import {
    chosenFacings,
    chosenChoice,
    chosenMinion,
    chosenPiece,
    chosenPicks,
    chosenSuit,
    chosenTarget,
    type PickSelectionValues,
    PickStageOrder,
    type PlaySelectionValues,
    PlayStageOrder,
    type TurnSelectionValues,
    TurnStageOrder,
    withChoice,
    withFacings,
    withoutPiece,
    withMinion,
    withPicks,
    withPiece,
    withSuit,
    withTarget,
    withoutUse
} from './selection.js'

// The coin of each suit a wild power could be used as, and what it would do.
const SUIT_COINS: Record<SuitPower, Pick<SuitOption, 'face' | 'name'>> = {
    [Power.Cup]: { face: 'cup', name: 'Cup: grow or add a pyramid' },
    [Power.Rod]: { face: 'rod', name: 'Rod: move' },
    [Power.Disc]: { face: 'disc', name: 'Disc: lay a card' },
    [Power.Sword]: { face: 'sword', name: 'Sword: attack' }
}

// What the hand's cards are being picked for.
export type PickMode = 'bid' | 'wild' | 'tribute'

// A use as actsBetter ranks it: its minion, and the pyramid it acts on.
function rankingOf(choice: UseChoice): { minions: number[]; acted?: number } {
    const acted = 'pieceId' in choice.use ? choice.use.pieceId : undefined
    return {
        minions: choice.minion === undefined ? [] : [choice.minion],
        ...(acted === undefined ? {} : { acted })
    }
}

function isAttack(
    choice: UseChoice
): choice is UseChoice & { use: Extract<PowerUse, { kind: UseKind.Attack }> } {
    return choice.use.kind === UseKind.Attack
}

// An attack apart from the cards it demands, as the key of its blow.
function blowOf(choice: UseChoice): string | undefined {
    if (!isAttack(choice)) return undefined
    const { demand: _demand, ...blow } = choice.use
    return JSON.stringify(blow)
}

function demandOf(choice: UseChoice): number {
    return isAttack(choice) ? (choice.use.demand ?? 0) : 0
}

// A use with its minion left out, to tell uses alike but for their minions.
function withoutMinion(use: PowerUse): object {
    if (!('minionId' in use)) return use
    const { minionId: _minion, ...rest } = use
    return rest
}

// What a power does the same whichever minion uses it: neither its size nor its place counts.
const ANY_MINION: ReadonlySet<UseKind> = new Set([UseKind.Draw, UseKind.Trade, UseKind.Recall])

export class ZarcanaGameSession extends CardTableSession<
    ZarcanaProjectedState,
    HydratedZarcanaGameState
> {
    readonly preferences: TitlePreferences<typeof ZarcanaPreferences> = this.createPreferences(
        ZarcanaPreferenceDefinition
    )

    protected viewPreferences() {
        return this.preferences
    }

    // ---- Who is acting ----

    // Each player has one colour.
    myFaction: HydratedFaction | undefined = $derived(this.myFactions[0])

    // The game waits on a colour for its turn, its bid, or its tribute to pay.
    protected awaits(faction: HydratedFaction): boolean {
        return this.turnState.activePlayerIds.includes(faction.playerId)
    }

    get bidding(): boolean {
        return this.gameState.machineState === MachineState.Bidding
    }

    protected bidsShownBy(action: GameAction): BidsShown | undefined {
        return bidsShownBy(action)
    }

    protected describeAction(action: GameAction): string | undefined {
        return describeAction(action, this.describer)
    }

    get historyRules(): HistoryRules {
        return zarcanaHistory(this.gameState.turnFactionId)
    }

    moveWords(action: GameAction): string {
        return describeMove(action, this.describer)
    }

    override moveCoins(action: GameAction): CoinFace[] {
        return actionCoins(action)
    }

    canBid = $derived(this.canAct(ActionType.Bid))
    canStart = $derived(this.canAct(ActionType.Start))
    canPlay = $derived(this.canAct(ActionType.PlayCard))
    canActivate = $derived(this.canAct(ActionType.ActivateTerritory))
    canWild = $derived(this.canAct(ActionType.DiscardForWild))
    canReorient = $derived(this.canAct(ActionType.Reorient))
    canDraw = $derived(this.canAct(ActionType.DrawCards))
    canEndTurn = $derived(this.canAct(ActionType.EndTurn))
    canPass = $derived(this.canAct(ActionType.Pass))
    canCallEnd = $derived(this.canAct(ActionType.CallEnd))
    canUsePower = $derived(this.canAct(ActionType.UsePower))
    canSkip = $derived(this.canAct(ActionType.SkipPower))
    canTurnOver = $derived(this.canAct(ActionType.TurnOverCard))
    canPayTribute = $derived(this.canAct(ActionType.PayTribute))

    // ---- Selections ----

    // Undo takes back the first of these with a choice made: the turns the Devil's minion makes
    // before the minion.
    private turns = this.ownSelection<TurnSelectionValues>(TurnStageOrder)
    private play = this.ownSelection<PlaySelectionValues>(PlayStageOrder)
    private pickSelection = this.ownSelection<PickSelectionValues>(PickStageOrder)
    // The option the hand's cards or the pyramids are being picked for, set by the panel.
    private chosenMode: PickMode | 'reorient' | undefined = $state(undefined)

    override beforeNewState(transition: PresentedTransition) {
        super.beforeNewState(transition)
        this.chosenMode = undefined
        this.sentFacings = undefined
    }

    private clearSelections() {
        this.play.set({})
        this.pickSelection.set({})
        this.turns.set({})
        this.chosenMode = undefined
        this.putDownLift()
    }

    // ---- Picking cards from the hand ----

    pickMode: PickMode | undefined = $derived.by(() => {
        if (this.canBid) return 'bid'
        if (this.canPayTribute) return 'tribute'
        if (this.chosenMode === 'wild' && this.canWild) return 'wild'
        return undefined
    })

    picks: number[] = $derived(this.pickMode ? chosenPicks(this.pickSelection.current) : [])

    // How many cards the pick needs.
    pickCount: number = $derived.by(() => {
        if (this.pickMode === 'bid') return 1
        if (this.pickMode === 'wild') return 2
        const tribute = this.turnState.tribute
        if (this.pickMode === 'tribute' && tribute && this.myFaction) {
            return Math.min(tribute.count, this.myFaction.handCount)
        }
        return 0
    })

    pickable(cardId: number): boolean {
        if (!this.pickMode) return false
        if (this.picks.includes(cardId)) return true
        if (this.picks.length >= this.pickCount) return false
        if (this.pickMode !== 'wild') return true
        // Only cards that make a pair: with the one picked, or with any other in the hand.
        const partners = this.picks.length > 0 ? this.picks : (this.myFaction?.hand ?? [])
        return partners.some((other) => other !== cardId && sameSuit(other, cardId))
    }

    startWild() {
        this.clearSelections()
        this.chosenMode = 'wild'
    }

    startReorient() {
        this.clearSelections()
        this.chosenMode = 'reorient'
    }

    cancelMode() {
        this.clearSelections()
    }

    tapHandCard(cardId: number) {
        if (!this.choosing) return
        // Choosing the card is the bid.
        if (this.pickMode === 'bid') {
            this.bid(cardId)
            return
        }
        if (this.pickMode) {
            const picks = this.picks.includes(cardId)
                ? this.picks.filter((pick) => pick !== cardId)
                : this.pickable(cardId)
                  ? [...this.picks, cardId]
                  : this.picks
            // The pair is staged as a card played is, sent with the first use of its wild power.
            if (this.pickMode === 'wild' && picks.length === this.pickCount) {
                this.clearSelections()
                this.stage(...picks)
                return
            }
            this.pickSelection.set(withPicks(this.pickSelection.current, picks))
            return
        }
        const lay = this.handLays.get(cardId)
        if (lay) {
            this.chooseUse(lay)
            return
        }
        // Staged, not sent: the first use, skip or turn-over carries it (stagedCards)
        if (this.canTakeBackPlay || this.canPlay) {
            this.putDownLift()
            this.stage(cardId)
        }
    }

    // A card bid, or none to hold back.
    bid(cardId?: number) {
        const faction = this.myFaction
        if (!faction || !this.canBid) return
        this.act(
            this.createPlayerAction(Bid, {
                factionId: faction.id,
                simultaneousGroupId: this.bidRoundId,
                ...(cardId === undefined ? {} : { cardId })
            })
        )
    }

    payTribute() {
        const faction = this.myFaction
        if (!faction || this.picks.length !== this.pickCount || this.pickCount === 0) return
        this.act(
            this.createPlayerAction(PayTribute, {
                factionId: faction.id,
                cardIds: this.picks,
                revealsInfo: true
            })
        )
    }

    // ---- Simple options ----

    // How many more cards may be drawn this turn, one at a time.
    drawRoom: number = $derived.by(() => {
        const faction = this.myFaction
        return faction ? drawsLeft(this.turnState, faction.id) : 0
    })

    // Draws one card.
    draw() {
        const faction = this.myFaction
        if (!faction || !this.canDraw) return
        // The turn's first card spends the turn on drawing.
        if (this.isChoosingOption) {
            if (this.liftedCards === 0) this.clearSelections()
            if (!this.liftedToDraw(1)) return
        }
        this.act(this.createPlayerAction(DrawCards, { factionId: faction.id, revealsInfo: true }))
    }

    // Draws no more.
    endTurn() {
        const faction = this.myFaction
        if (faction && this.canEndTurn)
            this.act(this.createPlayerAction(EndTurn, { factionId: faction.id }))
    }

    pass() {
        const faction = this.myFaction
        if (faction && this.canPass)
            this.act(this.createPlayerAction(Pass, { factionId: faction.id }))
    }

    callEnd() {
        const faction = this.myFaction
        if (faction && this.canCallEnd) {
            this.act(this.createPlayerAction(CallEnd, { factionId: faction.id }))
        }
    }

    skipPower() {
        const faction = this.myFaction
        if (faction && this.canSkip) {
            this.act(this.createPlayerAction(SkipPower, { factionId: faction.id }))
        }
    }

    turnOver() {
        const faction = this.myFaction
        if (faction && this.canTurnOver) {
            this.act(
                this.createPlayerAction(TurnOverCard, { factionId: faction.id, revealsInfo: true })
            )
        }
    }

    // ---- Reorienting ----

    reorienting: boolean = $derived(this.chosenMode === 'reorient' && this.canReorient)

    // The Devil turns as many as the player likes of the pyramids by his minion, all at once.
    devilTurning: boolean = $derived(
        this.canUsePower && this.turnState.currentFrame()?.power === Power.Devil
    )

    turnedPiece: number | undefined = $derived(
        this.reorienting || this.devilTurning ? chosenPiece(this.turns.current) : undefined
    )

    newFacings: { pieceId: number; facing: Facing }[] = $derived(
        this.reorienting || this.devilTurning ? chosenFacings(this.turns.current) : []
    )

    // The pyramids each minion could turn, of those near enough to turn all chosen so far.
    private devilReach: ReadonlyMap<number, ReadonlySet<number>> = $derived.by(() => {
        const reach = new Map<number, Set<number>>()
        if (!this.devilTurning) return reach
        for (const { use } of this.everyChoice) {
            if (use.kind !== UseKind.ReorientAround) continue
            if (this.selectedMinion !== undefined && use.minionId !== this.selectedMinion) continue
            const near = reach.get(use.minionId) ?? new Set()
            for (const { pieceId } of use.facings) near.add(pieceId)
            reach.set(use.minionId, near)
        }
        return new Map(
            [...reach].filter(([, near]) =>
                this.newFacings.every((change) => near.has(change.pieceId))
            )
        )
    })

    // How each of the player's pyramids would point once the facings chosen are sent.
    facingOf(pieceId: number, facing: Facing): Facing {
        return this.newFacings.find((change) => change.pieceId === pieceId)?.facing ?? facing
    }

    setFacing(facing: Facing | undefined) {
        const pieceId = this.turnedPiece
        if (pieceId === undefined) return
        const piece = this.turnState.board.pyramid(pieceId)
        const others = this.newFacings.filter((change) => change.pieceId !== pieceId)
        const facings =
            facing === undefined || facing === piece?.facing
                ? others
                : [...others, { pieceId, facing }]
        // The Devil's minion pulls the pyramid round as it is chosen, not once all are sent.
        this.turnNow(
            () => this.turns.set(withFacings(this.turns.current, facings)),
            (scene) => {
                const [minionId] = this.devilTurning ? this.devilMinions() : []
                return minionId === undefined ? undefined : devilShow(scene, minionId, [pieceId])
            }
        )
    }

    // The minions that could turn every pyramid chosen so far, the strongest first.
    private devilMinions(): number[] {
        const able = [...this.devilReach.keys()]
        const strongest = this.strongestMinion(able)
        return strongest === undefined ? [] : [strongest, ...able.filter((id) => id !== strongest)]
    }

    // The pyramids turned so far, shown on the board as they will point: while they are chosen,
    // and once sent, on the state they were chosen on, until the turn arrives, so they do not
    // swing back before turning.
    private sentFacings: { actionCount: number; facings: Map<number, Facing> } | undefined
    private chosenFacings: ReadonlyMap<number, Facing> = $derived(
        new Map(this.newFacings.map((change) => [change.pieceId, change.facing]))
    )

    override facingPreview(state: HydratedZarcanaGameState): ReadonlyMap<number, Facing> {
        if (this.sentFacings?.actionCount === state.actionCount) return this.sentFacings.facings
        return state === this.gameState ? this.chosenFacings : new Map()
    }

    private keepFacings() {
        this.sentFacings = {
            actionCount: this.gameState.actionCount,
            facings: new Map(this.chosenFacings)
        }
    }

    sendReorient() {
        const faction = this.myFaction
        if (!faction || this.newFacings.length === 0) return
        this.keepFacings()
        this.act(
            this.createPlayerAction(Reorient, { factionId: faction.id, facings: this.newFacings })
        )
    }

    // ---- Using a power ----

    private uses: PowerUse[] = $derived.by(() => {
        if (!this.canUsePower) return []
        const state = this.turnState
        return [...legalUses(state)].filter((use) => !saysTheSame(state, use))
    })

    // The suits a wild power could be used as now, one of which is chosen before anything else:
    // from then on it is that suit's power, asked for in the same way.
    usableSuits: ReadonlySet<Power> = $derived.by(() =>
        this.currentPower === Power.Wild
            ? new Set(this.uses.map((use) => usedPower(Power.Wild, use.kind)))
            : new Set()
    )

    chosenSuit: SuitPower | undefined = $derived.by(() => {
        const suit = chosenSuit(this.play.current)
        if (suit !== undefined && this.usableSuits.has(suit)) return suit
        return this.usableSuits.size === 1
            ? SUIT_POWERS.find((only) => this.usableSuits.has(only))
            : undefined
    })

    choosingSuit: boolean = $derived(this.usableSuits.size > 0 && this.chosenSuit === undefined)

    private chooseSuit(suit: SuitPower) {
        if (this.choosing && this.usableSuits.has(suit)) this.play.set(withSuit({}, suit))
    }

    override get suitOptions(): SuitOption[] {
        if (this.usableSuits.size === 0) return []
        return SUIT_POWERS.map((suit) => ({
            ...SUIT_COINS[suit],
            usable: this.usableSuits.has(suit),
            chosen: this.chosenSuit === suit,
            choose: () => this.chooseSuit(suit)
        }))
    }

    // The power as it is being used: a wild one as the suit chosen for it.
    powerInUse: Power | undefined = $derived.by(() => this.chosenSuit ?? this.currentPower)

    // Every use of the power, one per minion able to make it.
    private everyChoice: UseChoice[] = $derived.by(() => {
        if (this.choosingSuit) return []
        const suit = this.chosenSuit
        return this.uses
            .filter((use) => suit === undefined || usedPower(Power.Wild, use.kind) === suit)
            .map((use) => useChoice(this.turnState, use, (id) => this.factionLabel(id)))
    })

    // Whether the power's targets are offered at once: with Auto-pick minions, every power but a
    // move, where the minion moves itself and so is what the player picks; without it, only those
    // that do the same whichever minion uses them.
    targetFirst: boolean = $derived(
        this.autoMinions
            ? !this.everyChoice.some(({ use }) => use.kind === UseKind.Move)
            : this.everyChoice.every(({ use }) => ANY_MINION.has(use.kind))
    )

    // With targets offered at once, the uses alike but for their minion, by the key of the one
    // standing for them all: the pyramid acted on itself where it is a minion, otherwise the
    // strongest minion. The label is part of what they do: a sword shrinks or destroys by its
    // minion's size.
    private alikeChoices: ReadonlyMap<string, UseChoice[]> = $derived.by(() => {
        if (!this.targetFirst) return new Map()
        return alikeUses(
            this.everyChoice,
            ({ target, label, use }) =>
                [target ?? '', label, JSON.stringify(withoutMinion(use))].join(' '),
            (choice) => choice.key,
            (choice, than) => this.actsBetter(rankingOf(choice), rankingOf(than))
        )
    })

    // What the power could do, each with the minion using it, or, with targets offered at once,
    // each alike once with none.
    choices: UseChoice[] = $derived.by(() => {
        if (!this.targetFirst) return this.everyChoice
        return distinctUses(this.everyChoice, this.alikeChoices, (choice) => choice.key).map(
            ({ minion: _minion, ...choice }) => choice
        )
    })

    private chooser = new MinionChoosing<UseChoice>({
        options: () => this.choices,
        autoMinions: () => this.autoMinions,
        targetFirst: () => this.targetFirst,
        picksMinion: () => false,
        chosenMinion: () => chosenMinion(this.play.current),
        chosenTarget: () => chosenTarget(this.play.current),
        strongest: (minions) => this.strongestMinion(minions),
        pieceSpace: (pieceId) => this.turnState.board.pyramid(pieceId)
    })

    get minionChoices(): number[] {
        return this.chooser.minionChoices
    }

    get selectedMinion(): number | undefined {
        return this.chooser.selectedMinion
    }

    // Turns every pyramid the Devil's player has chosen to.
    turnAround() {
        const faction = this.myFaction
        const [minionId] = this.devilMinions()
        if (!faction || minionId === undefined || this.newFacings.length === 0) return
        this.keepFacings()
        this.act(
            this.createPlayerAction(UsePower, {
                factionId: faction.id,
                use: { kind: UseKind.ReorientAround, minionId, facings: this.newFacings }
            })
        )
    }

    get targetChoices(): ReadonlySet<string> {
        return this.chooser.targetChoices
    }

    get selectedTarget(): string | undefined {
        return this.chooser.selectedTarget
    }

    // What the target chosen offers, or the uses that need none.
    private offered: UseChoice[] = $derived(
        this.selectedTarget ? this.chooser.targeted : this.chooser.untargeted
    )

    // The minions that could do a use offered whichever of them does it, where it matters which: the
    // power stands its minion up, and one of them is lying down.
    private actorsOf(choice: UseChoice): UseChoice[] {
        const power = this.currentPower
        if (power === undefined || !restrictionsOf(power).standUp) return []
        const alike = this.alikeChoices.get(choice.key) ?? []
        const lying = alike.some(
            ({ minion }) =>
                minion !== undefined &&
                this.turnState.board.requirePyramid(minion).facing !== Facing.Up
        )
        return alike.length > 1 && lying ? alike : []
    }

    // The same use by each minion that could do it, by minion, once it is chosen and only who does
    // it is left to choose.
    actorChoices: ReadonlyMap<number, UseChoice> = $derived.by(() => {
        const key = chosenChoice(this.play.current)
        const choice = this.offered.find((each) => each.key === key)
        return new Map(
            (choice ? this.actorsOf(choice) : []).flatMap((each) =>
                each.minion === undefined ? [] : [[each.minion, each] as const]
            )
        )
    })

    // Where what is chosen may be sent, by space: the Moon's territory.
    destinationChoices: ReadonlyMap<string, UseChoice> = $derived(
        new Map(
            this.offered.flatMap((choice) =>
                choice.destination === undefined ? [] : [[choice.destination, choice] as const]
            )
        )
    )

    // The territory being sent, for the panel: "this card" where its own power sends it.
    sentTerritory: string | undefined = $derived.by(() => {
        const [choice] = this.destinationChoices.values()
        if (choice?.use.kind !== UseKind.Transport) return undefined
        const from = this.turnState.board.requirePyramid(choice.use.minionId)
        const cardId = this.turnState.board.faceUpCard(from)
        return cardId !== undefined && cardId === this.turnState.currentFrame()?.cardId
            ? 'this card'
            : territoryName(this.turnState, from)
    })

    // The Emperor's blows: what an attack does to the pyramid, the cards it may demand besides
    // asked for after it (demandChoices).
    private blows: UseChoice[] = $derived.by(() => {
        const seen = new Map<string, UseChoice>()
        for (const choice of this.offered) {
            if (choice.destination !== undefined) continue
            const key = blowOf(choice) ?? choice.key
            const held = seen.get(key)
            if (!held || (isAttack(held) && held.use.demand !== undefined)) seen.set(key, choice)
        }
        return [...seen.values()]
    })

    private demandsOf(blow: UseChoice): UseChoice[] {
        const key = blowOf(blow)
        if (key === undefined) return []
        const variants = this.offered.filter((choice) => blowOf(choice) === key)
        return variants.some((choice) => isAttack(choice) && choice.use.demand !== undefined)
            ? variants.toSorted((a, b) => demandOf(a) - demandOf(b))
            : []
    }

    // The blow chosen whose cards are to be demanded: the one tapped, or the only one.
    chosenBlow: UseChoice | undefined = $derived.by(() => {
        const key = chosenChoice(this.play.current)
        const tapped = this.blows.find((choice) => blowOf(choice) === key)
        const [only] = this.blows
        const blow = tapped ?? (this.blows.length === 1 ? only : undefined)
        return blow && this.demandsOf(blow).length > 0 ? blow : undefined
    })

    // How many cards the blow chosen may demand besides: none, or one to three.
    demandChoices: UseChoice[] = $derived(this.chosenBlow ? this.demandsOf(this.chosenBlow) : [])

    // What the target chosen offers, or the uses that need none; the Emperor's blows, until one is
    // chosen and its demand asked for.
    private openChoices: UseChoice[] = $derived(
        this.chosenBlow || this.actorChoices.size > 0 ? [] : this.blows
    )

    // The Sun's cards to lay from the hand, by card: chosen there, not listed.
    private handLays: ReadonlyMap<number, UseChoice> = $derived(
        new Map(
            (this.choosing && this.canUsePower ? this.openChoices : []).flatMap((choice) =>
                choice.use.kind === UseKind.Build && choice.use.cardId !== undefined
                    ? [[choice.use.cardId, choice] as const]
                    : []
            )
        )
    )

    // What to lay where cards of the hand are offered: from there, or from the deck too.
    layPrompt: { fromPile: boolean } | undefined = $derived.by(() =>
        this.handLays.size > 0 ? { fromPile: this.pileChoice !== undefined } : undefined
    )

    // What the panel lists.
    listedChoices: UseChoice[] = $derived(
        this.handLays.size > 0
            ? this.openChoices.filter((choice) => choice.use.kind !== UseKind.Build)
            : this.openChoices
    )

    // Whether a use shows cards nobody knew, which Undo cannot take back.
    reveals(choice: UseChoice): boolean {
        return revealsCards(this.turnState, choice.use)
    }

    chooseUse(choice: UseChoice) {
        const faction = this.myFaction
        if (!faction || !this.canUsePower) return
        // The Emperor's blow, its demand asked for next.
        const blow = blowOf(choice)
        if (this.chosenBlow === undefined && blow && this.demandsOf(choice).length > 0) {
            this.play.set(withChoice(this.play.current, blow))
            return
        }
        if (this.actorChoices.size === 0 && this.actorsOf(choice).length > 0) {
            this.play.set(withChoice(this.play.current, choice.key))
            return
        }
        this.act(
            this.createPlayerAction(UsePower, {
                factionId: faction.id,
                use: choice.use,
                ...(this.reveals(choice) ? { revealsInfo: true } : {})
            })
        )
    }

    private chooseTarget(target: string) {
        const choices = this.chooser.ofMinion.filter((choice) => choice.target === target)
        const [only] = choices
        this.play.set(withTarget(this.play.current, target))
        // What shows a card nobody knew waits for its button, which says it cannot be undone.
        if (choices.length === 1 && only && !only.destination && !this.reveals(only)) {
            this.chooseUse(only)
        }
    }

    // ---- The board ----

    activatable: ReadonlySet<string> = $derived.by(() => {
        const faction = this.myFaction
        if (!faction || !this.canActivate || this.chosenMode) return new Set()
        return new Set(
            this.turnState.board.territories
                .filter((territory) =>
                    HydratedActivateTerritory.canActivate(this.turnState, faction.id, territory)
                )
                .map(spaceTargetKey)
        )
    })

    startable: ReadonlySet<string> = $derived(
        this.canStart ? new Set(this.turnState.board.territories.map(spaceTargetKey)) : new Set()
    )

    // The spaces and pyramids marked as choices, the spaces by their choice keys.
    private spaceChoices: ReadonlySet<string> = $derived.by(() => {
        if (this.canUsePower) {
            if (this.actorChoices.size > 0) return new Set()
            if (this.destinationChoices.size > 0) return new Set(this.destinationChoices.keys())
            const marked = this.selectedMinion === undefined && this.minionChoices.length > 0
            return new Set([...this.targetChoices].filter((key) => targetSpace(key) && !marked))
        }
        return new Set([...this.activatable, ...this.startable])
    })

    pieceTargets: ReadonlySet<number> = $derived.by(() => {
        if (this.canUsePower) {
            if (this.actorChoices.size > 0) return new Set(this.actorChoices.keys())
            if (this.selectedMinion === undefined && this.minionChoices.length > 0) {
                return new Set(this.minionChoices)
            }
            if (this.devilTurning) {
                return new Set([...this.devilReach.values()].flatMap((near) => [...near]))
            }
            return new Set(
                [...this.targetChoices].flatMap((key) => {
                    const pieceId = targetPiece(key)
                    return pieceId === undefined ? [] : [pieceId]
                })
            )
        }
        if (this.reorienting && this.myFaction) {
            return new Set(
                this.turnState.board.piecesOf(this.myFaction.id).map((piece) => piece.id)
            )
        }
        return new Set()
    })

    selectedPiece: number | undefined = $derived(this.turnedPiece ?? this.selectedMinion)

    tapPiece(pieceId: number) {
        if (!this.choosing) return
        if (this.reorienting) {
            this.turns.set(withPiece(this.turns.current, pieceId))
            return
        }
        if (!this.canUsePower) {
            const piece = this.turnState.board.pyramid(pieceId)
            if (piece) this.tapSpace(spaceOf(piece))
            return
        }
        if (this.actorChoices.size > 0) {
            const acted = this.actorChoices.get(pieceId)
            if (acted) this.chooseUse(acted)
            return
        }
        if (this.selectedMinion === undefined && this.minionChoices.includes(pieceId)) {
            this.play.set(withMinion(this.play.current, pieceId, 'manual'))
            return
        }
        if (this.devilTurning && this.pieceTargets.has(pieceId)) {
            this.turns.set(withPiece(this.turns.current, pieceId))
            return
        }
        const key = pieceTargetKey(pieceId)
        if (!this.devilTurning && this.targetChoices.has(key)) {
            this.chooseTarget(key)
            return
        }
        if (this.minionChoices.includes(pieceId)) {
            this.play.set(withMinion(this.play.current, pieceId, 'manual'))
            return
        }
        const piece = this.turnState.board.pyramid(pieceId)
        if (piece) this.tapSpace(spaceOf(piece))
    }

    tapSpace(space: Space) {
        if (!this.choosing) return
        const key = spaceTargetKey(space)
        const faction = this.myFaction
        if (!faction) return
        if (this.canUsePower) {
            if (this.actorChoices.size > 0) return
            const destination = this.destinationChoices.get(key)
            if (destination) this.chooseUse(destination)
            else if (this.spaceChoices.has(key)) this.chooseTarget(key)
            return
        }
        if (this.startable.has(key)) {
            this.act(this.createPlayerAction(Start, { factionId: faction.id, ...spaceOf(space) }))
            return
        }
        if (this.activatable.has(key)) {
            this.act(
                this.createPlayerAction(ActivateTerritory, {
                    factionId: faction.id,
                    ...spaceOf(space)
                })
            )
        }
    }

    // A tap away from every choice lets go of the minion or target chosen; with nothing chosen,
    // it puts down the card whose power is being used, as in every card-territory title.
    letGo() {
        if (!this.choosing) return
        if (this.liftedCards > 0) {
            this.putDownLift()
            return
        }
        if (this.devilTurning && hasManualStagedSelection(this.turns.current, TurnStageOrder)) {
            // The turns made so far stand; only the pyramid in hand is let go.
            this.turns.set(withoutPiece(this.turns.current))
            return
        }
        if (hasManualStagedSelection(this.play.current, PlayStageOrder)) {
            // A wild power's suit is let go of last.
            const { minion, target } = this.play.current
            this.play.set(minion || target ? withoutUse(this.play.current) : {})
            return
        }
        this.putDownTakenCard()
    }

    // ---- Playing from the hand: what the shared session asks ----

    protected override readonly playType = ActionType.PlayCard

    protected override playAction(factionId: number, cardId: number): GameAction {
        return this.createPlayerAction(PlayCard, { factionId, cardId })
    }

    // Two cards played together are discarded for a wild power.
    protected override playTogether(factionId: number, cardIds: readonly number[]): GameAction {
        return cardIds.length === 2
            ? this.createPlayerAction(DiscardForWild, { factionId, cardIds: [...cardIds] })
            : super.playTogether(factionId, cardIds)
    }

    protected override carriedFields(cardIds: readonly number[]): Record<string, unknown> {
        return cardIds.length === 2 ? { wildPair: cardIds } : super.carriedFields(cardIds)
    }

    protected override carriedCards(action: GameAction): readonly number[] | undefined {
        return carriesWildPair(action) ? action.wildPair : super.carriedCards(action)
    }

    // Not a card that gave this turn its extra turn (the High Priestess).
    protected override mayPlay(cardId: number): boolean {
        return !this.gameState.isBarred(cardId)
    }

    protected override playsFrom(state: HydratedZarcanaGameState): boolean {
        return state.machineState === MachineState.ChoosingOption
    }

    // What is done first with a card staged to play, which sends it.
    protected override readonly carrierTypes: ReadonlySet<string> = new Set([
        ActionType.UsePower,
        ActionType.SkipPower,
        ActionType.TurnOverCard
    ])

    protected clearPlay() {
        this.play.set({})
    }

    protected takesCard(action: GameAction): boolean {
        return isPlayCard(action) || isDiscardForWild(action) || isActivateTerritory(action)
    }

    protected get usingCardPowers(): boolean {
        return this.turnState.machineState === MachineState.UsingPowers
    }

    // The power the turn is using now, for the panel.
    currentPower: Power | undefined = $derived(this.turnState.currentFrame()?.power)

    isChoosingOption: boolean = $derived(
        this.turnState.machineState === MachineState.ChoosingOption
    )

    // Cards drawn one at a time as the turn's option, with more that may be drawn.
    isDrawing: boolean = $derived(this.turnState.machineState === MachineState.Drawing)

    ownsPiece(pieceId: number): boolean {
        return this.myFaction !== undefined && STOCK.factionOf(pieceId) === this.myFaction.id
    }

    // ---- What the shared hand and piles read ----

    inPlayOf(state: HydratedZarcanaGameState, actions: readonly GameAction[]): InPlay {
        return inPlayOf(state, actions)
    }

    // Whether the power being used is the wild one two cards were discarded for.
    usingWildPair: boolean = $derived.by(() => this.inPlay.joined !== undefined)

    private inPlay: InPlay = $derived(this.inPlayOf(this.turnState, this.turnActions))

    cardsInPlay: number[] = $derived(this.inPlay.cards)

    boardCardIds(state: HydratedZarcanaGameState): number[] {
        return this.boardOf(state).territories.map((territory) => territory.cardId)
    }

    // Justice trades hands.
    tradeIn(action: GameAction): { factionId: number; withId: number } | undefined {
        if (!isUsePower(action) || action.use.kind !== UseKind.Trade) return undefined
        return { factionId: action.factionId, withId: action.use.factionId }
    }

    poolOf(_state: HydratedZarcanaGameState): CardPool | undefined {
        return undefined
    }

    // Hand cards the player may tap now: those that may be picked, or any to play.
    tappableHand: ReadonlySet<number> = $derived.by(() => {
        const hand = this.myFaction?.hand ?? []
        if (!this.choosing) return new Set()
        if (this.pickMode) return new Set(hand.filter((cardId) => this.pickable(cardId)))
        if (this.canPlay) return new Set(hand.filter((cardId) => this.mayPlay(cardId)))
        return new Set(this.handLays.keys())
    })
    // Raised above the rest: the cards that may be picked for a bid, a tribute or a wild power, or
    // laid.
    offeredHand: ReadonlySet<number> = $derived(
        this.pickMode ? this.tappableHand : new Set(this.handLays.keys())
    )
    // A card picked from the hand to lay on the board shows the coin it will have there; a card a
    // turn's Fool played from the deck has its own power, royalty not wild.
    override coinPlaceInHand(cardId: number, inPlay: boolean): CoinPlace {
        if (inPlay) {
            const { played, joined } = this.inPlay
            return joined !== undefined || cardId === played ? 'hand' : 'board'
        }
        const laid = this.choices.some(
            (choice) => choice.use.kind === UseKind.Build && choice.use.cardId === cardId
        )
        return laid ? 'board' : 'hand'
    }

    // Judgement's cards, each taken with those over it.
    private recalls: TakeBackOption[] = $derived.by(() => {
        if (!this.choosing || !this.canUsePower) return []
        const cards = recallable(this.turnState)
        return this.listedChoices
            .flatMap((choice) => {
                if (choice.use.kind !== UseKind.Recall) return []
                const { count } = choice.use
                const cardId = cards[count - 1]
                assertExists(cardId, `No ${count} cards to take back`)
                return [{ count, cardId, take: () => this.chooseUse(choice) }]
            })
            .toSorted((a, b) => a.count - b.count)
    })
    override get takeBacks(): TakeBackOption[] {
        return this.recalls
    }

    readonly offeredDiscards: ReadonlySet<number> = new Set()
    readonly pickedCard = undefined
    readonly recallLimit = 0
    readonly canTakePool = false

    // The deck's top card laid, where it is offered.
    private pileChoice: UseChoice | undefined = $derived(
        this.choosing && this.canUsePower
            ? this.openChoices.find(
                  ({ use }) => use.kind === UseKind.Build && use.cardId === undefined
              )
            : undefined
    )

    deckAction: DeckAction = $derived.by(() => {
        if (this.canTurnOver) return 'turnOver'
        if (this.pileChoice) return 'lay'
        return this.canDraw && this.drawRoom > 0 ? 'draw' : undefined
    })

    tapDeck() {
        if (this.deckAction === 'turnOver') this.turnOver()
        else if (this.deckAction === 'lay' && this.pileChoice) this.chooseUse(this.pileChoice)
        else if (this.deckAction === 'draw') this.draw()
    }

    cardLetter(_cardId: number, _fromDiscard?: boolean): string | undefined {
        return undefined
    }

    tapDiscard(_cardId: number) {}

    tapPoolCard(_cardId: number) {}

    // ---- What the shared board reads ----

    override stackAt(state: HydratedZarcanaGameState, space: Space): readonly StackedCard[] {
        const territory = state.board.territoryAt(space)
        return (territory?.layers ?? []).map((layer) => {
            if (!isFaceDown(layer)) return { cardId: layer }
            const cardId = faceDownKey(layer.hiddenId)
            const hidden = state.hiddenCards.find((card) => card.id === layer.hiddenId)
            // Only whoever laid it may look at it.
            return hidden && hidden.playerId === this.myPlayer?.id
                ? { cardId, face: hidden.cardId }
                : { cardId }
        })
    }

    // The top card of each space: face up, or a face-down card by its own key.
    boardOf(state: ZarcanaProjectedState): TableBoard {
        return {
            territories: state.board.territories.flatMap((territory) => {
                const top = territory.layers.at(-1)
                if (top === undefined) return []
                const cardId = isFaceDown(top) ? faceDownKey(top.hiddenId) : top
                return [{ x: territory.x, y: territory.y, cardId }]
            }),
            pyramids: state.board.pyramids
        }
    }

    pieceFactionOf(pieceId: number): number {
        return STOCK.factionOf(pieceId)
    }

    pieceSizeOf(pieceId: number) {
        return STOCK.sizeOf(pieceId)
    }

    // A turn is the actions its colour takes: bids, the bids shown, a tribute paid to the colour
    // whose turn it is and the scoring take none.
    override actionFactionOf(action: GameAction): number | undefined {
        if (isBid(action) || isRevealBids(action) || isPayTribute(action) || isScoreGame(action)) {
            return undefined
        }
        return super.actionFactionOf(action)
    }

    private winningTerritories: ReadonlyMap<string, PyramidColor> = $derived(
        spacesWon(winnersOf(this.gameState))
    )

    override get wonSpaces(): ReadonlyMap<string, PyramidColor> {
        return this.winningTerritories
    }

    powerShowOf(
        action: GameAction,
        scene: PowerScene<HydratedZarcanaGameState>
    ): PowerShow | undefined {
        // The Devil's player saw each pyramid turn as they chose it.
        const seen = this.sentFacings?.actionCount === scene.from.actionCount
        if (seen && isUsePower(action) && action.use.kind === UseKind.ReorientAround) {
            return undefined
        }
        return powerShowOf(action, scene)
    }

    spaceTargets: ReadonlySet<string> = $derived(
        new Set([...this.spaceChoices].map((key) => targetSpace(key) ?? key))
    )

    selectedSpace: string | undefined = $derived(targetSpace(this.selectedTarget))

    // Every space a choice is on, so those past the board's edge are drawn too.
    markedSpaces: Space[] = $derived(
        [...this.spaceChoices].map((key) => {
            const [x = 0, y = 0] = (targetSpace(key) ?? '').split(',').map(Number)
            return { x, y }
        })
    )

    markedMinion: number | undefined = $derived(
        this.canUsePower && (this.minionChoices.length > 1 || !this.targetFirst)
            ? this.selectedMinion
            : undefined
    )

    readonly cardSpaces: ReadonlyMap<string, string> = new Map()

    // The pyramid being turned: one of the player's while they turn their pyramids, or one by the
    // Devil's minion.
    facingFor: FacingChoice | undefined = $derived.by(() => {
        const pieceId = this.turnedPiece
        const piece = pieceId === undefined ? undefined : this.turnState.board.pyramid(pieceId)
        return piece ? { pieceId: piece.id, space: spaceOf(piece), required: false } : undefined
    })
    readonly facingOptional = true
    readonly facingChoices: readonly Facing[] = FACINGS

    chooseFacing(facing: Facing | undefined) {
        this.setFacing(facing)
    }
}
