import { expect, type JSHandle, type Locator } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expectOverItsFarm } from './harvestPopup.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { EveryWidth, expectFramed, expectPressable, meets } from './pressable.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

const Desert3 = 'space:space.desert.3'
const AllOnto = 'Harvest 9 onto the farm'
const Favours = 'Favours: 6 onto the farm, 3 to you, beads turn to seals'

/** In px. */
const Good = { good: 34, plate: 42 } as const
interface Shape {
    readonly width: number
    readonly height: number
}
type Held = 'desk' | 'upright' | 'sideways'
const Dealt: Record<Held, Shape & { lines: number[]; gap: number }> = {
    desk: { width: 222, height: 170, lines: [4, 4, 1], gap: 4 },
    upright: { width: 222, height: 170, lines: [4, 4, 1], gap: 4 },
    // Held sideways a third row would be too many for the view.
    sideways: { width: 238, height: 94, lines: [5, 4], gap: 3 }
}
const Ways: Record<Held, Shape> = {
    desk: { width: 361, height: 119 },
    upright: { width: 275, height: 107 },
    sideways: { width: 275, height: 107 }
}
const Split: Record<Held, Shape & { columns: number }> = {
    desk: { width: 339, height: 115, columns: 6 },
    upright: { width: 247, height: 161, columns: 4 },
    sideways: { width: 321, height: 115, columns: 6 }
}
const Near = 2
/** In px. */
const OffItsFarm = 8
const Hair = 0.6
const Finger = 44
const StandsMs = 500
const SlackMs = 120
const FliesMs = 700

const panelOf = (table: ScenarioTable) => table.popup().locator('[data-popup-panel]')
const goods = (table: ScenarioTable) => table.popup().locator('[data-picture="good"]')
const cross = (table: ScenarioTable) => table.popup().locator('[data-popup-decline]')
const pips = (table: ScenarioTable, fill: 'filled' | 'empty') =>
    table.popup().locator(`[data-cost-pip="${fill}"]`)
const plainGood = (table: ScenarioTable) =>
    table
        .popup()
        .locator('[data-row]:not([data-row^="Sulfur"]) [data-picture="good"][aria-pressed="false"]')
        .first()

function sizesAt<Size>(table: ScenarioTable, of: Readonly<Record<Held, Size>>): Size {
    const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
    return width < 640 ? of.upright : height <= 520 ? of.sideways : of.desk
}

const centreOf = ({ x, width }: BoundingBox) => x + width / 2

async function linesOf(drawn: Locator): Promise<number[]> {
    const tops = await drawn.evaluateAll((all) =>
        all.map((one) => Math.round(one.getBoundingClientRect().top))
    )
    return [...new Set(tops)].map((top) => tops.filter((one) => one === top).length)
}

async function expectDarkRoundTheFarm(table: ScenarioTable): Promise<void> {
    await expect(table.pick(Desert3)).toHaveAttribute('data-pick-role', 'picked')
    await expect(table.page.locator('[data-board-surface] [data-pick-role="lit"]')).toHaveCount(0)
    expect(await table.mapDims()).toBe(true)
}

async function inspect(table: ScenarioTable): Promise<void> {
    await table.playCard('Harvest')
    await table.pressPick(Desert3)
    await table.boardAtRest(table.popup())
}

