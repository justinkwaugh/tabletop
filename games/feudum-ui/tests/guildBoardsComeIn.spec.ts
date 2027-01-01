import type { Locator } from '@playwright/test'
import type { GameAction } from '@tabletop/common'
import { GuildIds, type GuildId } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf, reach, Target } from './helpers.js'
import { stepBack, stepForward, ZoomRow } from './locators.js'
import { edgeGlow, mapPlace } from './mapPlace.js'
import { meets } from './pressable.js'
import { openFixture, scenario, ScenarioTable, type Width } from './scenarioTable.js'

const Sizes = [
    { width: 375, height: 812, touch: true },
    { width: 390, height: 844, touch: true },
    { width: 812, height: 375, touch: true },
    { width: 1024, height: 768, touch: true },
    { width: 1440, height: 900, touch: false }
] as const

const boardOf = (table: ScenarioTable, guild: GuildId): Locator =>
    table.page.locator(`[data-board-surface] [data-guild-board="${guild}"]`)
const lensOf = (table: ScenarioTable, guild: GuildId): Locator =>
    table.page.locator(`[data-board-surface] [data-guild-lens="${guild}"]`)
const pressOf = (table: ScenarioTable, guild: GuildId): Locator =>
    table.pick(`guild:${guild}`).locator('[role="button"]')
const readPressOf = (table: ScenarioTable, guild: GuildId): Locator =>
    table.page.locator(`[data-board-surface] rect[data-guild-board="${guild}"][role="button"]`)

const sentActions = (table: ScenarioTable): Promise<GameAction[]> =>
    table.page.evaluate(() => window.feudumFixture.host.actions)

async function sentBy(table: ScenarioTable, press: () => Promise<void>): Promise<GameAction[]> {
    const before = (await sentActions(table)).length
    await press()
    await table.settled()
    return (await sentActions(table)).slice(before)
}

async function litGuilds(table: ScenarioTable): Promise<GuildId[]> {
    const lit: GuildId[] = []
    for (const guild of GuildIds) {
        if ((await table.pick(`guild:${guild}`).getAttribute('data-pick-role')) === 'lit') {
            lit.push(guild)
        }
    }
    return lit
}

async function expectSixInView(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    const { view, scale, rest } = await mapPlace(table)
    const boxes = await Promise.all(
        GuildIds.map(async (guild) => ({ guild, box: await boxOf(boardOf(table, guild)) }))
    )
    const wrong = boxes.flatMap(({ guild, box }) =>
        box.x >= view.x - 1 &&
        box.y >= view.y - 1 &&
        box.x + box.width <= view.x + view.width + 1 &&
        box.y + box.height <= view.y + view.height + 1
            ? []
            : [
                  `${guild} at ${[box.x - view.x, box.y - view.y, box.width, box.height].map(Math.round).join(' ')} in ${Math.round(view.width)} x ${Math.round(view.height)}`
              ]
    )
    for (const [index, one] of boxes.entries()) {
        for (const other of boxes.slice(index + 1)) {
            if (meets(one.box, other.box)) {
                wrong.push(`${one.guild} over ${other.guild}`)
            }
        }
    }
    expect(wrong).toEqual([])
    expect(scale).toBeCloseTo(rest, 3)
}

const surfaceBox = (table: ScenarioTable) =>
    boxOf(table.page.locator('[data-board-view] .scaling-surface'))

const topAt = (press: Locator): Promise<boolean> =>
    press.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        const top = document.elementFromPoint(x + width / 2, y + height / 2)
        return top !== null && (top === element || element.contains(top))
    })

const tap = (table: ScenarioTable, target: Locator) => (table.phone ? target.tap() : target.click())

