import { setJourneyman, setMaster } from '@tabletop/feudum/testing'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { GuildTrackSpaces } from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { guildTable } from '$lib/testing/guildTable.js'
import type { FeudumHost } from '$lib/testing/sessionHarness.js'
import {
    GuildAreaHeight,
    GuildAreaWidth,
    GuildAreas,
    guildPrinted,
    westGuild
} from '$lib/utils/boardGeometry.js'
import { reeveNote, strongestChip } from './boardOffer.js'
import { reeveChipBoxes, reeveChipObstacles, reeveChipPlace, reeveSpotAt } from './reeveChip.js'
import { reeveGuildOf, reeveSpaceOf } from './reeveSpot.js'
import { chipSizesAt, PlainSizes, sized } from './chipSize.js'
import { chipLayout } from './spaceChips.js'

const meets = (a: BoundingBox, b: BoundingBox) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

type Arrange = Parameters<typeof guildTable>[0]

async function stateOf(arrange: Arrange) {
    const table = await guildTable(arrange)
    host = table.host
    return table
}

describe('Contract, Follow-ups: a reeve spot’s chip and cross on its own board', () => {
    const chip = (points: number, { pressed } = PlainSizes) => {
        const drawn = strongestChip([reeveNote('merchant', points)])
        assertExists(drawn, 'The reeve note is a chip')
        return { ...chipLayout(sized(drawn, pressed)), unit: pressed.unit }
    }
    const atRest = chipSizesAt(0.618, false)
    const spots = GuildTrackSpaces.filter(({ rank }) => rank !== 'apprentice')

    it.each(spots.map(({ id }) => id))(
        'R-4.7 %s: the chip and its cross stand whole on the board, clear of the spot and the track’s other pieces',
        (id) => {
            const guild = reeveGuildOf(id)
            assertExists(guild, 'A guild track space')
            const area = GuildAreas[guild]
            for (const size of [chip(1), chip(2), chip(1, atRest), chip(2, atRest)]) {
                const boxes = reeveChipBoxes(reeveSpotAt(id), reeveChipPlace(id, size), size)
                for (const box of boxes) {
                    expect(box.x).toBeGreaterThanOrEqual(area.x)
                    expect(box.y).toBeGreaterThanOrEqual(area.y)
                    expect(box.x + box.width).toBeLessThanOrEqual(area.x + GuildAreaWidth)
                    expect(box.y + box.height).toBeLessThanOrEqual(area.y + GuildAreaHeight)
                    for (const obstacle of reeveChipObstacles(id)) {
                        expect(meets(box, obstacle), JSON.stringify({ box, obstacle })).toBe(false)
                    }
                }
            }
        }
    )

    it.each(spots.map(({ id }) => id))(
        'R-4.7 %s: on a printed board, whose track runs down its edge, the chip stands beside the spot toward the map',
        (id) => {
            const guild = reeveGuildOf(id)
            assertExists(guild, 'A guild track space')
            if (!guildPrinted(guild)) {
                return
            }
            const place = reeveChipPlace(id, chip(1))
            expect(place.y).toBe(0)
            expect(Math.sign(place.x)).toBe(westGuild(guild) ? 1 : -1)
            expect(place.cross).toBe(westGuild(guild) ? 1 : -1)
        }
    )

    /** The board's px to a unit at 1440 by 900 and at 1024 by 768. */
    const DeskScales = { desk: 0.779, tablet: 0.622 } as const

    it.each(
        Object.entries(DeskScales).flatMap(([width, scale]) =>
            spots.map(({ id }) => [width, id, scale] as const)
        )
    )(
        'R-4.7 on a %s, %s: a clear place is found for the chip and its cross, never the last resort',
        (_width, id, scale) => {
            const guild = reeveGuildOf(id)
            assertExists(guild, 'A guild track space')
            const area = GuildAreas[guild]
            for (const points of [1, 2]) {
                const size = chip(points, chipSizesAt(scale, false))
                const boxes = reeveChipBoxes(reeveSpotAt(id), reeveChipPlace(id, size), size)
                for (const box of boxes) {
                    expect(box.x).toBeGreaterThanOrEqual(area.x)
                    expect(box.y).toBeGreaterThanOrEqual(area.y)
                    expect(box.x + box.width).toBeLessThanOrEqual(area.x + GuildAreaWidth)
                    expect(box.y + box.height).toBeLessThanOrEqual(area.y + GuildAreaHeight)
                    for (const obstacle of reeveChipObstacles(id)) {
                        expect(meets(box, obstacle), JSON.stringify({ box, obstacle })).toBe(false)
                    }
                }
            }
        }
    )

    it('Contract, Follow-ups: the chip is a large one, so its +N reads on a desk', () => {
        expect(reeveNote('merchant', 2)).toMatchObject({ large: true })
    })
})

describe('R-4.7 Where a reeve placed now stands: the seat’s own rank in the guild', () => {
    it('R-4.7 a journeyman’s, after its pull', async () => {
        const { session, seat } = await stateOf((state, { seat, other }) => {
            setJourneyman(state, seat, 'merchant', other)
        })
        expect(reeveSpaceOf(session.gameState, seat, 'merchant')).toBe(
            'guild.merchant.track.journeyman'
        )
    })

    it('R-4.7 a master’s, after its push', async () => {
        const { session, seat } = await stateOf((state, { seat }) => {
            setMaster(state, seat, 'merchant')
        })
        expect(reeveSpaceOf(session.gameState, seat, 'merchant')).toBe(
            'guild.merchant.track.master'
        )
    })

    it('R-4.7 none with no rank there', async () => {
        const { session, seat } = await stateOf((state, { seat }) => {
            setMaster(state, seat, 'merchant')
        })
        expect(reeveSpaceOf(session.gameState, seat, 'noble')).toBeUndefined()
    })

    it('R-4.7 none for an apprentice, whose rank no reeve stands on', async () => {
        const { session, seat, other } = await stateOf(() => undefined)
        // R-4.5.3 A three-seat table ranks no apprentice, so the track is set on the state read.
        const state = session.gameState
        state.guilds.tracks.merchant = {
            master: { playerId: other, reeve: false },
            apprentice: { playerId: seat, reeve: false }
        }
        expect(reeveSpaceOf(state, seat, 'merchant')).toBeUndefined()
    })
})