scenario(
    'S21 R-3.11.3 Contract, Playing a card: the goods lie four across on cream plates, their tab centred, the cross outside, the farm aglow on the dark map',
    'cards-harvest-bead',
    async (table) => {
        await table.playCard('Harvest')
        const before = await mapPlace(table)
        await table.pressPick(Desert3)
        await table.boardAtRest(table.popup())
        expect((await mapPlace(table)).scale).toBeGreaterThan(before.scale - 0.0001)
        await expectDarkRoundTheFarm(table)
        await expect(goods(table)).toHaveCount(9)
        const size = sizesAt(table, Dealt)
        expect(await linesOf(goods(table))).toEqual(size.lines)
        const panel = await boxOf(panelOf(table))
        expect(Math.abs(panel.width - size.width)).toBeLessThanOrEqual(1)
        expect(Math.abs(panel.height - size.height)).toBeLessThanOrEqual(1)
        const plate = await boxOf(goods(table).first().locator('[data-dealt-good]'))
        expect(Math.abs(plate.width - Good.plate)).toBeLessThanOrEqual(Hair)
        expect(Math.abs(plate.height - Good.plate)).toBeLessThanOrEqual(Hair)
        const good = await boxOf(goods(table).first().locator('svg'))
        expect(Math.abs(good.width - Good.good)).toBeLessThanOrEqual(Hair)
        const [one, two] = await Promise.all([0, 1].map((at) => boxOf(goods(table).nth(at))))
        expect(Math.abs(two.x - (one.x + one.width) - size.gap)).toBeLessThanOrEqual(Hair)

        const tab = table.popup().locator('[data-cost-tab]')
        const tabBox = await boxOf(tab)
        expect(Math.abs(centreOf(tabBox) - centreOf(panel))).toBeLessThanOrEqual(1)
        // R-3.11.2 The bead turns to a seal, then a pip for each favour.
        await expect(tab).toHaveAccessibleName('1 bead turns to a seal, 0 of 3 favours taken')
        await expect(pips(table, 'empty')).toHaveCount(3)

        expect(meets(await boxOf(cross(table)), panel)).toBe(false)
        await expectPressable(table, table.popup().locator('[data-picture], [data-popup-decline]'))
        await expectFramed(table, [panelOf(table), tab, cross(table)])
        await expect(table.undo()).toHaveCount(0)
    },
    EveryWidth
)

async function expectClearInView(table: ScenarioTable, parts: readonly Locator[]): Promise<void> {
    const farm = table.page.locator('[data-board-surface] [data-motion="disc:space.desert.3"]')
    const all = [...parts, farm]
    await expectFramed(table, all)
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const apart = [
        await boxOf(table.page.locator('[data-own-plate]')),
        await boxOf(table.page.locator(ZoomRow))
    ]
    for (const part of all) {
        const box = await boxOf(part)
        expect(box.y).toBeGreaterThanOrEqual(view.y - Hair)
        expect(box.y + box.height).toBeLessThanOrEqual(view.y + view.height + Hair)
        expect(box.x).toBeGreaterThanOrEqual(view.x - Hair)
        expect(box.x + box.width).toBeLessThanOrEqual(view.x + view.width + Hair)
        for (const other of apart) {
            expect(meets(box, other)).toBe(false)
        }
    }
    expect(meets(await boxOf(farm), await boxOf(panelOf(table)))).toBe(false)
}

const roomAsked = (table: ScenarioTable) =>
    table.page.evaluate(() => window.feudumSession.popupRoom ?? 'none')

for (const [width, height] of [
    [375, 812],
    [390, 844]
] as const) {
    for (const [count, said, fixture] of [
        [7, 'seven', 'cards-harvest-farmer'],
        [9, 'nine', 'cards-harvest-bead']
    ] as const) {
        scenario(
            `S21 Contract, Pick conventions: on an upright phone ${width} px wide, ${said} goods, their tab and cross stand just over their farm, all of it whole in the view, with no room asked for`,
            fixture,
            async (table) => {
                await table.page.setViewportSize({ width, height })
                await inspect(table)
                await expect(goods(table)).toHaveCount(count)
                const tab = table.popup().locator('[data-cost-tab]')
                await expectClearInView(table, [panelOf(table), tab, cross(table)])
                await expectOverItsFarm(table)
                const panel = await boxOf(panelOf(table))
                // The box the popup is placed by: the page's own, without the ring's stroke.
                const ring = await table.pick(Desert3).evaluate((space) => {
                    const { x, y, width, height } = space.getBoundingClientRect()
                    return { x, y, width, height }
                })
                expect(
                    Math.abs(ring.y - (panel.y + panel.height) - OffItsFarm)
                ).toBeLessThanOrEqual(Hair)
                expect(centreOf(ring)).toBeGreaterThan(panel.x)
                expect(centreOf(ring)).toBeLessThan(panel.x + panel.width)
                expect(await roomAsked(table)).toBe('none')
            },
            ['phone']
        )
    }
}

