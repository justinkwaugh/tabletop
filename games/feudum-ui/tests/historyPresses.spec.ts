import type { Locator, Page } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf, wholeLog } from './helpers.js'
import { stepBack } from './locators.js'
import { openFixture, scenario, ScenarioTable } from './scenarioTable.js'

const EveryWidth = ['desktop', 'phone', 'upright', 'sideways', 'narrow'] as const
const Uprights = ['phone', 'upright'] as const

const list = (page: Page) => page.locator('[data-history-list]')
const entryAt = (page: Page, first: number) => list(page).locator(`[data-first-index="${first}"]`)
const pressOf = (entry: Locator) => entry.locator('[data-history-opens]')
const triangleOf = (entry: Locator) => entry.locator('[data-history-replay]')
const shownIndex = (page: Page) =>
    page.evaluate(() => window.feudumSession.currentAction?.index ?? -1)
const viewing = (page: Page) => page.evaluate(() => window.feudumSession.isViewingHistory)

/** An entry by its first Action, a round by its number. */
const marked = (page: Page) =>
    list(page).evaluate((shown) =>
        [...shown.querySelectorAll('[aria-current]')].map(
            (press) =>
                press.closest('[data-first-index]')?.getAttribute('data-first-index') ??
                press
                    .closest('[data-history-divider]')
                    ?.querySelector('[role="img"]')
                    ?.getAttribute('aria-label')
        )
    )

const moment = (page: Page) => page.locator('[data-moment]')

async function stepTo({ page }: ScenarioTable, index: number) {
    await page.evaluate(
        (to) => window.feudumSession.history.goToActionIndex(to, { exact: true }),
        index
    )
}

async function openLog(table: ScenarioTable) {
    await table.press(table.page.getByRole('tab', { name: 'History' }))
    return wholeLog(table.page)
}

async function listIn({ page }: ScenarioTable) {
    await page
        .locator('.table-scroller')
        .evaluate((scroller) => scroller.scrollTo({ left: 0, behavior: 'instant' }))
}

const press = (table: ScenarioTable, target: Locator) =>
    table.phone ? target.tap() : target.click()

interface Entry {
    readonly first: number
    readonly last: number
    readonly kind: string
    readonly replays: boolean
}

const entriesOf = (page: Page): Promise<Entry[]> =>
    page.evaluate(() =>
        window.feudumSession.historyLog.entries.flatMap((entry) =>
            'firstIndex' in entry
                ? [
                      {
                          first: entry.firstIndex,
                          last: entry.lastIndex,
                          kind: entry.kind,
                          replays: entry.replays
                      }
                  ]
                : []
        )
    )

