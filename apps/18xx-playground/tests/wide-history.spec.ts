import { expect, test } from '@playwright/test'
import { startInEarlierPanes } from './earlierPanes.js'

test('players, history and chat keep the panes they were put in at every desktop width', async ({
    page
}) => {
    await page.setViewportSize({ width: 2200, height: 1100 })
    await startInEarlierPanes(page)
    await page.goto('/table')
    const players = page.getByRole('tab', { name: 'Players', exact: true })
    const history = page.getByRole('tab', { name: 'History', exact: true })
    const chat = page.getByRole('tab', { name: 'Chat', exact: true })
    await expect(players).toHaveAttribute('aria-selected', 'true')
    const playersBox = await players.boundingBox()
    const actionBox = await page.getByRole('region', { name: 'Current action' }).boundingBox()
    if (!playersBox || !actionBox) throw new Error('Players and actions must be visible')
    expect(playersBox.x).toBeLessThan(actionBox.x)
    await expect(page.getByRole('separator', { name: 'Upper panel height' })).toHaveCount(0)
    await page.keyboard.press('h')
    await expect(history).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('c')
    await expect(chat).toHaveAttribute('aria-selected', 'true')
    await page.setViewportSize({ width: 1280, height: 900 })
    await expect(chat).toHaveAttribute('aria-selected', 'true')
    await page.setViewportSize({ width: 2200, height: 1100 })
    await expect(chat).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('p')
    await expect(players).toHaveAttribute('aria-selected', 'true')
    await expect(
        page.getByRole('button', { name: 'Pane options for Table views pane 1', exact: true })
    ).toBeVisible()
})