for (const { width, height, touch } of Sizes) {
    test.describe(`${width}x${height}`, () => {
        test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

        test('R-3.16 the Guild card brings all six boards in over a table that keeps its size, and Undo sends them back', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, touch)
            await table.boardAtRest()
            const before = await Promise.all(GuildIds.map((guild) => boxOf(boardOf(table, guild))))
            const rested = await mapPlace(table)
            await table.playCard('Guild')
            await expectSixInView(table)
            expect(await edgeGlow(table).count()).toBe(0)
            await expect(table.flowLine()).toHaveCount(0)

            expect(await sentBy(table, () => table.undo().click())).toEqual([])
            await table.settled()
            await table.boardAtRest()
            const after = await mapPlace(table)
            expect(after.scale).toBeCloseTo(rested.scale, 3)
            for (const [index, guild] of GuildIds.entries()) {
                const box = await boxOf(boardOf(table, guild))
                expect(Math.abs(box.x - before[index].x), guild).toBeLessThanOrEqual(1)
                expect(Math.abs(box.y - before[index].y), guild).toBeLessThanOrEqual(1)
            }
        })

        test('R-3.16 every lit board is picked at its own centre', async ({ page }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, touch)
            await table.playCard('Guild')
            await table.boardAtRest()
            const lit = await litGuilds(table)
            expect(lit.length).toBeGreaterThan(1)
            for (const guild of lit) {
                await table.boardAtRest()
                expect(await topAt(pressOf(table, guild)), `${guild} under something`).toBe(true)
                expect(await sentBy(table, () => tap(table, pressOf(table, guild)))).toEqual([])
                await expect(page.locator(`[data-guild-grown="${guild}"]`)).toBeVisible()
                await table.press(table.undo())
                await expect(page.locator('[data-guild-grown]')).toHaveCount(0)
            }
        })

        test('R-1.2.3 only the lit boards carry a ⌕, each reading at its own centre', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, touch)
            await table.playCard('Guild')
            await table.boardAtRest()
            const lit = await litGuilds(table)
            const lenses = await page
                .locator('[data-board-surface] [data-guild-lens]')
                .evaluateAll((all) => all.map((one) => one.getAttribute('data-guild-lens')))
            expect(lenses.toSorted()).toEqual([...lit].toSorted())
            for (const guild of lit) {
                const lens = lensOf(table, guild)
                expect(await topAt(lens), `the ${guild} ⌕ under something`).toBe(true)
                if (touch && width < height) {
                    const { across, down } = await reach(lens)
                    expect(Math.min(across, down), `the ${guild} ⌕`).toBeGreaterThanOrEqual(Target)
                }
                expect(await sentBy(table, () => tap(table, lens))).toEqual([])
                const read = page.locator(`[data-guild-read="${guild}"]`)
                await expect(read).toBeVisible()
                await table.grown(read)
                await tap(table, read)
                await expect(read).toHaveCount(0)
                await expect(page.locator('[data-guild-grown]')).toHaveCount(0)
                await table.boardAtRest()
            }
        })

        test('R-1.2.3 a press on a dark board reads it and sends nothing', async ({ page }) => {
            await openFixture(page, 'guild-pick-west')
            const table = new ScenarioTable(page, touch)
            await table.playCard('Guild')
            await expectSixInView(table)
            const lit = await litGuilds(table)
            const dark = GuildIds.filter((guild) => !lit.includes(guild))
            expect(dark.length).toBeGreaterThan(0)
            await expect(page.locator('[data-board-surface] [data-refuse-press]')).toHaveCount(0)
            for (const guild of dark) {
                const press = readPressOf(table, guild)
                await expect(press).toHaveAttribute('aria-label', /^Read the \w+ guild$/)
                expect(await topAt(press), `${guild} under something`).toBe(true)
                expect(await sentBy(table, () => tap(table, press))).toEqual([])
                const read = page.locator(`[data-guild-read="${guild}"]`)
                await expect(read).toBeVisible()
                await table.grown(read)
                await expect(page.locator('[data-pick-refused]')).toHaveCount(0)
                await tap(table, read)
                await expect(read).toHaveCount(0)
                await table.boardAtRest()
            }
            await expectSixInView(table)
        })

        test('R-3.16 the table holds still under the boards, whatever the hand does', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, touch)
            await table.playCard('Guild')
            const held = await mapPlace(table)
            if (touch) {
                await table.touchPan(width < height ? 120 : 60, 0)
            }
            await table.dragView(-120, 0)
            const zoom = page.locator(ZoomRow)
            await page.mouse.move(
                held.view.x + held.view.width / 2,
                held.view.y + held.view.height / 2
            )
            await page.mouse.wheel(0, -300)
            for (const name of ['Zoom in', 'Zoom out']) {
                const button = zoom.getByRole('button', { name })
                await expect(button).toBeDisabled()
                // A press all the same, which Playwright holds back from a greyed button.
                await button.click({ force: true })
            }
            await table.boardAtRest()
            const now = await mapPlace(table)
            expect(now.scale).toBeCloseTo(held.scale, 4)
            expect(Math.abs(now.table.x - held.table.x)).toBeLessThanOrEqual(1)
            expect(Math.abs(now.table.y - held.table.y)).toBeLessThanOrEqual(1)
            await expectSixInView(table)
        })
    })
}

