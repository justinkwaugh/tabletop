import { assert, assertExists, type Color } from '@tabletop/common'
import {
    ActionType,
    HydratedAnswerQuestion,
    PowerQuestionKind,
    SearchPlay,
    Suit,
    adviserLimitDiscardCount,
    adviserLimitDiscards,
    banksWithFavor,
    falseProphetPlayAsSearched,
    falseProphetTolls,
    falseProphetTollsUnpaid,
    favorHomeBankOf,
    favorTakenFrom,
    homeBankPayable,
    cagePurpleChoiceBoards,
    cardPower,
    countOf,
    currentQuestion,
    discardRegionFor,
    heldRelicsToBottom,
    IMPERIAL_WARBANDS,
    OBSIDIAN_CAGE_ID,
    payableWoodPicks,
    reasonWoodStayRefused,
    playersAt,
    powerMoveToll,
    powerTravelFlipsNeeded,
    travelFlipOf,
    shroudedWoodDestinations,
    usableFavor,
    warbandOwnerGainedByPower,
    woodTravelPaysAtPick,
    type ConspiracyPlay,
    type ModifierUse,
    type OpenDeal,
    PowerQuestionValidator,
    type PowerQuestion,
    type ProjectedPowerQuestion,
    type QuestionAnswer,
    type Toll
} from '@tabletop/oath'
import { answerCostText } from './actionCards.js'
import type { TravelPick } from './actionOffers.js'
import { discardOrderOf, isDiscardOrderComplete } from './discardOrder.js'
import { exchangeComplete, noExchangePicks, type ExchangePicks } from './exchangeTerms.js'
import {
    adviserDiscardsAnswer,
    advisersToDiscardForConspiracy,
    advisersToDiscardForVision,
    conspiracyFacedownAnswer,
    playVisionAnswer,
    stackOrderAnswer
} from './questionChoices.js'
import { togglePick } from './cardChoice.js'
import { AsIfSearchedRows, type DeclaredModifier } from './modifierRows.js'
import { cageCeilingAt, cageCountsAfterTap, cagePlacementOf } from './cagePlacement.js'
import { StagedFlow, type PanelDraft, type StagesCover } from './stagedFlow.svelte.js'
import {
    conspiracyNoTake,
    conspiracyPrizes,
    conspiracyTargets,
    ringedTarget,
    type ConspiracyNoTakeLine,
    type TakePrizeOption
} from './conspiracyTake.js'
import { woodRegions, type WoodRegion } from './woodTravel.js'
import type { OathGameSession } from './session.svelte.js'

// Only the stages of the open question's kind are ever set.
type QuestionValueByStage = {
    burn: number
    homeBankPay: number
    floorWith: string
    floorTerms: ExchangePicks
    conspiracyPlay: ConspiracyStepPlay
    takeTarget: string
    takePrize: number
    conspiracyDiscard: string
    visionModifiers: DeclaredModifier[]
    visionDiscard: string
    instead: string
    stackOrder: string[]
    adviserDiscards: string[]
    cageStep: true
    cageCounts: number[]
}

const QUESTION_STAGE_ORDER = [
    'burn',
    'homeBankPay',
    'floorWith',
    'floorTerms',
    'conspiracyPlay',
    'takeTarget',
    'takePrize',
    'conspiracyDiscard',
    'visionModifiers',
    'visionDiscard',
    'instead',
    'stackOrder',
    'adviserDiscards',
    'cageStep',
    'cageCounts'
] as const
const _questionStagesAreCovered: StagesCover<QuestionValueByStage, typeof QUESTION_STAGE_ORDER> =
    true
void _questionStagesAreCovered

// R-5.1.4 — False Prophet's plays, in the order the Search offers them.
const VISION_PLAYS = [SearchPlay.RevealedVision, SearchPlay.Adviser, SearchPlay.Discard] as const

// R-5.1.4-H1 — Inquisitor's plays of the Conspiracy, in the order the Search offers them for it:
// facedown as an adviser, faceup ("Play it", with the take), or discarded.
const CONSPIRACY_PLAYS = [SearchPlay.Adviser, SearchPlay.Conspiracy, SearchPlay.Discard] as const
type ConspiracyStepPlay = SearchPlay.Adviser | SearchPlay.Conspiracy

/** R-X.1 — the asked player's picks for the open question, before the answer is sent. */
export class QuestionDraft implements PanelDraft {
    private flow = new StagedFlow<QuestionValueByStage>(QUESTION_STAGE_ORDER)

    constructor(private readonly session: OathGameSession) {}

    private get playerId(): string | undefined {
        const playerId = this.session.liveSeatId
        const question = currentQuestion(this.session.gameState)
        return playerId !== undefined && question?.askedPlayerId === playerId ? playerId : undefined
    }

    /** The open question, while it is put to this seat, which sees every field of it. */
    get question(): PowerQuestion | undefined {
        const question = this.playerId ? currentQuestion(this.session.gameState) : undefined
        return question && PowerQuestionValidator.Check(question) ? question : undefined
    }

    /** The open question, whoever it is put to; fields protected from this seat are absent. */
    get open(): ProjectedPowerQuestion | undefined {
        return currentQuestion(this.session.gameState)
    }

