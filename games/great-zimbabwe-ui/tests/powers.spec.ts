import { expect, test } from '@playwright/test'
import { expectNoErrors, openScenario, pressSquare, settle, watchErrors } from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

test('a god that lowers a ritual’s cost is named beside it, and in history', async ({ page }) => {
    await openScenario(page, 'God anansi')
    const card = page.getByRole('button', { name: 'Anansi, the god Shaka adores' })
    await expect(card).not.toHaveClass(/working/)
    await expect(
        page.locator('[data-testid^="gz-player-"]').filter({ hasText: 'Shaka' }).locator('header')
    ).toContainText('Adores Anansi')
    await pressSquare(page, '5,9')
    const ritual = page.getByTestId('gz-ritual')
    await expect(ritual.getByTestId('gz-power-god-anansi')).toHaveText(
        'Anansi prices each good at 1 cattle, saving 4'
    )
    await expect(card).toHaveClass(/working/)
    await ritual.getByRole('button', { name: /^Raise for/ }).click()
    await settle(page)
    await page.getByText('History', { exact: true }).click()
    await expect(page.locator('.history').getByTestId('gz-power-god-anansi')).toHaveText(
        'Anansi prices each good at 1 cattle, saving 4'
    )
})

test('a specialist paid this turn stands by what it changes', async ({ page }) => {
    await openScenario(page, 'Specialist builder')
    const culture = page.getByTestId('gz-culture')
    await expect(culture.getByTestId('gz-power-specialist-builder')).toHaveCount(0)
    await culture.getByRole('button', { name: /^Builder/ }).click()
    await settle(page)
    await expect(culture.getByTestId('gz-power-specialist-builder')).toHaveText(
        'Builder sends 2 cattle of each craftsman’s cost to your card this turn'
    )
    await expect(page.getByRole('button', { name: 'Builder, a specialist of Shaka' })).toHaveClass(
        /working/
    )
})

test('a god is named only once its power is what the turn offers', async ({ page }) => {
    await openScenario(page, 'God obatala')
    const culture = page.getByTestId('gz-culture')
    await expect(culture.getByTestId('gz-power-god-obatala')).toHaveCount(0)
    await culture.getByRole('button', { name: 'Monument' }).click()
    await page.locator('[data-testid^=gz-press-]').nth(3).dispatchEvent('keydown', { key: 'Enter' })
    await settle(page)
    await expect(culture.getByTestId('gz-power-god-obatala')).toHaveText(
        'Obatala allows a second monument this turn'
    )
})

test('Elegua’s share of a gift is said as the gift is chosen', async ({ page }) => {
    await openScenario(page, 'God elegua')
    await expect(page.getByTestId('gz-power-god-elegua')).toHaveText(
        'Elegua pays 1 cattle of this bid from the common stock'
    )
    await page.getByRole('button', { name: 'Bid more' }).click()
    await expect(page.getByTestId('gz-power-god-elegua')).toHaveText(
        'Elegua pays 2 cattle of this bid from the common stock'
    )
})

test('the Herd says what each use paid and brings back, and counts its uses', async ({ page }) => {
    await openScenario(page, 'Specialist herd')
    const culture = page.getByTestId('gz-culture')
    const herd = culture.getByRole('button', { name: /^Herd/ })
    await expect(herd).not.toHaveClass(/\bon\b/)
    await herd.click()
    await settle(page)
    await expect(herd).toHaveClass(/\bon\b/)
    await expect(herd).toContainText('1 of 3')
    await expect(culture.getByTestId('gz-power-specialist-herd')).toHaveText(
        'Herd pays 2 cattle to get 3 back with your revenues'
    )
    await herd.click()
    await settle(page)
    await herd.click()
    await settle(page)
    await expect(herd).toContainText('3 of 3')
    await expect(herd).toBeDisabled()
    await expect(herd).toHaveClass(/\bon\b/)
    await expect(culture.getByTestId('gz-power-specialist-herd')).toHaveText(
        'Herd pays 6 cattle to get 9 back with your revenues'
    )
})
