import { expect, test, type Page } from '@playwright/test'
import { EarlierPanes, startInEarlierPanes } from './earlierPanes.js'

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true })
const gear = (page: Page) => page.getByRole('button', { name: 'Display', exact: true })
const panel = (page: Page) => page.getByRole('dialog', { name: 'Display', exact: true })

async function openPosition(page: Page, game: string, position: string) {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto('/table')
    await page.getByRole('button', { name: 'Got it', exact: true }).click()
    await page.getByLabel('Game', { exact: true }).selectOption(game)
    await page.getByLabel('Position', { exact: true }).selectOption(position)
}

test('a round focuses its tab, as the player picks, without holding it there', async ({ page }) => {
    await openPosition(page, '1830', 'trading')
    await expect(tab(page, 'Companies')).toHaveAttribute('aria-selected', 'true')
    await tab(page, 'Tiles').click()
    await expect(tab(page, 'Tiles')).toHaveAttribute('aria-selected', 'true')
    await gear(page).click()
    await panel(page).getByLabel('Stock rounds').selectOption('Spreadsheet')
    await expect(tab(page, 'Spreadsheet')).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Escape')
    await page.getByLabel('Position', { exact: true }).selectOption('operations')
    await expect(tab(page, 'Board')).toHaveAttribute('aria-selected', 'true')
    await page.getByLabel('Position', { exact: true }).selectOption('trading')
    await expect(tab(page, 'Spreadsheet')).toHaveAttribute('aria-selected', 'true')
})

test('panes arranged before rounds focused tabs are left alone until one is picked', async ({
    page
}) => {
    await startInEarlierPanes(page, {
        paneLayout: {
            ...EarlierPanes,
            main: ['cols', 30, ['Actions'], ['Spreadsheet', 'Companies', 'Board']]
        }
    })
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto('/table')
    await page.getByLabel('Position', { exact: true }).selectOption('trading')
    // Where the table opens with no round focused.
    await expect(tab(page, 'Board')).toHaveAttribute('aria-selected', 'true')
    await gear(page).click()
    const stock = panel(page).getByLabel('Stock rounds')
    await expect(stock).toHaveValue('none')
    await stock.selectOption('Companies')
    await expect(tab(page, 'Companies')).toHaveAttribute('aria-selected', 'true')
})

test('the gear panel opens on Layout each time, its tabs reached by arrow', async ({ page }) => {
    await openPosition(page, '1830', 'trading')
    const layout = panel(page).getByRole('tab', { name: 'Layout', exact: true })
    const look = panel(page).getByRole('tab', { name: 'Look & feel', exact: true })
    await gear(page).click()
    await layout.focus()
    await page.keyboard.press('ArrowRight')
    await expect(look).toBeFocused()
    await expect(look).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
    await gear(page).click()
    await expect(layout).toHaveAttribute('aria-selected', 'true')
})

test('the Log shows the history, and a click on it stays in the present', async ({ page }) => {
    await openPosition(page, '1830', 'finished')
    await gear(page).click()
    await panel(page)
        .locator('button[aria-pressed]')
        .filter({ has: page.getByText('Familiar', { exact: true }) })
        .click()
    await page.keyboard.press('Escape')
    const log = page.getByRole('region', { name: 'History lines' })
    await expect(log.getByText('Started operating').last()).toBeVisible()
    const line = log.getByText('Started operating').last()
    const turn = page.locator('.table-heading')
    const heading = await turn.innerText()
    await line.click()
    expect(await turn.innerText()).toBe(heading)
})

test('a private is bid on from its card, and Undo drops the bid', async ({ page }) => {
    await openPosition(page, '1830', 'opening')
    await expect(tab(page, 'Privates')).toHaveAttribute('aria-selected', 'true')
    const cards = page.getByRole('tabpanel', { name: 'Privates', exact: true })
    const opener = cards.locator('button[aria-expanded]').first()
    await opener.click()
    await expect(opener).toHaveAttribute('aria-expanded', 'true')
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(opener).toHaveAttribute('aria-expanded', 'false')
    await opener.click()
    await cards.getByRole('button', { name: 'Bid', exact: true }).last().click()
    await expect(cards.getByRole('list', { name: 'Bids' })).toHaveCount(1)
})
