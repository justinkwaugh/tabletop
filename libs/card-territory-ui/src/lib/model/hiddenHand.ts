// A hand the viewer may not see, as a spectator sees every hand: its cards are drawn by their
// backs, each under a stand-in for the id it hides, so they are told apart and moved as any others.

type HeldCards = { readonly hand?: readonly number[]; readonly handCount: number }

export function heldCards({ hand, handCount }: HeldCards): readonly number[] {
    return hand ?? Array.from({ length: handCount }, (_, index) => -1 - index)
}

export function isHiddenCard(cardId: number): boolean {
    return cardId < 0
}