scenario(
    'S61 Every entry is one press, named for what it shows and then its sentences, and leaves the table as it is; the triangle is another',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        const entries = await entriesOf(page)
        await expect(list(page).locator('[data-history-entry] [data-history-opens]')).toHaveCount(
            entries.length
        )
        await expect(triangleOf(list(page))).toHaveCount(
            entries.filter(({ replays }) => replays).length
        )
        await expect(list(page).locator('[data-history-start] button')).toHaveCount(0)
        await expect(list(page).locator('[data-history-divider="epoch"] button')).toHaveCount(0)

        const latest = entries.toReversed()
        const each = ['turn', 'hands', 'dawn', 'nourishing', 'progress'].flatMap(
            (kind) => latest.find((entry) => entry.kind === kind) ?? []
        )
        expect(each).toHaveLength(5)
        for (const { first, kind } of each) {
            if (table.phone) {
                await listIn(table)
            }
            const entry = entryAt(page, first)
            const names = await entry
                .locator('[data-action-line]')
                .evaluateAll((all) => all.map((row) => row.getAttribute('data-action-line')))
            const ended = { turn: 'this turn ended', dawn: 'this dawn ended' }
            await expect(pressOf(entry)).toHaveAccessibleName(
                kind === 'turn' || kind === 'dawn'
                    ? new RegExp(`^Show the table as ${ended[kind]}`)
                    : /^Show the table /
            )
            const said = await pressOf(entry).evaluate((button) =>
                (button.getAttribute('aria-labelledby') ?? '')
                    .split(' ')
                    .map((id) => document.getElementById(id))
                    .every((part) => part !== null)
            )
            expect(said).toBe(true)
            expect(names.length).toBeGreaterThan(0)
            for (const name of names.slice(0, 2)) {
                await expect(pressOf(entry)).toHaveAccessibleName(
                    new RegExp((name ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
                )
            }
            await pressOf(entry).scrollIntoViewIfNeeded()
            await press(table, pressOf(entry))
            await expect(moment(page)).toBeVisible()
            await table.settled()
            expect(await viewing(page)).toBe(false)
            expect(await marked(page)).toEqual([])
            await page.keyboard.press('Escape')
            await expect(moment(page)).toHaveCount(0)
        }
    },
    ['desktop', 'sideways']
)

scenario(
    'S61 The mark is on one entry: at an entry’s end, after each step button, on a round’s ring, and on none when live',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        expect(await marked(page)).toEqual([])
        const entries = await entriesOf(page)
        const hands = entries.findLast(({ kind }) => kind === 'hands')
        await stepTo(table, hands?.last ?? -1)
        await table.settled()
        expect(await marked(page)).toEqual([String(hands?.first)])
        for (let back = 0; back < 8; back += 1) {
            await page.evaluate(() => window.feudumSession.history.goToPreviousAction())
            await table.settled()
            expect(await marked(page)).toHaveLength(1)
        }

        const ring = list(page)
            .locator('[data-history-divider="round"] [data-history-opens]')
            .first()
        const name = await list(page)
            .locator('[data-history-divider="round"] [role="img"]')
            .first()
            .getAttribute('aria-label')
        await expect(ring).toHaveAccessibleName(`Show the table as this round began ${name}`)
        await stepTo(table, Number(await ring.getAttribute('data-history-opens')))
        await table.settled()
        expect(await marked(page)).toEqual([name])
        const grounds = await list(page).evaluate((shown) =>
            [...shown.querySelectorAll('[data-history-here]')].map((each) => {
                const { backgroundColor, boxShadow } = getComputedStyle(each)
                return backgroundColor !== 'rgba(0, 0, 0, 0)' && boxShadow !== 'none'
            })
        )
        expect(grounds).toEqual([true])

        await page.evaluate(() => window.feudumSession.history.goToEnd())
        await table.settled()
        expect(await marked(page)).toEqual([])
        await expect(list(page).locator('[data-history-here]')).toHaveCount(0)
    },
    ['desktop', 'sideways']
)

scenario(
    'S64 A press on an entry and one on its triangle never fall on each other, and on a phone each is a finger’s 44 px',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        if (table.phone) {
            await listIn(table)
        }
        const sizes = await list(page).evaluate((shown) => {
            const least = { press: [Infinity, Infinity], triangle: [Infinity, Infinity] }
            const wrong: string[] = []
            let rings = 0
            const rows = [...shown.querySelectorAll('[data-history-entry]')].slice(0, 40)
            for (const entry of rows) {
                entry.scrollIntoView({ block: 'nearest' })
                const press = entry.querySelector('[data-history-opens]')
                const triangle = entry.querySelector('[data-history-replay]')
                const box = press?.getBoundingClientRect()
                if (!press || !box) {
                    wrong.push('an entry with no press')
                    continue
                }
                least.press = [
                    Math.min(least.press[0], box.width),
                    Math.min(least.press[1], box.height)
                ]
                const at = (x: number, y: number) =>
                    document.elementFromPoint(x, y)?.closest('button')
                const inner = shown.getBoundingClientRect()
                const y = Math.min(box.bottom - 4, inner.bottom - 4)
                for (const x of [box.left + 4, box.left + box.width / 2]) {
                    if (at(x, y) !== press) {
                        wrong.push(`${entry.getAttribute('data-first-index')} at ${x - box.left}`)
                    }
                }
                if (triangle) {
                    const round = triangle.getBoundingClientRect()
                    const middle = {
                        x: round.left + round.width / 2,
                        y: round.top + round.height / 2
                    }
                    if (round.left < box.right - 0.5) {
                        wrong.push('a triangle drawn over its entry')
                    }
                    if (middle.y < inner.top + 24 || middle.y > inner.bottom - 24) {
                        continue
                    }
                    for (const [dx, dy] of [
                        [-21, 0],
                        [21, 0],
                        [0, -21],
                        [0, 21]
                    ]) {
                        if (at(middle.x + dx, middle.y + dy) !== triangle) {
                            wrong.push(`the triangle ${dx}, ${dy} off its middle`)
                        }
                    }
                    least.triangle = [
                        Math.min(least.triangle[0], round.width),
                        Math.min(least.triangle[1], round.height)
                    ]
                }
            }
            for (const ring of shown.querySelectorAll('[data-history-divider="round"] button')) {
                ring.scrollIntoView({ block: 'center' })
                const round = ring.getBoundingClientRect()
                const inner = shown.getBoundingClientRect()
                const [x, y] = [round.left + round.width / 4, round.top + round.height / 2]
                if (y < inner.top + 24 || y > inner.bottom - 24) {
                    continue
                }
                rings += 1
                for (const down of [-21, 21]) {
                    if (document.elementFromPoint(x, y + down)?.closest('button') !== ring) {
                        wrong.push(`a round's ring ${down} off its middle`)
                    }
                }
            }
            shown.scrollTop = 0
            return { rings, least, wrong, across: shown.scrollWidth - shown.clientWidth }
        })
        expect(sizes.wrong).toEqual([])
        expect(sizes.rings).toBeGreaterThan(0)
        expect(sizes.across).toBe(0)
        expect(sizes.least.press[1]).toBeGreaterThanOrEqual(44)
        expect(sizes.least.triangle).toEqual(table.phone ? [44, 44] : [28, 28])
    },
    EveryWidth
)

