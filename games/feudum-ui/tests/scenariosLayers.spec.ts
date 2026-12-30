import { expect, type Locator } from '@playwright/test'
import { boxOf } from './helpers.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

const glass = (table: ScenarioTable) => table.page.locator('[data-enlarged="space"]')

/** Shown whole, so a tap reaches it on a phone. */
async function siteInView(table: ScenarioTable): Promise<Locator> {
    const view = await boxOf(table.page.locator('[data-board-view]'))
    for (const disc of await table.page.locator('[data-open-site]').all()) {
        const box = await disc.boundingBox()
        if (
            box &&
            box.x >= view.x &&
            box.y >= view.y + 40 &&
            box.x + box.width <= view.x + view.width &&
            box.y + box.height <= view.y + view.height - 60
        ) {
            return disc
        }
    }
    throw new Error('No location disc stands whole in the board view')
}

/** It meets the glass or what is round it. */
async function pressAgain(table: ScenarioTable, disc: Locator): Promise<void> {
    const { x, y, width, height } = await boxOf(disc)
    const at = [x + width / 2, y + height / 2] as const
    await (table.phone ? table.page.touchscreen.tap(...at) : table.page.mouse.click(...at))
}

scenario(
    'S81 Site card: an unlit disc opens the glass over it; a second press or Escape puts it back, and a pointer opens none',
    'cards-migrate',
    async (table) => {
        const disc = await siteInView(table)
        await table.press(disc)
        await expect(glass(table)).toBeVisible()
        await pressAgain(table, disc)
        await expect(glass(table)).toHaveCount(0)

        await table.press(disc)
        await expect(glass(table)).toBeVisible()
        await table.page.keyboard.press('Escape')
        await expect(glass(table)).toHaveCount(0)

        if (!table.phone) {
            await table.panel().hover()
            await disc.hover()
            await table.settled()
            await expect(glass(table)).toHaveCount(0)
        }
    }
)

scenario(
    'S83 Escape closes one layer at a time: a space under the glass, a read guild and an open seat each alone, and full screen last',
    'cards-migrate',
    async (table) => {
        const disc = await siteInView(table)
        const read = await table.readGuild('merchant')
        await table.page.keyboard.press('Escape')
        await expect(read).toHaveCount(0)

        await table.press(table.page.locator('[data-open-seat-of]').first())
        const seat = table.page.locator('[data-open-seat]')
        await expect(seat).toBeVisible()
        await table.page.keyboard.press('Escape')
        await expect(seat).toHaveCount(0)

        await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
        const leave = table.page.getByRole('button', { name: 'Exit full screen' })
        await expect(leave).toBeVisible()
        await table.press(disc)
        await expect(glass(table)).toBeVisible()
        await table.page.keyboard.press('Escape')
        await expect(glass(table)).toHaveCount(0)
        await expect(leave).toBeVisible()
        await table.page.keyboard.press('Escape')
        await expect(leave).toHaveCount(0)
    },
    ['desktop']
)