scenario(
    'R-3.16 the Farmer’s lit board, whose corner the zoom row covers, is picked and read at its own centres',
    'guild-farmer-push',
    async (table) => {
        await table.playCard('Guild')
        await table.boardAtRest()
        expect(await litGuilds(table)).toContain('farmer')
        const row = await boxOf(table.page.locator(ZoomRow))
        expect(meets(row, await boxOf(boardOf(table, 'farmer')))).toBe(true)
        const read = table.page.locator('[data-guild-read="farmer"]')
        expect(await topAt(lensOf(table, 'farmer'))).toBe(true)
        expect(await sentBy(table, () => tap(table, lensOf(table, 'farmer')))).toEqual([])
        await expect(read).toBeVisible()
        await table.grown(read)
        await tap(table, read)
        await expect(read).toHaveCount(0)
        expect(await topAt(pressOf(table, 'farmer'))).toBe(true)
        expect(await sentBy(table, () => tap(table, pressOf(table, 'farmer')))).toEqual([])
        await expect(table.page.locator('[data-guild-grown="farmer"]')).toBeVisible()
    },
    ['desk', 'tablet']
)

scenario(
    'R-1.2.3 the keyboard reads a dark board during a Guild pick',
    'guild-pick-west',
    async (table) => {
        await table.playCard('Guild')
        await table.boardAtRest()
        const press = readPressOf(table, 'knight')
        await press.focus()
        expect(await sentBy(table, () => table.page.keyboard.press('Enter'))).toEqual([])
        await expect(table.page.locator('[data-guild-read="knight"]')).toBeVisible()
    },
    ['desktop']
)

test.describe('the hand’s moves while the boards stand in', () => {
    test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

    /** docs/phone-rendering.md: WebKit restyles the page whenever one of these comes or goes. */
    const watchListeners = (table: ScenarioTable) =>
        table.page.evaluate(() => {
            const changes: string[] = []
            for (const name of ['addEventListener', 'removeEventListener'] as const) {
                const real = EventTarget.prototype[name]
                EventTarget.prototype[name] = function (
                    this: EventTarget,
                    ...args: Parameters<typeof real>
                ) {
                    if (['wheel', 'touchstart', 'touchmove'].includes(args[0])) {
                        const inView =
                            this instanceof Element && this.closest('[data-board-view]') !== null
                        changes.push(`${name} ${args[0]} ${inView ? 'in the view' : 'elsewhere'}`)
                    }
                    return real.apply(this, args)
                }
            }
            window.feudumListeners = changes
        })

    test('no wheel or touch listener comes or goes as the boards slide in and out', async ({
        page
    }) => {
        await openFixture(page, 'guild-pick')
        const table = new ScenarioTable(page, true)
        await table.bringToFocus('guild')
        await table.boardAtRest()
        await watchListeners(table)
        await table.playCard('Guild')
        await expectSixInView(table)
        await table.press(table.undo())
        await table.boardAtRest()
        const changes = await page.evaluate(() => window.feudumListeners ?? ['not watched'])
        expect(changes.filter((change) => change.endsWith('in the view'))).toEqual([])
    })
})

