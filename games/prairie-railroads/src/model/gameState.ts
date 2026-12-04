import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameResult,
    GameState,
    HydratableGameState,
    HydratedTurnManager,
    PassableBidding,
    PrngState,
    Visibility,
    assert,
    assertExists,
    type RandomState
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { PRAIRIE_MAP } from '../maps/maps.js'
import type { PrairieMap } from '../maps/prairieMap.js'
import type { RailroadId } from '../maps/types.js'
import { ShareAuction } from './auction.js'
import { CARD_KINDS, CARD_TOTALS, CardCounts, CardKind } from './cards.js'
import { DrawDeck, HydratedDrawDeck } from './drawDeck.js'
import {
    cityIncome,
    dividendPerShare,
    finalPayoffPerShare,
    growthIncomeGains,
    linkIncome,
    minimumBid,
    railroadIncome,
    type IncomeGain
} from './economy.js'
import { growthChoices } from './growth.js'
import { HydratedPrairiePlayerState, PrairiePlayerState } from './playerState.js'
import { INITIAL_OFFERING, SHARES_PER_RAILROAD } from './railroads.js'
import { BuiltLink, BuiltWesternBuild, RailroadState } from './railroadState.js'
import {
    DOUBLE_LINK_COST,
    LINK_COST,
    cubesLeft,
    doubleBuilds,
    freeFirstLinks,
    singleBuilds,
    trackValue,
    westernBuildBoxRefusal,
    type DoubleBuild
} from './track.js'
import { CardInPlay, Delegation, FreeBuildDue, Growth } from './turn.js'
import { westernBuildCost } from './westernBuilds.js'

export const CURRENT_PRAIRIE_REVISION = 1

export type ShareHolding = { railroadId: RailroadId; shares: number }

export type TrackBuild = { railroadId: RailroadId; linkIds: string[] }

export type ShareOffer = { railroadId: RailroadId; ownShare: boolean }

export type WesternBuildChoice = { railroadId: RailroadId; boxId: string }

export type SoleBuild = { track: TrackBuild } | { western: WesternBuildChoice }

export type PrairieGameState = Type.Static<typeof PrairieGameState>
export const PrairieGameState = Type.Object({
    ...Type.Omit(GameState, ['players', 'machineState']).properties,
    players: Type.Array(PrairiePlayerState),
    machineState: Type.Enum(MachineState),
    // The rules revision the game was created under; a game keeps its revision's rules.
    prairieRevision: Type.Number(),
    railroads: Type.Array(RailroadState),
    track: Type.Array(BuiltLink),
    westernBuilds: Type.Array(BuiltWesternBuild),
    grown: Type.Array(Type.String()),
    drawDeck: DrawDeck,
    used: CardCounts,
    cardInPlay: Type.Optional(CardInPlay),
    growth: Type.Optional(Growth),
    auction: Type.Optional(ShareAuction),
    freeBuild: Type.Optional(FreeBuildDue),
    delegation: Type.Optional(Delegation)
})

export const PrairieGameStateValidator = Compile(PrairieGameState)

// What a player or spectator receives: the Draw deck's order and the protected random cursor
// are withheld.
export const PrairieProjectedState = Visibility.createProjectionSchema(PrairieGameState)
export type PrairieProjectedState = Type.Static<typeof PrairieProjectedState>
const PrairieProjectedStateValidator = Compile(PrairieProjectedState)

