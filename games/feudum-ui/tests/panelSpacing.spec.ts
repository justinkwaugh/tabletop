import type { Locator, Page } from '@playwright/test'
import { expect, test } from './errorWatch.js'
import { openOnGrown, pickGuildOnBoard, playFromHand, settled } from './helpers.js'

const problems = new WeakMap<Page, string[]>()

test.beforeEach(({ page }) => {
    const seen: string[] = []
    problems.set(page, seen)
    page.on('pageerror', (error) => seen.push(error.message))
    page.on('console', (message) => {
        if (/Error (applying|handling)/.test(message.text())) {
            seen.push(message.text())
        }
    })
})

test.afterEach(({ page }) => {
    expect(problems.get(page)).toEqual([])
})

async function press(page: Page, target: Locator) {
    await target.click()
    await settled(page)
}

async function openTablePage(page: Page, module: string, call: string) {
    await page.goto('/')
    await page.addScriptTag({
        type: 'module',
        content: `import * as tables from '/src/lib/testing/${module}'
            await tables.${call}
            document.body.dataset.spacingTable = ''`
    })
    await page.waitForSelector('body[data-spacing-table]', { timeout: 45_000 })
    await settled(page)
}

/** R-3.16 */
async function openTrade(page: Page, scene: string, guild: string, card = /^Guild/) {
    await openTablePage(page, 'benchTablePage.ts', `openBenchTable('${scene}')`)
    await playFromHand(page, card)
    // R-3.15
    const replay = page.locator('[data-hand-mode="replaying"] [data-hand-card="guild"] button.face')
    if ((await replay.count()) > 0) {
        await press(page, replay.first())
    }
    await pickGuildOnBoard(page, guild, (target) => press(page, target))
    await openOnGrown(page, /^\s*Trade/, (target) => press(page, target))
}

const tray = (page: Page) => page.locator('[data-card-tray]')

test.describe('1440 x 900 a replayed Guild', () => {
    test.use({ viewport: { width: 1440, height: 900 } })

    test('S77 R-3.15 a replayed Guild: the trade opens on its grown board, no replay rows in the tray', async ({
        page
    }) => {
        await openTrade(page, 'repeatKnightTrade', 'knight', /^Repeat/)
        await expect(page.locator('[data-guild-grown="knight"]')).toBeVisible()
        await expect(tray(page).locator('[data-rows="replays"]')).toHaveCount(0)
        await expect(tray(page).locator('[data-rows="card"]')).toHaveCount(0)
    })
})
