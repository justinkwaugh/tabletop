import { expect, test, type Locator, type Page } from '@playwright/test'
import { EarlierPanes, startInEarlierPanes } from './earlierPanes.js'
import { storedFamilyPreference } from './preferenceStorage.js'

test.beforeEach(({ page }) => startInEarlierPanes(page))

test('layout edits debounce, recover on immediate reload, and restore split percentages', async ({
    page
}) => {
    await page.goto('/table')
    const divider = page.getByRole('separator', { name: 'Resize horizontal split' }).last()
    await divider.focus()
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    expect(await storedFamilyPreference(page, 'paneLayout')).toEqual(EarlierPanes)
    await page.reload()
    await expect(divider).toHaveAttribute('aria-valuenow', '44')
    await expect
        .poll(() => storedFamilyPreference(page, 'paneLayout'), { timeout: 10000 })
        .toMatchObject({
            v: 1,
            main: [
                'cols',
                18,
                ['Players'],
                [
                    'rows',
                    44,
                    ['cols', 55, ['cols', 38, ['History', 'Chat'], ['Actions']], ['Spreadsheet']],
                    ['cols', 49, ['Board', 'Tiles'], ['Companies']]
                ]
            ]
        })
    const saved = await storedFamilyPreference(page, 'paneLayout')
    await page.getByRole('tab', { name: 'Tiles', exact: true }).click()
    await page.setViewportSize({ width: 900, height: 900 })
    await expect(page.getByRole('tab', { name: 'Actions', exact: true })).toHaveCount(0)
    await page.setViewportSize({ width: 1400, height: 900 })
    await expect(divider).toHaveAttribute('aria-valuenow', '44')
    expect(await storedFamilyPreference(page, 'paneLayout')).toEqual(saved)
})

test('restores tab transfers and sanitizes unknown tabs without overwriting future layouts', async ({
    page
}) => {
    await page.goto('/table')
    await page
        .getByRole('tab', { name: 'History', exact: true })
        .dragTo(page.getByRole('tab', { name: 'Board', exact: true }))
    await expect
        .poll(() => storedFamilyPreference(page, 'paneLayout'), { timeout: 10000 })
        .toMatchObject({
            sidebar: [],
            main: [
                'cols',
                18,
                ['Players'],
                [
                    'rows',
                    48,
                    ['cols', 55, ['cols', 38, ['Chat'], ['Actions']], ['Spreadsheet']],
                    ['cols', 49, ['History', 'Board', 'Tiles'], ['Companies']]
                ]
            ]
        })
    await page.reload()
    await expect(
        page
            .getByRole('tablist', { name: 'Table views tabs 5' })
            .getByRole('tab', { name: 'History', exact: true })
    ).toBeVisible()
    await page.evaluate(() => {
        const key = Object.keys(localStorage).find(
            (key) => key.includes('harness:preferences:') && key.includes('family:18xx')
        )!
        const record = JSON.parse(localStorage.getItem(key)!)
        record.values.paneLayout = {
            v: 1,
            sidebar: ['Players', 'Unknown', 'Map'],
            main: ['cols', 99, ['Map', 'Map', 'OldTab'], ['Tiles']]
        }
        localStorage.setItem(key, JSON.stringify(record))
    })
    await page.reload()
    await expect(page.getByRole('tab', { name: 'Map', exact: true })).toHaveCount(1)
    await expect(page.getByRole('tab', { name: 'OldTab', exact: true })).toHaveCount(0)
    await expect(page.getByRole('tab', { name: 'History', exact: true })).toHaveCount(1)
    await expect(
        page.getByRole('separator', { name: 'Resize vertical split' }).last()
    ).toHaveAttribute('aria-valuenow', '95')
    await page.evaluate(() => {
        const key = Object.keys(localStorage).find(
            (key) => key.includes('harness:preferences:') && key.includes('family:18xx')
        )!
        const record = JSON.parse(localStorage.getItem(key)!)
        record.values.paneLayout = { v: 99, future: 'keep me' }
        localStorage.setItem(key, JSON.stringify(record))
    })
    await page.reload()
    await expect(page.getByRole('tab', { name: 'Board', exact: true })).toBeVisible()
    // Longer than a save waits: an unknown layout shows Big Board and is left as it is.
    await page.waitForTimeout(4000)
    expect(await storedFamilyPreference(page, 'paneLayout')).toEqual({ v: 99, future: 'keep me' })
})

