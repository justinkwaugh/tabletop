import { Compile } from 'typebox/compile'
import { AnyDrawBag, HydratedDrawBag, type RandomFunction, shuffle } from '@tabletop/common'

const DeckValidator = Compile(AnyDrawBag)

// The deck, top card last. Its order is the host's secret. Titles keep it in State as
// `DrawBag(CardId)`.
export class HydratedDeck extends HydratedDrawBag<number, typeof AnyDrawBag> {
    constructor(data: AnyDrawBag) {
        super(data, DeckValidator)
    }

    // Replaces the pile with these cards, shuffled.
    refill(cards: number[], random: RandomFunction) {
        shuffle(cards, random)
        this.items = cards
        this.remaining = cards.length
    }
}

// Draws from the top of the pile, shuffling the discards into a new pile whenever it runs out.
// Reports how many times the discards were shuffled in. Cards of `keep` stay on the discard pile,
// for a title whose cards may still be in use there.
export function drawWithReshuffle(
    deck: HydratedDeck,
    discard: number[],
    count: number,
    random: RandomFunction,
    keep: readonly number[] = []
): { drawn: number[]; reshuffles: number } {
    const drawn: number[] = []
    let reshuffles = 0
    for (let index = 0; index < count; index++) {
        if (deck.isEmpty()) {
            const shuffled = discard.filter((cardId) => !keep.includes(cardId))
            if (shuffled.length > 0) {
                takeCards(discard, shuffled)
                deck.refill(shuffled, random)
                reshuffles += 1
            }
        }
        if (deck.isEmpty()) break
        drawn.push(deck.draw())
    }
    return { drawn, reshuffles }
}

// Takes the named cards out of a pile or hand, each once.
export function takeCards(from: number[], cardIds: readonly number[]) {
    for (const cardId of cardIds) {
        const index = from.indexOf(cardId)
        if (index < 0) throw Error(`Card ${cardId} is not there to take`)
        from.splice(index, 1)
    }
}

// Whether a pile or hand holds every one of the named cards, counting repeats.
export function holdsAll(from: readonly number[], cardIds: readonly number[]): boolean {
    const left = [...from]
    for (const cardId of cardIds) {
        const index = left.indexOf(cardId)
        if (index < 0) return false
        left.splice(index, 1)
    }
    return true
}
