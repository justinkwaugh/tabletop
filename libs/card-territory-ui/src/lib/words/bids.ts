import type { RevealedBid } from '@tabletop/card-territory'
import { cardRules } from '../board/cardRules.js'
import { andList } from './describer.js'

// Sealed bids turned up together, as a title's action records them.
export type BidsShown = {
    bids: readonly RevealedBid[]
    // The colours in their new turn order, once the bidding is decided; until then, all bid again.
    seats?: readonly number[]
    // The colours whose tie for first has everyone bid again.
    tied?: readonly number[]
}

type FactionNames = (factionId: number) => string

function bidList({ bids }: BidsShown, nameOf: FactionNames): string {
    return bids
        .map((bid) => `${nameOf(bid.factionId)} ${cardRules.cardName(bid.cardId)}`)
        .join(', ')
}

export function tiedBidsWords(shown: BidsShown, nameOf: FactionNames): string {
    return `Bids tied (${bidList(shown, nameOf)})`
}

export function bidsShownWords(shown: BidsShown, nameOf: FactionNames): string {
    const { bids, seats } = shown
    if (!seats) {
        return bids.length === 0
            ? 'Everyone held back: bid again'
            : `${tiedBidsWords(shown, nameOf)}: bid again`
    }
    const order = `turn order: ${seats.map(nameOf).join(', ')}`
    return bids.length === 0
        ? `Nobody could bid; ${order}`
        : `Bids: ${bidList(shown, nameOf)}; ${order}`
}

// What a player's own sealed bids are: one for each of their colours that has bid.
export function ownBidWords(
    colours: readonly { hasBid?: boolean; bid?: number }[]
): string | undefined {
    const sealed = colours.filter((colour) => colour.hasBid)
    if (sealed.length === 0) return undefined
    const cards = sealed.flatMap(({ bid }) => (bid === undefined ? [] : [cardRules.cardName(bid)]))
    return cards.length === 0 ? 'You held back' : `You bid ${andList(cards)}`
}

// Why the colours last shown must bid again, to a player of the colours `own`.
export function bidAgainWords(
    { bids, tied = [] }: BidsShown,
    own: readonly number[],
    nameOf: FactionNames
): string {
    if (bids.length === 0) return 'Everyone held back'
    const others = tied.filter((factionId) => !own.includes(factionId)).map(nameOf)
    if (others.length === 0) return 'Bids tied'
    return others.length < tied.length ? `Tied with ${andList(others)}` : `${andList(others)} tied`
}

// What each colour bid last, or that it held back, by the rounds of a bidding.
export function lastBidWords(
    rounds: readonly BidsShown[],
    factionIds: readonly number[]
): ReadonlyMap<number, string> {
    const bids = rounds.flatMap((round) => round.bids)
    return new Map(
        factionIds.map((factionId) => {
            const bid = bids.findLast((each) => each.factionId === factionId)
            return [factionId, bid ? `Bid ${cardRules.cardName(bid.cardId)}` : 'Held back']
        })
    )
}
