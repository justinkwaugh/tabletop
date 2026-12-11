import { assert, assertExists, PassableBidding } from '@tabletop/common'
import { KingdomId } from '../components/kingdoms.js'
import {
    ASHUR_PRICE_DROP,
    NATION_IDS,
    NATIONS,
    NEGOTIATION_STEP,
    NationId
} from '../components/nations.js'
import { firstAkkadianLand } from './land.js'
import { NationStatus, type HydratedUrGameState, type NationState } from './gameState.js'

export function divisionOf(state: HydratedUrGameState) {
    const division = state.division
    assertExists(division, 'The independent nations are being divided')
    return division
}

export function isAcquired(nation: NationState): boolean {
    return nation.ownerPlayerId !== undefined || nation.status !== NationStatus.Independent
}

// Dividing the independent nations: the treaty nation is the first in order not yet acquired.
export function treatyNationId(state: HydratedUrGameState): NationId | undefined {
    return NATION_IDS.find((nationId) => !isAcquired(state.nation(nationId)))
}

export function treatyPrice(state: HydratedUrGameState, nationId: NationId): number {
    return nationId === NationId.Ashur ? divisionOf(state).ashurPrice : NATIONS[nationId].price
}

export function laterNationIds(state: HydratedUrGameState): NationId[] {
    const treaty = treatyNationId(state)
    if (treaty === undefined) return []
    return NATION_IDS.slice(NATION_IDS.indexOf(treaty) + 1).filter(
        (nationId) => !isAcquired(state.nation(nationId))
    )
}

export function highestOffer(nation: NationState) {
    return nation.offers.at(-1)
}

// An offer is at least 5 SPL above the treaty price, or above the previous offer.
export function minimumOffer(state: HydratedUrGameState, nationId: NationId): number {
    const previous = highestOffer(state.nation(nationId))
    return (previous?.amount ?? treatyPrice(state, nationId)) + NEGOTIATION_STEP
}

// The previous offer goes back to its player; their marker stays where it was, but a player
// offering again moves their marker to the right.
export function makeOffer(
    state: HydratedUrGameState,
    playerId: string,
    nationId: NationId,
    amount: number
) {
    const nation = state.nation(nationId)
    const previous = highestOffer(nation)
    if (previous) {
        state.getPlayerState(previous.playerId).money += previous.amount
    }
    nation.offers = [...nation.offers.filter((offer) => offer.playerId !== playerId)]
    nation.offers.push({ playerId, amount })
    state.getPlayerState(playerId).money -= amount
}

// The price of a nation goes to the bank, except the First Akkadians', which goes to Akkad's
// treasury; their buyer places markers on the three savannahs and becomes Monarch of Akkad.
export function acquireNation(
    state: HydratedUrGameState,
    playerId: string,
    nationId: NationId,
    { paid }: { paid: number }
) {
    const nation = state.nation(nationId)
    nation.ownerPlayerId = playerId
    nation.offers = []
    if (nationId !== NationId.FirstAkkadians) return
    state.kingdom(KingdomId.Akkad).treasury += paid
    for (const hexId of firstAkkadianLand()) {
        state.land[hexId] = { playerId, flipped: false }
    }
    state.kingdom(KingdomId.Akkad).monarchId = playerId
}

export function auctionOf(state: HydratedUrGameState) {
    const auction = divisionOf(state).auction
    assertExists(auction, 'A nation is up for auction')
    return auction
}

export function nationBidding(state: HydratedUrGameState): PassableBidding {
    return new PassableBidding(auctionOf(state).bidding)
}

export type OfferSettlement =
    | { kind: 'sole'; nationId: NationId; playerId: string; amount: number }
    | { kind: 'auctionOpened'; nationId: NationId; bidderIds: string[]; amount: number }
    | { kind: 'auctionWon'; nationId: NationId; playerId: string; amount: number }

// An offer on the treaty nation: one offerer acquires it for their offer; several bid for it in
// marker order, the rightmost offer opening.
export function settleOffers(state: HydratedUrGameState): OfferSettlement {
    const division = divisionOf(state)
    if (division.auction) {
        const { nationId } = division.auction
        const winner = nationBidding(state).winner
        assertExists(winner, 'The auction has a winner')
        state.getPlayerState(winner.playerId).money -= winner.amount
        acquireNation(state, winner.playerId, nationId, { paid: winner.amount })
        delete division.auction
        return { kind: 'auctionWon', nationId, ...winner }
    }
    const nationId = treatyNationId(state)
    assertExists(nationId, 'A nation is still to be acquired')
    const nation = state.nation(nationId)
    const high = highestOffer(nation)
    assertExists(high, 'The treaty nation has an offer')
    if (nation.offers.length === 1) {
        acquireNation(state, high.playerId, nationId, { paid: high.amount })
        return { kind: 'sole', nationId, playerId: high.playerId, amount: high.amount }
    }
    // The held offer goes back while the offerers bid; the winner pays their bid.
    state.getPlayerState(high.playerId).money += high.amount
    const bidderIds = nation.offers.map((offer) => offer.playerId)
    division.auction = {
        nationId,
        bidding: PassableBidding.open(`nation-${nationId}`, bidderIds, high.playerId, high.amount)
    }
    nation.offers = []
    return { kind: 'auctionOpened', nationId, bidderIds, amount: high.amount }
}

