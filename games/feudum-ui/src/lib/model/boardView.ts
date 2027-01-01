import {
    coveredServiceSpaces,
    type HydratedFeudumGameState,
    type RegionId,
    tileById,
    type TileEpoch
} from '@tabletop/feudum'

export interface TrackDisc {
    readonly playerId: string
    readonly spaceId: string
    readonly key: string
    readonly index: number
    readonly count: number
}

function fanned(
    discs: readonly { playerId: string; spaceId: string; key: string }[]
): readonly TrackDisc[] {
    return discs.map((disc) => {
        const sharing = discs.filter(({ spaceId }) => spaceId === disc.spaceId)
        return { ...disc, index: sharing.indexOf(disc), count: sharing.length }
    })
}

/** R-3.7.5 */
export function voyageDiscs(state: HydratedFeudumGameState): readonly TrackDisc[] {
    return fanned(
        state.players.flatMap(({ playerId }) => {
            const reached = state.voyageTrack[playerId]
            return reached ? [{ playerId, spaceId: reached, key: `voyage:${playerId}` }] : []
        })
    )
}

/** R-4.9-H2 */
export function serviceDiscs(state: HydratedFeudumGameState): readonly TrackDisc[] {
    return fanned(
        state.players.flatMap(({ playerId }) =>
            coveredServiceSpaces(state, playerId).map(({ id, space }) => ({
                playerId,
                spaceId: id,
                key: `service:${playerId}:${space}`
            }))
        )
    )
}

export interface StackView {
    readonly region: RegionId
    readonly count: number
    /** R-4.3.1 The top tile's epoch is public; absent, the printed V shows. */
    readonly topEpoch?: TileEpoch
}

export function stackView(state: HydratedFeudumGameState, region: RegionId): StackView {
    const stack = state.regionStacks[region]
    const [top] = stack
    return { region, count: stack.length, ...(top ? { topEpoch: tileById(top).epoch } : {}) }
}

/** R-4.3.1 A stack's epochs are public; its landscapes are not. */
export interface EpochTiles {
    readonly epoch: TileEpoch
    readonly count: number
}

export function stackTilesByEpoch(
    state: HydratedFeudumGameState,
    region: RegionId
): readonly EpochTiles[] {
    const epochs = state.regionStacks[region].map((tileId) => tileById(tileId).epoch)
    return [...new Set(epochs)]
        .toSorted((a, b) => a - b)
        .map((epoch) => ({ epoch, count: epochs.filter((other) => other === epoch).length }))
}