test.describe('the wheel while the boards stand in', () => {
    test.use({ viewport: { width: 1440, height: 900 } })

    for (const full of [false, true]) {
        test(`it moves neither the table nor the page${full ? ', full screen’s margin round the view included' : ''}`, async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, false)
            if (full) {
                await table.press(page.getByRole('button', { name: 'Enter full screen' }))
            }
            await table.playCard('Guild')
            await table.boardAtRest()
            await page.evaluate(() => {
                const wheels: boolean[] = []
                window.feudumWheels = wheels
                window.addEventListener(
                    'wheel',
                    (event) => setTimeout(() => wheels.push(event.defaultPrevented)),
                    { capture: true, passive: true }
                )
            })
            const view = await surfaceBox(table)
            const held = await boxOf(page.locator('[data-board-surface]'))
            const middle = { x: view.x + view.width / 2, y: view.y + view.height / 2 }
            const places = full ? [middle, { x: view.x + 4, y: middle.y }] : [middle]
            for (const at of places) {
                await page.mouse.move(at.x, at.y)
                await page.mouse.wheel(0, -300)
                await page.mouse.down()
                await page.mouse.move(at.x + 80, at.y, { steps: 4 })
                await page.mouse.up()
                await table.boardAtRest()
                const now = await boxOf(page.locator('[data-board-surface]'))
                expect(Math.abs(now.x - held.x)).toBeLessThanOrEqual(1)
                expect(Math.abs(now.width - held.width)).toBeLessThanOrEqual(1)
            }
            expect(await page.evaluate(() => window.feudumWheels)).toEqual(places.map(() => true))
        })
    }
})

const NarrowViews = [
    { name: '820x1180', width: 820, height: 1180, full: false },
    { name: '900x1200', width: 900, height: 1200, full: false },
    { name: '1024x1366', width: 1024, height: 1366, full: false },
    { name: 'an upright phone’s full screen', width: 375, height: 812, full: true }
] as const

async function shownOf(table: ScenarioTable, guild: GuildId): Promise<number> {
    const view = await surfaceBox(table)
    const { x, width } = await boxOf(boardOf(table, guild))
    return Math.max(0, Math.min(x + width, view.x + view.width) - Math.max(x, view.x)) / width
}

async function dragAcross(table: ScenarioTable, dx: number): Promise<void> {
    const view = await surfaceBox(table)
    const from = { x: view.x + view.width / 2 - dx / 2, y: view.y + view.height / 2 }
    const touch = await table.page.context().newCDPSession(table.page)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
    for (let step = 1; step <= 10; step += 1) {
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: from.x + (dx * step) / 10, y: from.y }]
        })
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await touch.detach()
    await table.boardAtRest()
}

async function pickByTap(table: ScenarioTable, guild: GuildId): Promise<void> {
    const { x, y, width, height } = await boxOf(pressOf(table, guild))
    expect(
        await sentBy(table, () => table.page.touchscreen.tap(x + width / 2, y + height / 2))
    ).toEqual([])
    const grown = table.page.locator(`[data-guild-grown="${guild}"]`)
    await expect(grown).toBeVisible()
    await table.grown(grown)
}

for (const { name, width, height, full } of NarrowViews) {
    test.describe(`too narrow for its height to hold both sides: ${name}`, () => {
        test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

        async function playGuild(table: ScenarioTable) {
            if (full) {
                await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
                await expect(table.page.locator('dialog:modal')).toHaveCount(1)
            }
            await table.playCard('Guild')
            await table.boardAtRest()
            const lit = await litGuilds(table)
            const shown = await Promise.all(lit.map((guild) => shownOf(table, guild)))
            return {
                near: lit.filter((_, index) => shown[index] > 0.9),
                far: lit.filter((_, index) => shown[index] < 0.5)
            }
        }

        test('R-3.16 no board stands over another, and the edge glows for those past it', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, true)
            const { near, far } = await playGuild(table)
            expect(near.length).toBeGreaterThan(0)
            expect(far.length).toBeGreaterThan(0)
            const [west, east] = [
                await boxOf(boardOf(table, 'merchant')),
                await boxOf(boardOf(table, 'noble'))
            ]
            expect(meets(west, east)).toBe(false)
            await expect(edgeGlow(table)).not.toHaveCount(0)
            if (!full) {
                const { scale, rest } = await mapPlace(table)
                expect(scale).toBeCloseTo(rest, 3)
            }
        })

        test('R-3.16 a drag by hand reaches the far side, whose boards a tap picks, as the near side’s', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, true)
            const { near, far } = await playGuild(table)
            await pickByTap(table, near[0])
            await table.press(table.undo())
            await expect(table.grownGuild()).toHaveCount(0)
            await table.boardAtRest()

            const view = await surfaceBox(table)
            const aim = await boxOf(boardOf(table, far[0]))
            const past = aim.x + aim.width / 2 < view.x + view.width / 2 ? 1 : -1
            for (let drag = 0; drag < 8 && (await shownOf(table, far[0])) < 0.95; drag += 1) {
                await dragAcross(table, past * view.width * 0.6)
            }
            for (const guild of far) {
                expect(await shownOf(table, guild), guild).toBeGreaterThan(0.95)
                expect(await topAt(pressOf(table, guild)), `${guild} under something`).toBe(true)
            }
            await pickByTap(table, far[0])
            const box = await boxOf(table.grownGuild())
            expect(box.x).toBeGreaterThanOrEqual(view.x - 1)
            expect(box.x + box.width).toBeLessThanOrEqual(view.x + view.width + 1)
            await expect(table.grownGuild().locator('button').first()).toBeInViewport()
        })
    })
}

