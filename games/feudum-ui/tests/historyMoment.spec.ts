import type { Locator, Page } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import { expect } from './errorWatch.js'
import { boxOf, wholeLog } from './helpers.js'
import { mapPlace } from './mapPlace.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

const EveryWidth = ['desk', 'slim', 'phone', 'sideways', 'narrow'] as const

const list = (page: Page) => page.locator('[data-history-list]')
const moment = (page: Page) => page.locator('[data-moment]')
const sheet = (page: Page) => page.locator('[data-moment-sheet]')
const map = (page: Page) => page.locator('[data-moment-map]')
const told = (page: Page) => page.locator('[data-moment-told]')
const arrow = (page: Page, to: 'before' | 'after') => page.locator(`[data-moment-step="${to}"]`)
const close = (page: Page) => page.locator('[data-moment-close]')
const fullScreen = (page: Page) => page.getByRole('button', { name: 'Enter full screen' })
const pressAt = (page: Page, first: number) =>
    list(page).locator(`[data-first-index="${first}"] [data-history-opens]`)
const ring = (page: Page) =>
    list(page).locator('[data-history-divider="round"] [data-history-opens]').first()

async function openLog(table: ScenarioTable) {
    await table.press(table.page.getByRole('tab', { name: 'History' }))
    await wholeLog(table.page)
    await listIn(table)
}

/** Upright, as a finger brings it; beside the table it is in already. */
async function listIn({ page }: ScenarioTable) {
    await page
        .locator('.table-scroller')
        .evaluate((scroller) => scroller.scrollTo({ left: 0, behavior: 'instant' }))
}

const press = (table: ScenarioTable, target: Locator) =>
    table.phone ? target.tap() : target.click()

async function openAt(table: ScenarioTable, opener: Locator) {
    await opener.scrollIntoViewIfNeeded()
    await press(table, opener)
    await expect(moment(table.page)).toBeVisible()
    await expect(map(table.page).locator('svg').first()).toBeVisible()
}

interface Entry {
    readonly first: number
    readonly kind: string
    readonly types: readonly string[]
}

const entriesOf = (page: Page): Promise<Entry[]> =>
    page.evaluate(() =>
        window.feudumSession.historyLog.entries
            .flatMap((entry) =>
                'firstIndex' in entry
                    ? [
                          {
                              first: entry.firstIndex,
                              kind: entry.kind,
                              types: entry.actions.map(({ type }) => type)
                          }
                      ]
                    : []
            )
            .toReversed()
    )

/** By its first Action; -1 for a round's ring. */
const shownFirst = (page: Page) =>
    page.evaluate(() => {
        const entry = window.feudumSession.moments.shown?.entry
        return entry && 'firstIndex' in entry ? entry.firstIndex : -1
    })

const tableNow = ({ page }: ScenarioTable) =>
    page.evaluate(() => {
        const box = (selector: string) => {
            const rect = document.querySelector(selector)?.getBoundingClientRect()
            return rect && [rect.x, rect.y, rect.width, rect.height].map(Math.round)
        }
        const { feudumSession: session } = window
        return {
            surface: box('[data-board-surface]'),
            view: box('[data-board-view]'),
            scrolled: document.querySelector('.table-scroller')?.scrollLeft,
            listed: document.querySelector('[data-history-list]')?.scrollTop,
            viewing: session.isViewingHistory,
            actions: session.actions.length,
            lit: document.querySelectorAll('[data-board-surface] [data-pick-role="lit"]').length
        }
    })