scenario(
    'S64 By the keyboard: Tab goes from an entry to its triangle to the next, and Enter presses each',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        const entries = (await entriesOf(page)).toReversed()
        const entry = entries.find(({ replays }) => replays)
        const { first } = entry ?? { first: -1 }
        await pressOf(entryAt(page, first)).focus()
        await page.keyboard.press('Tab')
        await expect(triangleOf(entryAt(page, first))).toBeFocused()
        await page.keyboard.press('Enter')
        await expect
            .poll(() => page.evaluate(() => window.feudumSession.historyLog.replayingEntryId))
            .toBeTruthy()
        await page.waitForFunction(() => !window.feudumSession.historyLog.replaying)
        await table.settled()
        expect(await viewing(page)).toBe(false)
        await expect(triangleOf(entryAt(page, first))).toBeFocused()

        await page.keyboard.press('Shift+Tab')
        await expect(pressOf(entryAt(page, first))).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(moment(page)).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(moment(page)).toHaveCount(0)
        await expect(pressOf(entryAt(page, first))).toBeFocused()
    },
    ['desktop']
)

scenario(
    'S64 A double click on an entry is one press: its second does nothing, whatever of the dialog came under the mouse',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        // The newest entry's press lies where nothing of the dialog is: its second click is outside
        // it.
        const [newest, , , fourth] = (await entriesOf(page)).toReversed()
        for (const { first } of [newest, fourth]) {
            const { x, y, width, height } = await boxOf(pressOf(entryAt(page, first)))
            const mouse = [x + width / 2, y + height / 2] as const
            await page.mouse.click(...mouse)
            await expect(moment(page)).toBeVisible()
            const { step } = await page.evaluate(() => ({
                step: window.feudumSession.moments.shown?.entry.id
            }))
            await page.mouse.down({ clickCount: 2 })
            await page.mouse.up({ clickCount: 2 })
            await table.settled()
            expect(await page.evaluate(() => window.feudumSession.moments.shown?.entry.id)).toBe(
                step
            )
            await page.keyboard.press('Escape')
            await expect(moment(page)).toHaveCount(0)
        }
    },
    ['desktop']
)