    /** The open question when it is put to this seat, which sees every field of it. */
    get mine(): PowerQuestion | undefined {
        const question = this.isMine ? this.open : undefined
        return question && PowerQuestionValidator.Check(question) ? question : undefined
    }

    get isMine(): boolean {
        const myId = this.session.myPlayer?.id
        return myId !== undefined && this.open?.askedPlayerId === myId
    }

    get myFavor(): number {
        const myId = this.session.myPlayer?.id
        return myId ? usableFavor(this.session.gameState, myId) : 0
    }

    get favorBanks(): Suit[] {
        return banksWithFavor(this.session.gameState)
    }

    /** Revelation's count, from 1; none until the player picks one ("None" sends 0). */
    get burn(): number | undefined {
        return this.question ? this.flow.value('burn') : undefined
    }

    /** Vow of Kinship — the count to pay from its bank, from 1; none until picked ("None" sends 0). */
    get homeBankPay(): number | undefined {
        return this.question ? this.flow.value('homeBankPay') : undefined
    }

    /** Vow of Kinship — the bank the asked player pays from, and the most it can pay now. */
    get homeBank(): { suit: Suit; payable: number } | undefined {
        const question = this.mine
        if (question?.kind !== PowerQuestionKind.PayFromHomeBank) return undefined
        const state = this.session.gameState
        const suit = favorHomeBankOf(state, question.askedPlayerId)
        return suit === undefined
            ? undefined
            : { suit, payable: homeBankPayable(state, question.askedPlayerId, question.owed) }
    }

    get floorCandidates(): string[] {
        const question = this.question
        const playerId = this.playerId
        if (question?.kind !== PowerQuestionKind.GatheringFloor || !playerId) return []
        return playersAt(this.session.gameState, question.siteId).filter((id) => id !== playerId)
    }

    get floorWith(): string | undefined {
        const playerId = this.flow.value('floorWith')
        return playerId !== undefined && this.floorCandidates.includes(playerId)
            ? playerId
            : undefined
    }

    get floorTerms(): ExchangePicks {
        const terms = this.floorWith ? this.flow.value('floorTerms') : undefined
        return terms ?? noExchangePicks()
    }

    /** The Gathering — a proposal is a player and complete terms. */
    get floorProposed(): boolean {
        return this.floorWith !== undefined && exchangeComplete(this.floorTerms)
    }

    /** The players here the take can reach: a secret to burn, the match, and a prize. */
    get takeTargets(): string[] {
        const playerId = this.playerId
        if (this.question?.kind !== PowerQuestionKind.PlayOrDiscardConspiracy || !playerId)
            return []
        return conspiracyTargets(this.session.gameState, playerId)
    }

    /** When no one here can be taken from, why: one line per player here. */
    get takeNoTake(): ConspiracyNoTakeLine[] {
        const playerId = this.playerId
        if (this.question?.kind !== PowerQuestionKind.PlayOrDiscardConspiracy || !playerId)
            return []
        return conspiracyNoTake(this.session.gameState, playerId)
    }

    /** The player whose prizes the take shows: the one tapped, else the first. */
    get takeTarget(): string | undefined {
        return ringedTarget(this.takeTargets, this.flow.value('takeTarget'))
    }

    get takePrizes(): TakePrizeOption[] {
        const target = this.takeTarget
        const playerId = this.playerId
        return target && playerId ? conspiracyPrizes(this.session.gameState, playerId, target) : []
    }

    get takePrizeIndex(): number | undefined {
        const index = this.flow.value('takePrize')
        return index !== undefined && index < this.takePrizes.length ? index : undefined
    }

    get takePrize() {
        return this.takePrizeIndex === undefined
            ? undefined
            : this.takePrizes[this.takePrizeIndex].prize
    }

    get conspiracy(): ConspiracyPlay | undefined {
        const target = this.takeTarget
        const take = this.takePrize
        return target && take ? { targetPlayerId: target, take } : undefined
    }

    /** Inquisitor — the plays the engine accepts with some pick; a refused one is not offered. */
    get conspiracyPlays(): SearchPlay[] {
        return CONSPIRACY_PLAYS.filter((play) => {
            if (play === SearchPlay.Adviser)
                return (
                    this.reasonCannot(conspiracyFacedownAnswer()) === undefined ||
                    this.conspiracyDiscards.length > 0
                )
            return this.reasonCannot(this.conspiracyAnswer(play)) === undefined
        })
    }

    /** The play chosen whose picks come after it: the take, or the adviser to discard. */
    get conspiracyStep(): ConspiracyStepPlay | undefined {
        return this.question?.kind === PowerQuestionKind.PlayOrDiscardConspiracy
            ? this.flow.value('conspiracyPlay')
            : undefined
    }

    // R-5.1.4.II — at the adviser limit the Conspiracy goes facedown only over a discarded adviser.
    get conspiracyDiscards(): string[] {
        const playerId = this.playerId
        return this.question?.kind === PowerQuestionKind.PlayOrDiscardConspiracy && playerId
            ? advisersToDiscardForConspiracy(this.session.gameState, playerId)
            : []
    }

    get conspiracyDiscard(): string | undefined {
        const cardId = this.flow.value('conspiracyDiscard')
        return cardId !== undefined && this.conspiracyDiscards.includes(cardId) ? cardId : undefined
    }

