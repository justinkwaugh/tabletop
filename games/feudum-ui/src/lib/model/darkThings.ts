import type { BoundingBox } from '@tabletop/common'
import { Spaces, type HydratedFeudumGameState, type SpaceId } from '@tabletop/feudum'
import {
    DiscFrame,
    LandscapeSize,
    MarkerSize,
    plateBox,
    spaceGeometry,
    stackBox,
    StackCentres
} from '$lib/utils/boardGeometry.js'
import { isPickable } from './boardChrome.js'
import { feudumTarget, roleOf, spaceTarget, type BoardOffer } from './boardOffer.js'
import { squareAround } from './boxes.js'
import { goodKinds } from './mapView.js'
import { PieceFrame, shownOn } from './shownPieces.js'

export function darkAt(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    id: SpaceId
): BoundingBox[] {
    const { centre, pieceSlots, ruler, subject, serf } = spaceGeometry(id)
    const space = state.spaces[id]
    const lit = [spaceTarget(id), feudumTarget(id)].some((target) =>
        isPickable(roleOf(offer, target))
    )
    const pieces = shownOn(state, offer, id).shown.map((_, slot) =>
        squareAround(pieceSlots[slot], PieceFrame)
    )
    return [
        ...(lit ? [] : [squareAround(centre, DiscFrame)]),
        ...pieces,
        ...(space.ruler ? [squareAround(space.ruler.subject ? subject : ruler, MarkerSize)] : []),
        ...(space.serf ? [squareAround(serf, MarkerSize)] : [])
    ]
}

export function platesAndStacks(state: HydratedFeudumGameState): BoundingBox[] {
    return [
        ...Spaces.flatMap(({ id }) => {
            const kinds = goodKinds(state.spaces[id].goods).length
            return kinds > 0 ? [plateBox(spaceGeometry(id).plate, kinds)] : []
        }),
        ...Object.values(StackCentres).map(stackBox)
    ]
}

export function darkThings(state: HydratedFeudumGameState, offer: BoardOffer): BoundingBox[] {
    return [
        ...Spaces.flatMap(({ id }) => [
            ...darkAt(state, offer, id),
            ...(state.spaces[id].landscape
                ? [squareAround(spaceGeometry(id).landscape, LandscapeSize)]
                : [])
        ]),
        ...platesAndStacks(state)
    ]
}
