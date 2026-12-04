import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { DrawBag, HydratedDrawBag } from '@tabletop/common'
import { CARD_KINDS, CardKind, type CardCounts } from './cards.js'

// The order of the cards is hidden; how many remain is public.
export type DrawDeck = Type.Static<typeof DrawDeck>
export const DrawDeck = DrawBag(Type.Enum(CardKind))

export const DrawDeckValidator = Compile(DrawDeck)

export class HydratedDrawDeck
    extends HydratedDrawBag<CardKind, typeof DrawDeck>
    implements DrawDeck
{
    static fromCounts(counts: Readonly<CardCounts>): HydratedDrawDeck {
        const items = CARD_KINDS.flatMap((kind) => Array.from({ length: counts[kind] }, () => kind))
        return new HydratedDrawDeck({ items, remaining: items.length })
    }

    constructor(data: DrawDeck) {
        super(data, DrawDeckValidator)
    }
}