test('swap exchanges whole panes, preserves mounted content and saves the result', async ({
    page
}) => {
    await page.goto('/table')
    const actions = page.getByRole('tabpanel', { name: 'Actions', exact: true })
    const board = page.getByRole('tabpanel', { name: 'Board', exact: true })
    await board.evaluate((element) => (element.dataset.mountCheck = 'preserved'))
    const divider = page.getByRole('separator', { name: 'Resize horizontal split' }).last()
    await divider.focus()
    await page.keyboard.press('Home')
    await page.getByRole('button', { name: 'Swap sides of horizontal split' }).last().click()
    await expect(divider).toHaveAttribute('aria-valuenow', '95')
    const boardBounds = await board.boundingBox()
    const actionBounds = await actions.boundingBox()
    if (!boardBounds || !actionBounds) throw new Error('Both panes must be visible')
    expect(boardBounds.y).toBeLessThan(actionBounds.y)
    await expect(board).toHaveAttribute('data-mount-check', 'preserved')
    await expect
        .poll(() => storedFamilyPreference(page, 'paneLayout'), { timeout: 10000 })
        .toMatchObject({
            main: [
                'cols',
                18,
                ['Players'],
                [
                    'rows',
                    95,
                    ['cols', 49, ['Board', 'Tiles'], ['Companies']],
                    ['cols', 55, ['cols', 38, ['History', 'Chat'], ['Actions']], ['Spreadsheet']]
                ]
            ]
        })
    await page.reload()
    await expect(
        page
            .getByRole('tablist', { name: 'Table views tabs 2' })
            .getByRole('tab', { name: 'Board', exact: true })
    ).toBeVisible()
    await expect(divider).toHaveAttribute('aria-valuenow', '95')
})

const gear = async (page: Page) => {
    await page.getByRole('button', { name: 'Display', exact: true }).click()
    return page.getByRole('dialog', { name: 'Display', exact: true })
}
const layoutCard = (panel: Locator, name: string) =>
    panel
        .locator('button[aria-pressed]')
        .filter({ has: panel.page().getByText(name, { exact: true }) })

test('an earlier arrangement is kept by name when another layout is picked', async ({ page }) => {
    await page.goto('/table')
    const panel = await gear(page)
    await expect(layoutCard(panel, 'My layout')).toHaveAttribute('aria-pressed', 'true')
    await layoutCard(panel, 'Familiar').click()
    await expect(page.getByRole('tab', { name: 'Log', exact: true })).toBeVisible()
    await expect
        .poll(() => storedFamilyPreference(page, 'savedLayouts'), { timeout: 10000 })
        .toMatchObject({ v: 1, own: [{ name: 'My layout', layout: { main: EarlierPanes.main } }] })
    await page.reload()
    const reopened = await gear(page)
    await expect(layoutCard(reopened, 'Familiar')).toHaveAttribute('aria-pressed', 'true')
    await layoutCard(reopened, 'My layout').click()
    await expect(page.getByRole('tab', { name: 'Log', exact: true })).toHaveCount(0)
    await expect
        .poll(() => storedFamilyPreference(page, 'paneLayout'), { timeout: 10000 })
        .toMatchObject({ main: EarlierPanes.main })
})

test('an example keeps its panes: changes are reset or saved as a layout of one’s own', async ({
    page
}) => {
    await page.goto('/table')
    const panel = await gear(page)
    await layoutCard(panel, 'Action Central').click()
    await page.keyboard.press('Escape')
    const divider = page.getByRole('separator', { name: 'Resize vertical split' }).first()
    const ratio = await divider.getAttribute('aria-valuenow')
    await divider.focus()
    await page.keyboard.press('ArrowRight')
    await expect(divider).not.toHaveAttribute('aria-valuenow', ratio ?? '')
    await gear(page)
    await panel.getByRole('button', { name: 'Reset', exact: true }).click()
    await expect(divider).toHaveAttribute('aria-valuenow', ratio ?? '')
    await expect(panel.getByRole('button', { name: 'Reset', exact: true })).toHaveCount(0)
})
