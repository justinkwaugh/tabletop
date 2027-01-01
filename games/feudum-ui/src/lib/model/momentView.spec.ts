import { describe, expect, it } from 'vitest'
import type { SpaceId } from '@tabletop/feudum'
import { MapArea } from '$lib/utils/boardGeometry.js'
import { holds } from './boxes.js'
import { momentScale, momentView } from './momentView.js'
import { stepBox } from './stepFrame.js'

const Desk = { width: 1240, height: 624 }
const Phone = { width: 355, height: 428 }
const Sideways = { width: 792, height: 236 }
const boxes = (...spaces: SpaceId[]) => spaces.map(stepBox)

describe('Contract, The moment: what its map shows', () => {
    it.each([
        ['a desk', Desk, 0.7753],
        ['an upright phone', Phone, 0.5036],
        ['a phone held sideways', Sideways, 0.5036]
    ])(
        'on %s two near places stand whole, at the table’s own size, and no ground past the map',
        (_, room, scale) => {
            const places = boxes('space.forest.1', 'space.forest.2')
            const view = momentView(room, scale, places)
            expect(room.width / view.width).toBeCloseTo(momentScale(room, scale), 6)
            expect(places.every((place) => holds(view, place))).toBe(true)
            expect(view.y).toBeGreaterThanOrEqual(MapArea.y - 1e-6)
            expect(view.y + view.height).toBeLessThanOrEqual(MapArea.y + MapArea.height + 1e-6)
        }
    )

    it('a room as tall as the map draws it larger, never with bare ground under it', () => {
        const view = momentView({ width: 1240, height: 1000 }, 0.5, [])
        expect(view.height).toBeCloseTo(MapArea.height, 6)
        expect(view.y).toBeCloseTo(MapArea.y, 6)
    })

    it('places far apart on a phone are all in, drawn smaller', () => {
        const places = boxes('space.sea.2', 'space.mountain.2')
        const view = momentView(Phone, 0.5036, places)
        expect(places.every((place) => holds(view, place))).toBe(true)
        expect(Phone.width / view.width).toBeLessThan(0.5036)
        expect(view.width / view.height).toBeCloseTo(Phone.width / Phone.height, 6)
    })

    it('with no place it shows the map’s middle', () => {
        const { x, width } = momentView(Phone, 0.5036, [])
        expect(x + width / 2).toBeCloseTo(MapArea.x + MapArea.width / 2, 6)
    })
})
