import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

const ringed = (table: ScenarioTable) =>
    table.page
        .locator('.feudum-table :focus-visible')
        .evaluateAll((all) => all.map((one) => one.getAttribute('aria-label') ?? one.tagName))

scenario(
    'Contract, Keyboard and touch: a press by hand leaves no ring where the keys had left the focus, and the next Tab shows it again',
    'move-port',
    async (table) => {
        await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
        await table.boardAtRest()
        await table.playCard('Move')
        await table.page.keyboard.press('Tab')
        await expect.poll(() => ringed(table)).toHaveLength(1)
        const focused = await table.page.evaluateHandle(() => document.activeElement)
        await table.pressPick('space:space.desert.2')
        await table.settled()
        expect(await ringed(table)).toEqual([])
        expect(await focused.evaluate((one) => one === document.activeElement)).toBe(true)
        await table.page.keyboard.press('Tab')
        await expect.poll(() => ringed(table)).toHaveLength(1)
    },
    ['desk', 'tablet', 'phone', 'sideways', 'narrow']
)

scenario(
    'Contract, Keyboard and touch; Game log and history: a press on the map takes the ring from the entry the keys are on, and leaves its places ringed',
    'log-turn',
    async (table) => {
        const { page } = table
        await page.getByRole('tab', { name: 'History' }).click()
        await table.boardAtRest()
        const entries = page.locator('[data-history-entry] [data-history-opens]')
        const rings = page.locator('[data-board-surface] [data-step-mark]')
        await entries.first().focus()
        for (let tab = 0; tab < 12 && (await rings.count()) === 0; tab += 1) {
            await page.keyboard.press('Tab')
            await page.evaluate(() => new Promise(requestAnimationFrame))
        }
        const marked = await rings.count()
        expect(marked).toBeGreaterThan(0)
        const focused = await page.evaluateHandle(() => document.activeElement)
        const view = await boxOf(page.locator('[data-board-view]'))
        await page.mouse.click(view.x + view.width / 2, view.y + 6)
        await expect.poll(() => ringed(table)).toEqual([])
        expect(await focused.evaluate((one) => one === document.activeElement)).toBe(true)
        await expect(rings).toHaveCount(marked)
    },
    ['desk']
)

scenario(
    'Contract, Keyboard and touch: a press on the map leaves what is typed in the chat its focus, unbroken',
    'log-turn',
    async (table) => {
        const { page } = table
        await page.getByRole('tab', { name: 'Chat' }).click()
        const box = page.locator('.feudum-table textarea')
        await box.focus()
        await page.keyboard.type('a word')
        // Heard on the way down, before the table itself could keep it from the box.
        await box.evaluate((typed) => {
            for (const move of ['blur', 'focus']) {
                window.addEventListener(move, () => typed.setAttribute('data-moved', move), true)
            }
        })
        const view = await boxOf(page.locator('[data-board-view]'))
        await page.mouse.move(view.x + view.width / 2, view.y + 6)
        await page.mouse.down()
        expect(await box.getAttribute('data-moved')).toBeNull()
        await page.mouse.up()
        await expect(box).toBeFocused()
    },
    ['desk']
)
