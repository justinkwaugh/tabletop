import type { BoundingBox } from '@tabletop/common'
import { Spaces, type HydratedFeudumGameState, type SpaceId } from '@tabletop/feudum'
import { LandscapeSize, spaceGeometry, SpaceRingFrame } from '$lib/utils/boardGeometry.js'
import type { AskGround, AskGroup, AskSizes } from './askTabs.js'
import { spaceTarget, type BoardOffer, type BoardTarget } from './boardOffer.js'
import { squareAround } from './boxes.js'
import type { ChipSize } from './chipSize.js'
import { tabTable } from './haulTabs.js'
import type { AskedLandscape } from './landscapesDraft.svelte.js'
import { unionOfBoxes } from './packedChips.js'
import { pressReaches, type PressReach } from './pressRoom.js'

/** R-4.3.4 */
export interface CollectGroup extends AskGroup {
    readonly digits: number
    readonly toll: boolean
    readonly barrel: boolean
}

export type CollectGround = AskGround<CollectGroup>

/** In px. */
const Wider = { take: 14, digit: 10, toll: 28, barrel: 14 } as const

export const barrelWidth = ({ cell }: AskSizes): number => cell + Wider.barrel

function rowWidth({ digits, toll, barrel }: CollectGroup, sizes: AskSizes): number {
    const { cell, gap } = sizes
    const take = cell + Wider.take + (digits - 1) * Wider.digit + (toll ? Wider.toll : 0)
    return take + (barrel ? gap + barrelWidth(sizes) : 0) + gap + cell
}

const discRing = (spaceId: SpaceId): BoundingBox =>
    squareAround(spaceGeometry(spaceId).centre, SpaceRingFrame)

const CountOver = 11

function tileBox(spaceId: SpaceId): BoundingBox {
    const { landscape } = spaceGeometry(spaceId)
    const { x, y, width, height } = squareAround(landscape, LandscapeSize)
    return { x, y, width: width + CountOver, height: height + CountOver }
}

/** R-4.3.4 Every landscape as it was before any was answered, so no chip moves as another is. */
export function collectGround(
    state: HydratedFeudumGameState,
    offer: BoardOffer,
    spaces: readonly AskedLandscape[],
    sizes: AskSizes
): CollectGround {
    const { kept, spared } = tabTable(state, offer)
    const groups = spaces
        .map(({ spaceId, kept: brings, paid, barrel }): CollectGroup => ({
            spaceId,
            rows: 1,
            rings: [discRing(spaceId)],
            whole: unionOfBoxes([discRing(spaceId), tileBox(spaceId)]),
            digits: `${brings}`.length,
            toll: paid > 0,
            barrel: barrel !== undefined
        }))
        .toSorted((one, other) => one.rings[0].y - other.rings[0].y)
    return {
        groups,
        sizes,
        across: (own, at) => Math.max(...own.map((group) => rowWidth(group, at))),
        kept: groups.map(({ spaceId }) => tileBox(spaceId)),
        spared: [...kept, ...spared]
    }
}

/** In board units. */
export function collectPresses(
    { targets }: BoardOffer,
    { press, across }: ChipSize
): ReadonlyMap<BoardTarget, PressReach> {
    const answered = Spaces.filter(({ id }) => targets.get(spaceTarget(id))?.asksAgain)
    const boxes = answered.map(({ id }) => {
        const ring = discRing(id)
        return { ring, box: unionOfBoxes([ring, tileBox(id)]) }
    })
    const reaches = pressReaches(
        boxes.map(({ box }) => box),
        { size: across === undefined ? 0 : 2 * press }
    )
    return new Map(
        answered.map(({ id }, index) => {
            const { ring, box } = boxes[index]
            const { left, top, right, bottom } = reaches[index]
            return [
                spaceTarget(id),
                {
                    left: ring.x - box.x + left,
                    top: ring.y - box.y + top,
                    right: box.x + box.width - ring.x - ring.width + right,
                    bottom: box.y + box.height - ring.y - ring.height + bottom
                }
            ]
        })
    )
}
