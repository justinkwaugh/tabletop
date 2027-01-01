import type { Locator, Page } from '@playwright/test'
import type { Point } from '@tabletop/common'
import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'
import { foldedWrits, raisedWrit, writAt } from './writSteps.js'

const Uprights = ['phone', 'upright'] as const

const Short = 130
const Long = 330
const StepMs = 8
/** A finger that rests before it lifts throws nothing on. */
const StillMs = 150
type Lift = 'moving' | 'still'

const scroller = (page: Page) => page.locator('.table-scroller')
const mapX = async (table: ScenarioTable) => {
    const { table: drawn, view } = await mapPlace(table)
    return drawn.x - view.x
}

type Stand = 'the list' | 'the table' | `between, at ${number}`

/** `between` once it has stood off both for over a second. */
async function restsOn(page: Page): Promise<Stand> {
    return scroller(page).evaluate(async (element): Promise<Stand> => {
        const frame = () => new Promise((done) => requestAnimationFrame(done))
        const page = () => {
            const list = element.querySelector('.side-column')?.getBoundingClientRect()
            if (list && Math.abs(list.left - element.getBoundingClientRect().left) < 1) {
                return 'the list'
            }
            const away = element.scrollWidth - element.clientWidth
            return Math.abs(element.scrollLeft - away) < 1 ? 'the table' : undefined
        }
        for (let still = 0, last = NaN; still < (page() ? 12 : 80); await frame()) {
            still = element.scrollLeft === last ? still + 1 : 0
            last = element.scrollLeft
        }
        return page() ?? `between, at ${element.scrollLeft}`
    })
}

async function swipe(page: Page, from: Point, by: number, lift: Lift): Promise<void> {
    const steps = 12
    const touch = await page.context().newCDPSession(page)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
    for (let step = 1; step <= steps; step += 1) {
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: from.x + (by * step) / steps, y: from.y }]
        })
        await page.waitForTimeout(StepMs)
    }
    if (lift === 'still') {
        await page.waitForTimeout(StillMs)
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await touch.detach()
}

async function startOn(on: Locator, by: number): Promise<Point> {
    const { x, y, width, height } = await boxOf(on)
    const screen = on.page().viewportSize()?.width ?? 0
    const [left, right] = [Math.max(x, 0) + 6, Math.min(x + width, screen) - 6]
    return { x: by > 0 ? left : right, y: y + height / 2 }
}

async function swipeOn(on: Locator, by: number, lift: Lift = 'moving'): Promise<Stand> {
    await swipe(on.page(), await startOn(on, by), by, lift)
    return restsOn(on.page())
}

async function atRest(table: ScenarioTable): Promise<void> {
    await table.settled()
    await table.boardAtRest()
    expect(await restsOn(table.page)).toBe('the table')
}

const view = (page: Page) => page.locator('[data-board-view]')

async function mapToItsLeft(table: ScenarioTable): Promise<void> {
    for (let drags = 0; drags < 12 && (await mapX(table)) < -0.5; drags += 1) {
        await table.touchPan(Math.min(200, -(await mapX(table))), 0)
    }
    expect(await mapX(table)).toBeCloseTo(0, 0)
    expect(await restsOn(table.page)).toBe('the table')
}

scenario(
    'one swipe on the map at its left edge turns to the list, short or long, and one back to the table',
    'log-turn',
    async (table) => {
        const { page } = table
        await atRest(table)
        await mapToItsLeft(table)
        for (const lift of ['moving', 'still'] as const) {
            for (const by of [Short, Long]) {
                expect(await swipeOn(view(page), by, lift)).toBe('the list')
                expect(await swipeOn(page.locator('[data-seat-column]'), -Long, lift)).toBe(
                    'the table'
                )
            }
        }
        expect(await mapX(table)).toBeCloseTo(0, 0)
    },
    Uprights
)

scenario(
    'a swipe on the map at rest, zoomed or dragged moves the map first, and the page is never left between two',
    'log-turn',
    async (table) => {
        const { page } = table
        await atRest(table)
        const rest = await mapX(table)
        expect(await swipeOn(view(page), Short, 'still')).toBe('the table')
        expect(await mapX(table)).toBeCloseTo(rest + Short, 0)
        await page.locator(ZoomRow).getByRole('button', { name: 'Zoom in' }).tap()
        await table.boardAtRest()
        let stands: Stand = 'the table'
        for (let swipes = 0; swipes < 8 && stands === 'the table'; swipes += 1) {
            stands = await swipeOn(view(page), 250, 'still')
        }
        expect(stands).toBe('the list')
        expect(await mapX(table)).toBeCloseTo(0, 0)
    },
    Uprights
)

