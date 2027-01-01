import type { BoundingBox } from '@tabletop/common'
import { Spaces, type HydratedFeudumGameState } from '@tabletop/feudum'
import {
    GuildAreaHeight,
    GuildAreas,
    GuildAreaWidth,
    plateBox,
    spaceGeometry
} from '$lib/utils/boardGeometry.js'
import { chipOf, spaceTarget, type BoardOffer, type BoardTarget } from './boardOffer.js'
import { squareAround } from './boxes.js'
import { sendsItsOwn } from './haulTabs.js'
import { goodKinds } from './mapView.js'
import {
    MarkerFrame,
    ownChipBoxes,
    ownChipRing,
    ownCrossEdges,
    previewCrossBoxes,
    ServiceRing
} from './ownChips.js'
import { unionOfBoxes } from './packedChips.js'
import { mapChips, placedBoxes, standingRings } from './spaceChips.js'
import { placeWayPictures, wayPictureSize, wayPictureSpan } from './wayPictures.js'

export interface LitBox {
    readonly target: BoardTarget
    readonly ring: BoundingBox
    readonly box: BoundingBox
    readonly drawn: BoundingBox
}

/** R-3.14.2 A seal standing lit at will apart. */
export function litTargets(offer: BoardOffer): BoardTarget[] {
    return [...offer.targets]
        .filter(([, { role, standing }]) => role === 'lit' && !standing)
        .map(([target]) => target)
        .toSorted()
}

/** R-1.2 */
function ringsOf(
    state: HydratedFeudumGameState,
    offer: BoardOffer
): ReadonlyMap<BoardTarget, BoundingBox> {
    const own = [...offer.targets.keys()].flatMap((target): [BoardTarget, BoundingBox][] => {
        const ring = ownChipRing(offer, target)
        if (!ring) {
            return []
        }
        const { at, height } = ring
        const width = target.startsWith('military:') ? ServiceRing.width : height
        return [[target, { x: at.x - width / 2, y: at.y - height / 2, width, height }]]
    })
    const ways = placeWayPictures(state, offer).map(
        ({ picture, at }): [BoardTarget, BoundingBox] => [
            picture.target,
            squareAround(at, wayPictureSpan(picture.ring, wayPictureSize(offer)))
        ]
    )
    const guilds = Object.entries(GuildAreas).flatMap(
        ([guild, { x, y }]): [BoardTarget, BoundingBox][] => {
            const target = [...offer.targets.keys()].find((each) => each === `guild:${guild}`)
            return target
                ? [[target, { x, y, width: GuildAreaWidth, height: GuildAreaHeight }]]
                : []
        }
    )
    return new Map([
        ...Spaces.flatMap(({ id }) => [...standingRings(state, offer, id)]),
        ...own,
        ...ways,
        ...guilds
    ])
}

/** R-4.6.3 */
function farmBoxes(state: HydratedFeudumGameState, target: BoardTarget): BoundingBox[] {
    const space = Spaces.find(({ id }) => spaceTarget(id) === target)
    if (!space) {
        return []
    }
    const { plate, ruler } = spaceGeometry(space.id)
    const kinds = goodKinds(state.spaces[space.id].goods).length
    return [plateBox(plate, kinds), squareAround(ruler, MarkerFrame)]
}

export function litBoxes(state: HydratedFeudumGameState, offer: BoardOffer): LitBox[] {
    return boxesOf(
        state,
        offer,
        litTargets(offer).filter((target) => !offer.targets.get(target)?.grown)
    )
}

/** R-3.16.3, R-4.3-H3 The one pressed first, then in board order, as the game would pick. */
export function meetingBoxes(state: HydratedFeudumGameState, offer: BoardOffer): LitBox[] {
    const inRole = (role: 'lit' | 'picked') => (target: BoardTarget) =>
        offer.targets.get(target)?.role === role
    const spaces = Spaces.map(({ id }) => spaceTarget(id))
    return boxesOf(state, offer, [
        ...spaces.filter(inRole('picked')),
        ...spaces.filter(inRole('lit'))
    ])
}

function boxesOf(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    targets: readonly BoardTarget[]
): LitBox[] {
    if (targets.length === 0) {
        return []
    }
    const rings = ringsOf(state, offer)
    const placed = [...mapChips(state, offer).values()].flat()
    return targets.flatMap((target) => {
        const drawn = [
            ...placedBoxes(
                offer,
                placed.filter((chip) => chip.target === target)
            ),
            ...ownChipBoxes(offer, target)
        ]
        const chips = [
            ...drawn,
            ...ownCrossEdges(offer, target).map(({ x, y }) => ({ x, y, width: 0, height: 0 }))
        ]
        const ring = rings.get(target) ?? (chips.length > 0 ? unionOfBoxes(chips) : undefined)
        if (!ring) {
            return []
        }
        const chip = chipOf(offer, target)
        if (chip?.haul) {
            const farm = sendsItsOwn(chip) ? farmBoxes(state, target) : []
            return [{ target, ring, box: unionOfBoxes([ring, ...farm]), drawn: ring }]
        }
        const crosses = previewCrossBoxes(offer, target)
        return [
            {
                target,
                ring,
                box: unionOfBoxes([ring, ...chips]),
                drawn: unionOfBoxes([ring, ...drawn, ...crosses])
            }
        ]
    })
}
