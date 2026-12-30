import { type PileGroup, setCardRules } from '@tabletop/card-territory-ui'
import { cardName, suitName, suitOf, ZARK_SUITS } from '@tabletop/zark-city'
import ZarkBack from '$lib/components/ZarkBack.svelte'
import ZarkFace from '$lib/components/ZarkFace.svelte'

// A pile's cards by suit, each ace to king; card ids run in that order within a suit.
function zarkPileGroups(cardIds: readonly number[]): PileGroup[] {
    const sorted = [...cardIds].sort((a, b) => a - b)
    return ZARK_SUITS.map((suit) => ({
        key: suit,
        label: suitName(suit),
        cards: sorted.filter((cardId) => suitOf(cardId) === suit)
    })).filter((group) => group.cards.length > 0)
}

// Tells the shared card drawing about the Zark City deck: its own faces and back, drawn in place
// of the tarot's; its names; no powers' coins, nor a name along the foot or anything in the middle
// for the pyramids to keep clear of, its corners telling the card; its piles by suit; and, laid
// tall rather than square, a playing card's length.
export function useZarkCityCards() {
    setCardRules({
        face: ZarkFace,
        back: { picture: ZarkBack, edge: { width: 5, color: '#efe8d5' } },
        cardName,
        coinFaces: () => [],
        artUrl: () => undefined,
        dodge: () => [],
        named: () => false,
        pileGroups: zarkPileGroups,
        tallLong: 196
    })
}
