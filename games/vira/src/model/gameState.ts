import {
    assert,
    assertExists,
    GameState,
    HydratableGameState,
    HydratedRoundManager,
    HydratedTurnManager,
    PrngState,
    RoundManager,
    shuffle,
    Visibility,
    type GameResult,
    type RandomFunction
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { MachineState } from '../definition/states.js'
import {
    CardIdSchema,
    Deck,
    Suit,
    SuitCategory,
    SuitSchema,
    inTrumpOrder,
    suitCategory,
    suitOf
} from '../components/cards.js'
import {
    bidValue,
    Contract,
    ContractBid,
    Exposure,
    mayPlayGaskMisar,
    offeredBids,
    playedDefinition,
    sameBid,
    StockUse,
    definitionOf,
    trumpsAllowed,
    type ContractDefinition
} from '../components/contracts.js'
import { Auction, AuctionRules, newAuction } from './auction.js'
import { lowGuards, lowGuardSuits } from './lowGuards.js'
import {
    isOutcomeSettled,
    Outcome,
    outcomeOf,
    PinnarPerBet,
    pinnarRate,
    poolShares,
    settle,
    Settlement,
    surrenderOutcome
} from './payments.js'
import { HydratedViraPlayerState, ViraPlayerState } from './playerState.js'
import { ThiefPass, ThiefPenalty, thiefPasses, thiefPenalty } from './thiefPass.js'
import { CompletedTrick, legalPlays, Trick, trickWinner } from './tricks.js'

// Pagat: a packet of 4 to each player, then three rounds of 3.
const Packets: readonly number[] = [4, 3, 3, 3]
export const HandSize = 13

export type PinnarChange = Type.Static<typeof PinnarChange>
export const PinnarChange = Type.Object({
    playerId: Type.String(),
    pinnar: Type.Integer()
})

// One line of the score sheet.
export type HandRecord = Type.Static<typeof HandRecord>
export const HandRecord = Type.Object({
    deal: Type.Integer({ minimum: 1 }),
    dealerId: Type.String(),
    // Its suit was Preference this hand.
    preferenceCard: CardIdSchema,
    declarerId: Type.String(),
    bid: ContractBid,
    trump: Type.Optional(SuitSchema),
    // A gask played as a misär.
    gaskMisar: Type.Boolean(),
    declarerTricks: Type.Integer({ minimum: 0 }),
    // Play stops once no further trick can change the payment.
    tricksPlayed: Type.Integer({ minimum: 0 }),
    surrendered: Type.Boolean(),
    secondExchange: Type.Boolean(),
    settlement: Settlement,
    // Betar each player put into the pool before the declarer could take their winnings.
    antes: Type.Integer({ minimum: 0 }),
    // Who passed a won gök without the low guards it called for, once they pay for it. When both
    // opponents did, neither pays, and nobody is told (a ruling), so the record names no one.
    thiefPasses: Type.Array(ThiefPass),
    thiefPenalty: Type.Optional(ThiefPenalty),
    // What the hand did to each balance, omköp, antes and a thief's penalty included.
    changes: Type.Array(PinnarChange),
    pool: Type.Integer({ minimum: 0 })
})

export type HandResult = Type.Static<typeof HandResult>
export const HandResult = Type.Object({
    record: HandRecord,
    // Pagat: cards left in the stock stay unseen until after the play.
    unusedStock: Type.Array(CardIdSchema),
    // After the last deal: the pinnar each player takes from the pool.
    poolShares: Type.Optional(Type.Array(PinnarChange))
})

export type ViraGameState = Type.Static<typeof ViraGameState>
export const ViraGameState = Type.Object({
    ...Type.Omit(GameState, ['players', 'machineState']).properties,
    players: Type.Array(ViraPlayerState),
    machineState: Type.Enum(MachineState),
    roundManager: RoundManager,
    totalDeals: Type.Integer({ minimum: 1 }),
    // Whether the game was set up to offer tringel 9.
    tringel: Type.Boolean(),
    dealerId: Type.String(),
    // Its suit is Preference this hand.
    preferenceCard: CardIdSchema,
    stock: Visibility.protect(Type.Array(CardIdSchema), { policy: Visibility.Policy.HostOnly }),
    stockCount: Type.Integer({ minimum: 0 }),
    // Betar in the pool.
    pool: Type.Integer({ minimum: 0 }),
    auction: Auction,
    declarerId: Type.Optional(Type.String()),
    bid: Type.Optional(ContractBid),
    trump: Type.Optional(SuitSchema),
    // The declarer of a gask chose to play it as a misär.
    gaskMisar: Type.Boolean(),
    // Turné, vingel, tringel: the top cards of the stock, turned face up for trumps until drawn.
    turned: Type.Array(CardIdSchema),
    // How many times the declarer has exchanged with the stock: omköp is the second.
    declarerExchanges: Type.Integer({ minimum: 0 }),
    // The pinnar the declarer paid each opponent before omköp or turning again.
    omkopPinnar: Type.Integer({ minimum: 0 }),
    // Opponents who have had their turn to exchange.
    exchangedIds: Type.Array(Type.String()),
    // The declarer whose hand lies face up.
    shownHandId: Type.Optional(Type.String()),
    surrendered: Type.Boolean(),
    trick: Type.Optional(Trick),
    tricks: Type.Array(CompletedTrick)
})

export const ViraGameStateValidator = Compile(ViraGameState)
export const ViraProjectedState = Visibility.createProjectionSchema(ViraGameState)
export type ViraProjectedState = Type.Static<typeof ViraProjectedState>
const ViraProjectedStateValidator = Compile(ViraProjectedState)

export class HydratedViraGameState
    extends HydratableGameState<typeof ViraProjectedState, HydratedViraPlayerState>
    implements ViraProjectedState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedViraPlayerState[]
    declare turnManager: HydratedTurnManager
    declare roundManager: HydratedRoundManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare totalDeals: number
    declare tringel: boolean
    declare dealerId: string
    declare preferenceCard: string
    declare stock?: string[]
    declare stockCount: number
    declare pool: number
    declare auction: Auction
    declare declarerId?: string
    declare bid?: ContractBid
    declare trump?: Suit
    declare gaskMisar: boolean
    declare turned: string[]
    declare declarerExchanges: number
    declare omkopPinnar: number
    declare exchangedIds: string[]
    declare shownHandId?: string
    declare surrendered: boolean
    declare trick?: Trick
    declare tricks: CompletedTrick[]

    constructor(data: ViraProjectedState) {
        super(data, ViraProjectedStateValidator)
        this.players = data.players.map((player) => new HydratedViraPlayerState(player))
        this.roundManager = new HydratedRoundManager(data.roundManager)
    }

    player(playerId: string): HydratedViraPlayerState {
        return this.getPlayerState(playerId)
    }

    // Play runs clockwise in turn order, so the player after the dealer is on the dealer's left.
    forehandId(): string {
        return this.turnManager.nextPlayer(this.dealerId)
    }

    // The players from Forehand clockwise.
    seats(): string[] {
        const order = this.turnManager.turnOrder
        const start = order.indexOf(this.forehandId())
        return [...order.slice(start), ...order.slice(0, start)]
    }

    beginTurn(playerId: string) {
        this.turnManager.startTurn(playerId, this.actionCount)
        this.activePlayerIds = [playerId]
    }

    finishTurn() {
        this.turnManager.endTurn(this.actionCount)
        this.activePlayerIds = []
    }

    // Each player puts one bet into the pool.
    private ante() {
        for (const player of this.players) {
            player.balance -= PinnarPerBet
        }
        this.pool += this.players.length
    }

    dealHand(random: RandomFunction) {
        const deck = Deck.map((card) => card.id)
        shuffle(deck, random)
        const sparePack = Deck.map((card) => card.id)
        shuffle(sparePack, random)
        const [preferenceCard] = sparePack
        assertExists(preferenceCard, 'The spare pack has cards')
        this.preferenceCard = preferenceCard

        for (const player of this.players) {
            player.clearCards()
        }
        const seats = this.seats()
        let next = 0
        for (const packet of Packets) {
            for (const seat of seats) {
                this.player(seat).takeIntoHand(deck.slice(next, next + packet))
                next += packet
            }
        }
        this.stock = deck.slice(next)
        this.stockCount = this.stock.length

        this.auction = newAuction()
        this.declarerId = undefined
        this.bid = undefined
        this.trump = undefined
        this.gaskMisar = false
        this.turned = []
        this.declarerExchanges = 0
        this.omkopPinnar = 0
        this.exchangedIds = []
        this.shownHandId = undefined
        this.surrendered = false
        this.trick = undefined
        this.tricks = []
        this.roundManager.startRound(this.actionCount)
    }

    nextDealer() {
        this.dealerId = this.forehandId()
    }

    dealNumber(): number {
        return this.roundManager.series.length
    }

    isLastDeal(): boolean {
        return this.dealNumber() >= this.totalDeals
    }

    preference(): Suit {
        return suitOf(this.preferenceCard)
    }

    offeredBids(): ContractBid[] {
        return offeredBids({ tringel: this.tringel })
    }

    auctionRules(): AuctionRules {
        return new AuctionRules(
            this.auction,
            this.seats(),
            this.offeredBids(),
            this.turnManager.currentTurn()?.playerId
        )
    }

    // Forehand opens; then the turn goes clockwise round the players who have not passed.
    nextBidder(): string {
        if (this.auction.high === undefined) {
            return this.forehandId()
        }
        const last = this.turnManager.lastPlayer()
        assertExists(last, 'Someone has bid')
        return this.turnManager.nextPlayer(
            last,
            (playerId) => !this.auction.passedIds.includes(playerId)
        )
    }

    pass(playerId: string) {
        this.auctionRules().pass(playerId, () => lowGuardSuits(this.player(playerId).knownHand()))
    }

    // Over a gök: the suits with a low guard the player should hold to pass, and those they hold.
    lowGuardsToPass(
        playerId: string
    ): { needed: number; held: number; guards: string[][] } | undefined {
        const needed = this.auctionRules().lowGuardsNeeded(playerId)
        if (needed === undefined) {
            return undefined
        }
        const guards = lowGuards(this.player(playerId).knownHand())
        return { needed, held: guards.length, guards }
    }

    closeAuction() {
        const { playerId, bid } = this.auctionRules().winner()
        this.declarerId = playerId
        this.bid = { ...bid }
    }

    currentDeclarerId(): string {
        assertExists(this.declarerId, 'No declarer yet')
        return this.declarerId
    }

    currentBid(): ContractBid {
        assertExists(this.bid, 'No contract yet')
        return this.bid
    }

    definition(): ContractDefinition {
        return playedDefinition(this.currentBid().contract, this.gaskMisar)
    }

    isGask(): boolean {
        return this.definition().keep !== undefined
    }

    // Gallardo: a won solo, köpmisär or gask may be upgraded to any higher contract of its type.
    // The bid won is among the choices, to keep it.
    upgrades(): ContractBid[] {
        const type = this.definition().upgrade
        if (type === undefined) {
            return []
        }
        const value = bidValue(this.currentBid())
        return this.offeredBids().filter(
            (bid) => definitionOf(bid.contract).upgrade === type && bidValue(bid) >= value
        )
    }

    mayUpgrade(): boolean {
        return this.upgrades().length > 1
    }

    upgrade(playerId: string, bid: ContractBid) {
        assert(this.isDeclarer(playerId), `${playerId} is not the declarer`)
        assert(
            this.upgrades().some((upgrade) => sameBid(upgrade, bid)),
            `${bid.contract} is not an upgrade`
        )
        this.bid = bid
    }

    isDeclarer(playerId: string): boolean {
        return playerId === this.declarerId
    }

    // From the declarer's left, the order the opponents exchange in.
    opponentIds(): string[] {
        const declarerId = this.currentDeclarerId()
        const left = this.turnManager.nextPlayer(declarerId)
        return [left, this.turnManager.nextPlayer(left)]
    }

    // Turné, vingel, tringel: trumps come from the cards turned up for them.
    turnsForTrumps(): boolean {
        return this.definition().stock === StockUse.Turn
    }

    trumpChoices(): Suit[] {
        if (this.turnsForTrumps()) {
            return inTrumpOrder(this.turned.map(suitOf), this.preference())
        }
        const colour = this.currentBid().colour
        assertExists(colour, 'Only a suit contract has trumps')
        return trumpsAllowed(colour, this.preference())
    }

    // A bid in Preference leaves the declarer nothing to choose: the game names Preference itself.
    soleTrump(): Suit | undefined {
        const choices = this.trumpChoices()
        return choices.length === 1 ? choices[0] : undefined
    }

    nameTrump(playerId: string, suit: Suit) {
        assert(this.isDeclarer(playerId), `${playerId} is not the declarer`)
        assert(this.trump === undefined, 'Trumps are already named')
        assert(this.trumpChoices().includes(suit), `${suit} may not be trumps`)
        this.trump = suit
    }

    // The cards of their hand the declarer keeps before taking the whole stock: the bid's number
    // in gask, all of them in vira and gök.
    keeps(): number {
        return this.definition().keep ?? HandSize
    }

    // Gask 1 to 6: the declarer chooses the cards to keep, and discards the rest.
    choosesCardsToKeep(): boolean {
        return this.beforeTakingStock() && this.keeps() > 0 && this.discardsDue() > 0
    }

    private beforeTakingStock(): boolean {
        return this.definition().stock === StockUse.WholeStock && this.stockCount > 0
    }

    // Vira, gask and gök: the declarer picks up the whole stock. In gask 0 they keep nothing, so
    // their whole hand is discarded first. Returns the declarer, and whether they did so.
    takeStock(): { declarerId: string; discardedHand: boolean } {
        const declarerId = this.currentDeclarerId()
        const declarer = this.player(declarerId)
        const discardedHand = this.keeps() === 0
        if (discardedHand) {
            declarer.discard([...declarer.knownHand()])
        }
        assert(declarer.handCount === this.keeps(), `Keep ${this.keeps()} cards`)
        declarer.takeIntoHand(this.knownStock())
        this.stock = []
        this.stockCount = 0
        return { declarerId, discardedHand }
    }

    // In gask, trumps are named or misär declared once the stock is taken; in vira after discarding.
    hasChosenGoal(): boolean {
        return this.definition().kind === 'misar' || this.trump !== undefined
    }

    mayDeclareMisar(): boolean {
        return this.isGask() && !this.hasChosenGoal() && mayPlayGaskMisar(this.currentBid())
    }

    declareMisar(playerId: string) {
        assert(this.isDeclarer(playerId), `${playerId} is not the declarer`)
        assert(this.mayDeclareMisar(), 'The declarer may not play a misär')
        this.gaskMisar = true
    }

    // Turné, vingel, tringel: the top 1, 2 or 3 cards of the stock are turned face up. Returns them.
    turnCards(): string[] {
        const count = this.turnedCount()
        assert(count > 0, 'Only turné, vingel and tringel turn cards')
        this.turned = this.knownStock().slice(0, count)
        return [...this.turned]
    }

    private turnedCount(): number {
        const definition = this.definition()
        return definition.kind === 'suit' ? (definition.turned ?? 0) : 0
    }

    // Pagat: turning again needs one more card in the stock than are turned.
    mayTurnAgain(): boolean {
        return (
            this.turnsForTrumps() &&
            this.declarerExchanges === 1 &&
            this.stockCount > this.turnedCount()
        )
    }

    // Before turning again the declarer pays each opponent as for a simple loss in the first
    // trumps, then names trumps afresh. Returns the pinnar paid each opponent.
    turnAgain(playerId: string): number {
        assert(this.isDeclarer(playerId), `${playerId} is not the declarer`)
        assert(this.mayTurnAgain(), 'The declarer may not turn again')
        const pinnar = this.omkopRate()
        this.payOpponents(-pinnar)
        this.omkopPinnar = pinnar
        this.trump = undefined
        return pinnar
    }

    // The cards the declarer plays with.
    declarerHandSize(): number {
        const definition = this.definition()
        return definition.kind === 'misar' ? definition.cards : HandSize
    }

    // Down to the cards kept before taking the stock in gask; otherwise down to the declarer's
    // playing hand: 13 after picking up the stock, 11 or 12 in a misär of that size.
    discardsDue(): number {
        const target = this.beforeTakingStock() ? this.keeps() : this.declarerHandSize()
        return this.player(this.currentDeclarerId()).handCount - target
    }

    // Returns the number of cards kept, when choosing them before taking the stock.
    discard(playerId: string, cardIds: readonly string[]): { kept?: number } {
        assert(this.isDeclarer(playerId), `${playerId} is not the declarer`)
        assert(cardIds.length === this.discardsDue(), `Discard ${this.discardsDue()} cards`)
        this.player(playerId).discard(cardIds)
        return this.beforeTakingStock() ? { kept: this.keeps() } : {}
    }

    // The declarer exchanges in begär, the spel and köpmisär, and exchanges again (omköp) while
    // the stock holds enough. Turné, vingel and tringel exchange after turning cards.
    mayDeclarerExchange(): boolean {
        if (this.turnsForTrumps()) {
            return this.turned.length > 0
        }
        return (
            this.definition().stock === StockUse.Purchase &&
            this.declarerExchanges < 2 &&
            (this.declarerExchanges === 0 ||
                this.stockCount >= Math.max(1, this.exchangeLimits(this.currentDeclarerId()).min))
        )
    }

    // An opponent exchanges up to what is left. The declarer exchanges any number, at least one in
    // omköp; exactly the bid's number in köpmisär; at least as many as were turned in turné,
    // vingel and tringel.
    exchangeLimits(playerId: string): { min: number; max: number } {
        const max = this.stockCount
        if (!this.isDeclarer(playerId)) {
            return { min: 0, max }
        }
        const definition = this.definition()
        if (definition.kind === 'misar' && definition.buy !== undefined) {
            return { min: definition.buy, max: definition.buy }
        }
        if (definition.stock === StockUse.Turn) {
            return { min: this.turnedCount(), max }
        }
        return { min: this.declarerExchanges === 1 ? 1 : 0, max }
    }

    // Returns the cards drawn, and before omköp the pinnar the declarer pays each opponent.
    exchange(
        playerId: string,
        cardIds: readonly string[]
    ): { drawn: string[]; omkopPinnar?: number } {
        const { min, max } = this.exchangeLimits(playerId)
        assert(
            cardIds.length >= min && cardIds.length <= max,
            `Exchange between ${min} and ${max} cards`
        )
        let omkopPinnar: number | undefined
        if (this.isDeclarer(playerId)) {
            assert(this.mayDeclarerExchange(), 'The declarer may not exchange')
            if (this.declarerExchanges === 1 && this.definition().stock === StockUse.Purchase) {
                omkopPinnar = this.omkopRate()
                this.payOpponents(-omkopPinnar)
                this.omkopPinnar = omkopPinnar
            }
            this.declarerExchanges += 1
            this.turned = []
        } else {
            assert(playerId === this.nextExchangerId(), `${playerId} may not exchange now`)
            this.exchangedIds.push(playerId)
        }
        const player = this.player(playerId)
        player.discard(cardIds)
        const stock = this.knownStock()
        const drawn = stock.splice(0, cardIds.length)
        this.stockCount = stock.length
        player.takeIntoHand(drawn)
        return omkopPinnar === undefined ? { drawn } : { drawn, omkopPinnar }
    }

    // The opponents exchange only when the declarer leaves them part of the stock.
    nextExchangerId(): string | undefined {
        if (this.definition().stock === StockUse.WholeStock || this.stockCount === 0) {
            return undefined
        }
        return this.opponentIds().find((playerId) => !this.exchangedIds.includes(playerId))
    }

    exposure(): Exposure {
        const definition = this.definition()
        return definition.kind === 'misar' ? definition.exposure : Exposure.Closed
    }

    // Returns the declarer, and the cards laid face up.
    showDeclarerHand(): { declarerId: string; cardIds: string[] } {
        const declarerId = this.currentDeclarerId()
        this.shownHandId = declarerId
        return { declarerId, cardIds: [...this.player(declarerId).knownHand()] }
    }

    surrenderSettlement(): Settlement {
        return this.settlementFor(surrenderOutcome(this.definition()))
    }

    // Before omköp the declarer pays each opponent as for a simple loss in the trumps named.
    omkopRate(): number {
        return pinnarRate(this.definition(), this.settlementCategory())
    }

    surrender(playerId: string) {
        assert(this.isDeclarer(playerId), `${playerId} is not the declarer`)
        this.surrendered = true
        this.trick = undefined
    }

    startPlay() {
        this.trick = { leaderId: this.forehandId(), plays: [] }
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
        return legalPlays(this.player(playerId).knownHand(), this.currentTrick().plays)
    }

    // Returns the trick's winner once it is complete.
    playCard(playerId: string, cardId: string): { trickWinnerId?: string } {
        assert(this.legalPlays(playerId).includes(cardId), `${playerId} cannot play ${cardId}`)
        const trick = this.currentTrick()
        this.player(playerId).removeFromHand(cardId)
        trick.plays.push({ playerId, cardId })
        if (trick.plays.length < this.players.length) {
            return {}
        }
        const winnerId = trickWinner(trick.plays, this.trump)
        this.tricks.push({ plays: trick.plays, winnerId })
        this.trick = this.isHandOver() ? undefined : { leaderId: winnerId, plays: [] }
        return { trickWinnerId: winnerId }
    }

    declarerTricks(): number {
        return this.tricks.filter((trick) => trick.winnerId === this.declarerId).length
    }

    isHandOver(): boolean {
        if (this.surrendered) {
            return true
        }
        const tricksLeft = this.declarerHandSize() - this.tricks.length
        return isOutcomeSettled(this.definition(), this.declarerTricks(), tricksLeft)
    }

    endHand(): HandResult {
        assert(this.isHandOver(), 'The hand is not over')
        const declarerId = this.currentDeclarerId()
        const bid = this.currentBid()
        const definition = this.definition()
        const before = this.balances()
        const settlement = this.surrendered
            ? this.surrenderSettlement()
            : this.settlementFor(outcomeOf(definition, this.declarerTricks()))
        const antes = this.payPool(settlement.poolBetar)
        this.payOpponents(settlement.pinnarPerOpponent)
        const thieves = this.isGokWon(settlement) ? thiefPasses(this.auction.gokPasses) : []
        const penalty = thiefPenalty(thieves, this.opponentIds())
        if (penalty !== undefined) {
            this.player(penalty.thiefId).balance -= penalty.pinnar
            this.player(penalty.partnerId).balance += penalty.pinnar
        }
        const record: HandRecord = {
            deal: this.dealNumber(),
            dealerId: this.dealerId,
            preferenceCard: this.preferenceCard,
            declarerId,
            bid,
            ...(this.trump === undefined ? {} : { trump: this.trump }),
            gaskMisar: this.gaskMisar,
            declarerTricks: this.declarerTricks(),
            tricksPlayed: this.tricks.length,
            surrendered: this.surrendered,
            secondExchange: this.declarerExchanges === 2,
            settlement,
            antes,
            thiefPasses: penalty === undefined ? [] : thieves,
            ...(penalty === undefined ? {} : { thiefPenalty: penalty }),
            changes: this.players.map((player) => ({
                playerId: player.playerId,
                pinnar:
                    player.balance -
                    (before.get(player.playerId) ?? 0) +
                    this.omkopChange(player.playerId)
            })),
            pool: this.pool
        }
        const unusedStock = this.knownStock().splice(0)
        this.stockCount = 0
        this.roundManager.endRound(this.actionCount)
        return {
            record,
            unusedStock,
            ...(this.isLastDeal() ? { poolShares: this.sharePool() } : {})
        }
    }

    private isGokWon(settlement: Settlement): boolean {
        return (
            this.currentBid().contract === Contract.Gok &&
            !this.surrendered &&
            settlement.outcome === Outcome.Won
        )
    }

    leadingPlayerIds(): string[] {
        const best = Math.max(...this.players.map((player) => player.balance))
        return this.players
            .filter((player) => player.balance === best)
            .map((player) => player.playerId)
    }

    // What paying for omköp or a second turn did to a player's balance earlier in the hand.
    private omkopChange(playerId: string): number {
        const rate = this.omkopPinnar
        return this.isDeclarer(playerId) ? -rate * this.opponentIds().length : rate
    }

    private knownStock(): string[] {
        assertExists(this.stock, 'The stock is hidden')
        return this.stock
    }

    private balances(): Map<string, number> {
        return new Map(this.players.map((player) => [player.playerId, player.balance]))
    }

    private trumpCategory(): SuitCategory {
        assertExists(this.trump, 'Trumps are named')
        return suitCategory(this.trump, this.preference())
    }

    private settlementFor(outcome: Outcome): Settlement {
        return settle(
            this.definition(),
            outcome,
            this.settlementCategory(),
            this.declarerExchanges === 2
        )
    }

    // Gallardo: the pinnar are those of the trumps named, whether the contract is won, lost or
    // surrendered; misär pays its one rate.
    private settlementCategory(): SuitCategory {
        return this.definition().kind === 'misar' ? SuitCategory.Common : this.trumpCategory()
    }

    // Each opponent pays the declarer `pinnar`; a negative amount the declarer pays each opponent.
    private payOpponents(pinnar: number) {
        const declarer = this.player(this.currentDeclarerId())
        for (const opponentId of this.opponentIds()) {
            this.player(opponentId).balance -= pinnar
            declarer.balance += pinnar
        }
    }

    // The declarer takes `betar` from the pool, or pays them in when negative. Helmfrid: when the
    // pool cannot pay a winner, everyone antes again first. Returns the number of antes.
    private payPool(betar: number): number {
        let antes = 0
        while (this.pool < betar) {
            this.ante()
            antes += 1
        }
        this.pool -= betar
        this.player(this.currentDeclarerId()).balance += betar * PinnarPerBet
        return antes
    }

    private sharePool(): { playerId: string; pinnar: number }[] {
        const shares = poolShares(
            this.pool,
            this.seats().map((playerId) => ({
                playerId,
                balance: this.player(playerId).balance
            }))
        )
        this.pool = 0
        return this.players.map((player) => {
            const pinnar = shares[player.playerId] ?? 0
            player.balance += pinnar
            return { playerId: player.playerId, pinnar }
        })
    }
}