scenario(
    'S61 A press on an entry opens it over the table: the map as it stood with its places lit and marked, its pieces and words under it; the table stays as it is, a card staged on it too',
    'log-turn',
    async (table) => {
        const { page } = table
        const kind = await page.locator('[data-hand-card]').first().getAttribute('data-hand-card')
        await table.pickHand(kind ?? '')
        await table.settled()
        await openLog(table)
        await table.boardAtRest()
        const move = (await entriesOf(page)).find(({ types }) => types.includes(ActionType.Move))
        const opener = pressAt(page, move?.first ?? -1)
        await opener.scrollIntoViewIfNeeded()
        const before = await tableNow(table)
        expect(before.viewing).toBe(false)
        await openAt(table, opener)
        expect(await tableNow(table)).toEqual(before)

        const spaces = await page.evaluate(
            () => window.feudumSession.moments.shown?.told?.picture.spaces ?? []
        )
        expect(spaces.length).toBeGreaterThan(1)
        const rings = map(page).locator('[data-step-mark]')
        await expect(rings).toHaveCount(spaces.length)
        await expect(map(page).locator('[data-dim-veil]')).toHaveCount(1)
        await expect(map(page).locator('[data-step-arrow]')).not.toHaveCount(0)
        const view = await boxOf(map(page))
        for (const mark of await rings.all()) {
            const box = await boxOf(mark)
            expect(box.x).toBeGreaterThanOrEqual(view.x - 1)
            expect(box.x + box.width).toBeLessThanOrEqual(view.x + view.width + 1)
            expect(box.y).toBeGreaterThanOrEqual(view.y - 1)
            expect(box.y + box.height).toBeLessThanOrEqual(view.y + view.height + 1)
        }
        await expect(told(page).locator('[data-part="space"]').first()).toBeVisible()
        await expect(told(page)).toContainText('moved')
        await expect(told(page)).not.toContainText(
            /\b(forest|desert|island|sea|mountain|badlands|voyage space|service space) \d/i
        )

        await press(table, close(page))
        await expect(moment(page)).toHaveCount(0)
        await expect(opener).toBeFocused()
        expect(await tableNow(table)).toEqual(before)
        await expect(page.locator('[data-step-mark]')).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S61 Every kind of entry opens and is told: a map that changed nowhere is undimmed, and a round’s ring opens the round as it began',
    'log-whole-game',
    async (table) => {
        const { page } = table
        await openLog(table)
        const entries = await entriesOf(page)
        const kinds = [...new Set(entries.map(({ kind }) => kind))]
        expect(kinds.length).toBeGreaterThan(4)
        for (const each of kinds) {
            const { first } = entries.find(({ kind }) => kind === each) ?? { first: -1 }
            await openAt(table, pressAt(page, first))
            const places = await page.evaluate(
                () => window.feudumSession.moments.shown?.told?.picture.spaces.length ?? 0
            )
            await expect(map(page).locator('[data-dim-veil="ground"]')).toHaveCount(
                places > 0 ? 1 : 0
            )
            await expect(told(page)).toHaveText(/\w/)
            await press(table, close(page))
            await expect(moment(page)).toHaveCount(0)
        }
        await openAt(table, ring(page))
        await expect(moment(page)).toHaveAccessibleName('The table as this round began')
        await expect(moment(page)).toHaveAccessibleDescription(/^Round \d+$/)
        await expect(told(page).locator('svg[aria-label^="Round "]')).toBeVisible()
        await expect(map(page).locator('[data-dim-veil="ground"]')).toHaveCount(0)
        expect(
            await page.evaluate(() => window.feudumSession.moments.shown?.state.machineState)
        ).toBe('SelectingHands')
    },
    ['desk', 'phone']
)

const markers = (page: Page) => told(page).locator('[data-part="marker"]')

async function openNewest(table: ScenarioTable, type: ActionType) {
    await openLog(table)
    const entry = (await entriesOf(table.page)).find(({ types }) => types.includes(type))
    await openAt(table, pressAt(table.page, entry?.first ?? -1))
}

scenario(
    'S61 A ruler displaced is told in the words alone, its marker not drawn, for it stays there',
    'cards-merchant-under-marker',
    async (table) => {
        const { page } = table
        await table.playCard('Influence')
        const lit = Object.keys(await table.litChips())
        await table.pressPick(lit.find((target) => target.startsWith('pawn:')) ?? '')
        const next = await table.lit().first().getAttribute('data-pick')
        if (next?.startsWith('space:')) {
            await table.pressPick(next)
        }
        if ((await table.primary().count()) > 0) {
            await table.press(table.primary())
        }
        await table.settled()
        await openNewest(table, ActionType.Influence)
        await expect(told(page)).toContainText('displac')
        await expect(markers(page)).toHaveCount(1)
        await expect(markers(page)).not.toContainText('−')
        await expect(told(page).locator('[data-part="shillings"]')).toContainText('−1')
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'S61 A marker starved is lost, and told with its "−1"',
    'starve-asked-defend',
    async (table) => {
        const { page } = table
        await table.boardAtRest()
        await table.press(page.getByRole('button', { name: 'Let it go' }))
        await table.settled()
        await openNewest(table, ActionType.AnswerStarve)
        await expect(markers(page).filter({ hasText: '−1' })).toHaveCount(1)
    },
    ['desk', 'phone', 'sideways']
)

const drawnIn = (page: Page, drawing: string, piece: string) =>
    page.evaluate(
        ([drawing, piece]) => {
            const root = document.querySelector(drawing)
            const each = (selector: string, told: (one: Element) => string) =>
                [...(root?.querySelectorAll(selector) ?? [])].map(told).toSorted()
            return {
                pieces: each(
                    `[${piece}]`,
                    (one) => `${one.getAttribute(piece)} ${one.getAttribute('transform')}`
                ),
                rulers: each('[data-ruled-ring]', (one) => one.outerHTML),
                goods: each(
                    '[data-goods-plate]',
                    (one) => `${one.getAttribute('data-goods-plate')} ${one.textContent}`
                )
            }
        },
        [drawing, piece]
    )

scenario(
    'S61 The map in it is drawn as the table is, stepped back to that entry, not as it is live',
    'log-whole-game',
    async (table) => {
        const { page } = table
        const onTable = () => drawnIn(page, '[data-board-surface]', 'data-world')
        await openLog(table)
        const live = await onTable()
        const entries = await entriesOf(page)
        const early = entries.filter(({ first }) => first < 300)
        for (const found of [
            early.find(({ types }) => types.includes(ActionType.Move)),
            early.find(({ kind }) => kind === 'dawn')
        ]) {
            await openAt(table, pressAt(page, found?.first ?? -1))
            const shown = await drawnIn(page, '[data-moment-map]', 'data-copied')
            const last = await page.evaluate(
                () => window.feudumSession.moments.shown?.entry.jumpIndex ?? -1
            )
            await press(table, close(page))
            await page.evaluate(
                (index) => window.feudumSession.history.goToActionIndex(index, { exact: true }),
                last
            )
            await table.settled()
            expect(shown.pieces.length).toBeGreaterThan(0)
            expect(shown).toEqual(await onTable())
            expect(shown).not.toEqual(live)
            await page.evaluate(() => window.feudumSession.history.goToEnd())
            await table.settled()
        }
    },
    ['desk', 'phone']
)

scenario(
    'S64 The dialog stands whole on the page, its buttons are a finger’s, and what it tells fits or scrolls',
    'log-whole-game',
    async (table) => {
        const { page } = table
        await openLog(table)
        const size = page.viewportSize()
        const entries = await entriesOf(page)
        const samples = [...new Set(entries.map(({ kind }) => kind))].map(
            (each) => entries.find(({ kind }) => kind === each)?.first ?? -1
        )
        for (const first of samples) {
            await openAt(table, pressAt(page, first))
            const box = await boxOf(sheet(page))
            expect(box.x).toBeGreaterThanOrEqual(0)
            expect(box.y).toBeGreaterThanOrEqual(0)
            expect(box.x + box.width).toBeLessThanOrEqual(size?.width ?? 0)
            expect(box.y + box.height).toBeLessThanOrEqual(size?.height ?? 0)
            for (const button of [arrow(page, 'before'), arrow(page, 'after'), close(page)]) {
                const { width, height } = await boxOf(button)
                expect(Math.min(width, height)).toBeGreaterThanOrEqual(44)
            }
            const shown = await boxOf(map(page))
            expect(shown.height).toBeGreaterThanOrEqual(box.height * 0.44)
            const words = await told(page).evaluate(({ scrollWidth, clientWidth }) => ({
                across: scrollWidth - clientWidth
            }))
            expect(words.across).toBe(0)
            await press(table, close(page))
        }
    },
    EveryWidth
)

scenario(
    'S64 The arrows and their keys go entry by entry and stop at the ends; closing puts the focus on the entry last shown, in view',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        const firsts = (await entriesOf(page)).map(({ first }) => first)
        const newest = pressAt(page, firsts[0])
        await openAt(table, newest)
        await expect(arrow(page, 'after')).toHaveAttribute('aria-disabled', 'true')
        const spent = await boxOf(arrow(page, 'after'))
        await page.mouse.click(spent.x + spent.width / 2, spent.y + spent.height / 2)
        expect(await shownFirst(page)).toBe(firsts[0])
        await press(table, arrow(page, 'before'))
        expect(await shownFirst(page)).toBe(firsts[1])
        await press(table, arrow(page, 'after'))
        expect(await shownFirst(page)).toBe(firsts[0])

        const { x, y } = await boxOf(map(page))
        await (table.phone
            ? page.touchscreen.tap(x + 20, y + 20)
            : page.mouse.click(x + 20, y + 20))
        for (const first of firsts.slice(1)) {
            await page.keyboard.press('ArrowLeft')
            expect(await shownFirst(page)).toBe(first)
        }
        await expect(arrow(page, 'before')).toHaveAttribute('aria-disabled', 'true')
        for (let tab = 0; tab < 5; tab += 1) {
            await page.keyboard.press(tab < 3 ? 'Tab' : 'Shift+Tab')
            await expect(moment(page).locator('button:focus')).toHaveCount(1)
        }
        await page.keyboard.press('f')
        await expect(page.locator('[data-full-screen-ground]')).toHaveCount(0)
        await page.keyboard.press('ArrowLeft')
        expect(await shownFirst(page)).toBe(firsts.at(-1))
        await page.keyboard.press('ArrowRight')
        expect(await shownFirst(page)).toBe(firsts.at(-2))
        expect(await page.evaluate(() => window.feudumSession.isViewingHistory)).toBe(false)

        await page.keyboard.press('Escape')
        await expect(moment(page)).toHaveCount(0)
        const last = pressAt(page, firsts.at(-2) ?? -1)
        await expect(last).toBeFocused()
        await expect(last).toBeInViewport()
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'S64 No key steps the table under it or moves the page, whatever is held with it',
    'log-turn',
    async (table) => {
        const { page } = table
        await page.evaluate(() => window.feudumFixture.hearKeys())
        await openLog(table)
        // Without the dialog a heard key steps the table back.
        await page.keyboard.press('ArrowDown')
        await expect
            .poll(() => page.evaluate(() => window.feudumSession.isViewingHistory))
            .toBe(true)
        await table.settled()
        await page.evaluate(() => window.feudumSession.history.goToEnd())
        await table.settled()
        await listIn(table)
        await openAt(table, pressAt(page, (await entriesOf(page))[1].first))
        const first = await shownFirst(page)
        const now = async () => ({
            ...(await tableNow(table)),
            at: await page.evaluate(() => window.feudumSession.currentAction?.index),
            page: await page.evaluate(() => [window.scrollX, window.scrollY]),
            shown: await shownFirst(page)
        })
        const before = await now()
        expect(before).toMatchObject({ viewing: false, shown: first })
        const arrows = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
        for (const key of [
            'ArrowUp',
            'ArrowDown',
            ...['Alt', 'Control', 'Meta'].flatMap((held) => arrows.map((key) => `${held}+${key}`)),
            'PageDown',
            'PageUp',
            'End',
            'Home',
            'Space',
            'Enter'
        ]) {
            await page.keyboard.press(key)
            await table.settled()
            expect(await now(), key).toEqual(before)
        }
    },
    ['desk', 'phone']
)

scenario(
    'S64 The up and down keys, a page and either end scroll what it tells where that is long',
    'log-whole-game',
    async (table) => {
        const { page } = table
        await page.setViewportSize({ width: 320, height: 400 })
        await openLog(table)
        const over = () => told(page).evaluate((one) => one.scrollHeight - one.clientHeight)
        let long = 0
        for (const { first } of (await entriesOf(page)).filter(({ types }) => types.length > 4)) {
            await openAt(table, pressAt(page, first))
            long = await over()
            if (long > 40) {
                break
            }
            await press(table, close(page))
        }
        expect(long).toBeGreaterThan(40)
        const at = () => told(page).evaluate(({ scrollTop }) => Math.round(scrollTop))
        for (const [key, to] of [
            ['ArrowDown', 40],
            ['ArrowUp', 0],
            ['End', long],
            ['Home', 0]
        ] as const) {
            await page.keyboard.press(key)
            await expect.poll(at, key).toBe(to)
        }
        await page.keyboard.press('PageDown')
        await expect.poll(at).toBeGreaterThan(40)
    },
    ['phone']
)

scenario(
    'S64 A focus put on the table under it presses nothing there, and Tab brings it in',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        const [{ first }] = await entriesOf(page)
        await openAt(table, pressAt(page, first))
        const under = page
            .locator('[data-board-view]')
            .getByRole('button', { name: /zoom in/i, includeHidden: true })
        const before = await mapPlace(table)
        for (const key of ['Enter', 'Space']) {
            await under.evaluate((button: HTMLElement) => button.focus())
            await expect(under).toBeFocused()
            await page.keyboard.press(key)
            expect(await mapPlace(table), key).toEqual(before)
            expect(await shownFirst(page)).toBe(first)
        }
        await page.keyboard.press('Tab')
        await expect(moment(page).locator(':focus')).toHaveCount(1)
        await page.keyboard.press('Tab')
        await expect(moment(page).locator('button:focus')).toHaveCount(1)
    },
    ['desk', 'phone']
)

/** A screen reader is told its description as it opens. */
const readOut = (page: Page) => moment(page).ariaSnapshot()

scenario(
    'S64 A screen reader is told an entry as it opens and as an arrow comes to it, once',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        const [newest, before] = (await entriesOf(page)).filter(({ kind }) => kind === 'turn')
        const said = moment(page).locator('[aria-live="polite"]')
        await openAt(table, pressAt(page, newest.first))
        const words = await said.innerText()
        expect(words).toMatch(/\w/)
        await expect(moment(page)).toHaveAccessibleDescription(words)
        expect((await readOut(page)).split(words)).toHaveLength(2)

        await page.keyboard.press('ArrowLeft')
        expect(await shownFirst(page)).toBeLessThanOrEqual(before.first)
        await expect(said).not.toHaveText(words)
        await expect(told(page)).toHaveAttribute('aria-hidden', 'true')
    },
    ['desk', 'phone']
)

