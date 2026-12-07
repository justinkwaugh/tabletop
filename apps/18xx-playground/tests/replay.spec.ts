import { expect, test } from '@playwright/test'
import { startInEarlierPanes } from './earlierPanes.js'

test.beforeEach(({ page }) => startInEarlierPanes(page))

test('1889 operating turn re-solves RunTrains and replays remaining steps through a chosen step after diverging', async ({
    page
}) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1889')
    await page.getByLabel('Position', { exact: true }).selectOption('operations')

    const header = page.getByRole('banner', { name: 'Game phase' })
    const action = page.getByRole('region', { name: 'Current action', exact: true })
    const undo = header.getByRole('button', { name: 'Undo', exact: true })
    const redo = header.getByRole('button', { name: 'Redo', exact: true })
    const replay = header.getByRole('button', { name: 'Replay', exact: true })

    await action.getByRole('button', { name: 'skip', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Station placement' })).toBeVisible()
    await action.getByRole('button', { name: 'skip', exact: true }).click()
    await expect(action.getByRole('button', { name: 'Run trains', exact: true })).toBeVisible()
    await action.getByRole('button', { name: 'Run trains', exact: true }).click()
    await expect(action.getByRole('button', { name: /^Withhold/ })).toBeVisible()
    await action.getByRole('button', { name: /^Withhold/ }).click()
    await expect(page.getByRole('region', { name: 'Train purchases' })).toBeVisible()

    for (let i = 0; i < 4; i++) {
        await undo.click()
    }
    await expect(redo).toBeEnabled()
    await expect(undo).toBeDisabled()

    await page.locator('[data-map-location="E2"]').click()
    await page.locator('[data-map-tile-choice]').first().click()
    await page.getByRole('button', { name: 'Accept track lay' }).click()

    await expect(page.getByRole('region', { name: 'Station placement' })).toBeVisible()
    await expect(redo).toHaveCount(0)
    await expect(replay).toBeEnabled()

    await replay.click()
    const replayDialog = page.getByRole('dialog', { name: 'Replay undone actions' })
    await expect(replayDialog).toBeVisible()
    const runnableButtons = replayDialog.locator('li.runnable button.step-action')
    await expect(runnableButtons).toHaveCount(3)

    await runnableButtons.nth(2).hover()
    await expect(replayDialog.locator('li.runnable.in-range')).toHaveCount(3)
    await expect(replayDialog).toContainText('Replays 3 actions')

    await runnableButtons.nth(2).click()
    await expect(replayDialog).toBeHidden()
    await expect(page.getByRole('region', { name: 'Train purchases' })).toBeVisible()
    await expect(replay).toHaveCount(0)
    await expect(redo).toBeDisabled()
    expect(errors).toEqual([])
})

test('1894 Replay bridges remaining track when tile lay rows are dismissed so stationing and beyond stay runnable', async ({
    page
}) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1894')
    await page.getByLabel('Position', { exact: true }).selectOption('operations')

    const header = page.getByRole('banner', { name: 'Game phase' })
    const action = page.getByRole('region', { name: 'Current action', exact: true })
    const undo = header.getByRole('button', { name: 'Undo', exact: true })
    const redo = header.getByRole('button', { name: 'Redo', exact: true })
    const replay = header.getByRole('button', { name: 'Replay', exact: true })
    const layHex = async (hexId: string) => {
        await page.locator(`[data-map-location="${hexId}"]`).click()
        const choice = page.locator('[data-map-tile-choice]:not([inert])').first()
        const accept = page.getByRole('button', { name: 'Accept track lay' })
        await expect(choice.or(accept).first()).toBeVisible()
        if (await choice.isVisible()) {
            await choice.click()
        }
        await accept.click()
    }

    await layHex('D17')
    await layHex('G16')
    await expect(page.getByRole('region', { name: 'Station placement' })).toBeVisible()

    await action.getByRole('button', { name: 'skip', exact: true }).click()
    await expect(action.getByRole('button', { name: 'Run trains', exact: true })).toBeVisible()
    await action.getByRole('button', { name: 'Run trains', exact: true }).click()
    await expect(action.getByRole('button', { name: /^Withhold/ })).toBeVisible()
    await action.getByRole('button', { name: /^Withhold/ }).click()
    await expect(page.getByRole('region', { name: 'Train purchases' })).toBeVisible()

    for (let i = 0; i < 5; i++) {
        await undo.click()
    }
    await expect(redo).toBeEnabled()
    await expect(undo).toBeDisabled()

    await layHex('E16')
    await layHex('D17')
    await expect(page.getByRole('region', { name: 'Station placement' })).toBeVisible()
    await expect(replay).toBeEnabled()

    await undo.click()
    await undo.click()
    await expect(redo).toBeEnabled()
    await layHex('F15')
    await expect(replay).toBeEnabled()

    await replay.click()
    const replayDialog = page.getByRole('dialog', { name: 'Replay undone actions' })
    await expect(replayDialog).toBeVisible()
    await expect(replayDialog.locator('li.runnable button.step-action')).toHaveCount(4)

    await replayDialog.locator('li button.step-dismiss').first().click()

    const runnableButtons = replayDialog.locator('li.runnable button.step-action')
    await expect(runnableButtons).toHaveCount(3)
    await expect(runnableButtons.first()).toContainText('Skips remaining track')

    await runnableButtons.nth(2).click()
    await expect(replayDialog).toBeHidden()
    await expect(page.getByRole('region', { name: 'Train purchases' })).toBeVisible()
    await expect(replay).toHaveCount(0)
    await expect(redo).toBeDisabled()
    expect(errors).toEqual([])
})