/** R-4.7 */
async function askTheReeve(table: ScenarioTable): Promise<void> {
    await table.playCard('Guild')
    await table.boardAtRest()
    await table.pressPick('guild:merchant')
    await table.boardAtRest(table.grownGuild().first())
    await table.openOnGrown('push')
    await table.grown(table.grownGuild().first())
    await table.pressPair('good:food', 'good:food', 'good:sulfur', 'good:sulfur')
    await expect(table.reeveOffer()).toHaveAttribute('data-pick-role', 'lit')
}

scenario(
    'R-4.7 a reeve ask brings in its own side alone, whole, and the far side keeps its place',
    'reeve-offer',
    async (table) => {
        const { page } = table
        await askTheReeve(table)
        await table.boardAtRest()
        const { view, table: drawn, scale, rest } = await mapPlace(table)
        expect(scale).toBeCloseTo(rest, 3)
        for (const guild of ['alchemist', 'merchant', 'farmer'] as const) {
            const box = await boxOf(boardOf(table, guild))
            expect(box.x, guild).toBeGreaterThanOrEqual(view.x - 1)
            expect(box.x + box.width, guild).toBeLessThanOrEqual(view.x + view.width + 1)
        }
        const monk = await boxOf(boardOf(table, 'monk'))
        const merchant = await boxOf(boardOf(table, 'merchant'))
        if ((await page.locator('.feudum-table').getAttribute('data-phone')) === 'sideways') {
            expect(merchant.width).toBeLessThan(monk.width / 2)
        } else {
            expect(merchant.width).toBeCloseTo(monk.width, 0)
        }
        // The Monk's printed place, 1995 units in from the drawn table's left.
        expect(Math.abs(monk.x - (drawn.x + 1995 * scale))).toBeLessThanOrEqual(1)
        await table.press(table.reeveOffer().locator('[data-chip-press]'))
        await expect(table.reeveOffer()).toHaveCount(0)
    },
    ['desktop', 'phone', 'sideways', 'tablet', 'tall']
)

test.describe('motion', () => {
    test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

    /** In board units. */
    const follow = (table: ScenarioTable, act: () => Promise<void>) =>
        table.page
            .evaluate(() => {
                const surface = document.querySelector('[data-board-surface]')
                const seen: { at: number; x: number }[] = []
                const started = performance.now()
                const read = () => {
                    const board = surface?.querySelector('[data-guild-board="merchant"]')
                    if (board && surface) {
                        const on = surface.getBoundingClientRect()
                        const x = (board.getBoundingClientRect().x - on.x) / (on.width / 2388)
                        seen.push({ at: performance.now() - started, x })
                    }
                    if (performance.now() - started < 1500) requestAnimationFrame(read)
                }
                read()
                window.feudumSlide = seen
            })
            .then(act)
            .then(() => table.page.waitForTimeout(1600))
            .then(() => table.page.evaluate(() => window.feudumSlide ?? []))

    test('S67 the boards slide in over about 0.4 s', async ({ page }) => {
        await openFixture(page, 'guild-pick')
        const table = new ScenarioTable(page, true)
        await table.bringToFocus('guild')
        await table.boardAtRest()
        const seen = await follow(table, () => table.card('Guild').tap())
        const [from, to] = [seen[0].x, seen[seen.length - 1].x]
        expect(to - from).toBeGreaterThan(100)
        const moving = seen.filter(({ x }) => x > from + 1 && x < to - 1)
        expect(moving.length).toBeGreaterThan(3)
        const took = moving[moving.length - 1].at - moving[0].at
        expect(took).toBeGreaterThan(200)
        expect(took).toBeLessThan(600)
    })

    test('S67 and Undo slides them out over about 0.4 s', async ({ page }) => {
        await openFixture(page, 'guild-pick')
        const table = new ScenarioTable(page, true)
        await table.playCard('Guild')
        await table.boardAtRest()
        const seen = await follow(table, () => table.undo().tap())
        const [from, to] = [seen[0].x, seen[seen.length - 1].x]
        expect(from - to).toBeGreaterThan(100)
        const moving = seen.filter(({ x }) => x < from - 1 && x > to + 1)
        expect(moving.length).toBeGreaterThan(3)
        const took = moving[moving.length - 1].at - moving[0].at
        expect(took).toBeGreaterThan(200)
        expect(took).toBeLessThan(600)
    })

    test('S67 reduced motion places them', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await openFixture(page, 'guild-pick')
        const table = new ScenarioTable(page, true)
        await table.bringToFocus('guild')
        await table.boardAtRest()
        const seen = await follow(table, () => table.card('Guild').tap())
        const [from, to] = [seen[0].x, seen[seen.length - 1].x]
        expect(to - from).toBeGreaterThan(100)
        // The view is measured once more as the hand goes, a few units on at most.
        const between = seen.filter(({ x }) => x > from + 1 && x < to - 1)
        expect(between.filter(({ x }) => x < from + (to - from) * 0.9)).toEqual([])
    })
})

