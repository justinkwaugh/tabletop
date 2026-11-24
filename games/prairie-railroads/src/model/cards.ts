import * as Type from 'typebox'

export enum CardKind {
    ConstructTrack = 'ConstructTrack',
    OfferStock = 'OfferStock',
    PayDividends = 'PayDividends'
}

export const CARD_KINDS = [CardKind.ConstructTrack, CardKind.OfferStock, CardKind.PayDividends]

export type CardCounts = Type.Static<typeof CardCounts>
export const CardCounts = Type.Object({
    [CardKind.ConstructTrack]: Type.Number(),
    [CardKind.OfferStock]: Type.Number(),
    [CardKind.PayDividends]: Type.Number()
})

export const CARD_TOTALS: Readonly<CardCounts> = {
    [CardKind.ConstructTrack]: 40,
    [CardKind.OfferStock]: 24,
    [CardKind.PayDividends]: 8
}

export function noCards(): CardCounts {
    return { [CardKind.ConstructTrack]: 0, [CardKind.OfferStock]: 0, [CardKind.PayDividends]: 0 }
}

export function cardCount(counts: Readonly<CardCounts>): number {
    return CARD_KINDS.reduce((sum, kind) => sum + counts[kind], 0)
}