    /**
     * The step's picks are made: for the take, a tile chosen ("Take it"; "Take nothing" needs
     * none), or the adviser to discard picked.
     */
    get conspiracyStepComplete(): boolean {
        const step = this.conspiracyStep
        if (step === SearchPlay.Conspiracy) return this.conspiracy !== undefined
        return step === SearchPlay.Adviser && this.conspiracyDiscard !== undefined
    }

    /** Why the engine refuses the step's play as picked, read only once it is complete. */
    get conspiracyRefusedBecause(): string | undefined {
        const step = this.conspiracyStep
        if (step === undefined || !this.conspiracyStepComplete) return undefined
        return this.reasonCannot(this.conspiracyAnswer(step))
    }

    /** R-5.1.4.IV — why the engine refuses the Conspiracy's play with no take ("Take nothing"). */
    get withoutTakeRefusedBecause(): string | undefined {
        if (this.conspiracyStep !== SearchPlay.Conspiracy) return undefined
        return this.reasonCannot(this.conspiracyAnswer(SearchPlay.Conspiracy, false))
    }

    // R-5.1.4.II — at the adviser limit a Vision goes facedown only over a discarded adviser.
    get visionDiscards(): string[] {
        const playerId = this.playerId
        return this.question?.kind === PowerQuestionKind.PlayOrDiscardVision && playerId
            ? advisersToDiscardForVision(this.session.gameState, playerId, this.visionModifiers)
            : []
    }

    /**
     * False Prophet, from revision 32 — "as if you had searched": the Search's "Cards" rows for the cards acting on
     * the play or discard (the Cracked Horn, Bracken), judged by the answer itself: a card is listed if some play
     * accepts it beside the cards in use. None while a toll cannot be paid, when only the plain discard is left.
     */
    get visionRows(): AsIfSearchedRows | undefined {
        const playerId = this.playerId
        const state = this.session.gameState
        if (this.question?.kind !== PowerQuestionKind.PlayOrDiscardVision || !playerId)
            return undefined
        if (!falseProphetPlayAsSearched(state)) return undefined
        if (falseProphetTollsUnpaid(state, playerId).length > 0) return undefined
        const accepts = (uses: readonly ModifierUse[]) =>
            VISION_PLAYS.some(
                (play) =>
                    HydratedAnswerQuestion.reasonCannotAnswer(
                        state,
                        playerId,
                        playVisionAnswer(play, undefined, uses)
                    ) === undefined
            )
        return new AsIfSearchedRows(
            state,
            playerId,
            accepts,
            this.flow.value('visionModifiers') ?? [],
            (declared) => this.flow.set('visionModifiers', declared)
        )
    }

    /** The cards in use on the Vision's play, as the answer sends them. */
    private get visionModifiers(): ModifierUse[] {
        return this.visionRows?.uses ?? []
    }

    /** The plays wait for each card in use to have its picks (Bracken's pile and side). */
    get visionRowsComplete(): boolean {
        return this.visionRows?.complete ?? true
    }

    /** R-7.1.4 — Forced Labor: the tolls the play or discard pays, whichever is picked. */
    get visionTolls(): Toll[] {
        const playerId = this.playerId
        if (this.question?.kind !== PowerQuestionKind.PlayOrDiscardVision || !playerId) return []
        const state = this.session.gameState
        return falseProphetTollsUnpaid(state, playerId).length > 0
            ? []
            : falseProphetTolls(state, playerId)
    }

    /** The tolls the asked player cannot pay: the Vision then goes to the usual pile, with no choice left. */
    get visionTollsUnpaid(): string[] {
        const playerId = this.playerId
        if (this.question?.kind !== PowerQuestionKind.PlayOrDiscardVision || !playerId) return []
        return falseProphetTollsUnpaid(this.session.gameState, playerId)
    }

    get visionDiscard(): string | undefined {
        const cardId = this.flow.value('visionDiscard')
        return cardId !== undefined && this.visionDiscards.includes(cardId) ? cardId : undefined
    }

    get instead(): string | undefined {
        const question = this.question
        const cardId = this.flow.value('instead')
        return question?.kind === PowerQuestionKind.DiscardInstead &&
            cardId !== undefined &&
            question.insteadCardIds.includes(cardId)
            ? cardId
            : undefined
    }

    /** Pilgrimage's drawn cards, which another seat's projection does not name; or cards leaving play for one pile. */
    get stackCards(): string[] {
        const question = this.question
        if (question?.kind === PowerQuestionKind.OrderDrawnCards) return question.cardIds ?? []
        if (question?.kind === PowerQuestionKind.OrderDiscards) return question.cardIds
        return []
    }

    /**
     * Land Warden, R-7.3.3 — from revision 33 the kept card's question discards under what the second card already
     * put on that pile, so its last card is not on top.
     */
    get stackUnderTop(): boolean {
        const question = this.question
        const mark = this.session.gameState.pendingQuestions?.underSecondPlay
        if (!mark || mark.questions === 0) return false
        const pile =
            question?.kind === PowerQuestionKind.OrderDiscards
                ? discardRegionFor(question.fromRegion)
                : question?.kind === PowerQuestionKind.OrderDrawnCards
                  ? question.region
                  : undefined
        return pile !== undefined && (mark.onTop[pile] ?? 0) > 0
    }