for (const width of [812, 667]) {
    scenario(
        `S21 Contract, Phone layout: held sideways at ${width} px, the goods with their tab and cross, and the pressed farm, stand whole in the view, clear of the band, the plate and the zoom row`,
        'cards-harvest-bead',
        async (table) => {
            await table.page.setViewportSize({ width, height: 375 })
            await inspect(table)
            const tab = table.popup().locator('[data-cost-tab]')
            await expectClearInView(table, [panelOf(table), tab, cross(table)])
        },
        ['sideways']
    )

    scenario(
        `S20 Contract, Phone layout: held sideways at ${width} px, the two ways and the pressed farm stand whole in the view, clear of the band, the plate and the zoom row`,
        'cards-harvest-beads',
        async (table) => {
            await table.page.setViewportSize({ width, height: 375 })
            await inspect(table)
            await expectClearInView(table, [panelOf(table)])
        },
        ['sideways']
    )

    scenario(
        `S20 Contract, Phone layout: held sideways at ${width} px, what was drawn stands whole in the view`,
        'cards-harvest-beads',
        async (table) => {
            await table.page.setViewportSize({ width, height: 375 })
            await inspect(table)
            const view = await boxOf(table.page.locator('[data-board-view]'))
            const splits = await splitsSeen(table)
            await filmed(table, () => table.press(table.popupRow(Favours)))
            const last = (await splits.jsonValue()).at(-1)
            assertExists(last, 'What was drawn stood')
            expect(last.x).toBeGreaterThanOrEqual(view.x - Hair)
            expect(last.y).toBeGreaterThanOrEqual(view.y - Hair)
            expect(last.x + last.width).toBeLessThanOrEqual(view.x + view.width + Hair)
            expect(last.y + last.height).toBeLessThanOrEqual(view.y + view.height + Hair)
        },
        ['sideways']
    )
}

scenario(
    'S21 R-3.11.3, R-3.11-H1 the first good takes the cross away and brings Undo, which puts it back',
    'cards-harvest-bead',
    async (table) => {
        await inspect(table)
        const place = await boxOf(panelOf(table))
        await expect(table.undo()).toHaveCount(0)
        const pressed = goods(table).nth(1)
        await table.press(pressed)
        await expect(pressed).toHaveAttribute('aria-pressed', 'true')
        await expect(goods(table).and(table.page.locator('[aria-pressed="true"]'))).toHaveCount(1)
        await expect(pips(table, 'filled')).toHaveCount(1)
        await expect(cross(table)).toHaveCount(0)
        await expect(table.undo()).toBeVisible()
        const now = await boxOf(panelOf(table))
        expect(Math.abs(now.x - place.x)).toBeLessThanOrEqual(1)
        expect(Math.abs(now.y - place.y)).toBeLessThanOrEqual(1)
        await table.press(table.undo())
        await expect(pips(table, 'filled')).toHaveCount(0)
        await expect(cross(table)).toBeVisible()
        await expect(table.undo()).toHaveCount(0)
        await expectDarkRoundTheFarm(table)
    }
)

async function beadsHeld(table: ScenarioTable): Promise<number> {
    const panel = await table.seatPanel('p1')
    const held = await panel.locator('[data-supply-bead]').count()
    await table.closeSeatPanel()
    return held
}

scenario(
    'S21 R-3.11.3 the cross takes none and leaves the bead unturned; the favours turn it',
    'cards-harvest-bead',
    async (table) => {
        const before = await beadsHeld(table)
        await inspect(table)
        await table.press(cross(table))
        await expect(table.popup()).toHaveCount(0)
        expect(await beadsHeld(table)).toBe(before)
    }
)

interface SeenGood {
    readonly id: string
    readonly good: string
    readonly x: number
    readonly y: number
}

interface Frame {
    readonly at: number
    readonly popup: readonly (SeenGood & { readonly row: string })[]
    readonly presses: number
    readonly over: boolean
    readonly copies: readonly SeenGood[]
    readonly map: boolean
}

declare global {
    interface Window {
        feudumDealFilm?: { readonly frames: Frame[]; running: boolean }
    }
}

