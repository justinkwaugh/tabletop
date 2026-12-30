import { Spaces, type HydratedFeudumGameState, type SpaceId } from '@tabletop/feudum'
import { beforeAll, describe, expect, it } from 'vitest'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { hydrated } from '$lib/testing/sessionSteps.js'
import { SpaceRingFrame, plateBox, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { spaceTarget, type MarkerPreview } from './boardOffer.js'
import { DeclineRadius, chipSizesAt } from './chipSize.js'
import { previewCrosses, type PreviewCross } from './crossNudge.js'
import { goodKinds } from './mapView.js'
import { PreviewRing } from './ownChips.js'
import { TabMargin, tabNudges } from './tabNudge.js'

const Roles = ['ruler', 'subject', 'serf'] as const
const Sides = ['left', 'right'] as const
/** A phone's px to the board unit, its map framed as it rests. */
const Scale = 0.533
const { pressed } = chipSizesAt(Scale, true)
const radius = DeclineRadius * pressed.unit

const preview = (spaceId: SpaceId, role: MarkerPreview['role']): MarkerPreview => ({
    target: spaceTarget(spaceId),
    playerId: 'p1',
    spaceId,
    role,
    declines: true,
    size: pressed
})

function viewCutting(
    { place: { ring } }: PreviewCross,
    side: (typeof Sides)[number],
    shows: number
) {
    const width = 330 / Scale
    const height = 420 / Scale
    return {
        x: side === 'left' ? ring.x + ring.width - shows : ring.x + shows - width,
        y: ring.y - height / 2,
        width,
        height,
        scale: Scale
    }
}

describe('Contract, Pick conventions: a previewed marker’s cross that the view would cut', () => {
    let state: HydratedFeudumGameState

    beforeAll(async () => {
        const { host } = await fixtureNamed('cards-influence-two').build()
        state = hydrated(host.state)
    })

    function nudged() {
        return Spaces.flatMap(({ id }) =>
            Roles.flatMap((role) => {
                const [cross] = previewCrosses(state, { previews: [preview(id, role)] })
                const { box, target, dropAt } = cross.place
                return Sides.flatMap((side) =>
                    [2, 20, 41, 60, 80].map((shows) => {
                        const view = viewCutting(cross, side, shows)
                        const across = tabNudges([cross.place], view).get(target) ?? NaN
                        const down = dropAt(across) ?? NaN
                        const at = { x: box.x + radius + across, y: box.y + radius + down }
                        return {
                            name: `${id} ${role}, ${shows} from the ${side}`,
                            id,
                            role,
                            view,
                            down,
                            at
                        }
                    })
                )
            })
        )
    }

    it('stands whole, clear of the sides, while any of its space’s ring shows', () => {
        const margin = TabMargin / Scale - 1e-6
        const cut = nudged().filter(({ at, view }) => {
            const left = at.x - radius - view.x
            const right = view.x + view.width - at.x - radius
            return !(left >= margin && right >= margin)
        })
        expect(cut.map(({ name }) => name)).toEqual([])
    })

    it('goes down only as far as clears its marker, its space’s ring and its goods', () => {
        const over = nudged().filter(({ id, role, at }) => {
            const { centre, plate, [role]: marker } = spaceGeometry(id)
            const kinds = goodKinds(state.spaces[id].goods).length
            const goods = plateBox(plate, kinds)
            const off = Math.max(goods.x - at.x, 0, at.x - goods.x - goods.width)
            const below = Math.max(goods.y - at.y, 0, at.y - goods.y - goods.height)
            const ringGap = Math.hypot(at.x - centre.x, at.y - centre.y) - SpaceRingFrame / 2
            return (
                ringGap < radius - 1e-6 ||
                Math.hypot(at.x - marker.x, at.y - marker.y) < radius + PreviewRing ||
                (kinds > 0 && Math.hypot(off, below) < radius)
            )
        })
        expect(over.map(({ name }) => name)).toEqual([])
        expect(Math.max(...nudged().map(({ down }) => down * Scale))).toBeLessThan(14)
    })

    it('in its own place it goes nowhere', () => {
        const downs = Spaces.flatMap(({ id }) =>
            Roles.flatMap((role) =>
                previewCrosses(state, { previews: [preview(id, role)] }).map(({ place }) =>
                    place.dropAt(0)
                )
            )
        )
        expect(new Set(downs)).toEqual(new Set([0]))
    })

    it('a marker whose space can’t be left out has none', () => {
        const kept = { ...preview('space.forest.1', 'ruler'), declines: false }
        const previews = [kept, preview('space.forest.2', 'ruler')]
        expect(previewCrosses(state, { previews }).map((one) => one.preview.spaceId)).toEqual([
            'space.forest.2'
        ])
    })
})