scenario(
    'S64 R-6.2 The end plays again from its triangle: the list keeps the end on every frame, its entry marked, nothing to press',
    'end-won',
    async (table) => {
        const { page } = table
        await openLog(table)
        const seen = await list(page).evaluate(async (shown) => {
            const { historyLog } = window.feudumSession
            const laurels = () => shown.querySelectorAll('[data-score-leader]').length
            const before = { html: shown.textContent, laurels: laurels() }
            const end = shown.querySelector('[data-history-entry]')
            end?.querySelector<HTMLElement>('[data-history-replay]')?.click()
            const frames = []
            do {
                await new Promise((done) => requestAnimationFrame(done))
                frames.push({
                    same: shown.textContent === before.html && laurels() === before.laurels,
                    marks: shown.querySelectorAll('[aria-current]').length,
                    onEnd: end?.querySelector('[aria-current]') !== null,
                    refused: [...shown.querySelectorAll('button')].every((each) => each.disabled)
                })
            } while (historyLog.replaying)
            return { laurels: before.laurels, frames: frames.slice(0, -1) }
        })
        expect(seen.laurels).toBeGreaterThan(0)
        expect(seen.frames.length).toBeGreaterThan(30)
        expect(seen.frames.filter((frame) => !frame.same)).toEqual([])
        expect(seen.frames.filter(({ marks, onEnd }) => marks !== 1 || !onEnd)).toEqual([])
        expect(seen.frames.filter(({ refused }) => !refused)).toEqual([])
        await table.settled()
        expect(await viewing(page)).toBe(false)
        expect(await marked(page)).toEqual([])
    },
    ['desktop']
)

const slid = (page: Page) =>
    page.locator('.table-scroller').evaluate((scroller) => ({
        left: Math.round(scroller.scrollLeft),
        away: Math.round(scroller.scrollWidth - scroller.clientWidth),
        snap: scroller.style.scrollSnapType
    }))

async function tapStrip(page: Page, down: number) {
    const { x, y, width, height } = await boxOf(list(page))
    expect(x + width).toBeGreaterThan(8)
    await page.touchscreen.tap((x + width) / 2, y + height * down)
}

scenario(
    'S64 Upright a press on an entry leaves the list in, under the dialog and after it',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        await listIn(table)
        const dawn = (await entriesOf(page)).findLast(({ kind }) => kind === 'dawn')
        const entry = entryAt(page, dawn?.first ?? -1)
        await pressOf(entry).scrollIntoViewIfNeeded()
        const stood = { slid: await slid(page), entry: await boxOf(entry) }
        expect((await boxOf(page.locator('.side-column'))).x).toBe(0)
        await pressOf(entry).tap()
        await expect(moment(page)).toBeVisible()
        await table.settled()
        expect(await slid(page)).toEqual(stood.slid)
        await page.locator('[data-moment-close]').tap()
        await expect(moment(page)).toHaveCount(0)
        expect({ slid: await slid(page), entry: await boxOf(entry) }).toEqual(stood)
    },
    Uprights
)

scenario(
    'S64 Upright, with the table stepped back and the list away, the strip brings it back at that entry',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        const turn = (await entriesOf(page)).findLast(({ kind }) => kind === 'dawn')
        const entry = entryAt(page, turn?.first ?? -1)
        await stepTo(table, turn?.last ?? -1)
        await table.settled()
        for (const down of [0.02, 0.5, 0.97]) {
            await page
                .locator('.table-scroller')
                .evaluate((scroller) =>
                    scroller.scrollTo({ left: scroller.scrollWidth, behavior: 'instant' })
                )
            const before = await shownIndex(page)
            await tapStrip(page, down)
            await expect.poll(async () => (await boxOf(page.locator('.side-column'))).x).toBe(0)
            await table.settled()
            await expect(moment(page)).toHaveCount(0)
            expect(await shownIndex(page)).toBe(before)
            expect(await marked(page)).toEqual([String(turn?.first)])
            await expect(entry).toBeInViewport()
        }
    },
    Uprights
)