test('1889 Replay lets any step be dismissed, supports Clear, and disables when waiting', async ({
    page
}) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1889')
    await page.getByLabel('Position', { exact: true }).selectOption('trading')

    const header = page.getByRole('banner', { name: 'Game phase' })
    const strip = page.getByRole('navigation', { name: 'Stock actions' })
    const panel = page.getByRole('region', { name: 'Stock trading', exact: true })
    const undo = header.getByRole('button', { name: 'Undo', exact: true })
    const redo = header.getByRole('button', { name: 'Redo', exact: true })
    const replay = header.getByRole('button', { name: 'Replay', exact: true })
    const sell = strip.getByRole('button', { name: 'Sell', exact: true })

    await sell.click()
    await panel.locator('[data-sale-company="IR"]').click()
    await panel.locator('[data-sale-shares="1"]').click()
    await sell.click()
    await panel.locator('[data-sale-company="IR"]').click()
    await panel.locator('[data-sale-shares="1"]').click()
    await undo.click()
    await undo.click()
    await expect(redo).toBeEnabled()

    await sell.click()
    await panel.locator('[data-sale-company="IR"]').click()
    await panel.locator('[data-sale-shares="2"]').click()
    await expect(replay).toBeEnabled()

    await replay.click()
    const replayDialog = page.getByRole('dialog', { name: 'Replay undone actions' })
    await expect(replayDialog).toBeVisible()
    await expect(replayDialog.locator('li.runnable button.step-action')).toHaveCount(1)
    await expect(replayDialog.locator('li.blocked')).toHaveCount(1)
    await replayDialog.locator('li.blocked button.step-dismiss').click()
    await expect(replayDialog).toBeVisible()
    await expect(replayDialog.locator('li.blocked')).toHaveCount(0)
    await expect(replayDialog.locator('li.runnable button.step-action')).toHaveCount(1)
    await replayDialog.getByRole('button', { name: 'Clear', exact: true }).click()
    await expect(replayDialog).toBeHidden()
    await expect(replay).toHaveCount(0)
    await expect(redo).toBeDisabled()

    await undo.click()
    await expect(undo).toBeDisabled()
    await sell.click()
    await panel.locator('[data-sale-company="IR"]').click()
    await panel.locator('[data-sale-shares="1"]').click()
    await strip.getByRole('button', { name: 'End turn', exact: true }).click()
    await undo.click()
    await undo.click()
    await expect(redo).toBeEnabled()

    await strip.getByRole('button', { name: 'Pass', exact: true }).click()
    await expect(replay).toBeVisible()
    await expect(replay).toBeDisabled()

    await strip.getByRole('button', { name: 'Pass', exact: true }).click()
    await expect(replay).toHaveCount(0)
    await expect(redo).toBeDisabled()
    expect(errors).toEqual([])
})
