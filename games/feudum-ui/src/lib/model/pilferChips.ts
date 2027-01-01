import type { BoundingBox } from '@tabletop/common'
import { Spaces, type HydratedFeudumGameState, type SpaceId } from '@tabletop/feudum'
import { LandscapeSize, PlateGood, plateSlot, spaceGeometry } from '$lib/utils/boardGeometry.js'
import type { BoardOffer, BoardTarget } from './boardOffer.js'
import { squareAround } from './boxes.js'
import { goodKinds } from './mapView.js'

const TileRing = LandscapeSize + 6
export const PilferCorner = 9

/** R-3.7.4 */
export function pilfersAt(offer: BoardOffer, spaceId: string): readonly BoardTarget[] {
    return [...offer.targets.keys()].filter((target) => target.startsWith(`pilfer:${spaceId}:`))
}

/** R-3.7.4 */
export function asksPilfer(offer: BoardOffer): boolean {
    return Spaces.some(({ id }) => pilfersAt(offer, id).length > 0)
}

/** R-3.7.4 */
export function pilferRings(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaceId: SpaceId
): ReadonlyMap<BoardTarget, BoundingBox> {
    const pilfers = pilfersAt(offer, spaceId)
    if (pilfers.length === 0) {
        return new Map()
    }
    const { landscape, plate } = spaceGeometry(spaceId)
    const kinds = goodKinds(state.spaces[spaceId].goods)
    return new Map(
        pilfers.flatMap((target): [BoardTarget, BoundingBox][] => {
            const [, , from, resource] = target.split(':')
            if (from === 'landscape') {
                return [[target, squareAround(landscape, TileRing)]]
            }
            const slot = kinds.findIndex(({ good }) => good === resource)
            return slot < 0
                ? []
                : [[target, squareAround(plateSlot(plate, slot), PlateGood.height)]]
        })
    )
}
