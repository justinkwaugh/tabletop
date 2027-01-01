import {
    locationKindOf,
    reinforcementsOffered,
    type HydratedFeudumGameState,
    type SpaceId
} from '@tabletop/feudum'

/** R-3.12 */
export interface TaxPlace {
    readonly spaceId: SpaceId
    readonly kind: 'town' | 'feudum'
    readonly shillings: number
}

export interface TaxScroll {
    readonly places: readonly TaxPlace[]
    readonly total: number
    /** R-3.12-H1 */
    readonly askedAt?: SpaceId
}

/** R-3.12 The first town 2 shillings, each other ruled town or feudum 1 more. */
const FirstPlace = 2

function askedKnightAt(state: HydratedFeudumGameState, playerId: string): SpaceId | undefined {
    return reinforcementsOffered(state, playerId)
        ? state
              .getPlayerState(playerId)
              .pawns.find(({ character, spaceId }) => character === 'knight' && spaceId)?.spaceId
        : undefined
}

/** R-3.12 The total is the engine's, which the supply may cap below the places' sum. */
export function taxScrollOf(
    state: HydratedFeudumGameState,
    playerId: string,
    total: number
): TaxScroll {
    const ruled = state.ruledSpaceIds(playerId).flatMap((spaceId) => {
        const kind = locationKindOf(state.spaces[spaceId].location)
        return kind === 'town' || kind === 'feudum' ? [{ spaceId, kind }] : []
    })
    const ordered = [
        ...ruled.filter(({ kind }) => kind === 'town'),
        ...ruled.filter(({ kind }) => kind === 'feudum')
    ]
    const askedAt = askedKnightAt(state, playerId)
    return {
        ...(askedAt ? { askedAt } : {}),
        places: ordered.map((place, index) => ({
            ...place,
            shillings: index === 0 ? FirstPlace : 1
        })),
        total
    }
}
