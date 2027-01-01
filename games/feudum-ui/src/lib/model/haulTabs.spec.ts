import { flushSync } from 'svelte'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { openGuildFunction } from '$lib/testing/sessionSteps.js'
import type { TableView } from '$lib/utils/tableView.js'
import { sizedOffer } from './boardChrome.js'
import { NoBoardOffer, spaceTarget, type BoardOffer, type BoardTarget } from './boardOffer.js'
import { holds, meets, squareAround } from './boxes.js'
import { chipBox } from './chipPairs.js'
import { chipSizesAt } from './chipSize.js'
import {
    haulGround,
    haulGrounds,
    haulOffer,
    haulStand,
    haulTail,
    type HaulGround
} from './haulTabs.js'
import { chipLayout } from './spaceChips.js'
import type { FeudumGameSession } from './session.svelte.js'
import { zoomRowIn } from './tabNudge.js'

const Sea2 = spaceTarget('space.sea.2')
const Island3 = spaceTarget('space.island.3')
const Desert3 = spaceTarget('space.desert.3')

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

const hauled = (scale: number, phone: boolean, fixture = 'cards-harvest-farmer') =>
    standAt(scale, phone, fixture, async (session) => {
        await session.playFromHand('harvest')
    })

const traded = (scale: number, phone: boolean, fixture = 'guild-farmer-trade') =>
    standAt(scale, phone, fixture, async (session) => {
        await openGuildFunction(session, 'farmer', 'trade')
    })

async function standAt(
    scale: number,
    phone: boolean,
    fixture: string,
    open: (session: FeudumGameSession) => Promise<void>
) {
    const table = await fixtureNamed(fixture).build()
    host = table.host
    const session = await table.host.openSeat(table.seat)
    await open(session)
    flushSync()
    await settled(session)
    const { gameState: state, boardOffer } = session
    const sized = sizedOffer(boardOffer, chipSizesAt(scale, phone))
    const ground = known(haulGround(state, sized))
    return { state, boardOffer, offer: haulOffer(sized, ground), ground }
}

function known<T>(found: T | undefined): T {
    assertExists(found, 'A Harvest has its tabs')
    return found
}

const viewOf = (x: number, y: number, width: number, height: number, scale: number): TableView => ({
    x,
    y,
    width: width / scale,
    height: height / scale,
    scale
})

const Whole = viewOf(400, 40, 1250, 690, 0.746)

const targetsOf = (ground: HaulGround, view: TableView) => {
    const { tabs, counts } = haulStand(ground, view)
    return { tabs: tabs.map(({ tab }) => tab.target), counts: counts.map(({ target }) => target) }
}

const artOf = (offer: BoardOffer, target: BoardTarget) =>
    offer.targets.get(target)?.chip?.art?.map(({ kind }) => kind)

