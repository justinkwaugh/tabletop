import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    DrawBag,
    HydratedDrawBag,
    assertExists,
    shuffle,
    type RandomFunction
} from '@tabletop/common'
import { TOPPLES } from './cards.js'
import { DECK_STACKS } from './setup.js'

export type Deck = Type.Static<typeof Deck>
export const Deck = DrawBag(Type.Integer())

const DeckValidator = Compile(Deck)

export class HydratedDeck extends HydratedDrawBag<number, typeof Deck> implements Deck {
    static of(items: number[]): HydratedDeck {
        return new HydratedDeck({ items, remaining: items.length })
    }

    constructor(data: Deck) {
        super(data, DeckValidator)
    }
}

// The six stacks of the deck from the top, each as the number of ordinary cards in it. All but
// the top two hold a Topple as well.
export function stackSizes(cardCount: number): number[] {
    const share = Math.floor(cardCount / DECK_STACKS)
    const extra = cardCount % DECK_STACKS
    return Array.from({ length: DECK_STACKS }, (_, index) => share + (index < extra ? 1 : 0))
}

export function toppleOfStack(stack: number): number | undefined {
    return TOPPLES[stack - (DECK_STACKS - TOPPLES.length)]
}

// Lists the deck from the bottom, as cards are drawn from the end of a draw bag.
export function buildDeck(cards: readonly number[], random: RandomFunction): number[] {
    const left = [...cards]
    const fromTop = stackSizes(cards.length).flatMap((size, index) => {
        const stack = left.splice(0, size)
        const topple = toppleOfStack(index)
        if (topple !== undefined) stack.push(topple)
        shuffle(stack, random)
        return stack
    })
    return fromTop.reverse()
}

// A deck that might lie under the cards already drawn: the Topples not yet seen are in their
// stacks, anywhere below the last card drawn.
export function imagineDeck(
    unseen: readonly number[],
    cardCount: number,
    topplesSeen: number,
    remaining: number,
    random: RandomFunction
): number[] {
    const left = [...unseen]
    shuffle(left, random)
    const sizes = stackSizes(cardCount).map(
        (size, index) => size + (toppleOfStack(index) === undefined ? 0 : 1)
    )
    let drawn = sizes.reduce((sum, size) => sum + size, 0) - remaining
    const fromTop = sizes.flatMap((size, index) => {
        const count = Math.max(0, size - drawn)
        drawn = Math.max(0, drawn - size)
        const topple = toppleOfStack(index)
        const due = topple !== undefined && TOPPLES.indexOf(topple) >= topplesSeen && count > 0
        const stack = left.splice(0, due ? count - 1 : count)
        if (due) {
            assertExists(topple, 'This stack holds a Topple')
            stack.push(topple)
            shuffle(stack, random)
        }
        return stack
    })
    return fromTop.reverse()
}