scenario(
    'S64 A map a hand has moved and zoomed stands there under the dialog, as its arrows are pressed, and after it',
    'log-turn',
    async (table) => {
        const { page } = table
        await table.press(
            page.locator('[data-board-view]').getByRole('button', { name: /zoom in/i })
        )
        await table.boardAtRest()
        await (table.phone ? table.touchPan(-60, -30) : table.dragView(-60, -30))
        const inItsView = async () => {
            const { table: map, view, scale } = await mapPlace(table)
            return [map.x - view.x, map.y - view.y, scale * 1000].map(Math.round)
        }
        const stood = await inItsView()
        await openLog(table)
        const move = (await entriesOf(page)).find(({ types }) => types.includes(ActionType.Move))
        await openAt(table, pressAt(page, move?.first ?? -1))
        await press(table, arrow(page, 'before'))
        await press(table, arrow(page, 'before'))
        await press(table, close(page))
        await expect(moment(page)).toHaveCount(0)
        await table.settled()
        await table.boardAtRest()
        await page
            .locator('.table-scroller')
            .evaluate((scroller) =>
                scroller.scrollTo({ left: scroller.scrollWidth, behavior: 'instant' })
            )
        expect(await inItsView()).toEqual(stood)
    },
    ['desk', 'slim', 'phone', 'sideways']
)

