import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import type { TableView } from '$lib/utils/tableView.js'
import { askStand, askStandsIn } from './askTabs.js'
import { grownBy, meets } from './boxes.js'
import { clearCorner } from './clearView.js'
import type { CollectGround } from './collectChips.js'
import { unionOfBoxes } from './packedChips.js'
import { zoomRowIn } from './tabNudge.js'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function asked(fixture: string) {
    const table = await fixtureNamed(fixture).build()
    host = table.host
    const session = await table.host.openSeat(table.seat)
    flushSync()
    await settled(session)
    const ground = session.collectChips
    assertExists(ground, 'R-4.3.4 The landscapes asked about have their chips')
    return { session, ground, seat: table.seat }
}

function viewOver(
    ground: CollectGround,
    [width, height, scale]: readonly [number, number, number],
    slides: boolean
): TableView {
    const all = unionOfBoxes(ground.groups.flatMap(({ rings }) => rings))
    const size = { width: width / scale, height: height / scale }
    const about = {
        x: all.x + (all.width - size.width) / 2,
        y: all.y + (all.height - size.height) / 2,
        ...size,
        scale
    }
    const corner = slides
        ? clearCorner(
              (one) => askStandsIn(ground, one),
              about,
              about,
              (at) => at
          ).at
        : about
    return { ...about, x: corner.x, y: corner.y }
}

const Views = [
    ['a desk', [1250, 690, 0.746], false],
    ['a phone, its view slid', [375, 560, 0.56], true],
    ['a phone held sideways, its view slid', [700, 320, 0.5036], true],
    ['the narrowest phone held sideways, its view slid', [327, 282, 0.5036], true]
] as const

describe('R-4.3.4 Contract, Round end: how the landscapes’ chips stand', () => {
    for (const [name, size, slides] of Views) {
        for (const fixture of ['dawn-collect-close', 'dawn-collect-mine', 'dawn-collect-five']) {
            it(`${name}, ${fixture}: clear of each other, of every landscape asked about and the zoom row`, async () => {
                const { ground } = await asked(fixture)
                const view = viewOver(ground, size, slides)
                const onScreen = ({ x, y, width, height }: (typeof ground.kept)[number]) => ({
                    x: (x - view.x) * view.scale,
                    y: (y - view.y) * view.scale,
                    width: width * view.scale,
                    height: height * view.scale
                })
                const stand = askStand(ground, view)
                expect(stand.length).toBeGreaterThan(0)
                const kept = [
                    ...ground.groups.flatMap(({ rings }) => rings),
                    ...ground.kept,
                    zoomRowIn(view)
                ].map(onScreen)
                for (const [index, { box }] of stand.entries()) {
                    expect(kept.filter((one) => meets(box, one))).toEqual([])
                    expect(stand.slice(index + 1).filter((one) => meets(box, one.box))).toEqual([])
                    expect(box.x).toBeGreaterThanOrEqual(0)
                    expect(box.y).toBeGreaterThanOrEqual(0)
                    expect(box.x + box.width).toBeLessThanOrEqual(size[0])
                    expect(box.y + box.height).toBeLessThanOrEqual(size[1])
                }
            })
        }
    }

    it('no finer slide is tried for them, as one is for hungry pawns', async () => {
        const { ground } = await asked('dawn-collect-five')
        const view = viewOver(ground, [327, 282, 0.5036], false)
        const tries = (hungry?: boolean) => {
            const tried: TableView[] = []
            clearCorner(
                (one) => {
                    tried.push(one)
                    return { ...askStandsIn({ ...ground, hungry }, one), clear: false, cost: 20 }
                },
                view,
                view,
                (at) => at
            )
            return tried.length
        }
        expect(tries(ground.hungry)).toBe(81)
        expect(tries(true)).toBeGreaterThan(81)
    })

    it('one box for two: no tail runs over a landscape’s picture', async () => {
        const { ground } = await asked('dawn-collect-mine')
        const view = viewOver(ground, [516, 190, 0.5036], true)
        const [{ groups, box, tails }, ...others] = askStand(ground, view)
        expect(others).toEqual([])
        expect(groups).toHaveLength(2)
        for (const { base, tip } of tails) {
            const run = Array.from({ length: 21 }, (_, step) => ({
                x: view.x + (box.x + base.x + ((tip.x - base.x) * step) / 20) / view.scale,
                y: view.y + (box.y + base.y + ((tip.y - base.y) * step) / 20) / view.scale
            }))
            for (const tile of ground.kept) {
                // A round tip may reach just inside the picture's corner.
                const inner = grownBy(tile, -tile.width / 6)
                expect(run.filter((at) => meets(inner, { ...at, width: 0, height: 0 }))).toEqual([])
            }
        }
    })

    it('R-4.12.3 a press on one chip, and another seat’s collection, move no chip', async () => {
        const { session, ground } = await asked('dawn-collect-five')
        const [first] = ground.groups
        await session.pressCollect(first.spaceId, 'take')
        flushSync()
        expect(session.collectChips).toEqual({ ...ground, across: expect.any(Function) })
        const [, , serf] = host?.order ?? []
        await host?.send(serf, { type: ActionType.CollectLandscapes, spaceIds: [] })
        await settled(session)
        expect(session.collectChips?.groups).toEqual(ground.groups)
        expect(session.landscapes.open).toHaveLength(1)
    })

    it('Contract, Phone layout: no hand and no played card lies over the view a seat collects in', async () => {
        const { session } = await asked('dawn-collect-writs')
        const everySeat = await host?.openHotseat()
        assertExists(everySeat, 'One screen for every seat')
        await settled(everySeat)
        for (const table of [session, everySeat]) {
            expect(table.collectChips?.groups).toHaveLength(2)
            expect(table.bottomHand).toBeUndefined()
            expect(table.tableSlot).toBeUndefined()
        }
    })

    it('R-4.10.2 the barrel’s count moves and widens no chip', async () => {
        const { session, ground } = await asked('dawn-collect-mine')
        const mine = session.landscapes.panel?.spaces.find(({ barrel }) => barrel)
        assertExists(mine, 'One landscape is a sulfur mine')
        await session.pressCollect(mine.spaceId, 'barrel')
        flushSync()
        expect(session.collectChips?.groups).toEqual(ground.groups)
        const { across, sizes, groups } = ground
        expect(session.collectChips?.across(groups, sizes)).toBe(across(groups, sizes))
    })
})