    private get stackKind(): PowerQuestionKind.OrderDrawnCards | PowerQuestionKind.OrderDiscards {
        return this.question?.kind === PowerQuestionKind.OrderDiscards
            ? PowerQuestionKind.OrderDiscards
            : PowerQuestionKind.OrderDrawnCards
    }

    get stackTapped() {
        return (this.flow.value('stackOrder') ?? []).filter((id) => this.stackCards.includes(id))
    }

    get stackOrder(): string[] {
        return discardOrderOf(this.stackTapped, this.stackCards)
    }

    get stackComplete(): boolean {
        return isDiscardOrderComplete(this.stackTapped, this.stackCards)
    }

    get stackBlockedBecause(): string | undefined {
        return this.stackComplete
            ? this.reasonCannot(stackOrderAnswer(this.stackKind, this.stackCards, this.stackOrder))
            : undefined
    }

    /** The player asked to discard down to the limit after a swap, when this panel's question is that. */
    private get adviserDiscardPlayer(): string | undefined {
        return this.question?.kind === PowerQuestionKind.DiscardAdvisers ? this.playerId : undefined
    }

    /** R-7.6.4 — after a swap, how many discards meet the limit by the shortest way on from the picks. */
    get adviserDiscardCount(): number {
        const playerId = this.adviserDiscardPlayer
        return playerId
            ? adviserLimitDiscardCount(this.session.gameState, playerId, this.adviserDiscards)
            : 0
    }

    /**
     * The picks and the advisers that may go next: never a card the swap gave, nor a locked one. A
     * single discard moves with a tap on another; a longer way grows from the picks.
     */
    get adviserDiscardChoices(): string[] {
        const playerId = this.adviserDiscardPlayer
        if (!playerId) return []
        const picked = this.adviserDiscards
        const from = this.adviserDiscardCount <= 1 ? [] : picked
        const offered = adviserLimitDiscards(this.session.gameState, playerId, from)
        return this.session.gameState
            .getPlayerState(playerId)
            .knownAdviserIds()
            .filter((cardId) => picked.includes(cardId) || offered.includes(cardId))
    }

    /** Picked in the order they go down, the last on top. */
    get adviserDiscards(): string[] {
        return this.adviserDiscardsThatMayGo(this.flow.value('adviserDiscards') ?? [])
    }

    /** The picks as far as each may go in its turn (a pick taken back can strand the ones after it). */
    private adviserDiscardsThatMayGo(picks: readonly string[]): string[] {
        const playerId = this.adviserDiscardPlayer
        if (!playerId) return []
        const kept: string[] = []
        for (const cardId of picks) {
            if (!adviserLimitDiscards(this.session.gameState, playerId, kept).includes(cardId))
                break
            kept.push(cardId)
        }
        return kept
    }

    /** Offered once the picks meet the limit. */
    get adviserDiscardsComplete(): boolean {
        return (
            this.adviserDiscards.length > 0 &&
            this.reasonCannot(adviserDiscardsAnswer(this.adviserDiscards)) === undefined
        )
    }

    /** A red line only when the count is picked and the engine still refuses it. */
    get adviserDiscardsBlockedBecause(): string | undefined {
        const picked = this.adviserDiscards
        if (picked.length < this.adviserDiscardCount) return undefined
        return this.reasonCannot(adviserDiscardsAnswer(picked))
    }

    /** R-7.6.3-H1 — the deal a "kept?" question is about, public in the open deals. */
    get claimedDeal(): OpenDeal | undefined {
        const question = this.mine
        if (question?.kind !== PowerQuestionKind.DealKept) return undefined
        return this.session.gameState.openDeals?.find((deal) => deal.id === question.dealId)
    }

    /** The yes answer has every pick it needs; until then it is not offered. */
    get acceptComplete(): boolean {
        const question = this.mine
        assertExists(question, 'A question is answered only by the seat it is put to')
        switch (question.kind) {
            case PowerQuestionKind.BurnFavorForSecrets:
                return this.burn !== undefined
            case PowerQuestionKind.PayFromHomeBank:
                return this.homeBankPay !== undefined
            case PowerQuestionKind.DiscardInstead:
                return this.instead !== undefined
            case PowerQuestionKind.GatheringFloor:
                return this.floorProposed
            // Second Wind out of turn — a free action the engine does not open is not offered.
            case PowerQuestionKind.FreeActionOutOfTurn:
                return this.session.validActionTypes.includes(question.action)
            default:
                return true
        }
    }

    /** Why the engine refuses the yes answer as picked, read only once it is complete. */
    get acceptRefusedBecause(): string | undefined {
        const question = this.mine
        assertExists(question, 'A question is answered only by the seat it is put to')
        if (!this.acceptComplete) return undefined
        if (question.kind === PowerQuestionKind.SneakAttack) {
            return this.session.validActionTypes.includes(ActionType.Campaign)
                ? undefined
                : 'a Campaign is not open to you now'
        }
        if (question.kind === PowerQuestionKind.FreeActionOutOfTurn) return undefined
        return this.reasonCannot(this.answer(question, true))
    }