async function filmed(table: ScenarioTable, act: () => Promise<void>): Promise<readonly Frame[]> {
    await table.page.evaluate(() => {
        const film: NonNullable<Window['feudumDealFilm']> = { frames: [], running: true }
        const middle = (element: Element) => {
            const { left, right, top, bottom } = element.getBoundingClientRect()
            return { x: (left + right) / 2, y: (top + bottom) / 2 }
        }
        const goodOf = (element: Element) =>
            element.querySelector('svg[aria-label]')?.getAttribute('aria-label') ?? ''
        const isSeen = (element: Element) => getComputedStyle(element).visibility !== 'hidden'
        const sample = () => {
            if (!film.running) {
                return
            }
            const popup = document.querySelector('[data-board-popup]')
            film.frames.push({
                at: performance.now(),
                popup: [...(popup?.querySelectorAll('[data-dealt-good]') ?? [])]
                    .filter(isSeen)
                    .map((good) => ({
                        id: good.closest('[data-row]')?.getAttribute('data-row') ?? '',
                        row: good.closest('[data-split-row]')?.getAttribute('data-split-row') ?? '',
                        good: goodOf(good),
                        ...middle(good)
                    })),
                presses: popup?.closest('[inert]')
                    ? 0
                    : (popup?.querySelectorAll('button:enabled').length ?? 0),
                copies: [...document.querySelectorAll('[data-flight-row="goods"]')]
                    .filter(isSeen)
                    .map((copy) => ({
                        id: copy.getAttribute('data-flight') ?? '',
                        good: goodOf(copy),
                        ...middle(copy.querySelector('[data-flight-side]') ?? copy)
                    })),
                over:
                    document
                        .querySelector('[data-flight-row="goods"]')
                        ?.closest(':popover-open') !== null,
                map: document.querySelector('[data-pick-role="picked"]') !== null
            })
            requestAnimationFrame(sample)
        }
        window.feudumDealFilm = film
        requestAnimationFrame(sample)
    })
    await act()
    await table.settled()
    return table.page.evaluate(() => {
        const film = window.feudumDealFilm
        if (!film) {
            throw new Error('The deal was filmed')
        }
        film.running = false
        return film.frames
    })
}

interface Departure {
    readonly id: string
    readonly good: string
    readonly at: number
    readonly from: SeenGood
}

const near = (one: { x: number; y: number }, two: { x: number; y: number }) =>
    Math.hypot(one.x - two.x, one.y - two.y) <= 2

function departures(frames: readonly Frame[]): readonly Departure[] {
    const first = new Map<string, SeenGood>()
    const left = new Map<string, Departure>()
    for (const { at, copies } of frames) {
        for (const copy of copies) {
            const from = first.get(copy.id) ?? copy
            first.set(copy.id, from)
            if (!left.has(copy.id) && Math.hypot(copy.x - from.x, copy.y - from.y) > 2) {
                left.set(copy.id, { id: copy.id, good: copy.good, at, from })
            }
        }
    }
    return [...left.values()]
}

const sorted = (all: readonly { readonly good: string }[]) => all.map(({ good }) => good).toSorted()

scenario(
    'S21 R-3.11.3 Contract, Animation plan: the goods come out of the played card one after another and lie in the popup, which takes no press till they have',
    'cards-harvest-farmer',
    async (table) => {
        await table.playCard('Harvest')
        const card = await boxOf(table.page.locator('[data-played-card="harvest"]').first())
        const frames = await filmed(table, () => table.pressPick(Desert3))
        const dealt = departures(frames)
        expect(dealt).toHaveLength(7)
        expect(dealt.at(-1)?.at ?? 0).toBeGreaterThan((dealt.at(0)?.at ?? 0) + 200)
        for (const { id } of dealt) {
            const [start] = frames.flatMap(({ copies }) => copies.filter((one) => one.id === id))
            expect(start.x).toBeGreaterThan(card.x - 14)
            expect(start.x).toBeLessThan(card.x + card.width + 14)
            expect(start.y).toBeGreaterThan(card.y - 14)
            expect(start.y).toBeLessThan(card.y + card.height + 14)
        }
        const flying = frames.filter(({ copies }) => copies.length > 0)
        expect(flying.every(({ presses }) => presses === 0)).toBe(true)
        expect(flying.every(({ over }) => over)).toBe(true)
        const last = flying.at(-1)
        const shown = frames.at(-1)?.popup ?? []
        assertExists(last, 'The goods were seen')
        expect(shown).toHaveLength(7)
        for (const good of shown) {
            const copy = last.copies.find((one) => near(one, good))
            expect(copy?.good).toBe(good.good)
        }
        // R-3.11.3
        expect(frames.every(({ map }) => map)).toBe(true)
    },
    ['desktop', 'tablet', 'phone', 'sideways']
)

