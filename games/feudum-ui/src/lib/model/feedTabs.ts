import type { HydratedFeudumGameState, PawnNumber } from '@tabletop/feudum'
import { DiscFrame, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { cellsAcross, isTab, type AskGround, type AskGroup, type AskSizes } from './askTabs.js'
import { pawnTarget, type BoardOffer } from './boardOffer.js'
import { squareAround } from './boxes.js'
import { tabTable, type TabTable } from './haulTabs.js'
import type { HungryPawn } from './nourishDraft.svelte.js'

/** R-4.10.1 */
export interface FeedGroup extends AskGroup {
    readonly pawns: readonly PawnNumber[]
}

export type FeedGround = AskGround<FeedGroup>

/** R-4.10.1 The rings as they are before any is answered, so no tab moves as another pawn is. */
export function feedGround(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    playerId: string,
    pawns: readonly HungryPawn[],
    { sizes, ways }: { readonly sizes: AskSizes; readonly ways: number }
): FeedGround {
    const { standing, kept, spared }: TabTable = tabTable(state, offer)
    const spaces = [...new Set(pawns.map(({ spaceId }) => spaceId))]
    const groups = spaces.map((spaceId): FeedGroup => {
        const own = pawns
            .filter((pawn) => pawn.spaceId === spaceId)
            .map(({ n }) => ({ n, ring: standing.get(pawnTarget(playerId, n)) }))
            // R-4.1 A pawn a full space can't show has its row after those it does.
            .toSorted((one, other) => (one.ring?.x ?? Infinity) - (other.ring?.x ?? Infinity) || 0)
        const rings = own.flatMap(({ ring }) => ring ?? [])
        const { centre } = spaceGeometry(spaceId)
        return {
            spaceId,
            pawns: own.map(({ n }) => n),
            rows: own.length,
            rings: rings.length > 0 ? rings : [squareAround(centre, DiscFrame)]
        }
    })
    return {
        groups,
        hungry: true,
        sizes,
        across: (own, at) => cellsAcross(at, ways + (isTab(own) ? 0 : 1)),
        kept: [],
        spared: [...kept, ...spared]
    }
}