scenario(
    'S64 Upright a replay slides the list away, plays, and leaves it away at its place',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        await listIn(table)
        const replayed = (await entriesOf(page)).filter(({ replays }) => replays).at(-4)
        const triangle = triangleOf(entryAt(page, replayed?.first ?? -1))
        await triangle.scrollIntoViewIfNeeded()
        const scrolled = await list(page).evaluate(({ scrollTop }) => scrollTop)
        const frames = page.evaluate(
            () =>
                new Promise<number[]>((done) => {
                    const seen: number[] = []
                    const look = () => {
                        seen.push(document.querySelector('.table-scroller')?.scrollLeft ?? 0)
                        if (window.feudumSession.historyLog.replaying) {
                            done(seen)
                        } else {
                            requestAnimationFrame(look)
                        }
                    }
                    requestAnimationFrame(look)
                })
        )
        await triangle.tap()
        const lefts = await frames
        const started = await slid(page)
        expect(started.left).toBeCloseTo(started.away, 0)
        expect(lefts).toEqual(lefts.toSorted((one, other) => one - other))
        const moving = lefts.filter((left) => left > lefts[0] + 1 && left < started.away - 1)
        expect(moving.length).toBeGreaterThan(2)
        await page.waitForFunction(() => !window.feudumSession.historyLog.replaying)
        await table.settled()
        const rest = await slid(page)
        expect(rest.left).toBeCloseTo(rest.away, 0)
        expect(await viewing(page)).toBe(false)
        expect(await list(page).evaluate(({ scrollTop }) => scrollTop)).toBe(scrolled)
    },
    Uprights
)

scenario(
    'S64 Beside the table, on a desk and held sideways, the list stays where it is',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        const before = { list: await boxOf(list(page)), slid: await slid(page) }
        const [latest] = (await entriesOf(page)).toReversed()
        await press(table, pressOf(entryAt(page, latest.first)))
        await expect(moment(page)).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(moment(page)).toHaveCount(0)
        expect({ list: await boxOf(list(page)), slid: await slid(page) }).toEqual(before)
        await press(table, triangleOf(list(page)).first())
        await page.waitForFunction(() => !window.feudumSession.historyLog.replaying)
        await table.settled()
        expect({ list: await boxOf(list(page)), slid: await slid(page) }).toEqual(before)
    },
    ['desktop', 'sideways', 'narrow']
)

/** The shared step row's first button. */
const showHistory = (page: Page) => page.locator('button[aria-label="show history"]:visible')

scenario(
    'S64 The step row’s first button brings the list on screen and does nothing else: a card and its popup stay as they were picked, and the focus stays on the button',
    'cards-migrate',
    async (table) => {
        const { page } = table
        await table.playCard('Migrate')
        await table.press(table.lit().locator('[role="button"]').first())
        await expect(table.popup()).toBeVisible()
        await table.boardAtRest()
        const picked = () =>
            page.evaluate(() => ({
                actions: window.feudumSession.actions.length,
                lit: document.querySelectorAll('[data-board-surface] [data-pick-role="lit"]')
                    .length,
                popup: document
                    .querySelector('[data-board-popup]')
                    ?.getAttribute('data-board-popup'),
                played: document.querySelectorAll('[data-played-slot]').length
            }))
        const before = await picked()
        await showHistory(page).focus()
        await page.keyboard.press('Enter')
        await expect(page.getByRole('tab', { name: 'History' })).toHaveAttribute(
            'aria-selected',
            'true'
        )
        await expect(list(page)).toBeInViewport({ ratio: 0.9 })
        await table.boardAtRest()
        await expect(showHistory(page)).toBeFocused()
        expect(await picked()).toEqual(before)
    },
    EveryWidth
)

for (const [width, height] of [
    [375, 667],
    [390, 844],
    [375, 480]
] as const) {
    test.describe(`at ${width} by ${height}`, () => {
        test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

        test('S64 the press that brings the list back is there while less than half its width is in the scroller, and only then', async ({
            page
        }) => {
            await openFixture(page, 'log-turn')
            const table = new ScenarioTable(page, true)
            await openLog(table)
            const scroller = page.locator('.table-scroller')
            const steps = [0, 0.1, 0.2, 0.3, 0.4, 0.45, 0.48, 0.52, 0.6, 0.8, 1]
            for (const share of [...steps, ...steps.toReversed()]) {
                const away = await scroller.evaluate((scroller, share) => {
                    const panel = scroller.querySelector('[data-history-list]')?.parentElement
                    if (!panel) {
                        throw new Error('The log stands in the scroller')
                    }
                    scroller.style.scrollSnapType = 'none'
                    scroller.scrollTo({ left: 0, behavior: 'instant' })
                    const at = panel.getBoundingClientRect()
                    const edge = at.left - scroller.getBoundingClientRect().left
                    scroller.scrollTo({ left: edge + at.width * share, behavior: 'instant' })
                    const [box, view] = [panel, scroller].map((one) => one.getBoundingClientRect())
                    return box.right - Math.max(box.left, view.left) < box.width / 2
                }, share)
                expect(away).toBe(share > 0.5)
                await expect(page.locator('[data-history-back]')).toHaveCount(away ? 1 : 0)
            }
        })
    })
}

