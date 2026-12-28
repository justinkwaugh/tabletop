// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { ActionType, waysOf } from '@tabletop/roads-and-boats'
import { distance, homeSpot } from '$lib/map/geometry.js'
import { played, scenario } from '../../testing/scenarios.js'
import { exhibitionIn, type View } from './exhibition.js'

const HOST = '1,1'
const spot = homeSpot(HOST)

function sight(changes: Partial<View> = {}): View {
    const { x, y } = spot
    return { left: x - 900, right: x + 900, top: y - 600, bottom: y + 600, scale: 0.5, ...changes }
}

function brought(to: string) {
    const state = scenario('show-art')
    const caravan = state.transporter('ann:12')
    const way = waysOf(state, caravan, state.land()).find(({ at }) => at.place === to)
    if (!way) throw Error(`The caravan cannot go to ${to}`)
    return played('show-art', 'ann', {
        type: ActionType.Move,
        transporterId: caravan.id,
        path: way.path,
        geese: 0
    })
}

describe('an exhibition on the map', () => {
    const { before, after, action } = brought(`${HOST}/0`)

    it('is held at the home of the host, with all that the caravan brought', () => {
        const show = exhibitionIn(before, action, sight(), 1)
        expect(show).toMatchObject({ caravanId: 'ann:12', hostId: 'ben', counts: true })
        expect(show?.works).toHaveLength(4)
        expect(show?.showsBefore.map(({ works }) => works)).toEqual([3])
        expect(after.shows.at(-1)).toEqual({ hostId: 'ben', playerId: 'ann', works: 4 })
        assertExists(show, 'An exhibition is held')
        expect(distance(show.stop, spot)).toBeLessThan(120)
    })

    it('opens above the home, or below it where there is no room above', () => {
        expect(exhibitionIn(before, action, sight(), 1)).toMatchObject({ isBelow: false, shift: 0 })
        const high = sight({ top: spot.y - 60 })
        expect(exhibitionIn(before, action, high, 1)).toMatchObject({ isBelow: true })
    })

    it('moves aside to stay in sight', () => {
        expect(
            exhibitionIn(before, action, sight({ left: spot.x - 50 }), 1)?.shift
        ).toBeGreaterThan(0)
        expect(exhibitionIn(before, action, sight({ right: spot.x + 50 }), 1)?.shift).toBeLessThan(
            0
        )
    })

    it('is as large on the screen on every map', () => {
        expect(exhibitionIn(before, action, sight({ scale: 0.25 }), 1)?.scale).toBe(4)
    })

    it('is not held anywhere else', () => {
        const other = brought('2,1/0')
        expect(exhibitionIn(other.before, other.action, sight(), 1)).toBeUndefined()
    })
})