    /** Jinx, Relic Thief — the card's printed cost, paid by the yes answer whatever the roll. */
    get acceptCost(): string | undefined {
        const question = this.mine
        if (
            question?.kind !== PowerQuestionKind.RerollDice &&
            question?.kind !== PowerQuestionKind.RelicThiefRoll
        )
            return undefined
        const power = cardPower(question.cardId, question.powerIndex)
        assertExists(power, `${question.cardId} prints no power ${question.powerIndex}`)
        return answerCostText(power.cost)
    }

    visionBlockedBecause(play: SearchPlay): string | undefined {
        return this.reasonCannot(this.visionAnswer(play))
    }

    /** False Prophet — the plays the engine accepts as picked; a refused one is not offered. */
    get visionPlays(): SearchPlay[] {
        return VISION_PLAYS.filter((play) => this.visionBlockedBecause(play) === undefined)
    }

    async accept(): Promise<void> {
        const question = this.mine
        assertExists(question, 'A question is answered only by the seat it is put to')
        if (question.kind === PowerQuestionKind.SneakAttack) this.session.startSneakAttack()
        else if (question.kind === PowerQuestionKind.FreeActionOutOfTurn) {
            this.session.chooseAction(question.action)
        } else await this.send(this.answer(question, true))
    }

    async decline(): Promise<void> {
        const question = this.mine
        assertExists(question, 'A question is answered only by the seat it is put to')
        await this.send(this.answer(question, false))
    }

    async takeFavorFrom(suit: Suit): Promise<void> {
        await this.send({ kind: PowerQuestionKind.PickFavorBank, suit })
    }

    /** R-11.7-H2 — Hospitality's bank, after the Shrouded Wood ruler's pick: one tap gains. */
    async gainHospitalityFavor(suit: Suit): Promise<void> {
        await this.send({ kind: PowerQuestionKind.HospitalityBank, suit })
    }

    /**
     * R-7.1.3-H2 — Gambling Hall's banks once the roll stands, each with what it gives: the total,
     * or what the bank holds if less (R-9.3).
     */
    get gamblingHallGains(): { suit: Suit; gain: number }[] {
        const question = this.mine
        if (question?.kind !== PowerQuestionKind.GamblingHallBank) return []
        const banks = this.session.gameState.favorBank
        return question.banks.map((suit) => ({
            suit,
            gain: favorTakenFrom(banks[suit], question.shields)
        }))
    }

    /** R-7.1.3-H2 — one tap takes Gambling Hall's favor from that bank. */
    /** Squalid District — lower the end die by one, raise it, or leave it (`by` −1, 1 or 0). */
    async adjustEndDie(by: -1 | 0 | 1): Promise<void> {
        await this.send({ kind: PowerQuestionKind.AdjustEndDie, by })
    }

    async takeGamblingHallFavor(suit: Suit): Promise<void> {
        await this.send({ kind: PowerQuestionKind.GamblingHallBank, suit })
    }

    /** Fae Merchant — the relics held before the draw that may go down; the Grand Scepter never does. */
    get heldRelicsToBottom(): string[] {
        const question = this.question
        if (question?.kind !== PowerQuestionKind.BottomRelic) return []
        return heldRelicsToBottom(this.session.gameState, question.askedPlayerId)
    }

    /**
     * Absent, the drawn relic goes down. The Obsidian Cage holding the Empire's warbands, with two
     * or more Imperial boards to take them, opens the step that places them instead (R-10.13-H1).
     */
    async putOnBottom(heldRelicCardId?: string): Promise<void> {
        if (
            heldRelicCardId === OBSIDIAN_CAGE_ID &&
            this.cageBoardsFor(heldRelicCardId).length > 0
        ) {
            this.flow.set('cageStep', true)
            return
        }
        await this.send({ kind: PowerQuestionKind.BottomRelic, heldRelicCardId })
    }

    /** R-10.13-H1 — the Imperial boards the engine lets the held Cage's Imperial warbands go to. */
    private cageBoardsFor(heldRelicCardId: string): string[] {
        return this.heldRelicsToBottom.includes(heldRelicCardId)
            ? cagePurpleChoiceBoards(this.session.gameState)
            : []
    }

    /** The second step's rows, one per Imperial board, once the Cage is picked; none before. */
    get cageBoards(): string[] {
        return this.flow.value('cageStep') ? this.cageBoardsFor(OBSIDIAN_CAGE_ID) : []
    }

    /** The Imperial warbands on the Cage, every one of which the step places. */
    get cageWarbands(): number {
        return countOf(this.session.gameState.warbandsOnCard(OBSIDIAN_CAGE_ID), IMPERIAL_WARBANDS)
    }

    /** Each row's count; none placed when the step opens. */
    get cageCounts(): number[] {
        const counts = this.flow.value('cageCounts')
        return this.cageBoards.map((_, row) => counts?.[row] ?? 0)
    }

    cageCeilingAt(row: number): number {
        return cageCeilingAt(this.cageCounts, row, this.cageWarbands)
    }

    /** A tap on a row's pieces; with two boards the other row takes the rest. */
    setCageCount(row: number, count: number): void {
        if (row < 0 || row >= this.cageBoards.length) return
        this.flow.set(
            'cageCounts',
            cageCountsAfterTap(this.cageCounts, row, count, this.cageWarbands)
        )
    }

