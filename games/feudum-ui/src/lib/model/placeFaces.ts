import type { HydratedFeudumGameState, RegionId, SpaceId } from '@tabletop/feudum'
import type { BoardOffer } from './boardOffer.js'
import { stackTilesByEpoch } from './boardView.js'
import { siteCardOf, siteWordsOf } from './siteCard.js'
import { spaceGlassOf } from './spaceGlass.js'
import type { SpaceFace, StackFace } from './tableLayers.svelte.js'

export function spaceFaceOf(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId: SpaceId,
    nameOf: (playerId: string) => string
): SpaceFace {
    const card = siteCardOf(state, spaceId, nameOf)
    return {
        kind: 'space',
        spaceId,
        glass: spaceGlassOf(state, offer, spaceId),
        place: card.place,
        words: siteWordsOf(card)
    }
}

/** docs/hidden-information.md: a stack is read by its epochs alone, never by a tile of it. */
export function stackFaceOf(state: HydratedFeudumGameState, region: RegionId): StackFace {
    return { kind: 'stack', region, epochs: stackTilesByEpoch(state, region) }
}
