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

    const replayDialog = page.getByRole('dialog', { name: 'Replay undone actions' })
    await replay.click({ button: 'right' })
    await expect(replayDialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(replayDialog).toBeHidden()

    await replay.focus()
    await page.keyboard.press('ArrowDown')
    await expect(replayDialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(replayDialog).toBeHidden()

    const replayBox = await replay.boundingBox()
    expect(replayBox).not.toBeNull()
    await page.mouse.move(replayBox!.x + replayBox!.width / 2, replayBox!.y + replayBox!.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(450)
    await expect(replayDialog).toBeVisible()
    await page.mouse.up()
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

test('1889 Replay lets any step be dismissed, supports Clear, and stays disabled while waiting', async ({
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
    await expect(replay).toBeVisible()
    await expect(replay).toBeDisabled()
    expect(errors).toEqual([])
})

test('1889 Redo lists a turn of undone actions, redoes through a chosen step, and skips one', async ({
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
    const redoDialog = page.getByRole('dialog', { name: 'Redo undone actions' })
    const replayDialog = page.getByRole('dialog', { name: 'Replay undone actions' })
    const steps = redoDialog.locator('li.runnable button.step-action')

    await page.locator('[data-map-location="E2"]').click()
    await page.locator('[data-map-tile-choice]').first().click()
    await page.getByRole('button', { name: 'Accept track lay' }).click()
    await expect(page.getByRole('region', { name: 'Station placement' })).toBeVisible()
    await action.getByRole('button', { name: 'skip', exact: true }).click()
    await action.getByRole('button', { name: 'Run trains', exact: true }).click()
    await action.getByRole('button', { name: /^Withhold/ }).click()
    await expect(page.getByRole('region', { name: 'Train purchases' })).toBeVisible()

    await undo.click()
    await expect(redo).toBeEnabled()
    await redo.click({ button: 'right' })
    await expect(redoDialog).toHaveCount(0)

    for (let i = 0; i < 3; i++) {
        await undo.click()
    }
    await expect(undo).toBeDisabled()

    const box = await redo.boundingBox()
    expect(box).not.toBeNull()
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(450)
    await expect(redoDialog).toBeVisible()
    await page.mouse.up()
    await expect(redoDialog).toBeVisible()
    await expect(steps).toHaveCount(4)
    await expect(redoDialog.getByRole('button', { name: 'Clear', exact: true })).toHaveCount(0)

    await steps.nth(1).hover()
    await expect(redoDialog.locator('li.runnable.in-range')).toHaveCount(2)
    await expect(redoDialog).toContainText('Redoes 2 actions')
    await steps.nth(1).click()
    await expect(redoDialog).toBeHidden()
    await expect(action.getByRole('button', { name: 'Run trains', exact: true })).toBeVisible()
    await expect(redo).toBeEnabled()

    await redo.focus()
    await page.keyboard.press('ArrowDown')
    await expect(steps).toHaveCount(2)
    await page.keyboard.press('Escape')
    await expect(redoDialog).toBeHidden()

    await undo.click()
    await undo.click()
    await expect(undo).toBeDisabled()
    await redo.click({ button: 'right' })
    await expect(steps).toHaveCount(4)
    await redoDialog.locator('li button.step-dismiss').first().click()

    await expect(redo).toHaveCount(0)
    await expect(replay).toBeEnabled()
    const replaySteps = replayDialog.locator('li.runnable button.step-action')
    await expect(replaySteps).toHaveCount(3)
    await expect(replaySteps.first()).toContainText('Skips remaining track')

    await replaySteps.nth(2).click()
    await expect(replayDialog).toBeHidden()
    await expect(page.getByRole('region', { name: 'Train purchases' })).toBeVisible()
    await expect(replay).toHaveCount(0)
    await expect(redo).toBeDisabled()
    expect(errors).toEqual([])
})

test('1889 Redo lists every player’s actions after one Undo through several, and redoes through them', async ({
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
    const undoRows = page.getByRole('dialog', { name: 'Undo actions' }).locator('li button')
    const redoDialog = page.getByRole('dialog', { name: 'Redo undone actions' })
    const replayDialog = page.getByRole('dialog', { name: 'Replay undone actions' })
    const actors = (dialog: typeof redoDialog) => dialog.locator('.step-actor').allTextContents()
    const undoAll = async () => {
        await undo.click({ button: 'right' })
        await undoRows.nth(2).click()
        await expect(undo).toBeDisabled()
    }

    await strip.getByRole('button', { name: 'Sell', exact: true }).click()
    await panel.locator('[data-sale-company="IR"]').click()
    await panel.locator('[data-sale-shares="1"]').click()
    await strip.getByRole('button', { name: 'End turn', exact: true }).click()
    await strip.getByRole('button', { name: 'Pass', exact: true }).click()
    await undoAll()

    await redo.click({ button: 'right' })
    await expect(redoDialog.locator('li.runnable button.step-action')).toHaveCount(3)
    const players = (await actors(redoDialog)).map((name) => name.trim())
    expect(players[0]).toBe(players[1])
    expect(players[2]).not.toBe(players[0])
    await redoDialog.locator('li.runnable button.step-action').nth(2).click()
    await expect(redoDialog).toBeHidden()
    await expect(redo).toBeDisabled()
    await expect(undo).toBeEnabled()

    await undoAll()
    await redo.click({ button: 'right' })
    await redoDialog.locator('li button.step-dismiss').first().click()
    await expect(replay).toBeEnabled()
    const left = replayDialog.locator('li.runnable button.step-action')
    await expect(left).toHaveCount(2)
    expect((await actors(replayDialog)).map((name) => name.trim())).toEqual(players.slice(1))
    await left.nth(1).click()
    await expect(replayDialog).toBeHidden()
    await expect(replay).toHaveCount(0)
    await expect(redo).toBeDisabled()
    expect(errors).toEqual([])
})

test('1889 Undo popover supports long press, right-click, keyboard, dismissal, and multi-player rows', async ({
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
    const undoDialog = page.getByRole('dialog', { name: 'Undo actions' })
    const rows = undoDialog.locator('li button.step-action')

    await action.getByRole('button', { name: 'skip', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Station placement' })).toBeVisible()
    await action.getByRole('button', { name: 'skip', exact: true }).click()
    await expect(action.getByRole('button', { name: 'Run trains', exact: true })).toBeVisible()
    await action.getByRole('button', { name: 'Run trains', exact: true }).click()
    await expect(action.getByRole('button', { name: /^Withhold/ })).toBeVisible()
    await action.getByRole('button', { name: /^Withhold/ }).click()
    await expect(page.getByRole('region', { name: 'Train purchases' })).toBeVisible()

    // ArrowDown opens; Escape closes and returns focus to Undo without undoing.
    await undo.focus()
    await page.keyboard.press('ArrowDown')
    await expect(undoDialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(undoDialog).toBeHidden()
    await expect(page.getByRole('region', { name: 'Train purchases' })).toBeVisible()

    // Clicking outside closes without undoing.
    await undo.click({ button: 'right' })
    await expect(undoDialog).toBeVisible()
    await header.locator('.phase').click()
    await expect(undoDialog).toBeHidden()
    await expect(page.getByRole('region', { name: 'Train purchases' })).toBeVisible()

    // Clicking Undo while open closes without undoing.
    await undo.click({ button: 'right' })
    await expect(undoDialog).toBeVisible()
    await undo.click()
    await expect(undoDialog).toBeHidden()
    await expect(page.getByRole('region', { name: 'Train purchases' })).toBeVisible()

    // Non-pointer activation (Enter) on Undo while open closes without undoing.
    await undo.click({ button: 'right' })
    await expect(undoDialog).toBeVisible()
    await undo.focus()
    await page.keyboard.press('Enter')
    await expect(undoDialog).toBeHidden()
    await expect(page.getByRole('region', { name: 'Train purchases' })).toBeVisible()

    // Long press opens while held and stays open on release; clicking row 3 undoes 3 actions.
    const box = await undo.boundingBox()
    expect(box).not.toBeNull()
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(450)
    await expect(undoDialog).toBeVisible()
    await page.mouse.up()
    await expect(undoDialog).toBeVisible()
    await expect(rows).toHaveCount(4)
    await expect(undoDialog.locator('.step-actor')).toHaveCount(0)

    await rows.nth(2).hover()
    await expect(undoDialog.locator('li.in-range')).toHaveCount(3)
    await expect(undoDialog).toContainText('Undoes 3 actions')

    await rows.nth(2).click()
    await expect(undoDialog).toBeHidden()
    await expect(page.getByRole('region', { name: 'Station placement' })).toBeVisible()
    await expect(redo).toBeEnabled()
    await expect(undo).toBeEnabled()

    await redo.click()
    await expect(action.getByRole('button', { name: 'Run trains', exact: true })).toBeVisible()

    await undo.click({ button: 'right' })
    await expect(undoDialog).toBeVisible()
    await expect(rows).toHaveCount(2)
    await rows.nth(1).click()
    await expect(undoDialog).toBeHidden()
    await expect(undo).toBeDisabled()
    await expect(redo).toBeEnabled()

    // Multi-player rows show player color dot + actor name, and a staged local selection gates the popover.
    await page.getByLabel('Position', { exact: true }).selectOption('trading')
    const strip = page.getByRole('navigation', { name: 'Stock actions' })
    await strip.getByRole('button', { name: 'Pass', exact: true }).click()
    await strip.getByRole('button', { name: 'Pass', exact: true }).click()

    await undo.click({ button: 'right' })
    await expect(undoDialog).toBeVisible()
    await expect(rows).toHaveCount(2)
    await expect(undoDialog.locator('.step-actor')).toHaveCount(2)
    await expect(undoDialog.locator('.step-actor .player-dot')).toHaveCount(2)
    const actorNames = await undoDialog.locator('.step-actor').allTextContents()
    expect(new Set(actorNames.map((name) => name.trim())).size).toBe(2)
    await page.keyboard.press('Escape')
    await expect(undoDialog).toBeHidden()

    await strip.getByRole('button', { name: 'Sell', exact: true }).click()
    await undo.click({ button: 'right' })
    await expect(undoDialog).toHaveCount(0)
    await undo.click()
    await expect(undoDialog).toHaveCount(0)

    expect(errors).toEqual([])
})