    private get cageAnswer(): QuestionAnswer {
        return {
            kind: PowerQuestionKind.BottomRelic,
            heldRelicCardId: OBSIDIAN_CAGE_ID,
            cagePlacement: cagePlacementOf(this.cageBoards, this.cageCounts)
        }
    }

    /** "Return them" waits until the engine takes the placement: every warband placed. */
    get cageReturnReady(): boolean {
        return this.cageBoards.length > 0 && this.reasonCannot(this.cageAnswer) === undefined
    }

    async returnCage(): Promise<void> {
        if (this.cageReturnReady) await this.send(this.cageAnswer)
    }

    /** Toll Roads — Brass Horse's user pays at a toll site, so its button says so. */
    travelTollAt(siteId: string): boolean {
        const question = this.question
        return (
            question?.kind === PowerQuestionKind.TravelFreeTo &&
            powerMoveToll(this.session.gameState, question.askedPlayerId, siteId) !== undefined
        )
    }

    /** Toll Roads — the Shrouded Wood's traveller would be asked to pay at that site, so its pick says so. */
    woodTollAt(siteId: string): boolean {
        const question = this.question
        return (
            question?.kind === PowerQuestionKind.ShroudedWoodDestination &&
            powerMoveToll(this.session.gameState, question.travelerPlayerId, siteId) !== undefined
        )
    }

    /** Dragonskin Drum — the warband it would gain, in its owner's colour: the Empire's for a Citizen (R-10.13). */
    get drumWarbandColor(): Color {
        const question = this.mine
        assertExists(question, 'A question is answered only by the seat it is put to')
        return this.session.warbandColor(
            warbandOwnerGainedByPower(this.session.gameState, question.askedPlayerId)
        )
    }

    /**
     * R-11.13-H1 — Brass Horse's user reaches The Hidden Place (or passes the Narrow Pass) only by
     * flipping a secret; from the Buried Giant past a Narrow Pass into The Hidden Place, two (R-11.13-H2).
     */
    travelFlipsAt(siteId: string): number {
        const question = this.question
        if (question?.kind !== PowerQuestionKind.TravelFreeTo) return 0
        return powerTravelFlipsNeeded(this.session.gameState, question.askedPlayerId, siteId)
    }

    async travelTo(siteId: string): Promise<void> {
        const flips = this.travelFlipsAt(siteId)
        await this.send(
            flips > 0
                ? { kind: PowerQuestionKind.TravelFreeTo, siteId, flipSecret: travelFlipOf(flips) }
                : { kind: PowerQuestionKind.TravelFreeTo, siteId }
        )
    }

    /** R-11.7 — the sites the Shrouded Wood's ruler may send the traveler to. */
    get woodDestinations(): string[] {
        const question = this.question
        if (question?.kind !== PowerQuestionKind.ShroudedWoodDestination) return []
        if (question.travel) return this.woodRegions.flatMap((row) => row.siteIds)
        const sites = shroudedWoodDestinations(
            this.session.gameState,
            question.travelerPlayerId,
            question.fromSiteId
        )
        // R-11.7-H1 — after the Brass Horse, only among the sites it allows.
        const allowed = question.power?.siteIds
        return allowed ? sites.filter((siteId) => allowed.includes(siteId)) : sites
    }

    /**
     * R-11.7 — the traveller's own Travel: the sites they can pay for, by region and price, with
     * the cards they declared counted for each site, as the engine counts them (R-11.7-H2).
     */
    get woodRegions(): WoodRegion[] {
        const question = this.question
        if (question?.kind !== PowerQuestionKind.ShroudedWoodDestination || !question.travel) {
            return []
        }
        const state = this.session.gameState
        const picks = payableWoodPicks(state, question.travelerPlayerId, question.travel)
        return woodRegions(state, picks)
    }

    async sendThrough(siteId: string): Promise<void> {
        if (!this.woodDestinations.includes(siteId)) return
        await this.send({ kind: PowerQuestionKind.ShroudedWoodDestination, siteId })
    }

    /**
     * R-11.7, R-11.13-H1 — this seat's open Travel question, answered on the map: the Shrouded
     * Wood ruler's pick, priced for the traveller's own Travel and free after a card or a banish
     * (R-11.7-H1), or the Brass Horse user's own free pick.
     */
    get travelPick(): TravelPick | undefined {
        const question = this.question
        if (question?.kind === PowerQuestionKind.TravelFreeTo) {
            return {
                moverId: question.askedPlayerId,
                ruler: false,
                free: true,
                sites: question.siteIds.map((siteId) => ({
                    siteId,
                    cost: undefined,
                    foldedBy: [],
                    toll: this.travelTollAt(siteId),
                    flips: this.travelFlipsAt(siteId)
                }))
            }
        }
        if (question?.kind !== PowerQuestionKind.ShroudedWoodDestination) return undefined
        const moverId = question.travelerPlayerId
        if (question.travel) {
            return {
                moverId,
                ruler: true,
                free: false,
                sites: this.woodRegions.flatMap(({ cost, foldedBy, siteIds }) =>
                    siteIds.map((siteId) => ({
                        siteId,
                        cost,
                        foldedBy,
                        toll: this.woodTollAt(siteId),
                        flips: 0
                    }))
                )
            }
        }
        // R-11.7 — leaving the Wood ignores The Hidden Place, so no pick from it flips a secret.
        // Before `UiBatch1` the traveller's own Travel paid before the pick, so nothing is free.
        return {
            moverId,
            ruler: true,
            free: woodTravelPaysAtPick(this.session.gameState),
            sites: this.woodDestinations.map((siteId) => ({
                siteId,
                cost: undefined,
                foldedBy: [],
                toll: this.woodTollAt(siteId),
                flips: 0
            }))
        }
    }

