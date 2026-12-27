import { expect, test, type Page } from '@playwright/test'

async function openTable(page: Page, workspace = false) {
    await page.goto('/session-test.html')
    await page.evaluate(async (workspace) => {
        const fixture = await import(
            new URL('/src/lib/model/tests/privateHandSession.fixture.ts', location.href).href
        )
        await fixture.mountHistoryPanel(workspace)
    }, workspace)
}

test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 700 } })

    test('the history button scrolls to the column that holds the history', async ({ page }) => {
        await openTable(page)
        const history = page.getByText('What happened')
        await expect(page.getByText('Board')).toBeInViewport()
        await expect(history).toHaveCount(0)
        await page.getByRole('button', { name: 'show history' }).first().click()
        await expect(history).toBeInViewport({ ratio: 1 })
    })

    test('the history button leaves full screen', async ({ page }) => {
        await openTable(page)
        await page.getByRole('button', { name: /full ?screen/i }).click()
        await expect(page.locator('dialog:modal')).toHaveCount(1)
        await page
            .getByTestId('board-controls')
            .getByRole('button', { name: 'show history' })
            .click()
        await expect(page.locator('dialog:modal')).toHaveCount(0)
        await expect(page.getByText('What happened')).toBeInViewport({ ratio: 1 })
    })
})

test('the history button unfolds the side', async ({ page }) => {
    await openTable(page)
    await page.getByRole('button', { name: 'Hide side panel' }).click()
    await expect(page.getByRole('tab', { name: 'History' })).not.toBeInViewport()
    await page.getByTestId('game-controls').getByRole('button', { name: 'show history' }).click()
    await expect(page.getByText('What happened')).toBeInViewport({ ratio: 1 })
})

test('the history button opens the history among the tabs of a workspace, while it is there', async ({
    page
}) => {
    await openTable(page, true)
    const button = page.getByTestId('game-controls').getByRole('button', { name: 'show history' })
    const tab = page.getByRole('tab', { name: 'History' })
    await expect(tab).toHaveAttribute('aria-selected', 'false')
    await button.click()
    await expect(tab).toHaveAttribute('aria-selected', 'true')
    await page.getByRole('button', { name: /pane 1/i }).click()
    await page.getByRole('button', { name: 'Close History' }).click()
    await expect(button).toHaveCount(0)
})