test.describe('with reduced motion', () => {
    test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

    test('S64 the list is away at once', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await openFixture(page, 'log-turn')
        const table = new ScenarioTable(page, true)
        await openLog(table)
        await listIn(table)
        await triangleOf(list(page)).first().tap()
        const { left, away } = await slid(page)
        expect(left).toBeCloseTo(away, 0)
        await page.waitForFunction(() => !window.feudumSession.historyLog.replaying)
        await table.settled()
    })
})

const watchStep = (page: Page) =>
    page.evaluate(() => {
        const seen = new Set<string>()
        const read = () => {
            const names = (selector: string, name: string) =>
                [...document.querySelectorAll(selector)].map((one) => one.getAttribute(name)).join()
            const told = document.querySelector('[data-history-description]')
            const marks = names('[data-step-mark]', 'data-step-mark')
            const entry = names(
                '[data-history-list] [data-first-index]:has([aria-current])',
                'data-first-index'
            )
            if (told || marks || entry) {
                seen.add([told?.textContent?.trim() ?? '', marks, entry].join(' | '))
            }
            requestAnimationFrame(read)
        }
        requestAnimationFrame(read)
        Object.assign(window, { feudumStepsSeen: seen })
    })

const stepsSeen = (page: Page): Promise<string[]> =>
    page.evaluate((): string[] => [...Reflect.get(window, 'feudumStepsSeen')])

const WaysIn = {
    'the step button': (table: ScenarioTable) => table.press(stepBack(table.page)),
    'a key’s step back': (table: ScenarioTable) =>
        table.page.evaluate(() => window.feudumSession.history.goToPreviousAction())
}

for (const [way, enters] of Object.entries(WaysIn)) {
    scenario(
        `R-X.2 The step shown: ${way} from the live table tells and marks the step it comes to alone, in no frame another`,
        'log-whole-game',
        async (table) => {
            const { page } = table
            await openLog(table)
            await watchStep(page)
            await enters(table)
            await expect.poll(() => viewing(page)).toBe(true)
            await table.settled()
            await table.boardAtRest()
            expect(await stepsSeen(page)).toHaveLength(1)
        },
        ['desktop', 'phone', 'sideways']
    )
}

test('S61 Back at the live table from far back, the newest lines are there at once and the rest join in a few frames, the start in its place', async ({
    page
}) => {
    await openFixture(page, 'log-whole-game')
    const table = new ScenarioTable(page, false)
    await openLog(table)
    const whole = await list(page).locator('li').count()
    await page.evaluate(async (type) => {
        const { actions, history } = window.feudumSession
        const early = actions.findIndex((action) => action.type === type)
        await history.goToActionIndex(early, { exact: true })
    }, ActionType.RevealPouches)
    await table.settled()
    const back = await list(page).evaluate(async (shown) => {
        const count = () => shown.querySelectorAll('li').length
        const old = count()
        window.feudumSession.history.goToEnd()
        const frames: { count: number; start: boolean; faint: number }[] = []
        while (frames.length < 400 && (frames.at(-1)?.count ?? 0) < 60) {
            await new Promise((done) => requestAnimationFrame(done))
            frames.push({
                count: count(),
                start: shown.querySelector('[data-history-start]') !== null,
                faint: [...shown.querySelectorAll('li')].filter(
                    (line) => getComputedStyle(line).opacity !== '1'
                ).length
            })
        }
        return { old, frames }
    })
    const first = back.frames.find(({ count }) => count > back.old)
    expect(first?.count).toBeLessThan(whole / 2)
    expect(back.frames.every(({ start }) => start)).toBe(true)
    expect(back.frames.every(({ faint }) => faint === 0)).toBe(true)
    await expect(list(page).locator('li')).toHaveCount(whole)
})
