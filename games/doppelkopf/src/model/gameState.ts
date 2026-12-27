import {
    assert,
    assertExists,
    GameResult,
    GameState,
    HydratableGameState,
    HydratedRoundManager,
    HydratedTurnManager,
    PrngState,
    RoundManager,
    shuffle,
    Visibility,
    type RandomFunction
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import type { ForceAnnouncementResult } from '../actions/forceAnnouncement.js'
import { card, deckOf, isCard, isClubQueen, Rank, Suit } from '../components/cards.js'
import { Contract, GameKind, isSolo, Solos, type Reservation } from '../components/gameKinds.js'
import {
    hyperschweinRank,
    isTrump,
    NormalRanking,
    Pig,
    rankingOf,
    type Ranking
} from '../components/ranking.js'
import { Variants } from '../definition/config.js'
import { MachineState } from '../definition/states.js'
import { Announcement, availableCalls, Call, Side, SideSchema } from './announcements.js'
import { scoreHand, ScoreChanges, ScoreItem, SideTotals, trickPoints } from './handScoring.js'
import { DoppelkopfPlayerState, HydratedDoppelkopfPlayerState, Said } from './playerState.js'
import { CompletedTrick, legalPlays, Trick, winningPlay } from './tricks.js'

const HochzeitTricks = 3
const ArmutTrumps = 3
const ArmutCards = 3
const FiveNines = 5
const ForcingPoints = 30

// TSR 4.1.5 with the house reservations: Neu geben, compulsory solo, solo, Armut, Hochzeit.
function reservationRank({ kind, compulsory }: Contract): number {
    if (kind === GameKind.NeuGeben) {
        return 5
    }
    if (compulsory) {
        return 4
    }
    if (isSolo(kind)) {
        return 3
    }
    return kind === GameKind.Armut ? 2 : 1
}

function sameCards(cardIds: readonly string[], count: number, hand: readonly string[]): boolean {
    return (
        cardIds.length === count &&
        new Set(cardIds).size === count &&
        cardIds.every((cardId) => hand.includes(cardId))
    )
}

export type HandResult = Type.Static<typeof HandResult>
export const HandResult = Type.Object({
    contract: Contract,
    rePlayerIds: Type.Array(Type.String()),
    // One player against three.
    solo: Type.Boolean(),
    points: SideTotals,
    tricks: SideTotals,
    // Absent when neither side reached its goal.
    winner: Type.Optional(SideSchema),
    items: Type.Array(ScoreItem),
    // The game's value to each Re player, before a soloist's share.
    value: Type.Integer(),
    announcements: Type.Array(Announcement),
    scoreChanges: ScoreChanges
})

export type DoppelkopfGameState = Type.Static<typeof DoppelkopfGameState>
export const DoppelkopfGameState = Type.Object({
    ...Type.Omit(GameState, ['players', 'machineState']).properties,
    players: Type.Array(DoppelkopfPlayerState),
    machineState: Type.Enum(MachineState),
    roundManager: RoundManager,
    variants: Variants,
    totalDeals: Type.Integer({ minimum: 1 }),
    dealerId: Type.String(),
    // The players who have yet to play their compulsory solo.
    owedSolos: Type.Array(Type.String()),
    // Absent until every reservation is in.
    contract: Type.Optional(Contract),
    // Who declined an Armut, in the order asked.
    armutDeclined: Type.Array(Type.String()),
    // Who declared Schweine and Hyperschweine this hand.
    schweine: Type.Optional(Type.String()),
    hyperschweine: Type.Optional(Type.String()),
    // The hand in play is dealt again by the same dealer, and doesn't count.
    dealAgain: Type.Optional(Type.Literal(true)),
    // The deals the table has seen, a hand dealt again included: it tells one deal from the next.
    dealCount: Type.Integer({ minimum: 1 }),
    announcements: Type.Array(Announcement),
    trick: Type.Optional(Trick),
    tricks: Type.Array(CompletedTrick)
})

export const DoppelkopfGameStateValidator = Compile(DoppelkopfGameState)
export const DoppelkopfProjectedState = Visibility.createProjectionSchema(DoppelkopfGameState)
export type DoppelkopfProjectedState = Type.Static<typeof DoppelkopfProjectedState>
const DoppelkopfProjectedStateValidator = Compile(DoppelkopfProjectedState)

export class HydratedDoppelkopfGameState
    extends HydratableGameState<typeof DoppelkopfProjectedState, HydratedDoppelkopfPlayerState>
    implements DoppelkopfProjectedState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedDoppelkopfPlayerState[]
    declare turnManager: HydratedTurnManager
    declare roundManager: HydratedRoundManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare variants: Variants
    declare totalDeals: number
    declare dealerId: string
    declare owedSolos: string[]
    declare contract?: Contract
    declare armutDeclined: string[]
    declare schweine?: string
    declare hyperschweine?: string
    declare dealAgain?: true
    declare dealCount: number
    declare announcements: Announcement[]
    declare trick?: Trick
    declare tricks: CompletedTrick[]

    constructor(data: DoppelkopfProjectedState) {
        super(data, DoppelkopfProjectedStateValidator)
        this.players = data.players.map((player) => new HydratedDoppelkopfPlayerState(player))
        this.roundManager = new HydratedRoundManager(data.roundManager)
    }

    player(playerId: string): HydratedDoppelkopfPlayerState {
        return this.getPlayerState(playerId)
    }

    // The player on dealer's left; play goes in turn order.
    forehandId(): string {
        return this.turnManager.nextPlayer(this.dealerId)
    }

    // Everyone in turn order from Forehand.
    seats(): string[] {
        const order = this.turnManager.turnOrder
        const start = order.indexOf(this.forehandId())
        return [...order.slice(start), ...order.slice(0, start)]
    }

    // An announcement is made inside another player's turn, which goes on.
    continueTurn(playerId: string) {
        if (this.turnManager.currentTurn()?.playerId === playerId) {
            return
        }
        this.turnManager.startTurn(playerId, this.actionCount)
        this.activePlayerIds = [playerId]
    }

    finishTurn() {
        this.turnManager.endTurn(this.actionCount)
        this.activePlayerIds = []
    }

    // Dealing

    handSize(): number {
        return deckOf(this.variants.withoutNines).length / this.players.length
    }

    dealHand(random: RandomFunction) {
        const again = this.dealAgain === true
        delete this.dealAgain
        const deck = deckOf(this.variants.withoutNines).map((card) => card.id)
        shuffle(deck, random)
        const size = this.handSize()
        this.seats().forEach((playerId, seat) =>
            this.player(playerId).deal(deck.slice(seat * size, (seat + 1) * size))
        )
        this.announcements = []
        this.contract = undefined
        this.armutDeclined = []
        delete this.schweine
        delete this.hyperschweine
        this.trick = undefined
        this.tricks = []
        if (!again) {
            this.roundManager.startRound(this.actionCount)
        }
    }

    nines(playerId: string): string[] {
        return this.player(playerId)
            .knownHand()
            .filter((cardId) => card(cardId).rank === Rank.Nine)
    }

    // House rule: a hand of five nines or more is dealt again.
    holdsFiveNines(playerId: string): boolean {
        return this.variants.fiveNinesRedeal && this.nines(playerId).length >= FiveNines
    }

    // Who must have the hand dealt again at once: someone with five nines who may not choose
    // Armut instead. Reads every hand.
    redealsAtOnce(): string | undefined {
        return this.seats().find(
            (playerId) => this.holdsFiveNines(playerId) && !this.mayGiveArmut(playerId)
        )
    }

    // TSR 4.2.5: a compulsory solo is dealt again, unless its player was forced into it, and so is
    // a hand dealt again under the house rules.
    passDeal() {
        if (this.dealAgain) {
            return
        }
        if (!this.contract?.compulsory || this.contract.forced) {
            this.dealerId = this.forehandId()
        }
    }

    dealNumber(): number {
        return this.roundManager.series.length
    }

    isLastDeal(): boolean {
        return this.dealNumber() >= this.totalDeals
    }

    // Reservations

    // TSR 4.2.3: once as many solos are owed as hands are left, the next player to owe one plays it.
    forcedSoloistId(): string | undefined {
        const handsLeft = this.totalDeals - this.dealNumber() + 1
        return this.owedSolos.length >= handsLeft
            ? this.seats().find((playerId) => this.owedSolos.includes(playerId))
            : undefined
    }

    speakers(): string[] {
        const forced = this.forcedSoloistId()
        return forced === undefined ? this.seats() : [forced]
    }

    unspokenPlayerIds(): string[] {
        return this.speakers().filter((playerId) => !this.player(playerId).spoken)
    }

    trumpCount(playerId: string): number {
        return this.player(playerId)
            .knownHand()
            .filter((cardId) => isTrump(cardId, NormalRanking)).length
    }

    // House rule: Armut, for three trumps or fewer.
    mayGiveArmut(playerId: string): boolean {
        return (
            this.variants.armut &&
            this.forcedSoloistId() === undefined &&
            this.trumpCount(playerId) <= ArmutTrumps
        )
    }

    availableReservations(playerId: string): Reservation[] {
        const queens = this.player(playerId).knownHand().filter(isClubQueen).length
        const free = this.forcedSoloistId() === undefined
        const armut = this.mayGiveArmut(playerId)
        return [
            ...(queens === 2 && free ? [GameKind.Hochzeit as const] : []),
            ...(armut ? [GameKind.Armut as const] : []),
            ...(armut && this.holdsFiveNines(playerId) ? [GameKind.NeuGeben as const] : []),
            ...Solos
        ]
    }

    mayReserve(playerId: string, reservation: Reservation | undefined): boolean {
        if (!this.unspokenPlayerIds().includes(playerId)) {
            return false
        }
        return reservation === undefined
            ? this.forcedSoloistId() === undefined
            : this.availableReservations(playerId).includes(reservation)
    }

    reserve(playerId: string, reservation: Reservation | undefined) {
        assert(this.mayReserve(playerId, reservation), `${playerId} cannot reserve ${reservation}`)
        this.player(playerId).reserve(reservation)
    }

    answers(): { playerId: string; said: Said }[] {
        return this.speakers().map((playerId) => {
            const { said } = this.player(playerId)
            assertExists(said, `${playerId}'s answer is hidden`)
            return { playerId, said }
        })
    }

    // House rule: everyone answers at once, then the reservations are told in seat order. A player
    // names theirs only when it outranks every one named before it, so the last one named is
    // played. TSR 4.1.5: compulsory solos rank first, then other solos, then Hochzeit.
    namedReservations(): Contract[] {
        const forced = this.forcedSoloistId() !== undefined
        const named: Contract[] = []
        for (const { playerId, said } of this.answers()) {
            if (said !== Said.Vorbehalt) {
                continue
            }
            const kind = this.player(playerId).reservation
            assertExists(kind, `${playerId}'s reservation is hidden`)
            const compulsory = isSolo(kind) && this.owedSolos.includes(playerId)
            const contract: Contract = {
                kind,
                playerId,
                ...(compulsory ? { compulsory } : {}),
                ...(forced ? { forced } : {})
            }
            const best = named.at(-1)
            if (best === undefined || reservationRank(contract) > reservationRank(best)) {
                named.push(contract)
            }
        }
        return named
    }

    // A named Neu geben deals again; an Armut is passed on before play.
    settle(contract: Contract) {
        if (contract.kind === GameKind.NeuGeben) {
            this.contract = contract
            this.dealAgain = true
        } else if (contract.kind === GameKind.Armut) {
            this.contract = contract
        } else {
            this.startPlay(contract)
        }
    }

    // Armut

    armutGiverId(): string | undefined {
        return this.contract?.kind === GameKind.Armut ? this.contract.playerId : undefined
    }

    mayPassArmut(playerId: string, cardIds: readonly string[]): boolean {
        if (playerId !== this.armutGiverId() || this.player(playerId).armutCards !== undefined) {
            return false
        }
        const hand = this.player(playerId).knownHand()
        const trumps = hand.filter((cardId) => isTrump(cardId, NormalRanking))
        return (
            sameCards(cardIds, ArmutCards, hand) &&
            trumps.every((cardId) => cardIds.includes(cardId))
        )
    }

    passArmut(playerId: string, cardIds: readonly string[]) {
        assert(this.mayPassArmut(playerId, cardIds), `${playerId} cannot pass ${cardIds}`)
        this.player(playerId).passArmut(cardIds)
    }

    // The players are asked in turn from the Armut player's left, until one takes it.
    askedForArmut(): string | undefined {
        const giverId = this.armutGiverId()
        if (giverId === undefined || this.contract?.partnerId !== undefined) {
            return undefined
        }
        const others = [1, 2, 3].map((steps) =>
            Array.from({ length: steps }).reduce<string>(
                (playerId) => this.turnManager.nextPlayer(playerId),
                giverId
            )
        )
        return others.find((playerId) => !this.armutDeclined.includes(playerId))
    }

    declineArmut(playerId: string) {
        assert(playerId === this.askedForArmut(), `${playerId} is not asked to take the Armut`)
        this.armutDeclined.push(playerId)
        if (this.askedForArmut() === undefined) {
            this.dealAgain = true
        }
    }

    takeArmut(playerId: string) {
        const giverId = this.armutGiverId()
        assert(
            giverId !== undefined && this.contract && playerId === this.askedForArmut(),
            `${playerId} is not asked to take the Armut`
        )
        const giver = this.player(giverId)
        assertExists(giver.armutCards, 'The Armut cards are hidden')
        this.player(playerId).addToHand(giver.armutCards)
        delete giver.armutCards
        this.contract.partnerId = playerId
    }

    mayReturnArmut(playerId: string, cardIds: readonly string[]): boolean {
        return (
            this.armutGiverId() !== undefined &&
            this.trick === undefined &&
            playerId === this.contract?.partnerId &&
            sameCards(cardIds, ArmutCards, this.player(playerId).knownHand())
        )
    }

    returnArmut(playerId: string, cardIds: readonly string[]) {
        const giverId = this.armutGiverId()
        assert(
            giverId !== undefined && this.contract && this.mayReturnArmut(playerId, cardIds),
            `${playerId} cannot return ${cardIds}`
        )
        const taker = this.player(playerId)
        cardIds.forEach((cardId) => taker.removeFromHand(cardId))
        this.player(giverId).addToHand(cardIds)
        this.startPlay(this.contract)
    }

    // TSR 5.1.1, 4.2.2
    startPlay(contract: Contract) {
        const { playerId, compulsory } = contract
        this.contract = contract
        if (compulsory) {
            this.owedSolos = this.owedSolos.filter((owing) => owing !== playerId)
        }
        const leaderId = compulsory && playerId !== undefined ? playerId : this.forehandId()
        this.trick = { leaderId, plays: [] }
    }

    // TSR 4.4.3: the trick that settles a Hochzeit's sides, and the partner it finds, if any.
    hochzeitSettled(): { trickIndex: number; partnerId?: string } | undefined {
        if (this.contract?.kind !== GameKind.Hochzeit) {
            return undefined
        }
        const declarerId = this.contract.playerId
        const opening = this.tricks.slice(0, HochzeitTricks)
        const trickIndex = opening.findIndex((trick) => trick.winnerId !== declarerId)
        if (trickIndex >= 0) {
            return { trickIndex, partnerId: opening[trickIndex].winnerId }
        }
        return opening.length === HochzeitTricks ? { trickIndex: HochzeitTricks - 1 } : undefined
    }

    private awaitsPartner(): boolean {
        const kind = this.contract?.kind
        return (
            (kind === GameKind.Hochzeit && this.hochzeitSettled() === undefined) ||
            (kind === GameKind.Armut && this.contract?.partnerId === undefined)
        )
    }

    // Sides

    private queenPlayers(): string[] {
        return this.allPlays()
            .filter((play) => isClubQueen(play.cardId))
            .map((play) => play.playerId)
    }

    private allPlays() {
        return [...this.tricks.flatMap((trick) => trick.plays), ...(this.trick?.plays ?? [])]
    }

    // The sides a reservation gives everyone, or nothing in a normal game.
    private contractSides(): ReadonlyMap<string, Side> | undefined {
        const declarerId = this.contract?.playerId
        if (declarerId === undefined) {
            return undefined
        }
        if (this.awaitsPartner()) {
            return new Map([[declarerId, Side.Re]])
        }
        const re = [declarerId, this.hochzeitSettled()?.partnerId, this.contract?.partnerId]
        return new Map(
            this.seats().map((playerId) => [
                playerId,
                re.includes(playerId) ? Side.Re : Side.Kontra
            ])
        )
    }

    // A player's side, from the reservation or else the Queens of Clubs they were dealt; their
    // hand must be visible. A Hochzeit has yet to give some players theirs.
    sideOf(playerId: string): Side | undefined {
        const sides = this.contractSides()
        if (sides !== undefined) {
            return sides.get(playerId)
        }
        const holdsQueen =
            this.queenPlayers().includes(playerId) ||
            this.player(playerId).knownHand().some(isClubQueen)
        return holdsQueen ? Side.Re : Side.Kontra
    }

    // A player's side as everyone knows it: shown by a Queen of Clubs or an announcement, or left
    // once both Re players have shown themselves.
    publicSideOf(playerId: string): Side | undefined {
        const sides = this.contractSides()
        if (sides !== undefined) {
            return sides.get(playerId)
        }
        const queens = this.queenPlayers()
        const announced = this.announcements.find((entry) => entry.playerId === playerId)?.side
        if (queens.includes(playerId)) {
            return Side.Re
        }
        if (announced !== undefined) {
            return announced
        }
        const shownRe = new Set([
            ...queens,
            ...this.announcements
                .filter((entry) => entry.side === Side.Re)
                .map((entry) => entry.playerId)
        ])
        return queens.length === 2 || shownRe.size === 2 ? Side.Kontra : undefined
    }

    // Announcements

    // The hand size their deadlines count from: a Hochzeit's come a card later for each trick
    // before the one that settled its sides (TSR 6.4.2).
    announcingHandSize(): number {
        return this.handSize() - (this.hochzeitSettled()?.trickIndex ?? 0)
    }

    availableCalls(playerId: string): Call[] {
        if (this.trick === undefined || this.awaitsPartner()) {
            return []
        }
        const side = this.sideOf(playerId)
        assertExists(side, `${playerId} is on neither side`)
        return availableCalls(this.announcements, {
            side,
            cardsInHand: this.player(playerId).handCount,
            handSize: this.announcingHandSize()
        })
    }

    announce(playerId: string, call: Call): Side {
        assert(this.availableCalls(playerId).includes(call), `${playerId} cannot announce ${call}`)
        const side = this.sideOf(playerId)
        assertExists(side, `${playerId} is on neither side`)
        this.announcements.push({
            playerId,
            side,
            call,
            cardsInHand: this.player(playerId).handCount
        })
        return side
    }

    // Play

    ranking(): Ranking {
        const pigs = {
            schweine: this.schweine !== undefined,
            hyperschweine: this.hyperschweine !== undefined
        }
        return rankingOf(this.contract?.kind ?? GameKind.Normal, pigs, this.variants.withoutNines)
    }

    // House rules: playing the first of two Aces of Diamonds may declare Schweine, and then the
    // first of two Nines (Kings without nines) Hyperschweine. Not in a solo, nor by a player who
    // kept a Hochzeit silent, nor once a Hochzeit is played alone; those declared before keep
    // their rank.
    declarablePig(playerId: string, cardId: string): Pig | undefined {
        const kind = this.contract?.kind
        if (kind !== GameKind.Normal && kind !== GameKind.Hochzeit && kind !== GameKind.Armut) {
            return undefined
        }
        const settled = this.hochzeitSettled()
        if (settled !== undefined && settled.partnerId === undefined) {
            return undefined
        }
        const hand = this.player(playerId).knownHand()
        const queens =
            hand.filter(isClubQueen).length +
            this.queenPlayers().filter((queenPlayer) => queenPlayer === playerId).length
        if (kind === GameKind.Normal && queens === 2) {
            return undefined
        }
        const holdsBoth = (rank: Rank) =>
            isCard(cardId, Suit.Diamonds, rank) &&
            hand.filter((held) => isCard(held, Suit.Diamonds, rank)).length === 2
        if (this.variants.schweine && this.schweine === undefined && holdsBoth(Rank.Ace)) {
            return Pig.Schweine
        }
        const hyperRank = hyperschweinRank(this.variants.withoutNines)
        if (
            this.variants.hyperschweine &&
            this.schweine !== undefined &&
            this.hyperschweine === undefined &&
            holdsBoth(hyperRank)
        ) {
            return Pig.Hyperschweine
        }
        return undefined
    }

    currentTrick(): Trick {
        assertExists(this.trick, 'No trick is in play')
        return this.trick
    }

    nextToPlay(): string {
        const trick = this.currentTrick()
        const last = trick.plays.at(-1)
        return last === undefined ? trick.leaderId : this.turnManager.nextPlayer(last.playerId)
    }

    legalPlays(playerId: string): string[] {
        if (this.trick === undefined || playerId !== this.nextToPlay()) {
            return []
        }
        return legalPlays(this.player(playerId).knownHand(), this.trick.plays, this.ranking())
    }

    // Returns the trick's winner once its fourth card is played.
    playCard(playerId: string, cardId: string, pig?: Pig): string | undefined {
        assert(this.legalPlays(playerId).includes(cardId), `${playerId} cannot play ${cardId}`)
        if (pig !== undefined) {
            assert(
                this.declarablePig(playerId, cardId) === pig,
                `${playerId} cannot declare ${pig}`
            )
            this[pig] = playerId
        }
        this.player(playerId).removeFromHand(cardId)
        const trick = this.currentTrick()
        trick.plays.push({ playerId, cardId })
        if (trick.plays.length < this.players.length) {
            return undefined
        }
        const isLastTrick = this.tricks.length === this.handSize() - 1
        const { playerId: winnerId } = winningPlay(trick.plays, {
            ranking: this.ranking(),
            secondDulleWins: this.variants.secondDulleWins && !isLastTrick
        })
        this.tricks.push({ plays: trick.plays, winnerId })
        this.trick = isLastTrick ? undefined : { leaderId: winnerId, plays: [] }
        return winnerId
    }

    // House rule: the first trick once the sides are settled, which in a Hochzeit is the one after
    // its partner trick, makes its winner's side announce if it is worth 30 or more.
    forcesAnnouncement(): boolean {
        if (!this.variants.forcedAnnouncement) {
            return false
        }
        const index =
            this.contract?.kind === GameKind.Hochzeit
                ? (this.hochzeitSettled()?.trickIndex ?? Infinity) + 1
                : 0
        const trick = this.tricks.at(-1)
        return (
            trick !== undefined &&
            this.tricks.length === index + 1 &&
            trickPoints(trick) >= ForcingPoints
        )
    }

    // Announces Re or Kontra for the winner of that trick, unless their side already has.
    forceAnnouncement(): ForceAnnouncementResult {
        const playerId = this.tricks.at(-1)?.winnerId
        assertExists(playerId, 'No trick forces an announcement')
        const side = this.sideOf(playerId)
        assertExists(side, `${playerId} is on neither side`)
        if (this.announcements.some((entry) => entry.side === side)) {
            return { playerId, announced: false }
        }
        this.announcements.push({
            playerId,
            side,
            call: Call.Side,
            cardsInHand: this.player(playerId).handCount,
            forced: true
        })
        return { playerId, announced: true, side }
    }

    isHandOver(): boolean {
        return this.tricks.length === this.handSize()
    }

    // Hand end

    endHand(): HandResult {
        assertExists(this.contract, 'A hand ends with a contract')
        const sides = this.contractSides()
        const queens = this.queenPlayers()
        const rePlayerIds = this.seats().filter((playerId) =>
            sides === undefined ? queens.includes(playerId) : sides.get(playerId) === Side.Re
        )
        const result = {
            contract: this.contract,
            rePlayerIds,
            announcements: [...this.announcements],
            ...scoreHand({
                tricks: this.tricks,
                announcements: this.announcements,
                rePlayerIds,
                playerIds: this.seats()
            })
        }
        for (const [playerId, change] of Object.entries(result.scoreChanges)) {
            this.player(playerId).score += change
        }
        this.roundManager.endRound(this.actionCount)
        return result
    }

    // End of game

    leadingPlayerIds(): string[] {
        const best = Math.max(...this.players.map((player) => player.score))
        return this.players
            .filter((player) => player.score === best)
            .map((player) => player.playerId)
    }
}
