import { assert, assertExists } from '@tabletop/common'
import * as Type from 'typebox'

export type CardDefinition = {
    // Any class of cards players follow or match: a suit, a trump class, a colour. Absent for a
    // card outside every suit.
    readonly suit?: string
    readonly rank: string
    readonly copies?: number
}

export type Card<Definition extends CardDefinition = CardDefinition> = Definition & {
    readonly id: string
    readonly copy: number
}

export class Deck<Definition extends CardDefinition> {
    readonly cards: readonly Card<Definition>[]
    readonly cardIdSchema: Type.TString

    private readonly cardsById: ReadonlyMap<string, Card<Definition>>

    constructor(definitions: readonly Definition[]) {
        this.cards = definitions.flatMap(cardsOf)
        this.cardsById = new Map(this.cards.map((card) => [card.id, card]))
        assert(this.cardsById.size === this.cards.length, 'Two cards in the deck share an ID')
        this.cardIdSchema = cardIdSchema(this.cards.map((card) => card.id))
    }

    card(cardId: string): Card<Definition> {
        const card = this.cardsById.get(cardId)
        assertExists(card, `No card ${cardId} in the deck`)
        return card
    }
}

function cardsOf<Definition extends CardDefinition>(definition: Definition): Card<Definition>[] {
    return Array.from({ length: definition.copies ?? 1 }, (_, index) => ({
        ...definition,
        id: cardId(definition, index + 1),
        copy: index + 1
    }))
}

// Saved games store these IDs, so changing how they are written makes stored games unreadable.
function cardId({ suit, rank, copies = 1 }: CardDefinition, copy: number): string {
    return [suit, rank, copies > 1 ? copy : undefined]
        .filter((part) => part !== undefined)
        .join('-')
}

function cardIdSchema(cardIds: readonly string[]): Type.TString {
    return Type.String({
        pattern: `^(${cardIds.map(escapedForPattern).join('|')})$`,
        default: cardIds[0]
    })
}

function escapedForPattern(text: string): string {
    return text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
}