    /** A tap on a site the open Travel question offers sends it. */
    async pickTravelSite(siteId: string): Promise<void> {
        const question = this.question
        if (question?.kind === PowerQuestionKind.TravelFreeTo) {
            if (question.siteIds.includes(siteId)) await this.travelTo(siteId)
            return
        }
        await this.sendThrough(siteId)
    }

    /**
     * R-11.7-H2 — the ruler may keep the traveller at the Wood only when they can pay for no site
     * without the cards they declared (Forest Paths' Q&A), as the engine judges it.
     */
    get woodStayOffered(): boolean {
        const question = this.question
        if (question?.kind !== PowerQuestionKind.ShroudedWoodDestination || !question.travel) {
            return false
        }
        const state = this.session.gameState
        return (
            reasonWoodStayRefused(state, question.travelerPlayerId, question.travel) === undefined
        )
    }

    async keepTravelerInPlace(): Promise<void> {
        if (!this.woodStayOffered) return
        await this.send({ kind: PowerQuestionKind.ShroudedWoodDestination, stay: true })
    }

    async playVision(play: SearchPlay): Promise<void> {
        await this.send(this.visionAnswer(play))
    }

    /**
     * Inquisitor — a play with nothing to pick is sent at once; the take and the room come after.
     * The take is asked even with no one to take from: its step then says why (R-5.1.4.IV).
     */
    async chooseConspiracyPlay(play: SearchPlay): Promise<void> {
        if (this.question?.kind !== PowerQuestionKind.PlayOrDiscardConspiracy) return
        if (play === SearchPlay.Conspiracy) this.flow.set('conspiracyPlay', play)
        else if (play === SearchPlay.Adviser && this.conspiracyDiscards.length > 0)
            this.flow.set('conspiracyPlay', play)
        else await this.send(this.conspiracyAnswer(play))
    }

    /** The step's play as picked: "Take it" with the tile chosen, or the facedown play's "Play". */
    async playConspiracy(): Promise<void> {
        const step = this.conspiracyStep
        if (step === undefined || !this.conspiracyStepComplete) return
        await this.send(this.conspiracyAnswer(step))
    }

    /** R-5.1.4.IV — "Take nothing": the Conspiracy played with no take, whatever tile is chosen. */
    async playConspiracyWithoutTake(): Promise<void> {
        if (this.conspiracyStep !== SearchPlay.Conspiracy) return
        await this.send(this.conspiracyAnswer(SearchPlay.Conspiracy, false))
    }

    async stack(): Promise<void> {
        await this.send(stackOrderAnswer(this.stackKind, this.stackCards, this.stackOrder))
    }

    async discardAdvisers(): Promise<void> {
        if (!this.adviserDiscardsComplete) return
        await this.send(adviserDiscardsAnswer(this.adviserDiscards))
    }

    private conspiracyAnswer(play: SearchPlay, withTake = true): QuestionAnswer {
        if (play === SearchPlay.Adviser) return conspiracyFacedownAnswer(this.conspiracyDiscard)
        if (play === SearchPlay.Discard)
            return { kind: PowerQuestionKind.PlayOrDiscardConspiracy, play: false }
        const conspiracy = withTake ? this.conspiracy : undefined
        return {
            kind: PowerQuestionKind.PlayOrDiscardConspiracy,
            play: true,
            ...(conspiracy ? { conspiracy } : {})
        }
    }

    private visionAnswer(play: SearchPlay): QuestionAnswer {
        return playVisionAnswer(
            play,
            play === SearchPlay.Adviser ? this.visionDiscard : undefined,
            this.visionModifiers
        )
    }