scenario(
    'S64 A press outside closes it, and reaches nothing under it; one on the map or the words does nothing',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        const [{ first }] = await entriesOf(page)
        const before = await tableNow(table)
        await openAt(table, pressAt(page, first))
        for (const inside of [map(page), told(page)]) {
            const { x, y, width, height } = await boxOf(inside)
            await page.mouse.click(x + width / 2, y + height / 2)
            await expect(moment(page)).toBeVisible()
        }
        const back = await boxOf(page.locator('button[aria-label="step backwards"]:visible'))
        await page.mouse.click(back.x + back.width / 2, back.y + back.height / 2)
        await expect(moment(page)).toHaveCount(0)
        await expect(pressAt(page, first)).toBeFocused()
        expect(await tableNow(table)).toEqual(before)
    },
    ['desk', 'phone']
)

const forfeit = (table: ScenarioTable) =>
    table.page.evaluate(async (type) => {
        const { host } = window.feudumFixture
        const [playerId] = host.state.activePlayerIds
        const kind = host.state.players.find((one) => one.playerId === playerId)?.hand?.[0]
        await host.send(playerId, { type, kind })
    }, ActionType.ForfeitCard)

scenario(
    'S64 Play goes on under it: Actions arrive and a turn comes, the dialog shows the same moment with an entry after it, and the table is up to date when it closes',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        const [{ first }] = await entriesOf(page)
        await openAt(table, pressAt(page, first))
        const painted = await map(page).evaluate(({ innerHTML }) => innerHTML)
        const had = await page.evaluate(() => window.feudumSession.actions.length)
        await expect(arrow(page, 'after')).toHaveAttribute('aria-disabled', 'true')
        await forfeit(table)
        await expect
            .poll(() => page.evaluate(() => window.feudumSession.actions.length))
            .toBeGreaterThan(had)
        await table.settled()
        await expect(moment(page)).toBeVisible()
        expect(await shownFirst(page)).toBe(first)
        const now = await map(page).evaluate(({ innerHTML }) => innerHTML)
        expect(now.replace(/\bc\d+-/g, 'c-')).toBe(painted.replace(/\bc\d+-/g, 'c-'))
        await expect(arrow(page, 'after')).toHaveAttribute('aria-disabled', 'false')
        await press(table, arrow(page, 'after'))
        expect(await shownFirst(page)).toBeGreaterThan(first)
        await press(table, close(page))
        expect(
            await page.evaluate(
                () =>
                    window.feudumSession.actions.length === window.feudumFixture.host.actions.length
            )
        ).toBe(true)
    },
    ['desk', 'phone']
)

