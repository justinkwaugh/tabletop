import { expect } from './errorWatch.js'
import type { Locator } from '@playwright/test'
import { wholeLog } from './helpers.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

/**
 * docs/phone-rendering.md, Scrollable stays scrollable. The table's own column always fits, so it
 * needs none and holds still under a finger.
 */

const Touch = ['tablet', 'slim', 'phone', 'sideways'] as const
const Phones = ['phone', 'sideways'] as const

async function expectToScroll(scroller: Locator): Promise<void> {
    await expect(scroller).toBeVisible()
    const over = await scroller.evaluate((one) => {
        const { scrollHeight, clientHeight } = one
        const from = one.scrollTop
        one.scrollTop = scrollHeight
        const moved = one.scrollTop
        one.scrollTop = from
        return { by: scrollHeight - clientHeight, moved }
    })
    expect(over.by).toBeGreaterThanOrEqual(1)
    expect(over.moved).toBeGreaterThanOrEqual(1)
}

const openLog = async (table: ScenarioTable) => {
    await table.press(table.page.getByRole('tab', { name: 'History' }))
    await wholeLog(table.page)
}

scenario(
    'the table’s column beside the players fits it exactly and never scrolls, at rest, with a card played and back',
    'cards-migrate',
    async (table) => {
        const over = () =>
            table.page
                .locator('.game-column')
                .evaluate((column) => column.scrollHeight - column.clientHeight)
        await table.boardAtRest()
        expect(await over()).toBe(0)
        await table.playCard('Migrate')
        await table.boardAtRest()
        expect(await over()).toBe(0)
        await table.press(table.undo())
        await table.settled()
        expect(await over()).toBe(0)
    },
    ['tablet', 'slim']
)

scenario(
    'the turn band’s foot scrolls by a point with nothing in it and with a question in it',
    'conquer-commit',
    async (table) => {
        const cap = table.page.locator('[data-action-cap]')
        const over = () => cap.evaluate((one) => one.scrollHeight - one.clientHeight)
        expect(await over()).toBeGreaterThanOrEqual(1)
        await table.page.evaluate(() => window.feudumSession.history.goToPreviousAction())
        await table.settled()
        expect(await over()).toBeGreaterThanOrEqual(1)
    },
    Phones
)

scenario(
    'the History, and what an entry opened tells, scroll by a point',
    'log-turn',
    async (table) => {
        const { page } = table
        await openLog(table)
        await page
            .locator('.table-scroller')
            .evaluate((scroller) => scroller.scrollTo({ left: 0, behavior: 'instant' }))
        await expectToScroll(page.locator('[data-history-list]'))
        await page.locator('[data-history-opens]').nth(2).tap()
        await expectToScroll(page.locator('[data-moment-told]'))
    },
    Touch
)

scenario(
    'an open seat and the rules of a piece read scroll by a point',
    'pieces-to-read',
    async (table) => {
        const { page } = table
        await table.handAtRest()
        await table.press(page.locator('[data-hand-card] .magnifier').first())
        await expectToScroll(page.locator('[data-rules-note]'))
        await page.keyboard.press('Escape')
        await expect(page.locator('[data-rules-note]')).toHaveCount(0)
        await page
            .locator('[data-seat-column] [data-open-seat-of]')
            .nth(1)
            .evaluate((seat) => seat instanceof HTMLElement && seat.click())
        await expectToScroll(page.locator('[data-table-layer="seat"] .sheet'))
        const outer = page.locator('[data-table-layer="seat"] [data-backdrop] + div')
        await expectToScroll(outer)
    },
    Touch
)
