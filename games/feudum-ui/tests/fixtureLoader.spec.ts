import { expect, test } from './errorWatch.js'
import { openFixture } from './scenarioTable.js'

test('a fixture opens by name, its real table on its seat', async ({ page }) => {
    await openFixture(page, 'hands-second-sulfur')
    await expect(page.locator('[data-bottom-hand]')).toHaveAttribute('data-hand-mode', 'drafting')
    await expect(page.locator('[data-bottom-hand] [data-hand-card]')).toHaveCount(11)
    await expect(page.locator('[data-sulfur-token]')).toHaveAttribute('data-sulfur-token', 'off')
})

test('a name that is no fixture fails loudly, naming those that are', async ({ page }) => {
    await expect(openFixture(page, 'setup-gods')).rejects.toThrow(
        /^No fixture named "setup-gods"\. There are: setup-goods, /
    )
    await expect(page.locator('[data-action-panel]')).toHaveCount(0)
})
