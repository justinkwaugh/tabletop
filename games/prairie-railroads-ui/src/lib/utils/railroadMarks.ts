import type { RailroadId } from '@tabletop/prairie-railroads'
import type { PrairieGameSession } from '$lib/model/session.svelte.js'
import { shareOfferChoices } from './auction.js'
import { railroadDefinition } from './railroads.js'

// A railroad the player may pick from its ledger row or card: what the press is called, and
// what it does.
export type RailroadChoice = { label: string; onchoose: () => void }

// A share to offer, or the railroad to build (or to build for the player).
export function railroadChoice(
    session: PrairieGameSession,
    railroadId: RailroadId
): RailroadChoice | undefined {
    const shortName = railroadDefinition(railroadId).shortName
    const offerable = shareOfferChoices(session.gameState, session.shareOffers).treasury
    if (offerable.some((offer) => offer.railroadId === railroadId)) {
        return {
            label: `Offer a ${shortName} share`,
            onchoose: () => session.offerShare(railroadId, false)
        }
    }
    if (session.railroadChoices.includes(railroadId)) {
        return {
            label: `Choose ${shortName}`,
            onchoose: () => session.selectRailroad(railroadId)
        }
    }
    return undefined
}

// The railroad acting now: up for auction, building, or picked to build for the player.
export function railroadActing(session: PrairieGameSession, railroadId: RailroadId): boolean {
    return (
        session.gameState.auction?.railroadId === railroadId ||
        session.buildingRailroad === railroadId ||
        (session.delegating && session.selectedRailroad === railroadId)
    )
}
