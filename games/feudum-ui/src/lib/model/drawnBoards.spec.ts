import { assertExists, type BoundingBox } from '@tabletop/common'
import { GuildTrackSpaces } from '@tabletop/feudum'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { guildTable } from '$lib/testing/guildTable.js'
import type { FeudumHost } from '$lib/testing/sessionHarness.js'
import { GuildAreaHeight, GuildAreaWidth, GuildAreas, westGuild } from '$lib/utils/boardGeometry.js'
import { pickFrameOf } from './pickFrame.js'
import { reeveNote, reeveTarget, strongestChip, type BoardOffer } from './boardOffer.js'
import { declineAt, DeclinePress } from './chipPairs.js'
import {
    reeveChipBoxes,
    reeveChipPlace,
    reeveChipReach,
    reeveReachPast,
    reeveSpotAt
} from './reeveChip.js'
import { reeveGuildOf } from './reeveSpot.js'
import { chipSizesAt, sized } from './chipSize.js'
import { chipLayout } from './spaceChips.js'

vi.mock('$lib/art/suppliedFiles.js', () => ({ suppliedFiles: {} }))

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

/** The error of a place read in floating point, in board units. */
const Hair = 0.02

describe('R-4.7 a reeve spot’s chip on a board drawn without its print', () => {
    const spots = GuildTrackSpaces.filter(({ rank }) => rank !== 'apprentice')
    const scales = Array.from({ length: 161 }, (_, index) => 0.6 + index * 0.0025)

    it.each(spots.map(({ id }) => id))(
        '%s: at every scale a phone frames its board at, the chip and its cross stand on it',
        (id) => {
            const guild = reeveGuildOf(id)
            assertExists(guild, 'A guild track space')
            const area = { ...GuildAreas[guild], width: GuildAreaWidth, height: GuildAreaHeight }
            const drawn = strongestChip([reeveNote('merchant', 1)])
            assertExists(drawn, 'The reeve note is a chip')
            const holds = ({ x, y, width, height }: BoundingBox) =>
                x >= area.x - Hair &&
                y >= area.y - Hair &&
                x + width <= area.x + area.width + Hair &&
                y + height <= area.y + area.height + Hair
            const off = scales.filter((scale) => {
                const { pressed } = chipSizesAt(scale, true)
                const size = { ...chipLayout(sized(drawn, pressed)), unit: pressed.unit }
                const boxes = reeveChipBoxes(reeveSpotAt(id), reeveChipPlace(id, size), size)
                return !boxes.every(holds)
            })
            expect(off).toEqual([])
        }
    )

    it.each(spots.map(({ id }) => id))(
        '%s: at an upright phone’s rest, the chip and its cross’s press reach past the board into the map no farther than a board’s width',
        (id) => {
            const guild = reeveGuildOf(id)
            assertExists(guild, 'A guild track space')
            const board = { x: GuildAreas[guild].x, width: GuildAreaWidth }
            const inward = westGuild(guild) ? 1 : -1
            const drawn = strongestChip([reeveNote('merchant', 1)])
            assertExists(drawn, 'The reeve note is a chip')
            // The rest of an upright phone draws the table's height across the view's.
            const rests = Array.from({ length: 31 }, (_, index) => 0.3 + index * 0.01)
            const far = rests.filter((scale) => {
                const { pressed } = chipSizesAt(scale, true)
                const size = { ...chipLayout(sized(drawn, pressed)), unit: pressed.unit }
                const reach = reeveChipReach(reeveSpotAt(id), reeveChipPlace(id, size), size)
                return reeveReachPast(board, inward, reach) > GuildAreaWidth + Hair
            })
            expect(far).toEqual([])
        }
    )

    it('Contract, Pick framing: the frame holds its chip and the whole press of its red cross', async () => {
        const table = await guildTable(() => undefined)
        host = table.host
        for (const scale of [0.4, 0.5, 0.65, 0.8, 1]) {
            const { pressed } = chipSizesAt(scale, true)
            for (const { id } of spots) {
                const drawn = strongestChip([reeveNote('merchant', 1)])
                assertExists(drawn, 'The reeve note is a chip')
                const chip = sized(drawn, pressed)
                const offer: BoardOffer = {
                    targets: new Map([[reeveTarget(id), { role: 'lit', chip, declines: true }]]),
                    dimsRest: true
                }
                const rect = pickFrameOf(table.session.gameState, offer)?.rect
                assertExists(rect, 'A lit spot frames its board')
                const size = { ...chipLayout(chip), unit: pressed.unit }
                const spot = reeveSpotAt(id)
                const { x, y, cross } = reeveChipPlace(id, size)
                const press = declineAt(chip) + DeclinePress.after * pressed.unit
                const edges = [
                    spot.x + x - cross * (size.width / 2),
                    spot.x + x + cross * press
                ].toSorted((a, b) => a - b)
                expect(rect.x).toBeLessThanOrEqual(edges[0] + Hair)
                expect(rect.x + rect.width).toBeGreaterThanOrEqual(edges[1] - Hair)
                expect(rect.y).toBeLessThanOrEqual(spot.y + y - size.height / 2 + Hair)
                expect(rect.y + rect.height).toBeGreaterThanOrEqual(
                    spot.y + y + size.height / 2 - Hair
                )
            }
        }
    })
})