scenario(
    'S64 R-X.1 An Undo that takes the entry shown closes the dialog, and it stays closed when an entry comes in its place',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        await forfeit(table)
        await table.settled()
        await listIn(table)
        const [{ first }] = await entriesOf(page)
        await openAt(table, pressAt(page, first))
        await page.evaluate((index) => window.feudumFixture.host.takeBackFrom(index), first)
        await expect(moment(page)).toHaveCount(0)
        await table.settled()
        const [nearest] = await entriesOf(page)
        expect(nearest.first).toBeLessThan(first)
        await expect(pressAt(page, nearest.first)).toBeFocused()
        await forfeit(table)
        await table.settled()
        await expect(moment(page)).toHaveCount(0)
        await openAt(table, pressAt(page, (await entriesOf(page))[0].first))
    },
    ['desk', 'phone']
)

scenario(
    'S64 Turned with the dialog open, it fits the new page and shows the same entry',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        const move = (await entriesOf(page)).find(({ types }) => types.includes(ActionType.Move))
        await openAt(table, pressAt(page, move?.first ?? -1))
        for (const [width, height] of [
            [812, 375],
            [375, 812]
        ]) {
            await page.setViewportSize({ width, height })
            await expect
                .poll(async () => {
                    const box = await boxOf(sheet(page))
                    return box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height
                })
                .toBe(true)
            expect(await shownFirst(page)).toBe(move?.first)
            const top = await page.evaluate(
                ([x, y]) => document.elementFromPoint(x, y)?.closest('[data-moment]') !== null,
                [width / 2, height / 2]
            )
            expect(top).toBe(true)
        }
        await press(table, close(page))
        await expect(moment(page)).toHaveCount(0)
    },
    ['phone']
)

