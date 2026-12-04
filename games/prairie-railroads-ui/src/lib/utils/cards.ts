import { CardKind } from '@tabletop/prairie-railroads'

export type CardLook = { short: string; name: string; fill: string }

export const CARD_LOOK: Record<CardKind, CardLook> = {
    [CardKind.ConstructTrack]: {
        short: 'CT',
        name: 'Construct Track',
        fill: 'var(--pr-card-ct)'
    },
    [CardKind.OfferStock]: { short: 'OS', name: 'Offer Stock', fill: 'var(--pr-card-os)' },
    [CardKind.PayDividends]: { short: 'PD', name: 'Pay Dividends', fill: 'var(--pr-card-pd)' }
}