scenario(
    'S21 R-3.11.3 the last good sends: the goods taken fly from the popup to the plate, then the rest onto the farm',
    'cards-harvest-farmer',
    async (table) => {
        await inspect(table)
        const taken = plainGood(table)
        const first = await taken.locator('svg[aria-label]').getAttribute('aria-label')
        await table.press(taken)
        const second = plainGood(table)
        const then = await second.locator('svg[aria-label]').getAttribute('aria-label')
        const plate = await boxOf(table.page.locator('[data-own-plate]'))
        const frames = await filmed(table, () => table.press(second))
        const left = departures(frames)
        expect(left).toHaveLength(7)
        expect(sorted(left.slice(0, 2))).toEqual([first, then].map(String).toSorted())
        for (const { id } of left.slice(0, 2)) {
            const end = frames.flatMap(({ copies }) => copies.filter((one) => one.id === id)).at(-1)
            assertExists(end, 'The good flew')
            expect(end.y).toBeGreaterThan(plate.y - 14)
            expect(end.y).toBeLessThan(plate.y + plate.height + 14)
        }
        await expect(table.popup()).toHaveCount(0)
    }
)

scenario(
    'S20 R-3.11.1, R-3.11.2 Contract, Playing a card: two rows with a line between and no tab, each one press',
    'cards-harvest-beads',
    async (table) => {
        await table.playCard('Harvest')
        await table.pressPick(Desert3)
        await table.boardAtRest(table.popup())
        await expectDarkRoundTheFarm(table)
        const size = sizesAt(table, Ways)
        const panel = await boxOf(panelOf(table))
        expect(Math.abs(panel.width - size.width)).toBeLessThanOrEqual(Near)
        expect(Math.abs(panel.height - size.height)).toBeLessThanOrEqual(Near)
        await expect(table.popup().locator('[data-cost-tab]')).toHaveCount(0)
        const [all, split] = [AllOnto, Favours].map((label) =>
            table.popup().getByRole('button', { name: label, exact: true })
        )
        for (const row of [all, split]) {
            const box = await boxOf(row)
            expect(box.height).toBeGreaterThanOrEqual(Finger)
            expect(box.width).toBeGreaterThan(panel.width - 24)
        }
        expect((await boxOf(split)).y).toBeGreaterThan((await boxOf(all)).y + Finger - Hair)
        await expect(all.locator('[data-split]')).toHaveCount(1)
        await expect(all.locator('[data-split="farm"] [data-count]')).toHaveText('9')
        await expect(split.locator('[data-split="farm"] [data-count]')).toHaveText('6')
        await expect(split.locator('[data-split="seat"] [data-count]')).toHaveText('3')
        await expect(split.locator('[data-split="beads"] svg:not([data-arrow])')).toHaveCount(2)
        await expectPressable(table, table.popup().locator('[data-picture]'))
        await expectFramed(table, [panelOf(table)])
    },
    EveryWidth
)

function splitsSeen(table: ScenarioTable): Promise<JSHandle<BoundingBox[]>> {
    return table.page.evaluateHandle(() => {
        const boxes: { x: number; y: number; width: number; height: number }[] = []
        const watch = () => {
            const panel = document
                .querySelector('[data-popup-split]')
                ?.closest('[data-popup-panel]')
            if (panel && getComputedStyle(panel).visibility !== 'hidden') {
                const { x, y, width, height } = panel.getBoundingClientRect()
                boxes.push({ x, y, width, height })
            }
            requestAnimationFrame(watch)
        }
        watch()
        return boxes
    })
}

function expectSplit(frames: readonly Frame[], favours: number, total: number, fromPress: boolean) {
    const standing = frames.filter(({ popup }) => popup.some(({ row }) => row !== ''))
    expect(standing.length).toBeGreaterThan(0)
    const [shown] = standing
    expect(shown.popup).toHaveLength(total)
    expect(shown.popup.filter(({ row }) => row === 'seat')).toHaveLength(favours)
    const last = standing.at(-1)
    assertExists(last, 'The split stands')
    expect(last.at - shown.at).toBeGreaterThan(StandsMs - SlackMs)
    expect(last.at - shown.at).toBeLessThan(StandsMs + 2 * SlackMs)
    if (fromPress) {
        const before = frames.slice(0, frames.indexOf(shown))
        expect(before.every(({ popup, copies }) => popup.length + copies.length === 0)).toBe(true)
    }
    return shown.popup
}