declare global {
    interface Window {
        feudumSlide?: { at: number; x: number }[]
        feudumListeners?: string[]
        feudumWheels?: boolean[]
    }
}

const HeldSizes: readonly Width[] = ['sideways', 'narrow']
const PhoneSizes: readonly Width[] = ['phone', 'upright', ...HeldSizes]

async function grownAndSix(table: ScenarioTable) {
    const grown = table.page.locator('[data-guild-grown="merchant"]')
    await expect(grown).toHaveCount(1)
    await table.boardAtRest(grown)
    const boxes = await Promise.all(
        [
            grown,
            ...GuildIds.map((guild) => boardOf(table, guild)),
            table.page.locator('[data-board-surface]')
        ].map(boxOf)
    )
    // A phone turned upright again may show its page another slide along.
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const [map, ...boards] = boxes
        .toReversed()
        .map(({ x, y, width, height }) => [x - view.x, y - view.y, width, height].map(Math.round))
    // Held sideways a map drawn anew starts from the seat's pawns, wherever it was slid to down it.
    return { boards, map: view.width > view.height ? [map[0], map[2], map[3]] : map }
}

async function growTheMerchant(table: ScenarioTable) {
    await table.playCard('Guild')
    await table.settled()
    await table.pressPick('guild:merchant')
    return grownAndSix(table)
}

scenario(
    'R-3.16 a table drawn anew under a grown board stands as it did: the board whole, the six small, the map',
    'guild-feast',
    async (table) => {
        const before = await growTheMerchant(table)
        await table.showSeat('p1')
        await expect(table.page.locator('[data-guild-grown]')).toHaveCount(0)
        await table.showSeat('p2')
        await expect.poll(() => grownAndSix(table)).toEqual(before)
    },
    PhoneSizes
)

scenario(
    'R-3.16 a phone turned and turned back under a grown board has it as it was',
    'guild-feast',
    async (table) => {
        const before = await growTheMerchant(table)
        const { width = 0, height = 0 } = table.page.viewportSize() ?? {}
        await table.page.setViewportSize({ width: height, height: width })
        await table.boardAtRest()
        await table.page.setViewportSize({ width, height })
        await expect.poll(() => grownAndSix(table)).toEqual(before)
    },
    PhoneSizes
)

scenario(
    'R-3.16 held sideways, a look back in History and a page loaded anew leave a grown board its size',
    'guild-feast',
    async (table) => {
        const before = await growTheMerchant(table)
        await table.press(stepBack(table.page))
        await table.settled()
        await table.boardAtRest()
        await table.press(stepForward(table.page))
        await table.settled()
        await table.boardAtRest()
        if ((await table.grownGuild().count()) === 0) {
            await growTheMerchant(table)
        }
        await expect.poll(() => grownAndSix(table)).toEqual(before)
        await table.page.evaluate(() => window.feudumFixture.reload())
        await table.settled()
        await expect(table.grownGuild()).toHaveCount(0)
        expect(await growTheMerchant(table)).toEqual(before)
    },
    HeldSizes
)