scenario(
    'S64 The table put in full screen with the dialog open keeps it open, over the full screen; its Escape closes it alone',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        const [, { first }] = await entriesOf(page)
        await openAt(table, pressAt(page, first))
        // Nobody can press it there, under the dialog.
        await fullScreen(page).evaluate((button: HTMLElement) => button.click())
        await expect(page.locator('[data-full-screen-ground]')).toBeAttached()
        await expect(moment(page)).toBeVisible()
        expect(await shownFirst(page)).toBe(first)
        expect(
            await arrow(page, 'before').evaluate((button) => {
                const { x, y, width, height } = button.getBoundingClientRect()
                return button.contains(document.elementFromPoint(x + width / 2, y + height / 2))
            })
        ).toBe(true)
        await page.keyboard.press('ArrowLeft')
        expect(await shownFirst(page)).toBeLessThan(first)
        await page.keyboard.press('Escape')
        await expect(moment(page)).toHaveCount(0)
        await expect(page.locator('[data-full-screen-ground]')).toBeAttached()
    },
    ['desk', 'phone', 'sideways']
)

for (const watcher of ['the seat', 'another seat', 'an onlooker'] as const) {
    scenario(
        `S57 R-4.4.4, R-2.2 ${watcher}: a draw, the hands and a round’s end open with nothing in the page’s elements that their own state then did not hold`,
        'log-draw',
        async (table) => {
            const { page } = table
            const drew = await page.evaluate((type) => {
                const { host } = window.feudumFixture
                return host.actions.findLast((action) => action.type === type)?.playerId ?? ''
            }, ActionType.Explore)
            if (watcher === 'an onlooker') {
                await page.evaluate(() => window.feudumFixture.showSpectator())
            } else {
                const seats = await page.evaluate(() => window.feudumFixture.host.order)
                await table.showSeat(
                    watcher === 'the seat' ? drew : (seats.find((id) => id !== drew) ?? '')
                )
            }
            await openLog(table)
            const secrets = await page.evaluate((playerId) => {
                const { state } = window.feudumFixture.host
                const seat = state.players.find((one) => one.playerId === playerId)
                return [...(seat?.writs ?? []), ...(seat?.writsDrawn ?? [])]
            }, drew)
            expect(secrets.length).toBeGreaterThan(0)
            const entries = (await entriesOf(page)).slice(0, 8)
            const types = entries.flatMap((entry) => entry.types)
            expect(types).toEqual(
                expect.arrayContaining([
                    ActionType.Explore,
                    ActionType.FinaliseHand,
                    ActionType.EndRound
                ])
            )
            const seats = await page.evaluate(() => window.feudumFixture.host.order.length)
            for (const { first, kind } of entries) {
                await openAt(table, pressAt(page, first))
                if (kind === 'hands') {
                    const own = watcher === 'an onlooker' ? 0 : 1
                    await expect(told(page).locator('[data-part="hand"]')).toHaveCount(seats - own)
                    const faces = told(page).locator('[data-part="card"]')
                    await (own ? expect(faces).not.toHaveCount(0) : expect(faces).toHaveCount(0))
                }
                const { html, known } = await page.evaluate(() => {
                    const { shown } = window.feudumSession.moments
                    return {
                        html: document.querySelector('[data-moment]')?.outerHTML ?? '',
                        known: JSON.stringify(shown?.state.dehydrate())
                    }
                })
                expect(html.length).toBeGreaterThan(1000)
                for (const secret of secrets) {
                    if (watcher !== 'the seat') {
                        expect(known).not.toContain(secret)
                    }
                    if (!known.includes(secret)) {
                        expect(html).not.toContain(secret)
                    }
                }
                await press(table, close(page))
            }
        },
        ['desk']
    )
}