export class HydratedPrairieGameState
    extends HydratableGameState<typeof PrairieProjectedState, HydratedPrairiePlayerState>
    implements PrairieProjectedState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare protectedPrng?: RandomState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedPrairiePlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare prairieRevision: number
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare railroads: RailroadState[]
    declare track: BuiltLink[]
    declare westernBuilds: BuiltWesternBuild[]
    declare grown: string[]
    declare drawDeck: HydratedDrawDeck
    declare used: CardCounts
    declare cardInPlay?: CardInPlay
    declare growth?: Growth
    declare auction?: ShareAuction
    declare freeBuild?: FreeBuildDue
    declare delegation?: Delegation

    constructor(data: PrairieProjectedState) {
        super(data, PrairieProjectedStateValidator)
        this.players = data.players.map((player) => new HydratedPrairiePlayerState(player))
        this.drawDeck = new HydratedDrawDeck(data.drawDeck)
    }

    get map(): PrairieMap {
        return PRAIRIE_MAP
    }

    railroad(railroadId: RailroadId): RailroadState {
        const railroad = this.railroads.find((candidate) => candidate.id === railroadId)
        assertExists(railroad, `Unknown railroad ${railroadId}`)
        return railroad
    }

    // A railroad opens when its first share is sold.
    isOpen(railroadId: RailroadId): boolean {
        return this.railroad(railroadId).owners.length > 0
    }

    openRailroads(): RailroadId[] {
        return this.railroads
            .map((railroad) => railroad.id)
            .filter((railroadId) => this.isOpen(railroadId))
    }

    turnPlayerId(): string {
        const playerId = this.turnManager.currentTurn()?.playerId
        assertExists(playerId, 'No turn in progress')
        return playerId
    }

    heldCardKinds(playerId: string): CardKind[] {
        const hand = this.getPlayerState(playerId).hand
        return CARD_KINDS.filter((kind) => hand[kind] > 0)
    }

    // A player with no card of their own and nothing left to draw cannot take a turn.
    canTakeTurn(playerId: string): boolean {
        return this.heldCardKinds(playerId).length > 0 || !this.drawDeck.isEmpty()
    }

    // A drawn Construct Track builds a single segment only.
    buildsSingleOnly(): boolean {
        const card = this.cardInPlay
        assertExists(card, 'No card is in play')
        return card.drawn
    }

    cityIncome(cityId: string): number {
        return cityIncome(this, cityId)
    }

    buildIncomeGain(linkId: string): number {
        return linkIncome(this, linkId)
    }

    growthIncomeGains(cityId: string): IncomeGain[] {
        return growthIncomeGains(this, cityId)
    }

    // A city grows once, raising the income of every railroad touching it.
    grow(cityId: string): IncomeGain[] {
        assert(!this.grown.includes(cityId), `${cityId} has already grown`)
        const gains = this.growthIncomeGains(cityId)
        this.grown.push(cityId)
        return gains
    }

    growthChoices(): string[] {
        return growthChoices(this)
    }

    income(railroadId: RailroadId): number {
        return railroadIncome(this, railroadId)
    }

    value(railroadId: RailroadId): number {
        return trackValue(this, railroadId)
    }

    minimumBid(railroadId: RailroadId): number {
        return minimumBid(this.value(railroadId))
    }

    sharesHeld(railroadId: RailroadId, playerId: string): number {
        return this.railroad(railroadId).owners.filter((owner) => owner === playerId).length
    }

    unsoldShares(railroadId: RailroadId): number {
        return SHARES_PER_RAILROAD - this.railroad(railroadId).owners.length
    }

    holdings(playerId: string): ShareHolding[] {
        return this.railroads
            .map((railroad) => ({
                railroadId: railroad.id,
                shares: this.sharesHeld(railroad.id, playerId)
            }))
            .filter((holding) => holding.shares > 0)
    }

    // The railroads with a share left in their treasury.
    unsoldOffers(): RailroadId[] {
        return this.openRailroads().filter((railroadId) => this.unsoldShares(railroadId) > 0)
    }

    // The railroads with the most unsold shares, from which a drawn Offer Stock must offer.
    mostUnsoldOffers(): RailroadId[] {
        const offers = this.unsoldOffers()
        const most = Math.max(...offers.map((railroadId) => this.unsoldShares(railroadId)))
        return offers.filter((railroadId) => this.unsoldShares(railroadId) === most)
    }

    // The shares the Offer Stock in play lets the player offer: a personal card any treasury
    // share or one of their own, a drawn card only a treasury share of a railroad with the most
    // unsold.
    shareOffers(playerId: string): ShareOffer[] {
        const card = this.cardInPlay
        assertExists(card, 'No card is in play')
        if (card.drawn) {
            return this.mostUnsoldOffers().map((railroadId) => ({ railroadId, ownShare: false }))
        }
        return [
            ...this.unsoldOffers().map((railroadId) => ({ railroadId, ownShare: false })),
            ...this.holdings(playerId).map(({ railroadId }) => ({ railroadId, ownShare: true }))
        ]
    }

    // Most shares, or tied for most.
    controllers(railroadId: RailroadId): string[] {
        const counts = this.players.map((player) => ({
            playerId: player.playerId,
            shares: this.sharesHeld(railroadId, player.playerId)
        }))
        const most = Math.max(...counts.map((count) => count.shares))
        return most === 0
            ? []
            : counts.filter((count) => count.shares === most).map((count) => count.playerId)
    }

    controls(railroadId: RailroadId, playerId: string): boolean {
        return this.controllers(railroadId).includes(playerId)
    }

    // The railroad whose initial auction comes next, once the previous one has opened.
    nextInitialOffering(): RailroadId | undefined {
        return INITIAL_OFFERING.find((railroadId) => !this.isOpen(railroadId))
    }

    freeFirstLinks(railroadId: RailroadId): string[] {
        return freeFirstLinks(this, railroadId)
    }

    cubesLeft(railroadId: RailroadId): number {
        return cubesLeft(this, railroadId)
    }

    singleBuilds(railroadId: RailroadId): string[] {
        return this.cubesLeft(railroadId) >= 1 && this.railroad(railroadId).treasury >= LINK_COST
            ? singleBuilds(this, railroadId)
            : []
    }

    doubleBuilds(railroadId: RailroadId): DoubleBuild[] {
        return this.cubesLeft(railroadId) >= 2 &&
            this.railroad(railroadId).treasury >= DOUBLE_LINK_COST
            ? doubleBuilds(this, railroadId)
            : []
    }

    westernBuildCost(): number {
        return westernBuildCost(this.westernBuilds.length)
    }

    // Why the railroad cannot make a Western Build at the box now, or undefined when it can.
    westernBuildRefusal(railroadId: RailroadId, boxId: string): string | undefined {
        const refusal = westernBuildBoxRefusal(this, railroadId, boxId)
        if (refusal !== undefined) {
            return refusal
        }
        if (this.cubesLeft(railroadId) < 1) {
            return 'The railroad has no track cube left'
        }
        if (this.railroad(railroadId).treasury < this.westernBuildCost()) {
            return 'The railroad cannot pay for a Western Build'
        }
        return undefined
    }

    westernBuildOptions(railroadId: RailroadId): string[] {
        return this.map.westernBuildBoxes
            .map((box) => box.id)
            .filter((boxId) => this.westernBuildRefusal(railroadId, boxId) === undefined)
    }

    // A drawn Construct Track builds a single segment only; a personal one may also make a
    // Western Build, the only build that needs no open segment.
    canBuild(railroadId: RailroadId, singleOnly: boolean): boolean {
        return (
            this.isOpen(railroadId) &&
            (this.singleBuilds(railroadId).length > 0 ||
                (!singleOnly && this.westernBuildOptions(railroadId).length > 0))
        )
    }

    buildableRailroads(singleOnly: boolean): RailroadId[] {
        return this.railroads
            .map((railroad) => railroad.id)
            .filter((railroadId) => this.canBuild(railroadId, singleOnly))
    }

    // The railroads the player may build with directly; empty when they must hand the build
    // to the controller of another railroad.
    ownBuildableRailroads(playerId: string, singleOnly: boolean): RailroadId[] {
        return this.buildableRailroads(singleOnly).filter((railroadId) =>
            this.controls(railroadId, playerId)
        )
    }

    builderRailroads(playerId: string, singleOnly: boolean): RailroadId[] {
        if (this.delegation) {
            return this.delegation.builderId === playerId ? [this.delegation.railroadId] : []
        }
        return this.ownBuildableRailroads(playerId, singleOnly)
    }

    // A Construct Track builds once its growth is settled.
    isReadyToBuild(): boolean {
        return (
            this.cardInPlay?.kind === CardKind.ConstructTrack &&
            this.growth !== undefined &&
            !this.growth.choiceOwed
        )
    }

    isDoubleBuild(railroadId: RailroadId, linkIds: readonly string[]): boolean {
        return this.doubleBuilds(railroadId).some(
            ([first, second]) => first === linkIds[0] && second === linkIds[1]
        )
    }

    // The segments the player may build now: singles, and doubles unless the card was drawn.
    trackBuilds(playerId: string): TrackBuild[] {
        const singleOnly = this.buildsSingleOnly()
        return this.builderRailroads(playerId, singleOnly).flatMap((railroadId) => [
            ...this.singleBuilds(railroadId).map((linkId) => ({ railroadId, linkIds: [linkId] })),
            ...(singleOnly
                ? []
                : this.doubleBuilds(railroadId).map((linkIds) => ({
                      railroadId,
                      linkIds: [...linkIds]
                  })))
        ])
    }

    // The Western Builds the player may make now; none with a drawn card.
    westernBuildChoices(playerId: string): WesternBuildChoice[] {
        const singleOnly = this.buildsSingleOnly()
        if (singleOnly) {
            return []
        }
        return this.builderRailroads(playerId, singleOnly).flatMap((railroadId) =>
            this.westernBuildOptions(railroadId).map((boxId) => ({ railroadId, boxId }))
        )
    }

    // The build the player must make when it is the only one open to them.
    soleBuild(playerId: string): SoleBuild | undefined {
        const builds: SoleBuild[] = [
            ...this.trackBuilds(playerId).map((build) => ({ track: build })),
            ...this.westernBuildChoices(playerId).map((build) => ({ western: build }))
        ]
        return builds.length === 1 ? builds[0] : undefined
    }

    // A player with no railroad of their own able to build picks any railroad that can, and
    // which of its controllers builds.
    delegations(): Delegation[] {
        return this.buildableRailroads(this.buildsSingleOnly()).flatMap((railroadId) =>
            this.controllers(railroadId).map((builderId) => ({ railroadId, builderId }))
        )
    }

    bidding(): PassableBidding {
        const auction = this.auction
        assertExists(auction, 'No auction in progress')
        return new PassableBidding(auction.bidding)
    }

    // Every auction starts at the railroad's minimum bid, which no build can change while the
    // auction runs; in the initial offering the railroad is still worth nothing, so $1.
    auctionMinimum(): number {
        const auction = this.auction
        assertExists(auction, 'No auction in progress')
        return this.minimumBid(auction.railroadId)
    }

    smallestBid(): number {
        const bidding = this.bidding()
        return bidding.hasBid ? bidding.highBid + 1 : this.auctionMinimum()
    }

    dividendPerShare(railroadId: RailroadId): number {
        return dividendPerShare(this.income(railroadId))
    }

    // The shares sold are those held by players.
    finalPayoffPerShare(railroadId: RailroadId): number {
        return finalPayoffPerShare(
            this.value(railroadId),
            this.income(railroadId),
            this.railroad(railroadId).owners.length
        )
    }

    // The Pay Dividends cards already paid: every one played or drawn, less one still in play.
    dividendsPlayed(): number {
        const inPlay = this.cardInPlay?.kind === CardKind.PayDividends ? 1 : 0
        return this.used[CardKind.PayDividends] - inPlay
    }

    // The last Pay Dividends card pays the final payoff instead of a dividend.
    isFinalPayoffNext(): boolean {
        return this.dividendsPlayed() >= CARD_TOTALS[CardKind.PayDividends] - 1
    }

    nextDividendPerShare(railroadId: RailroadId): number {
        return this.isFinalPayoffNext()
            ? this.finalPayoffPerShare(railroadId)
            : this.dividendPerShare(railroadId)
    }

    nextDividend(playerId: string): number {
        return this.holdings(playerId).reduce(
            (sum, holding) => sum + holding.shares * this.nextDividendPerShare(holding.railroadId),
            0
        )
    }

    // Cash if the game ended now; once it has ended, the final payoff is already in cash.
    projectedFinalCash(playerId: string): number {
        const cash = this.getPlayerState(playerId).cash
        if (this.result) {
            return cash
        }
        return this.holdings(playerId).reduce(
            (sum, holding) => sum + holding.shares * this.finalPayoffPerShare(holding.railroadId),
            cash
        )
    }
}
