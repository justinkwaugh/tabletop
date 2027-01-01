import type { Page } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { apart, middleOf, pathOf } from './flightPaths.js'
import { boxOf } from './helpers.js'
import { seatLayer } from './locators.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

const Sizes = {
    '1440 desk': { viewport: { width: 1440, height: 900 } },
    '1280 desk': { viewport: { width: 1280, height: 800 } },
    '1024 tablet': { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true },
    '375 phone': { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true },
    '390 phone': { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
} as const
type Size = keyof typeof Sizes
const Uprights = ['375 phone', '390 phone'] as const

function at(
    title: string,
    fixture: string,
    sizes: readonly Size[],
    body: (table: ScenarioTable, size: Size) => Promise<void>
) {
    for (const size of sizes) {
        test.describe(size, () => {
            test.use(Sizes[size])
            test(title, async ({ page }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, 'hasTouch' in Sizes[size])
                await table.settled()
                await body(table, size)
            })
        })
    }
}

const panels = (page: Page) => page.locator('[data-seat-column] [data-seat-panel]')
const panelOf = (page: Page, seat: string) =>
    page.locator(`[data-seat-column] [data-seat-panel="${seat}"]`)

function spills(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const slack = 0.5
        const part = (root: Element, selector: string) => {
            const found = root.querySelector(selector)
            if (!found) {
                throw new Error(`The panel draws ${selector}`)
            }
            return found
        }
        const within = (inner: DOMRect, outer: DOMRect) =>
            inner.left >= outer.left - slack &&
            inner.right <= outer.right + slack &&
            inner.top >= outer.top - slack &&
            inner.bottom <= outer.bottom + slack
        return [...document.querySelectorAll('[data-seat-column] [data-seat-panel]')].flatMap(
            (panel) => {
                const seat = panel.getAttribute('data-seat-panel')
                const band = part(panel, '[data-seat-band]')
                const edge = band.getBoundingClientRect()
                const parts = ['[data-score-disc]', '[data-hand-backs]', '.count']
                const out = parts.filter(
                    (selector) => !within(part(panel, selector).getBoundingClientRect(), edge)
                )
                const number = part(panel, '[data-score-number]')
                const disc = part(panel, '[data-score-disc]')
                if (!(number instanceof SVGTextElement) || !(disc instanceof SVGCircleElement)) {
                    throw new Error('The score is drawn as text on a circle')
                }
                const inside = disc.r.baseVal.value
                return [
                    ...(within(edge, panel.getBoundingClientRect()) ? [] : ['band']),
                    ...out,
                    ...(number.getComputedTextLength() / 2 < inside ? [] : ['number'])
                ].map((name) => `${seat} ${name}`)
            }
        )
    })
}

const Every: readonly Size[] = ['1440 desk', '1280 desk', '1024 tablet', '375 phone', '390 phone']

at(
    'every band, disc, score and hand count is whole, a seat holding everything among them',
    'seats-five',
    Every,
    async (table) => {
        await expect(panels(table.page)).toHaveCount(5)
        expect(await spills(table.page)).toEqual([])
    }
)

at(
    'R-6 three digits and a loss, with a true minus, stand inside the disc',
    'seats-in-debt',
    Every,
    async (table) => {
        const numbers = table.page.locator('[data-seat-column] [data-score-number]')
        await expect(numbers).toHaveText(['−12', '104', '9', '−104', '0'])
        expect(await spills(table.page)).toEqual([])
    }
)

at(
    'five seats, one holding everything, stand without scrolling',
    'seats-five',
    ['1440 desk'],
    async (table) => {
        const last = await boxOf(panels(table.page).last())
        expect(last.y + last.height).toBeLessThanOrEqual(900)
        const scrolls = await table.page.locator('[data-seat-column]').evaluate((column) => {
            const over: string[] = []
            for (let up: Element | null = column; up; up = up.parentElement) {
                if (
                    up.scrollHeight > up.clientHeight &&
                    getComputedStyle(up).overflowY !== 'visible'
                ) {
                    over.push(up.className)
                }
            }
            return over
        })
        expect(scrolls).toEqual([])
    }
)

at(
    'at rest a phone held upright shows every score and count whole in the edge of the list in sight',
    'seats-five',
    Uprights,
    async (table) => {
        const hidden = await table.page.evaluate(() => {
            const game = document.querySelector('.game-column')
            if (!game) {
                throw new Error('The table lays out its game column')
            }
            const edge = game.getBoundingClientRect().left
            return [...document.querySelectorAll('[data-seat-column] [data-seat-panel]')].flatMap(
                (panel) =>
                    ['[data-score-disc]', '.count'].filter((selector) => {
                        const box = panel.querySelector(selector)?.getBoundingClientRect()
                        return !box || box.left < 0 || box.right > edge || box.bottom > innerHeight
                    })
            )
        })
        expect(hidden).toEqual([])
    }
)

