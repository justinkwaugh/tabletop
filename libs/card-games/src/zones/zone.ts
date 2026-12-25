import { assert, assertExists } from '@tabletop/common'

export type ZoneHolder<CardsField extends string, CountField extends string = never> = {
    [Field in CardsField]?: string[]
} & { [Field in CountField]: number }

// A Zone kept in fields the title names and declares in its own state schema, each with the
// Visibility its rules need. The title's stored games therefore keep their shape.
export class Zone<CardsField extends string, CountField extends string = never> {
    private readonly cardsField: CardsField
    private readonly countField?: CountField

    constructor({ cards, count }: { readonly cards: CardsField; readonly count?: CountField }) {
        this.cardsField = cards
        this.countField = count
    }

    knownCards(holder: ZoneHolder<CardsField, CountField>): string[] {
        const cards = holder[this.cardsField]
        assertExists(cards, `The cards in ${this.cardsField} are hidden`)
        return cards
    }

    add(holder: ZoneHolder<CardsField, CountField>, cardIds: readonly string[]) {
        this.replace(holder, [...this.knownCards(holder), ...cardIds])
    }

    remove(holder: ZoneHolder<CardsField, CountField>, cardIds: readonly string[]) {
        const cards = [...this.knownCards(holder)]
        for (const cardId of cardIds) {
            const index = cards.indexOf(cardId)
            assert(index >= 0, `There is no ${cardId} in ${this.cardsField}`)
            cards.splice(index, 1)
        }
        this.replace(holder, cards)
    }

    // Also starts the Zone afresh for someone who cannot see what lies in it.
    replace(holder: ZoneHolder<CardsField, CountField>, cardIds: readonly string[]) {
        const cards: { [Field in CardsField]?: string[] } = holder
        cards[this.cardsField] = [...cardIds]
        if (this.countField !== undefined) {
            const counts: { [Field in CountField]: number } = holder
            counts[this.countField] = cardIds.length
        }
    }

    clear(holder: ZoneHolder<CardsField, CountField>) {
        this.replace(holder, [])
    }
}