scenario(
    'S20 R-3.11.2 what was drawn shows face up by the farm, the farm’s row over the seat’s, for half a second; then the seat’s goods fly, and the farm’s',
    'cards-harvest-beads',
    async (table) => {
        await table.playCard('Harvest')
        await table.pressPick(Desert3)
        await table.boardAtRest(table.popup())
        const ways = await boxOf(panelOf(table))
        const seen = await splitsSeen(table)
        const frames = await filmed(table, () => table.press(table.popupRow(Favours)))
        const drawn = expectSplit(frames, 3, 9, true)
        const size = sizesAt(table, Split)
        const [panel] = await seen.jsonValue()
        expect(Math.abs(panel.width - size.width)).toBeLessThanOrEqual(Near)
        expect(Math.abs(panel.height - size.height)).toBeLessThanOrEqual(Near)
        const farm = drawn.filter(({ row }) => row === 'farm')
        const seat = drawn.filter(({ row }) => row === 'seat')
        expect(Math.min(...seat.map(({ y }) => y))).toBeGreaterThan(
            Math.max(...farm.map(({ y }) => y))
        )
        const farmDisc = await boxOf(
            table.page.locator('[data-board-surface] [data-motion="disc:space.desert.3"]')
        )
        expect(panel.y < farmDisc.y).toBe(ways.y < farmDisc.y)
        const line = Math.min(...farm.map(({ y }) => y))
        expect(farm.filter(({ y }) => Math.abs(y - line) < 2)).toHaveLength(size.columns)
        const left = departures(frames)
        expect(left).toHaveLength(9)
        const ofSeat = left.filter(({ from }) => seat.some((good) => near(good, from)))
        expect(sorted(ofSeat)).toEqual(sorted(seat))
        // Two that leave within one frame are seen in no order.
        const ofFarm = left.filter((good) => !ofSeat.includes(good))
        expect(Math.max(...ofSeat.map(({ at }) => at))).toBeLessThanOrEqual(
            Math.min(...ofFarm.map(({ at }) => at))
        )
        expect(ofFarm.at(-1)?.at ?? 0).toBeGreaterThan((left.at(0)?.at ?? 0) + 200)
    },
    ['desktop', 'tablet', 'phone', 'sideways']
)

scenario(
    'S20a R-3.11.1 all onto the farm: the goods show in the farm’s row alone, then fly onto it',
    'cards-harvest-beads',
    async (table) => {
        await table.playCard('Harvest')
        await table.pressPick(Desert3)
        const frames = await filmed(table, () => table.press(table.popupRow(AllOnto)))
        expectSplit(frames, 0, 9, true)
        expect(departures(frames)).toHaveLength(9)
        await expect(table.page.locator('[data-plate-tag]')).toHaveCount(0)
    }
)

scenario(
    'S20, S65 with reduced motion the split stands as long, then the result shows, with nothing flown',
    'cards-harvest-beads',
    async (table) => {
        await table.page.emulateMedia({ reducedMotion: 'reduce' })
        await table.playCard('Harvest')
        await table.pressPick(Desert3)
        const frames = await filmed(table, () => table.press(table.popupRow(Favours)))
        expectSplit(frames, 3, 9, true)
        expect(departures(frames)).toEqual([])
        await expect(table.popup()).toHaveCount(0)
    }
)

scenario(
    'S20 docs/hidden-information.md: another seat sees the same split and flights, and none of it before the draw',
    'cards-harvest-beads',
    async (table) => {
        await table.showSeat('p2')
        const frames = await filmed(table, () =>
            table.another('p1', {
                type: ActionType.Harvest,
                revealsInfo: true,
                spaceId: 'space.desert.3',
                mode: 'favours'
            })
        )
        expectSplit(frames, 3, 9, true)
        expect(departures(frames)).toHaveLength(9)
        await expect(table.popup()).toHaveCount(0)
    }
)

scenario(
    'S21 docs/hidden-information.md: another seat has no popup of an inspected Harvest’s goods, as they are dealt or after',
    'cards-harvest-farmer',
    async (table) => {
        await table.showSeat('p2')
        const frames = await filmed(table, () =>
            table.another('p1', {
                type: ActionType.Harvest,
                revealsInfo: true,
                spaceId: 'space.desert.3',
                mode: 'inspect'
            })
        )
        expect(frames.every(({ popup }) => popup.length === 0)).toBe(true)
        await expect(table.popup()).toHaveCount(0)
        const taken = frames.at(-1)
        assertExists(taken, 'The deal was filmed')
        expect(taken.at - frames[0].at).toBeGreaterThan(FliesMs)
    }
)
