// Trying a step on a copy of the state, as a title does to see where a use or a play would lead.
// The copy may be made where a player's own client applies an action ahead of the host, on the
// state projected for that player and guarded so that it refuses to give up anything the player
// may not know (docs/hidden-information.md, "Local execution"). Such a state will not list its
// fields where a protected one may have been left out, so a trial copy reads each field it takes
// by name, and leaves out the secrets: the deck's cards, the other colours' hands and the
// protected randomness. A trial never draws or rolls.

// The named fields of `source` that are set, each read by name.
export function picked<T extends object, K extends keyof T>(source: T, keys: readonly K[]) {
    const fields: Partial<Pick<T, K>> = {}
    for (const key of keys) {
        const value = source[key]
        if (value !== undefined) fields[key] = value
    }
    return fields
}

// A copy of a hand its player knows, as a trial copy takes the acting colour's: spread, as the
// guard gives a protected value it permits as a view that cannot be cloned.
export function copiedHand(faction: { knownHand(): number[] }): number[] {
    return [...faction.knownHand()]
}

// The fields every card-territory colour has that anyone may see (factions.ts).
export const PUBLIC_FACTION_FIELDS = ['id', 'playerId', 'handCount', 'hasBid'] as const
