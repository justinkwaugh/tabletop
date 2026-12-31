import {
    getStagedSelectionValue,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type { ContractBid } from '@tabletop/vira'

// Playing a card takes two clicks, unless one click plays: the first picks it, the second on the
// same card plays it.
export type PlaySelectionValues = { card: string }

export type PlaySelection = StagedSelectionState<PlaySelectionValues>

export const PlayStageOrder = ['card'] as const satisfies readonly (keyof PlaySelectionValues)[]
type MissingPlayStages = Exclude<keyof PlaySelectionValues, (typeof PlayStageOrder)[number]>
const playCoverage: MissingPlayStages extends never ? true : never = true
void playCoverage

export function pickedToPlay(selection: PlaySelection): string | undefined {
    return getStagedSelectionValue<PlaySelectionValues, 'card'>(selection, 'card')
}

export function pickToPlay(cardId: string): PlaySelection {
    return setStagedSelectionValue<PlaySelectionValues, 'card'>(
        {},
        PlayStageOrder,
        'card',
        cardId,
        'manual'
    )
}

// Bidding takes a click in the bid menu and a confirmation, unless one click bids.
export type BidSelectionValues = { bid: ContractBid }

export type BidSelection = StagedSelectionState<BidSelectionValues>

export const BidStageOrder = ['bid'] as const satisfies readonly (keyof BidSelectionValues)[]
type MissingBidStages = Exclude<keyof BidSelectionValues, (typeof BidStageOrder)[number]>
const bidCoverage: MissingBidStages extends never ? true : never = true
void bidCoverage

export function pickedBidOf(selection: BidSelection): ContractBid | undefined {
    return getStagedSelectionValue<BidSelectionValues, 'bid'>(selection, 'bid')
}

export function pickBid(bid: ContractBid): BidSelection {
    return setStagedSelectionValue<BidSelectionValues, 'bid'>(
        {},
        BidStageOrder,
        'bid',
        bid,
        'manual'
    )
}

// The cards chosen to discard, in an exchange or a discard: any of the hand, in any order. Each
// press pushes the whole list again onto one stacked stage, so Undo takes back the latest press,
// whether it chose a card or took one out.
export type CardsSelectionValues = { cards: string[] }

export type CardsSelection = StagedSelectionState<CardsSelectionValues>

export const CardsStageOrder = ['cards'] as const satisfies readonly (keyof CardsSelectionValues)[]
type MissingCardsStages = Exclude<keyof CardsSelectionValues, (typeof CardsStageOrder)[number]>
const cardsCoverage: MissingCardsStages extends never ? true : never = true
void cardsCoverage

export function chosenCardsOf(selection: CardsSelection): string[] {
    return getStagedSelectionValue<CardsSelectionValues, 'cards'>(selection, 'cards') ?? []
}

// Choosing a chosen card again takes it back out.
export function toggleCard(selection: CardsSelection, cardId: string): CardsSelection {
    const chosen = chosenCardsOf(selection)
    return pushStagedSelectionValue<CardsSelectionValues, 'cards'>(
        selection,
        CardsStageOrder,
        'cards',
        chosen.includes(cardId) ? chosen.filter((other) => other !== cardId) : [...chosen, cardId]
    )
}