async function hiddenEntries(table: ScenarioTable): Promise<string[]> {
    const { page } = table
    await openLog(table)
    const found = (await entriesOf(page)).filter(
        ({ kind, types }) =>
            kind === 'hands' ||
            types.includes(ActionType.Explore) ||
            types.includes(ActionType.KeepWrits)
    )
    expect(found.length).toBeGreaterThan(1)
    const written = []
    for (const { first } of found.slice(0, 8)) {
        await openAt(table, pressAt(page, first))
        const markup = await moment(page).evaluate((dialog) => dialog.outerHTML)
        // A clip path is numbered anew each time it is drawn.
        written.push(markup.replace(/\bc\d+-/g, 'c-'))
        await press(table, close(page))
    }
    return written
}

for (const [game, looker] of [
    ['log-draw', 'the seat whose turn it is'],
    ['log-whole-game', 'an onlooker']
] as const) {
    scenario(
        `S57 R-5.1, R-4.4.4 One screen for all seats, ${game}: hands and writs open as for ${looker}`,
        game,
        async (table) => {
            const { page } = table
            await page.evaluate(() => window.feudumFixture.showAll())
            await table.settled()
            const viewer = await page.evaluate(() => window.feudumSession.historyLog.viewerId)
            const shared = await hiddenEntries(table)
            await page.evaluate(
                (playerId) =>
                    playerId
                        ? window.feudumFixture.show(playerId)
                        : window.feudumFixture.showSpectator(),
                viewer
            )
            await table.settled()
            expect(viewer === undefined).toBe(looker === 'an onlooker')
            expect(shared).toEqual(await hiddenEntries(table))
        },
        ['desk']
    )
}
