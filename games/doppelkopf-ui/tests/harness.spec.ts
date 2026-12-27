import { expect, test, type Page } from '@playwright/test'

// Plays in the dev harness, where one person takes every seat in turn.

async function createGame(page: Page, seed = '0123456789abcdef0123456789abcdef') {
    await page.goto('/')
    await page.getByRole('button', { name: 'New game' }).click()
    await page.getByPlaceholder('choose a name for your game').fill('Smoke')
    const names = page.getByPlaceholder('player name')
    for (const [index, name] of ['Anna', 'Bert', 'Cora'].entries()) {
        await names.nth(index + 1).fill(name)
    }
    await page.getByPlaceholder('optional reproduction seed').fill(seed)
    await page.locator('button', { hasText: 'Create Game' }).click()
    await expect(page.locator('.action-area')).toContainText('Any reservation?')
}

async function startNormalHand(page: Page) {
    await createGame(page)
    for (let speaker = 0; speaker < 4; speaker++) {
        const said = page.locator('.badge.spoken')
        await expect(said).toHaveCount(speaker)
        await page.getByRole('button', { name: 'Gesund' }).click()
    }
    await expect(page.locator('.action-area')).toContainText('Play a card to lead the trick')
}

const PlayableCard = '.hand .slot.draggable button'

test('deals twelve cards, and plays one with two clicks', async ({ page }) => {
    await startNormalHand(page)
    await expect(page.locator('.hand .slot')).toHaveCount(12)
    await page
        .locator(PlayableCard)
        .first()
        .click({ position: { x: 8, y: 40 } })
    await page.locator('.hand .card.chosen').click({ position: { x: 8, y: 40 } })
    await expect(page.locator('.trick .card')).toHaveCount(1)
})

test('announces, shows it at the seat, and takes it back', async ({ page }) => {
    await startNormalHand(page)
    const announce = page.getByRole('group', { name: 'Announce' })
    await announce.getByRole('button', { name: 'Kontra' }).click()
    const badge = page.locator('.badge.said')
    await expect(badge).toHaveText('Kontra')
    await expect(announce.getByRole('button').first()).toHaveText('no 90')
    await page.locator('.header .undo').click()
    await expect(badge).toHaveCount(0)
})

test('keeps a picked card through an announcement', async ({ page }) => {
    await startNormalHand(page)
    await page
        .locator(PlayableCard)
        .first()
        .click({ position: { x: 8, y: 40 } })
    await page
        .getByRole('group', { name: 'Announce' })
        .getByRole('button', { name: 'Kontra' })
        .click()
    await expect(page.locator('.badge.said')).toHaveText('Kontra')
    await expect(page.locator('.hand .card.chosen')).toHaveCount(1)
})

test('highlights exactly the trumps in hand', async ({ page }) => {
    await startNormalHand(page)
    const highlighted = page.locator('.hand .card:has(.highlight)')
    await expect(highlighted).toHaveCount(0)
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByLabel('Highlight trumps').check()
    const labels = await page
        .locator('.hand .card')
        .evaluateAll((cards) => cards.map((card) => card.getAttribute('aria-label') ?? ''))
    const trumps = labels.filter((label) => /Queen|Jack|Diamonds|10 of Hearts/i.test(label))
    expect(trumps.length).toBeGreaterThan(0)
    expect(
        await highlighted.evaluateAll((cards) =>
            cards.map((card) => card.getAttribute('aria-label') ?? '')
        )
    ).toEqual(trumps)
})

test('plays a solo, whose player leads it when it is compulsory', async ({ page }) => {
    await createGame(page)
    await page.getByRole('button', { name: 'Solo…' }).click()
    await page.getByRole('button', { name: 'Queen solo' }).click()
    for (let speaker = 1; speaker < 4; speaker++) {
        await expect(page.locator('.badge.spoken')).toHaveCount(speaker)
        await page.getByRole('button', { name: 'Gesund' }).click()
    }
    await expect(page.locator('.header .game')).toContainText('Queen solo')
    await expect(page.locator('.action-area')).toContainText('Play a card to lead the trick')
    await expect(page.locator('.badge.re')).toHaveCount(1)
    await expect(page.locator('.badge.kontra')).toHaveCount(3)
})

test('centres the trick on a phone’s table', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await startNormalHand(page)
    const centreOf = async (selector: string) => {
        const box = await page.locator(selector).boundingBox()
        expect(box).not.toBeNull()
        return box ? box.x + box.width / 2 : 0
    }
    const table = await centreOf('.table[data-drop-zone]')
    expect(Math.abs((await centreOf('.center')) - table)).toBeLessThan(1)
})

// Seed 18 deals Forehand three trumps.
test('gives an Armut, takes it, and gives three cards back', async ({ page }) => {
    await createGame(page, '00000000000000000000000000000018')
    for (let speaker = 0; speaker < 4; speaker++) {
        const armut = page.getByRole('button', { name: 'Armut' })
        await (
            (await armut.count()) > 0 ? armut : page.getByRole('button', { name: 'Gesund' })
        ).click()
        if (speaker < 3) {
            await expect(page.locator('.badge.spoken')).toHaveCount(speaker + 1)
        }
    }
    const actions = page.locator('.action-area')
    await expect(actions).toContainText('Choose 3 cards to pass')
    await expect(page.locator('.hand .card.chosen')).toHaveCount(3)
    // Three trumps fill the Armut: another card cannot be added to it.
    await page
        .locator('.hand .card:not(.chosen)')
        .first()
        .click({ position: { x: 8, y: 40 }, force: true })
    await expect(page.locator('.hand .card.chosen')).toHaveCount(3)
    await page.getByRole('button', { name: 'Pass' }).click()
    await expect(actions).toContainText('Armut?')
    await page.getByRole('button', { name: 'Take' }).click()
    await expect(actions).toContainText('Choose 3 cards to give back')
    await expect(page.locator('.hand .slot')).toHaveCount(15)
    const give = page.getByRole('button', { name: 'Give back' })
    await expect(give).toBeDisabled()
    for (let pick = 0; pick < 3; pick++) {
        await page
            .locator('.hand .card:not(.chosen)')
            .first()
            .click({ position: { x: 8, y: 40 } })
    }
    await give.click()
    await expect(actions).toContainText('Play a card to lead the trick')
    await expect(page.locator('.header .game')).toContainText('Armut')
    await expect(page.locator('.badge.re')).toHaveCount(2)
})
