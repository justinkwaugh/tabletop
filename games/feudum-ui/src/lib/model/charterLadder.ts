import {
    RoyalWrits,
    writRegistry,
    type HydratedFeudumGameState,
    type KingdomCharter
} from '@tabletop/feudum'
import type { EnlargedFace } from './tableLayers.svelte.js'

export interface LadderRung {
    readonly spaces: number
    readonly vp: number
    readonly lit: boolean
}

export interface CharterLadder {
    readonly rungs: readonly LadderRung[]
    readonly ruled: number
}

export interface SeatLadder extends CharterLadder {
    readonly ruler: string
}

/** docs/hidden-information.md: a back tells of no charter. */
export function kingdomCharterOf(face: EnlargedFace | undefined): KingdomCharter | undefined {
    if (face?.kind !== 'writ' || !face.faceShown) {
        return undefined
    }
    const writ = RoyalWrits.find(({ id }) => id === face.writId)
    return writ?.kind === 'kingdom' ? writ : undefined
}

/** R-4.4.3, R-6.2-H1 */
export function charterLadderOf(
    { id, spaces, vpByLocationsRuled }: KingdomCharter,
    state: HydratedFeudumGameState,
    playerId: string | undefined
): CharterLadder {
    const paid = playerId === undefined ? undefined : writRegistry.charterScore(id, state, playerId)
    const ruled = playerId === undefined ? [] : state.ruledSpaceIds(playerId)
    return {
        rungs: vpByLocationsRuled.map((vp, index) => ({
            spaces: index + 1,
            vp,
            lit: vp === paid
        })),
        ruled: ruled.filter((spaceId) => spaces.includes(spaceId)).length
    }
}