describe('Contract, Playing a card: a Harvest’s tabs, each by its farm', () => {
    it('a farm’s tab is 40 px on a desk and 34 on a phone, about 60 wide; the Farmer’s chip 30', async () => {
        const { ground: desk } = await hauled(0.746, false)
        const sizes = ({ tabs, pixel }: HaulGround) =>
            tabs.map(({ chip }) => {
                const { width, height } = chipLayout(chip)
                return [Math.round(width / pixel), Math.round(height / pixel)]
            })
        expect(sizes(desk).slice(0, 3)).toEqual([
            [138, 40],
            [138, 40],
            [138, 40]
        ])
        expect(sizes(desk)[3][1]).toBe(30)
        host?.close()
        const { ground: phone } = await hauled(0.5, true)
        expect(sizes(phone).slice(0, 3)).toEqual([
            [60, 34],
            [60, 34],
            [60, 34]
        ])
        expect(sizes(phone)[3][1]).toBe(30)
    })

    it('every farm’s tab and the Farmer’s stand where the whole map shows', async () => {
        const { offer, ground } = await hauled(0.746, false)
        const { tabs, counts } = targetsOf(ground, Whole)
        expect(tabs).toHaveLength(4)
        expect(tabs).toEqual(expect.arrayContaining([Sea2, Island3, Desert3]))
        expect(counts).toEqual([])
        const farmer = haulStand(ground, Whole).tabs.find(({ tab }) => tab.chip.haul === 'farmer')
        const { tab, at } = known(farmer)
        const { y, height } = chipBox(tab.chip, at)
        expect(y + height).toBeLessThan(tab.ring.y)
        expect(new Set(offer.packed?.places.keys())).toEqual(new Set(tabs))
    })

    it('a farm past the view has none; one half in it has one, whole in the view', async () => {
        const { ground } = await hauled(0.5, true)
        const west = viewOf(480, 60, 290, 420, 0.5)
        expect(targetsOf(ground, west).tabs).toEqual([Sea2, Island3])
        const cut = viewOf(504, 60, 280, 420, 0.5)
        const { tabs } = haulStand(ground, cut)
        expect(tabs.map(({ tab }) => tab.target)).toEqual([Sea2, Island3])
        for (const { tab, at } of tabs) {
            expect(chipBox(tab.chip, at).x).toBeGreaterThan(cut.x)
        }
    })

    it('where one can’t stand all turn to numbers, and the Farmer’s goods have the number', async () => {
        const { ground } = await hauled(0.746, false)
        const [farm] = ground.tabs
        const walls: BoundingBox[] = [
            { ...farm.ring, x: farm.ring.x - 300, width: 290 },
            { ...farm.ring, x: farm.ring.x + farm.ring.width + 10, width: 290 },
            { ...farm.ring, y: farm.ring.y - 90, height: 80 },
            { ...farm.ring, y: farm.ring.y + farm.ring.height + 10, height: 80 }
        ]
        const crowded = { ...ground, kept: [...ground.kept, ...walls] }
        const stand = haulStand(crowded, Whole)
        expect(new Set(stand.counts.map(({ target }) => target))).toEqual(
            new Set([Sea2, Island3, Desert3])
        )
        expect(stand.counts.map(({ count }) => count)).toEqual([7, 7, 7])
        expect(stand.tabs.map(({ tab }) => tab.chip.haul)).toEqual(['farmer'])
        expect(stand.tabs[0].tab.chip.art?.map(({ kind }) => kind)).toEqual([
            'good',
            'good',
            'good',
            'total'
        ])
        expect(stand.onCard).toBeUndefined()
        const alone = { ...crowded, tabs: crowded.tabs.filter(({ chip }) => chip.haul === 'farm') }
        const told = haulStand(alone, Whole)
        expect(told.tabs).toEqual([])
        expect(told.onCard?.label).toBe('Harvest 7')
    })

    it('one farm with no Farmer has the same tab', async () => {
        const { offer, ground } = await hauled(0.746, false, 'cards-harvest-beads')
        expect(targetsOf(ground, Whole)).toEqual({ tabs: [Desert3], counts: [] })
        expect(artOf(offer, Desert3)).toEqual(['good', 'good', 'good', 'total'])
    })

    it('a farm half past the view, or by the zoom row, has its number whole in the view', async () => {
        const { ground } = await hauled(0.5, true)
        const [{ ring }] = ground.tabs
        const right = ring.x + ring.width
        const foot = ring.y + ring.height
        const views = {
            left: viewOf(right - 8, 60, 280, 420, 0.5),
            right: viewOf(right - 570, 60, 280, 420, 0.5),
            top: viewOf(400, foot - 30, 280, 420, 0.5),
            'zoom row': viewOf(ring.x - 40, foot - 820, 280, 420, 0.5)
        }
        for (const [name, view] of Object.entries(views)) {
            const { counts } = haulStand(ground, view, true)
            expect(counts.length, name).toBeGreaterThan(0)
            for (const { at, radius } of counts) {
                const number = squareAround(at, 2 * radius)
                expect(holds(view, number), name).toBe(true)
                expect(meets(zoomRowIn(view), number), name).toBe(false)
            }
        }
    })

    it('another pick has no tabs, and a Harvest’s are sought once for each size', async () => {
        const { state, boardOffer } = await hauled(0.746, false)
        expect(haulGround(state, NoBoardOffer)).toBeUndefined()
        const groundAt = haulGrounds(state)
        const at = (scale: number, phone: boolean) => {
            const sizes = chipSizesAt(scale, phone)
            return groundAt(sizedOffer(boardOffer, sizes), sizes.haul)
        }
        expect(at(0.746, false)).toBe(at(0.746, false))
        expect(at(0.746, true)).not.toBe(at(0.746, false))
        expect(at(0.5, true)).not.toBe(at(0.746, true))
    })

    it('the same view gives the same places', async () => {
        const { ground } = await hauled(0.746, false)
        expect(haulStand(ground, Whole)).toEqual(haulStand(ground, Whole))
    })
})

describe('Contract, Guild and Feast: the Farmer’s trade has the same tabs, each good with its number', () => {
    const sizes = ({ tabs, pixel }: HaulGround) =>
        tabs.map(({ target, chip }) => {
            const { width, height } = chipLayout(chip)
            return [target, Math.round(width / pixel), Math.round(height / pixel)]
        })

    it('R-4.6.3 a tab is as tall as a Harvest’s, its goods side by side', async () => {
        const { ground: desk } = await traded(0.746, false)
        expect(sizes(desk)).toEqual([
            [Sea2, 133, 40],
            [Island3, 72, 40]
        ])
        const { ground: phone, offer } = await traded(0.5, true)
        expect(sizes(phone)).toEqual([
            [Sea2, 109, 34],
            [Island3, 58, 34]
        ])
        expect(
            chipLayout(known(offer.targets.get(Sea2)?.chip)).pieces.map(({ text }) => text)
        ).toEqual(['2', '2'])
    })

    it('R-4.6.3 where they can’t all stand each farm’s ring has the number of its goods, and nothing tells them again', async () => {
        const { ground } = await traded(0.5, true)
        const { tabs, counts, onCard } = haulStand(ground, viewOf(400, 40, 300, 600, 0.5), true)
        expect(tabs).toEqual([])
        expect(counts.map(({ target, count }) => [target, count])).toEqual([
            [Sea2, 4],
            [Island3, 3]
        ])
        expect(onCard).toBeUndefined()
    })
})

describe('Contract, Pick conventions: a tab’s tail', () => {
    it('runs from the tab to its own ring, 16 px wide where it leaves the tab', async () => {
        const { ground } = await hauled(0.746, false)
        const { tabs } = haulStand(ground, Whole)
        for (const { tab, at } of tabs) {
            const tail = haulTail(tab, at, chipLayout(tab.chip))
            const angle = (tail.turn * Math.PI) / 180
            const reach = tail.start + tail.fill.length
            const tip = {
                x: at.x + tail.from.x + Math.cos(angle) * reach,
                y: at.y + tail.from.y + Math.sin(angle) * reach
            }
            const middle = {
                x: tab.ring.x + tab.ring.width / 2,
                y: tab.ring.y + tab.ring.height / 2
            }
            const off = Math.hypot(tip.x - middle.x, tip.y - middle.y) - tab.ring.width / 2
            expect(Math.abs(off / ground.pixel), tab.target).toBeLessThan(4)
            const wide = (tail.rim.half + tail.fill.half) / ground.pixel
            expect(wide, tab.target).toBeCloseTo(16, 0)
        }
    })
})