scenario(
    'one swipe on the strip brings the list, and one on History the table, however it scrolls down',
    'log-turn',
    async (table) => {
        const { page } = table
        await atRest(table)
        expect(await swipeOn(page.locator('[data-seat-panel]').first(), Short)).toBe('the list')
        await page.getByRole('tab', { name: 'History' }).tap()
        const log = page.locator('[data-history-list]')
        await expect(log.locator('[data-first-index]').first()).toBeVisible()
        await table.settled()
        // A short drag let go at rest is no swipe: the page it began on comes back.
        expect(await swipeOn(log, -Short, 'still')).toBe('the list')
        for (const [by, lift] of [
            [Short, 'moving'],
            [Long, 'moving'],
            [Long, 'still']
        ] as const) {
            expect(await swipeOn(log, -by, lift)).toBe('the table')
            expect(await swipeOn(log, by, lift)).toBe('the list')
        }
        const down = () => log.evaluate(({ scrollTop }) => scrollTop)
        const before = await down()
        const { x, y } = await startOn(log, -Short)
        const touch = await page.context().newCDPSession(page)
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x, y }]
        })
        for (const up of [20, 60, 120, 180]) {
            await touch.send('Input.dispatchTouchEvent', {
                type: 'touchMove',
                touchPoints: [{ x: x - up / 20, y: y - up }]
            })
        }
        await page.waitForTimeout(StillMs)
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await touch.detach()
        expect(await restsOn(page)).toBe('the list')
        expect(await down()).toBeGreaterThan(before + 100)
    },
    Uprights
)

scenario(
    "a swipe on the hand's carousel moves the hand alone",
    'writs-five',
    async (table) => {
        const { page } = table
        await atRest(table)
        const focused = () =>
            page.locator('[data-hand-dots] .focus').first().getAttribute('data-dot')
        for (const by of [-Short, Short]) {
            const before = await focused()
            const { x, y, width, height } = await boxOf(
                page.locator('[data-hand-card][data-focus]')
            )
            await swipe(page, { x: x + width / 2, y: y + height / 2 }, by, 'moving')
            expect(await restsOn(page)).toBe('the table')
            await expect.poll(focused).not.toBe(before)
        }
    },
    Uprights
)

scenario(
    'a swipe on the open writs turns one page, and raises none',
    'writs-five',
    async (table) => {
        const { page } = table
        await atRest(table)
        await table.playCard('Migrate')
        await table.press(foldedWrits(table))
        await atRest(table)
        const [writ] = await page
            .locator('[data-mat-writ]')
            .evaluateAll((all) => all.map((one) => one.getAttribute('data-mat-writ') ?? ''))
        expect(await swipeOn(writAt(table, writ), Short)).toBe('the list')
        expect(await swipeOn(page.locator('[data-seat-column]'), -Short)).toBe('the table')
        await expect(page.locator('[data-writs-open]')).toHaveCount(1)
        await expect(raisedWrit(table)).toHaveCount(0)
    },
    Uprights
)

scenario(
    'a swipe on a popup leaves the page, the map and the popup where they stand',
    'move-way-popup',
    async (table) => {
        const { page } = table
        await atRest(table)
        await table.playCard('Move')
        await table.pressPick('pawn:p1:2')
        const space = table.pick('space:space.mountain.2').locator('[role="button"]').first()
        await table.panTo(space)
        await table.press(space)
        await atRest(table)
        const before = { popup: await boxOf(table.popup()), map: await mapX(table) }
        for (const by of [Short, -Short]) {
            const { x, y, width, height } = before.popup
            await swipe(page, { x: x + width / 2, y: y + height - 8 }, by, 'moving')
            expect(await restsOn(page)).toBe('the table')
            expect({ popup: await boxOf(table.popup()), map: await mapX(table) }).toEqual(before)
        }
    },
    Uprights
)

for (const [name, fixture, open] of [
    [
        'a character’s',
        'cards-migrate',
        async (table: ScenarioTable) => {
            await table.playCard('Migrate')
            await table.press(table.lit().locator('[role="button"]').first())
        }
    ],
    [
        'the ways’',
        'move-way-popup',
        async (table: ScenarioTable) => {
            await table.playCard('Move')
            await table.pressPick('pawn:p1:2')
            const space = table.pick('space:space.mountain.2').locator('[role="button"]').first()
            await table.panTo(space)
            await table.press(space)
        }
    ]
] as const) {
    scenario(
        `from the table to the list and back, ${name} popup and the map stand where they stood`,
        fixture,
        async (table) => {
            const { page } = table
            await atRest(table)
            await open(table)
            await atRest(table)
            const stands = async () => ({
                popup: await boxOf(table.popup()),
                map: await mapX(table)
            })
            const before = await stands()
            await page.locator('button[aria-label="show history"]:visible').tap()
            expect(await restsOn(page)).toBe('the list')
            expect(await swipeOn(page.locator('[data-history-list]'), -Long)).toBe('the table')
            await atRest(table)
            expect(await stands()).toEqual(before)
        },
        Uprights
    )
}