    private answer(question: PowerQuestion, yes: boolean): QuestionAnswer {
        switch (question.kind) {
            case PowerQuestionKind.BurnFavorForSecrets: {
                if (!yes) return { kind: question.kind, favor: 0 }
                const favor = this.burn
                assertExists(favor, 'Burning needs the count picked')
                return { kind: question.kind, favor }
            }
            case PowerQuestionKind.PayFromHomeBank: {
                if (!yes) return { kind: question.kind, favor: 0 }
                const favor = this.homeBankPay
                assertExists(favor, 'Paying needs the count picked')
                return { kind: question.kind, favor }
            }
            case PowerQuestionKind.PayOrLoseRelic:
                return { kind: question.kind, pay: yes }
            case PowerQuestionKind.Exchange:
                return { kind: question.kind, accept: yes }
            case PowerQuestionKind.DealKept:
                return { kind: question.kind, kept: yes }
            case PowerQuestionKind.JoinSite:
                return { kind: question.kind, join: yes }
            case PowerQuestionKind.KeepOrBottomRelic:
                return { kind: question.kind, keep: yes }
            case PowerQuestionKind.RerollDice:
                return { kind: question.kind, reroll: yes }
            case PowerQuestionKind.TakeOrLeaveRelic:
                return { kind: question.kind, take: yes }
            case PowerQuestionKind.RelicThiefRoll:
                return { kind: question.kind, roll: yes }
            case PowerQuestionKind.DiscardInstead: {
                if (!yes) return { kind: question.kind }
                const insteadCardId = this.instead
                assertExists(insteadCardId, 'Discarding instead needs the card chosen')
                return { kind: question.kind, insteadCardId }
            }
            case PowerQuestionKind.GatheringFloor: {
                if (!yes) return { kind: question.kind }
                const withPlayerId = this.floorWith
                assertExists(withPlayerId, 'A proposal needs the player chosen')
                return {
                    kind: question.kind,
                    proposal: { withPlayerId, terms: this.floorTerms.terms }
                }
            }
            case PowerQuestionKind.PayTravelToll:
                return { kind: question.kind, pay: yes }
            case PowerQuestionKind.DragonskinDrum:
                return { kind: question.kind, gain: yes }
            case PowerQuestionKind.FlipToTravel:
                return { kind: question.kind, flip: yes }
            case PowerQuestionKind.WayStationFavor:
                return { kind: question.kind, give: yes }
            case PowerQuestionKind.SneakAttack:
                assert(!yes, 'A Sneak Attack is taken by campaigning, not by an answer')
                return { kind: question.kind, campaign: false }
            case PowerQuestionKind.FreeActionOutOfTurn:
                assert(!yes, 'A free action out of turn is taken by the action itself')
                return { kind: question.kind, take: false }
            default:
                throw Error(`A ${question.kind} question is not answered yes or no`)
        }
    }

    private reasonCannot(answer: QuestionAnswer): string | undefined {
        const playerId = this.session.myPlayer?.id
        assertExists(playerId, 'A question is answered from a seat')
        return HydratedAnswerQuestion.reasonCannotAnswer(this.session.gameState, playerId, answer)
    }

    private async send(answer: QuestionAnswer): Promise<void> {
        if (!this.playerId) return
        await this.session.answerQuestion(answer)
    }

    /** Revelation's count from its favor; 0 picks none again ("None" is the answer that sends 0). */
    setBurn(favor: number): void {
        if (this.question?.kind !== PowerQuestionKind.BurnFavorForSecrets) return
        if (favor < 1) this.flow.clearFrom('burn')
        else this.flow.set('burn', favor)
    }

    /** Vow of Kinship's count from its bank; 0 picks none again ("None" is the answer that sends 0). */
    setHomeBankPay(favor: number): void {
        if (this.question?.kind !== PowerQuestionKind.PayFromHomeBank) return
        if (favor < 1) this.flow.clearFrom('homeBankPay')
        else this.flow.set('homeBankPay', favor)
    }

    chooseFloorWith(playerId: string | undefined): void {
        if (playerId === undefined) this.flow.clearFrom('floorWith')
        else if (this.floorCandidates.includes(playerId)) this.flow.set('floorWith', playerId)
    }

    setFloorTerms(terms: ExchangePicks): void {
        if (this.floorWith) this.flow.set('floorTerms', terms)
    }

    /** A tap on another player's chip rings them; their tiles start with none chosen. */
    chooseTakeTarget(playerId: string): void {
        if (this.takeTargets.includes(playerId) && playerId !== this.takeTarget)
            this.flow.set('takeTarget', playerId)
    }

    /** A tap on a tile rings it; a tap on another moves the ring. */
    chooseTakePrize(index: number): void {
        if (index < this.takePrizes.length) this.flow.set('takePrize', index)
    }

    chooseConspiracyDiscard(cardId: string | undefined): void {
        if (cardId === undefined) this.flow.clearFrom('conspiracyDiscard')
        else if (this.conspiracyDiscards.includes(cardId))
            this.flow.set('conspiracyDiscard', cardId)
    }

    chooseVisionDiscard(cardId: string | undefined): void {
        if (cardId === undefined) this.flow.clearFrom('visionDiscard')
        else if (this.visionDiscards.includes(cardId)) this.flow.set('visionDiscard', cardId)
    }

    chooseInstead(cardId: string | undefined): void {
        if (cardId === undefined) this.flow.clearFrom('instead')
        else this.flow.set('instead', cardId)
    }

    toggleAdviserDiscard(cardId: string): void {
        if (!this.adviserDiscardChoices.includes(cardId)) return
        const picked = this.adviserDiscardsThatMayGo(
            togglePick(this.adviserDiscards, cardId, this.adviserDiscardCount)
        )
        if (picked.length === 0) this.flow.clearFrom('adviserDiscards')
        else this.flow.set('adviserDiscards', picked)
    }

    tapStack(cardId: string): void {
        if (!this.stackCards.includes(cardId) || this.stackTapped.includes(cardId)) return
        this.flow.set('stackOrder', [...this.stackTapped, cardId])
    }

    hasManualSelection(): boolean {
        return this.flow.hasManualSelection()
    }

    back(): boolean {
        const tapped = this.flow.value('stackOrder') ?? []
        if (tapped.length > 1) {
            this.flow.set('stackOrder', tapped.slice(0, -1))
            return true
        }
        return this.flow.back() !== undefined
    }

    reset(): void {
        this.flow.reset()
    }
}
