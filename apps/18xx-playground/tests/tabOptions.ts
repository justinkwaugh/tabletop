import { expect, type Page } from '@playwright/test'

/** Opens the menu of the pane showing a tab. */
async function openMenu(page: Page, tab: string) {
    await page.getByRole('tab', { name: tab, exact: true }).click()
    const header = page
        .locator('header')
        .filter({ has: page.getByRole('tab', { name: tab, exact: true }) })
    await header.getByRole('button', { name: /^Pane options for / }).click()
    return page.locator('.widget-menu:popover-open')
}

/** Picks one of the choices a tab offers about its content. */
export async function chooseTabOption(page: Page, tab: string, choice: string) {
    const menu = await openMenu(page, tab)
    const option = menu.getByRole('button', { name: choice, exact: true })
    await option.click()
    await expect(option).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
}

export async function expectTabOption(page: Page, tab: string, choice: string) {
    const menu = await openMenu(page, tab)
    await expect(menu.getByRole('button', { name: choice, exact: true })).toHaveAttribute(
        'aria-pressed',
        'true'
    )
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
}

/** Switches the spreadsheet between players and companies as its rows. */
export async function swapSpreadsheet(page: Page) {
    const menu = await openMenu(page, 'Spreadsheet')
    await menu
        .getByRole('group', { name: 'Rows', exact: true })
        .locator('[aria-pressed="false"]')
        .click()
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
}
