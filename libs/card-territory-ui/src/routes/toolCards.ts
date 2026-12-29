import { isMajor, isRoyalty, Suit, suitOf } from '@tabletop/card-territory'
import { type CoinFace, setCardRules } from '$lib/index.js'
import { TAROT_ART } from '$lib/tarot.js'

export type SuitKey = 'cup' | 'disc' | 'sword' | 'rod'

export const SUIT_KEYS: Readonly<Record<Suit, SuitKey>> = {
    [Suit.Cups]: 'cup',
    [Suit.Discs]: 'disc',
    [Suit.Swords]: 'sword',
    [Suit.Rods]: 'rod'
}

// The tarot with as many coins on each card as any title shows: three on a major, two on royalty,
// one on a pip. Only the room they take matters to these pages.
function coinFaces(cardId: number): (CoinFace | undefined)[] {
    if (isMajor(cardId)) return ['any', 'any', 'any']
    const suit = suitOf(cardId)
    const face = suit === undefined ? undefined : SUIT_KEYS[suit]
    return isRoyalty(cardId) ? [face, undefined] : [face]
}

export function useToolCards() {
    setCardRules({ ...TAROT_ART, coinFaces })
}