at(
    'the ribbon and its band are one press and one stop for the keyboard; it says the score and the hand',
    'seats-five',
    ['1440 desk'],
    async (table) => {
        const { page } = table
        const own = panelOf(page, 'p2')
        const ribbon = own.locator('[data-open-seat-of]')
        await expect(own.locator('button')).toHaveCount(1)
        await expect(ribbon).toHaveAccessibleName("Open Bram's seat · 104 vp, leading")
        await expect(ribbon).toHaveAccessibleDescription('1 in hand')
        const count = await boxOf(own.locator('.count'))
        await page.mouse.click(count.x + count.width / 2, count.y + count.height / 2)
        const opened = seatLayer(page).locator('[data-seat-panel="p2"]')
        await expect(opened).toBeVisible()
        await table.settled()
        expect((await boxOf(opened.locator('[data-seat-band]'))).width).toBeCloseTo(70, 0)
        await opened.locator('[data-seat-score]').click()
        await expect(seatLayer(page)).toHaveCount(0)
    }
)

at(
    "S4a R-3.1-H1 another seat's band is the same before and after it finalises its hand",
    'hands-both',
    ['1440 desk', '375 phone'],
    async (table) => {
        await table.showSeat('p2')
        const band = panelOf(table.page, 'p1').locator('[data-seat-band]')
        const drawn = async () => ({
            html: await band.evaluate((element) => element.outerHTML),
            box: await boxOf(band)
        })
        await expect(band.locator('[data-hand-backs="0"]')).toHaveCount(1)
        const others = panelOf(table.page, 'p3').locator('[data-hand-backs]')
        const waiting = { band: await drawn(), hand: await others.innerText() }
        await table.another('p1', {
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: ['tax', 'guild', 'harvest', 'migrate'],
            pouchGood: 'sulfur'
        })
        await expect(panelOf(table.page, 'p1').locator('[data-pouch="sealed"]')).toHaveCount(1)
        expect(await drawn()).toEqual(waiting.band)
        expect(await others.innerText()).toBe(waiting.hand)
    }
)

at(
    "a panel keeps its height at its seat's first card, and the panels under it their place",
    'cards-defend',
    ['1440 desk', '375 phone'],
    async (table) => {
        const boxes = async () => Promise.all((await panels(table.page).all()).map(boxOf))
        await expect(table.page.locator('[data-seat-column] [data-card-played]')).toHaveCount(0)
        const before = await boxes()
        await table.playCard('Defend')
        await expect(table.page.locator('[data-seat-column] [data-card-played]')).toHaveCount(1)
        expect(await boxes()).toEqual(before)
    }
)

at(
    'a long name ends in an ellipsis before the band, the crown in sight',
    'seats-long-names',
    ['1440 desk', '1024 tablet'],
    async (table) => {
        const start = panels(table.page).filter({
            has: table.page.locator('[data-start-player-crown]')
        })
        await expect(start).toHaveCount(1)
        const name = await boxOf(start.locator('.name'))
        const crown = await boxOf(start.locator('[data-start-player-crown]'))
        const band = await boxOf(start.locator('[data-seat-band]'))
        expect(name.x + name.width).toBeLessThanOrEqual(crown.x)
        expect(crown.x + crown.width).toBeLessThanOrEqual(band.x)
        const cut = await start
            .locator('.name')
            .evaluate((element) => element.scrollWidth > element.clientWidth)
        expect(cut).toBe(true)
    }
)

at(
    'R-6.2 no hand stands on a band once the game is scored, and the winner wears the laurel',
    'game-end',
    ['1440 desk'],
    async (table) => {
        await expect(panels(table.page).first()).toBeVisible()
        await expect(table.page.locator('[data-seat-column] [data-hand-backs]')).toHaveCount(0)
        const winners = await table.page.evaluate(
            () => window.feudumSession.gameState.winningPlayerIds
        )
        const marked = await panels(table.page)
            .filter({ has: table.page.locator('[data-score-leader]') })
            .evaluateAll((all) => all.map((one) => one.getAttribute('data-seat-panel')))
        expect(marked).toEqual(winners)
    }
)

at(
    "a score's flight ends at the disc",
    'cards-defend',
    ['1440 desk', '375 phone', '390 phone'],
    async (table) => {
        const [seat] = await table.activeSeats()
        const path = await pathOf(table, 'score', () => table.playCard('Defend'))
        const disc = await middleOf(panelOf(table.page, seat).locator('[data-score-disc]'))
        expect(apart(path.at(-1), disc)).toBeLessThan(24)
    }
)

at(
    "R-3.14.1 another seat's Defend leaves from the backs on its band",
    'conquer-asked-defend',
    ['1440 desk', '375 phone'],
    async (table) => {
        const [asked] = await table.activeSeats()
        await table.showSeat('p2')
        const backs = await middleOf(panelOf(table.page, asked).locator('.backs'))
        const path = await pathOf(table, 'cards', () =>
            table.another(asked, {
                type: ActionType.AnswerAttack,
                revealsInfo: true,
                scrollSpaces: [],
                flipDefend: true
            })
        )
        expect(apart(path.at(0), backs)).toBeLessThan(24)
    }
)
