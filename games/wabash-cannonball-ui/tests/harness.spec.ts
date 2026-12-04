import { expect, test } from '@playwright/test'

test('the harness opens with a New game button and no page errors', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'New game', exact: true })).toBeVisible({
        timeout: 30_000
    })
    expect(errors).toEqual([])
})