scenario(
    'a swipe on an entry open over the table turns no page and closes nothing, and closing it leaves the list',
    'log-turn',
    async (table) => {
        const { page } = table
        await atRest(table)
        expect(await swipeOn(page.locator('[data-seat-panel]').first(), Short)).toBe('the list')
        await page.getByRole('tab', { name: 'History' }).tap()
        const press = page.locator('[data-history-opens]').nth(2)
        await press.tap()
        const moment = page.locator('[data-moment]')
        await expect(moment).toBeVisible()
        const before = await boxOf(press)
        const shown = await moment.getAttribute('data-moment')
        const [sheet, screen] = [
            await boxOf(page.locator('[data-moment-sheet]')),
            await boxOf(moment)
        ]
        const parts = ['map', 'told', 'step="after"'].map((part) =>
            page.locator(`[data-moment-${part}]`)
        )
        const downs = [(screen.y + sheet.y) / 2]
        for (const part of parts) {
            const { y, height } = await boxOf(part)
            downs.push(y + height / 2)
        }
        const edges = { left: 20, right: screen.width - 20 }
        for (const y of downs) {
            for (const by of [-Long, Long]) {
                await swipe(page, { x: by > 0 ? edges.left : edges.right, y }, by, 'moving')
                expect(await restsOn(page)).toBe('the list')
                await expect(moment).toHaveAttribute('data-moment', shown ?? '')
            }
        }
        await page.locator('[data-moment-close]').tap()
        await expect(moment).toHaveCount(0)
        expect(await restsOn(page)).toBe('the list')
        await expect(page.getByRole('tab', { name: 'History' })).toHaveAttribute(
            'aria-selected',
            'true'
        )
        expect(await boxOf(press)).toEqual(before)
        expect(await swipeOn(page.locator('[data-history-list]'), -Long)).toBe('the table')
    },
    Uprights
)

const middleCard = (page: Page) => page.locator('[data-hand-card][data-focus] button.face')

async function slowTheHand(page: Page, times: number): Promise<void> {
    const devtools = await page.context().newCDPSession(page)
    await devtools.send('Animation.enable')
    await devtools.send('Animation.setPlaybackRate', { playbackRate: 1 / times })
}

scenario(
    'Contract, Keyboard and touch: the arrow keys turn no page, though a picked card comes from past its edge',
    'hands-both',
    async (table) => {
        const { page } = table
        await atRest(table)
        for (const kind of ['harvest', 'tax', 'guild']) {
            await table.bringToFocus(kind)
            await table.press(middleCard(page))
        }
        await table.handAtRest()
        const atTheTable = await scroller(page).evaluate(({ scrollLeft }) => scrollLeft)
        await slowTheHand(page, 20)
        const cards = await table.hand().locator('[data-hand-dots] [data-dot]').count()
        const seen: (string | null)[] = []
        for (let presses = 0; presses < cards; presses += 1) {
            await middleCard(page).press('ArrowLeft')
            seen.push(await middleCard(page).getAttribute('aria-label'))
            expect(await scroller(page).evaluate(({ scrollLeft }) => scrollLeft)).toBe(atTheTable)
        }
        expect(new Set(seen).size).toBeGreaterThan(3)
    },
    Uprights
)

scenario(
    'Contract, Keyboard and touch: the focus goes with the card the arrow keys bring to the middle',
    'hands-both',
    async (table) => {
        const { page } = table
        await atRest(table)
        for (const press of ['button.face', '[data-enlarge]']) {
            const middle = page.locator(`[data-hand-card][data-focus] ${press}`)
            await middle.focus()
            for (const [key, presses] of [
                ['ArrowLeft', 11],
                ['ArrowRight', 11]
            ] as const) {
                for (let count = 0; count < presses; count += 1) {
                    await page.keyboard.press(key)
                    await expect(middle).toBeFocused()
                }
            }
            const dots = table.hand().locator('[data-hand-dots] [data-dot]')
            await expect(page.locator('[data-hand-card][data-focus]')).toHaveAttribute(
                'data-hand-card',
                (await dots.last().getAttribute('data-dot')) ?? ''
            )
        }
        expect(await restsOn(page)).toBe('the table')
    },
    Uprights
)

scenario(
    'Contract, Keyboard and touch: an arrow held with Alt, Control or Command is not the hand’s: no card moves, and the key goes on',
    'hands-both',
    async (table) => {
        const { page } = table
        await atRest(table)
        await middleCard(page).focus()
        const card = await middleCard(page).getAttribute('aria-label')
        const taken = await page.evaluateHandle(() => {
            const seen: boolean[] = []
            document.addEventListener('keydown', (event) => {
                if (event.key.startsWith('Arrow')) {
                    seen.push(event.defaultPrevented)
                    event.preventDefault()
                    event.stopPropagation()
                }
            })
            return seen
        })
        for (const chord of ['Alt+ArrowLeft', 'Control+ArrowRight', 'Meta+ArrowLeft']) {
            await page.keyboard.press(chord)
            await expect(middleCard(page)).toHaveAttribute('aria-label', card ?? '')
            await expect(middleCard(page)).toBeFocused()
        }
        expect(await taken.jsonValue()).toEqual([false, false, false])
        await page.keyboard.press('ArrowLeft')
        await expect(middleCard(page)).not.toHaveAttribute('aria-label', card ?? '')
        expect((await taken.jsonValue()).at(-1)).toBe(true)
    },
    Uprights
)