export function minimumNationBid(state: HydratedUrGameState): number {
    return nationBidding(state).highBid + NEGOTIATION_STEP
}

export type PassRoundOutcome =
    | { kind: 'ashurCheaper'; price: number }
    | { kind: 'ashurFree'; playerId: string }
    | { kind: 'tribute'; payments: { playerId: string; nationId: NationId; amount: number }[] }

// All players passed in a row: Ashur gets cheaper, four times at most, and then goes free to
// the player whose turn it is; once Ashur is gone, the owned nations pay tribute instead.
export function endPassRound(state: HydratedUrGameState, nextPlayerId: string): PassRoundOutcome {
    const division = divisionOf(state)
    division.passesInRow = 0
    if (treatyNationId(state) === NationId.Ashur) {
        division.ashurPrice = Math.max(0, division.ashurPrice - ASHUR_PRICE_DROP)
        if (division.ashurPrice > 0) return { kind: 'ashurCheaper', price: division.ashurPrice }
        assert(
            state.nation(NationId.Ashur).offers.length === 0,
            'Offers are only made on later nations'
        )
        acquireNation(state, nextPlayerId, NationId.Ashur, { paid: 0 })
        return { kind: 'ashurFree', playerId: nextPlayerId }
    }
    const payments = state.nations.flatMap((nation) =>
        nation.ownerPlayerId === undefined
            ? []
            : [
                  {
                      playerId: nation.ownerPlayerId,
                      nationId: nation.id,
                      amount: NATIONS[nation.id].yield
                  }
              ]
    )
    for (const payment of payments) {
        state.getPlayerState(payment.playerId).money += payment.amount
    }
    return { kind: 'tribute', payments }
}

export type Tribute = {
    nationId: NationId
    amount: number
    playerId?: string
    kingdomId?: KingdomId
}

// Tribute: each independent nation pays its owner, and each assimilated nation its state.
export function payTribute(state: HydratedUrGameState): Tribute[] {
    const tributes: Tribute[] = []
    for (const nation of state.nations) {
        if (nation.status === NationStatus.Dissolved) continue
        const amount = NATIONS[nation.id].yield
        if (nation.ownerKingdomId !== undefined) {
            state.kingdom(nation.ownerKingdomId).treasury += amount
            tributes.push({ nationId: nation.id, amount, kingdomId: nation.ownerKingdomId })
        } else if (nation.ownerPlayerId !== undefined) {
            state.getPlayerState(nation.ownerPlayerId).money += amount
            tributes.push({ nationId: nation.id, amount, playerId: nation.ownerPlayerId })
        }
    }
    return tributes
}

// Assimilating: at least half the treaty price and at most twice it.
export function assimilationRange(nationId: NationId): { min: number; max: number } {
    const price = NATIONS[nationId].price
    return { min: Math.ceil(price / 2), max: price * 2 }
}

export function assimilate(
    state: HydratedUrGameState,
    kingdomId: KingdomId,
    nationId: NationId,
    price: number
) {
    const nation = state.nation(nationId)
    state.kingdom(kingdomId).treasury -= price
    if (nation.ownerKingdomId !== undefined) {
        state.kingdom(nation.ownerKingdomId).treasury += price
    } else if (nation.ownerPlayerId !== undefined) {
        state.getPlayerState(nation.ownerPlayerId).money += price
    }
    nation.status = NationStatus.Assimilated
    nation.ownerKingdomId = kingdomId
    delete nation.ownerPlayerId
}

// The player who answers for a nation: its owner, or the monarch of the state that owns it.
export function nationController(
    state: HydratedUrGameState,
    nationId: NationId
): string | undefined {
    const nation = state.nation(nationId)
    if (nation.status === NationStatus.Dissolved) return undefined
    if (nation.ownerKingdomId !== undefined) return state.kingdom(nation.ownerKingdomId).monarchId
    return nation.ownerPlayerId
}
