import { expect, test, type Page } from '@playwright/test'

// Plays the opening of a hand in the dev harness, where one person takes every seat in turn.

async function createGame(page: Page) {
    await page.goto('/')
    await page.locator('button', { hasText: '+' }).first().click()
    await page.getByPlaceholder('choose a name for your game').fill('Smoke')
    const names = page.getByPlaceholder('player name')
    for (const [index, name] of ['Anna', 'Bert', 'Cora'].entries()) {
        await names.nth(index + 1).fill(name)
    }
    await page
        .getByPlaceholder('optional reproduction seed')
        .fill('0123456789abcdef0123456789abcdef')
    await page.locator('button', { hasText: 'Create Game' }).click()
    await expect(page.locator('.action-area')).toContainText('Bid for the contract')
}

async function declareRufer(page: Page) {
    const area = page.locator('.action-area')
    await area.locator('button', { hasText: 'Mein Spiel' }).click()
    for (let pass = 0; pass < 3; pass++) {
        await area.locator('button', { hasText: /^Pass$/ }).click()
    }
    await page
        .locator('.menu:popover-open .row', { hasText: /^\s*1\s*Rufer/ })
        .locator('button')
        .click()
    await area.locator('button.king-call').first().click()
    await page.getByRole('button', { name: 'Take talon half 1' }).click()
    for (let chosen = 0; chosen < 3; chosen++) {
        await page.locator('.hand .card.selectable:not(.chosen)').first().click()
    }
    await area.locator('button', { hasText: 'Lay away' }).click()
}

test('deals a hand with the talon in two piles of three', async ({ page }) => {
    await createGame(page)
    await expect(page.locator('.hand .slot')).toHaveCount(12)
    await expect(page.locator('.talon.middle .stack > .back')).toHaveCount(6)
})

test('lists the bids in a table, Besserrufer once with its birds', async ({ page }) => {
    await createGame(page)
    await page.locator('.action-area button', { hasText: 'Bid' }).click()
    const menu = page.locator('.menu:popover-open')
    await expect(menu).toContainText('Choose your bid')
    const besserrufer = menu.locator('.row', { hasText: 'Besserrufer' })
    await expect(besserrufer).toHaveCount(1)
    await expect(besserrufer).toContainText('3–9')
    await besserrufer.locator('button').click()
    for (const bird of ['Pagat', 'Uhu', 'Kakadu', 'Quapil']) {
        await expect(menu.locator('aside button', { hasText: bird })).toBeEnabled()
    }
    await menu.locator('aside button', { hasText: 'Uhu' }).click()
    await expect(page.locator('.action-area')).toContainText('Highest bid:')
    await expect(page.locator('.action-area')).toContainText('Besserrufer Uhu (5)')
})

test('names a Rufer after Mein Spiel and shows the called King', async ({ page }) => {
    await createGame(page)
    const area = page.locator('.action-area')
    await area.locator('button', { hasText: 'Mein Spiel' }).click()
    for (let pass = 0; pass < 3; pass++) {
        await area.locator('button', { hasText: /^Pass$/ }).click()
    }
    const menu = page.locator('.menu:popover-open')
    await expect(menu).toContainText('Name your contract')
    await menu
        .locator('.row', { hasText: /^\s*1\s*Rufer/ })
        .locator('button')
        .click()
    await area.locator('button.king-call').first().click()
    await expect(page.locator('.header .called')).toContainText('called K')
})

test('lets the keyboard reach a hand card that cannot be played', async ({ page }) => {
    await createGame(page)
    const card = page.locator('.hand .card').first()
    await expect(card).toHaveAttribute('aria-disabled', 'true')
    // The deal may still be landing and redrawing the hand.
    await expect(async () => {
        await card.focus()
        await expect(card).toBeFocused({ timeout: 500 })
    }).toPass()
})

test("takes back a defender's announcement choice before any action", async ({ page }) => {
    await createGame(page)
    await declareRufer(page)
    const area = page.locator('.action-area')
    // The declarer passes and the next player, a defender, ticks a bonus in the menu.
    await area.locator('button.confirm', { hasText: 'Pass' }).click()
    const menu = page.locator('.menu:popover-open')
    const confirm = area.locator('button.confirm')
    await expect(confirm).toHaveText('Pass')
    const bonus = menu.getByRole('group', { name: 'Bonuses' }).locator('button').first()
    await bonus.click()
    await expect(bonus).toHaveAttribute('aria-pressed', 'true')
    await expect(confirm).toHaveText('Announce')
    // Undo takes back the choice, leaving the declarer's pass in place.
    await page.locator('.header .undo').click()
    await expect(confirm).toHaveText('Pass')
    await area
        .locator('button', { hasText: /^Choose/ })
        .first()
        .click()
    await expect(
        page
            .locator('.menu:popover-open')
            .getByRole('group', { name: 'Bonuses' })
            .locator('button')
            .first()
    ).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('.action-area')).not.toContainText('Lay away')
})

test('centres the trick and the middle talon on a phone’s table', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    const centreOf = async (selector: string) => {
        const box = await page.locator(selector).boundingBox()
        expect(box).not.toBeNull()
        return box ? box.x + box.width / 2 : 0
    }
    const table = await centreOf('.table[data-drop-zone]')
    expect(Math.abs((await centreOf('.center')) - table)).toBeLessThan(1)
    expect(Math.abs((await centreOf('.middle-talon')) - table)).toBeLessThan(1)
})

test('goes from the auction straight to a won trick kept on the table', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await createGame(page)
    await page.getByRole('button', { name: /settings/i }).click()
    await page.getByLabel('Don’t clear tricks').check()
    await page.keyboard.press('Escape')
    await declareRufer(page)
    const area = page.locator('.action-area')
    for (let pass = 0; pass < 4; pass++) {
        await area.locator('button.confirm', { hasText: 'Pass' }).click()
    }
    const played = page.locator('.trick .fly')
    for (let card = 1; card <= 4; card++) {
        await page.locator('.hand .card.selectable').first().click()
        await page.locator('.hand .card.chosen').click()
        await expect(played).toHaveCount(card)
    }
    const gain = page.locator('.trick .gain')
    await expect(gain).toBeVisible()
    const won = await gain.textContent()
    // History takes no step until the last one has played out.
    const settled = () =>
        expect(page.locator('.koenigrufen-table')).toHaveAttribute('aria-busy', 'false')
    await settled()
    await page.getByRole('button', { name: 'go to beginning' }).click()
    await expect(played).toHaveCount(0)
    await settled()
    await page.getByRole('button', { name: 'go to current' }).click()
    await expect(played).toHaveCount(4)
    await expect(gain).toHaveText(won ?? '')
    await expect(page.locator('.hand .card.selectable').first()).toBeVisible()
    expect(errors).toEqual([])
})
