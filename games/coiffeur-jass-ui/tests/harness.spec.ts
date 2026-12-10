import { expect, test, type Page } from '@playwright/test'

// Plays the opening of a hand in the dev harness, where one person takes every seat in turn.

async function createGame(page: Page) {
    await page.goto('/')
    await page.locator('button', { hasText: '+' }).first().click()
    await page.getByPlaceholder('choose a name for your game').fill('Smoke')
    const names = page.getByPlaceholder('player name')
    for (const [index, name] of ['Bert', 'Cora'].entries()) {
        await names.nth(index + 1).fill(name)
    }
    await page
        .getByPlaceholder('optional reproduction seed')
        .fill('0123456789abcdef0123456789abcdef')
    await page.locator('button', { hasText: 'Create Game' }).click()
    await expect(page.locator('.action-area')).toContainText('Choose a contract')
}

async function chooseObenabe(page: Page) {
    await page.locator('.action-area button', { hasText: 'Obenabe' }).click()
    await expect(page.locator('.action-area')).toContainText('Play a card')
}

test('deals twelve cards to each player, and the first player chooses a contract', async ({
    page
}) => {
    await createGame(page)
    await expect(page.locator('.hand .slot')).toHaveCount(12)
    await expect(page.locator('.seat .backs').first().locator('> .back')).toHaveCount(12)
    await expect(page.locator('.header')).toContainText('Choosing a contract')
    await expect(page.locator('.action-area .option')).toHaveCount(10)
})

test('passes the choice on, and puts the first player in the barrel', async ({ page }) => {
    await createGame(page)
    for (let pass = 0; pass < 3; pass++) {
        await page.locator('.action-area .pass').click()
    }
    await expect(page.locator('.action-area')).toContainText('in the barrel')
    await expect(page.locator('.action-area .pass')).toHaveCount(0)
})

test('declares a Joker in two steps, and Undo takes back the pick', async ({ page }) => {
    await createGame(page)
    await page.locator('.action-area .option', { hasText: /^Joker I ×3$/ }).click()
    await expect(page.locator('.action-area')).toContainText('Play Joker I how?')
    await expect(page.locator('.action-area .option')).toHaveCount(10)
    await page.locator('.header .undo').click()
    await expect(page.locator('.action-area')).toContainText('Choose a contract')
    await page.locator('.action-area .option', { hasText: /^Joker I ×3$/ }).click()
    await page.locator('.action-area .option', { hasText: 'Gustav, Undenufe first' }).click()
    await expect(page.locator('.header')).toContainText('Gustav, Undenufe first')
    await expect(page.locator('.header')).toContainText('now Undenufe')
})

test('plays a card with two clicks and passes the turn', async ({ page }) => {
    await createGame(page)
    await chooseObenabe(page)
    const card = page.locator('.hand .card.selectable').first()
    await card.click()
    await expect(card).toHaveClass(/chosen/)
    await card.click()
    await expect(page.locator('.trick .card')).toHaveCount(1)
    await expect(page.locator('.hand .slot')).toHaveCount(12)
    await expect(page.locator('.header .undo')).toBeVisible()
})

test('lets the keyboard reach a hand card that cannot be played', async ({ page }) => {
    await createGame(page)
    await chooseObenabe(page)
    await page.locator('.hand .card.selectable').first().click()
    await page.locator('.hand .card.chosen').click()
    const card = page.locator('.hand .card[aria-disabled="true"]').first()
    await expect(async () => {
        await card.focus()
        await expect(card).toBeFocused({ timeout: 500 })
    }).toPass()
})

test('centres the trick on a phone’s table', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    const centreOf = async (selector: string) => {
        const box = await page.locator(selector).boundingBox()
        expect(box).not.toBeNull()
        return box ? box.x + box.width / 2 : 0
    }
    const table = await centreOf('.table[data-drop-zone]')
    expect(Math.abs((await centreOf('.center')) - table)).toBeLessThan(1)
})

test('switches the cards between Swiss and French suits', async ({ page }) => {
    await createGame(page)
    const first = page.locator('.hand .card').first()
    await expect(first).toHaveAttribute('aria-label', /acorns|shields|roses|bells/)
    await expect(page.locator('.action-area')).toContainText('Acorns')
    await page.getByLabel('French').check()
    await expect(first).toHaveAttribute('aria-label', /clubs|spades|hearts|diamonds/)
    await expect(page.locator('.action-area')).toContainText('Clubs')
})

test('shows the rules reminder from the header', async ({ page }) => {
    await createGame(page)
    await page.getByRole('button', { name: 'Rules reminder' }).click()
    await expect(page.locator('#coiffeur-jass-rules')).toBeVisible()
    await expect(page.locator('#coiffeur-jass-rules')).toContainText('Choosing a contract')
    await page.keyboard.press('Escape')
    await page.mouse.move(5, 500)
    await expect(page.locator('#coiffeur-jass-rules')).toBeHidden()
})

test('shows the score sheet in the players tab', async ({ page }) => {
    await createGame(page)
    await expect(page.locator('.score-sheet').first()).toContainText('Gustav')
    await expect(page.locator('.score-sheet').first()).toContainText('Match')
})

test('marks the declarer and the defenders on the table and the panels', async ({ page }) => {
    await createGame(page)
    await expect(page.locator('.seat .badge')).toHaveCount(0)
    await chooseObenabe(page)
    await expect(page.locator('.seat .badge.declarer')).toHaveCount(1)
    await expect(page.locator('.seat .badge.defender')).toHaveCount(2)
    await expect(page.locator('.panel .role.declarer')).toHaveCount(1)
    await expect(page.locator('.panel .role.defender')).toHaveCount(2)
})

async function openScenario(page: Page, name: string) {
    await page.goto('/')
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText(name).click()
}

test('chalks the score as sticks and potatoes, with the number on hover', async ({ page }) => {
    await openScenario(page, 'Short game last hand')
    await expect(page.locator('.action-area')).toContainText('Joker II')
    const score = page.locator('.panel .score').first()
    await expect(score.locator('.tally svg').first()).toBeVisible()
    await expect(score).toHaveAttribute('title', /^Score [+−]?\d+: \d+ sticks?, \d+ potato(es)?$/)
    await expect(page.locator('.score-sheet .tied').first()).toContainText('tie')
    await page.locator('input[name="coiffeur-jass-score-style"]').nth(1).check()
    await expect(score.locator('.value')).toHaveText(/^[+−]?\d+$/)
    await expect(score.locator('.tally')).toHaveCount(0)
})

test('settles the tied row after the last deal', async ({ page }) => {
    await openScenario(page, 'Short game over')
    await expect(page.locator('.summary')).toContainText(
        'Tied rows settled: Obenabe: Ana takes 2 sticks, Carmen 2 potatoes'
    )
    await expect(page.locator('.score-sheet .tied')).toHaveCount(0)
})
