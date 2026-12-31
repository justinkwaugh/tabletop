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
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByLabel('French').check()
    await expect(first).toHaveAttribute('aria-label', /clubs|spades|hearts|diamonds/)
    await expect(page.locator('.action-area')).toContainText('Clubs')
})

test('writes a card played in the history as a small card with its suit sign', async ({ page }) => {
    await createGame(page)
    await chooseObenabe(page)
    const card = page.locator('.hand .card.selectable').first()
    const name = await card.getAttribute('aria-label')
    await card.click()
    await card.click()
    await expect(page.locator('.trick .card')).toHaveCount(1)
    await page.getByText('History', { exact: true }).click()
    const played = page.locator('.history .card[role="img"]').first()
    await expect(played).toHaveAttribute('aria-label', name ?? '')
    await expect(played.locator('svg.suit')).toHaveCount(1)
})

test('cuts cards for a tie as soon as the row is complete, and shows the cuts', async ({
    page
}) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText('Tie cut for').click()
    await page.locator('.hand .card.selectable').click()
    await page.locator('.hand .card.chosen').click()
    const summary = page.locator('.hand-summary')
    await expect(summary).toContainText('tie cut: Bruno', { timeout: 20_000 })
    await expect(summary.locator('.card[role="img"]')).toHaveCount(2)
    await page.getByText('History', { exact: true }).click()
    const cuts = page
        .locator('.history .entry', { hasText: 'tie cut' })
        .locator('.card[role="img"]')
    await expect(cuts).toHaveCount(2)
    await expect(cuts.first()).toHaveAttribute('aria-label', '8 of roses')
    await expect(cuts.last()).toHaveAttribute('aria-label', 'King of roses')
})

test('toggles the rules reminder from the header, and not on hover', async ({ page }) => {
    await createGame(page)
    const button = page.getByRole('button', { name: 'Rules reminder' })
    const rules = page.locator('#coiffeur-jass-rules')
    await button.hover()
    await expect(rules).toBeHidden()
    await button.click()
    await expect(rules).toContainText('Forehand (the player on the dealer’s left)')
    await expect(rules.locator('table.cards tbody tr')).toHaveCount(9)
    await expect(rules.locator('table.cards tbody tr').first()).toContainText('U(20)')
    await button.click()
    await expect(rules).toBeHidden()
    await button.click()
    await page.keyboard.press('Escape')
    await expect(rules).toBeHidden()
})

test('marks the dealer and Forehand, and leaves the points off the panels', async ({ page }) => {
    await createGame(page)
    await expect(page.locator('.panel .roles', { hasText: 'Forehand' })).toHaveCount(1)
    await expect(page.locator('.panel .roles', { hasText: 'Dealer' })).toHaveCount(1)
    await expect(page.locator('.panel', { hasText: 'Points' })).toHaveCount(0)
})

test('shows the score sheet in the players tab', async ({ page }) => {
    await createGame(page)
    await expect(page.locator('.score-sheet').first()).toContainText('Gustav')
    await expect(page.locator('.score-sheet').first()).toContainText('Match')
})

test('names where each player stands on the panels, and badges the declarer’s seat', async ({
    page
}) => {
    await createGame(page)
    await expect(page.locator('.seat .badge')).toHaveCount(0)
    await page.locator('.action-area .pass').click()
    await expect(page.locator('.seat .badge')).toHaveText(['Passed'])
    await expect(page.locator('.panel .standing', { hasText: 'Passed' })).toHaveCount(1)
    await chooseObenabe(page)
    await expect(page.locator('.seat .badge')).toHaveText(['Declarer'])
    await expect(page.locator('.panel .standing', { hasText: 'Declarer · Obenabe' })).toHaveCount(1)
    await expect(page.locator('.panel .standing', { hasText: 'Defender' })).toHaveCount(2)
})

test('plays a card with one click when the settings say so', async ({ page }) => {
    await createGame(page)
    await chooseObenabe(page)
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByLabel('One click').check()
    await page.keyboard.press('Escape')
    await expect(page.locator('.action-area')).toContainText('click it, or drag it')
    await page.locator('.hand .card.selectable').first().click()
    await expect(page.locator('.trick .card')).toHaveCount(1)
})

test('shows a card dealt again to the player who just played it last', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText('Last card dealt again').click()
    await expect(page.locator('.hand .slot')).toHaveCount(1)
    await page.locator('.hand .card.selectable').click()
    await page.locator('.hand .card.chosen').click()
    await expect(page.locator('.hand .slot')).toHaveCount(12, { timeout: 20_000 })
    await expect(page.locator('.hand .slot[data-card="acorns-K"]')).toHaveCSS('opacity', '1')
})

test('draws a new deal’s card backs afresh, not the one hidden as the last card was played', async ({
    page
}) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText('Last card dealt again').click()
    await page.locator('.hand .card.selectable').click()
    await page.locator('.hand .card.chosen').click()
    await expect(page.locator('.hand .slot')).toHaveCount(12, { timeout: 20_000 })
    await page.getByRole('button', { name: 'Options' }).click()
    await page.getByText('Protected mode').click()
    await page.keyboard.press('Escape')
    await page.getByLabel('Protected view').selectOption({ label: 'Ana' })
    const backs = page.locator('.backs > .back')
    await expect(backs).toHaveCount(24)
    const back = page.getByRole('button', { name: 'step backwards' }).first()
    await expect(async () => {
        await back.click()
        await expect(backs).toHaveCount(1, { timeout: 1_000 })
    }).toPass()
    // As the animation of the last card leaves it.
    await backs.evaluate((element) => (element.style.opacity = '0'))
    await page.getByRole('button', { name: 'go to current' }).first().click()
    await expect(backs).toHaveCount(24)
    for (const element of await backs.all()) {
        await expect(element).toHaveCSS('opacity', '1')
    }
})

test('lifts the card under the mouse when the settings say so', async ({ page }) => {
    await createGame(page)
    const slot = page.locator('.hand .slot').nth(4)
    await slot.hover({ position: { x: 10, y: 60 } })
    await expect(page.locator('.hand .lifted')).toHaveCount(0)
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByLabel('Lift card under pointer').check()
    await page.keyboard.press('Escape')
    await slot.hover({ position: { x: 12, y: 60 } })
    await expect(slot.locator('.lifted')).toHaveCount(1)
})

async function openScenario(page: Page, name: string) {
    await page.goto('/')
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText(name).click()
}

test('keeps scores in numerals, and chalks sticks and potatoes on the slate', async ({ page }) => {
    await openScenario(page, 'Short game last hand')
    await expect(page.locator('.action-area')).toContainText('Joker II')
    const score = page.locator('.panel .score').first()
    await expect(score.locator('.value')).toHaveText(/^[+−]?\d+$/)
    await expect(score).toHaveAttribute('title', /^Score [+−]?\d+: \d+ sticks?, \d+ potato(es)?$/)
    await expect(page.locator('.score-sheet svg')).toHaveCount(0)
    await expect(page.locator('.score-sheet .tied').first()).toContainText('tie')
    await page.getByRole('button', { name: 'Slate', exact: true }).click()
    const slate = page.getByRole('dialog', { name: 'Slate' })
    await expect(slate.locator('td.points').first()).toHaveText(/^\d+$/)
    await expect(slate.locator('tbody .marks svg').first()).toBeVisible()
    await expect(slate.locator('.tied')).toHaveText(['tied'])
    await page.keyboard.press('Escape')
    await expect(slate).toBeHidden()
})

test('shows an earlier hand with the score sheet as that hand left it', async ({ page }) => {
    await openScenario(page, 'Short game over')
    await page.locator('.summary .close').click()
    await page.getByText('History', { exact: true }).click()
    const ends = page.locator('.history .hand-end')
    const dialog = page.getByRole('dialog', { name: 'Hand summary' })
    await ends.last().click()
    await expect(dialog.locator('h3').last()).toHaveText('Score sheet')
    await expect(dialog.locator('.score-sheet .written:not(:empty)')).toHaveCount(1)
    await expect(dialog).not.toContainText('Tied rows settled')
    await page.keyboard.press('Escape')
    await ends.first().click()
    await expect(dialog.locator('h3').last()).toHaveText('Final score sheet')
    await expect(dialog).toContainText('Tied rows settled: Obenabe')
    await expect(dialog.locator('.score-sheet .written:not(:empty)')).toHaveCount(21)
})

test('names how each Joker was played from the history', async ({ page }) => {
    await openScenario(page, 'Short game over')
    await page.locator('.summary .close').click()
    await page.getByText('Players', { exact: true }).click()
    const joker = page.locator('.score-sheet tbody tr', { hasText: 'Joker I' }).first()
    await expect(joker.locator('td.score').first()).toHaveAttribute('title', /^.+$/)
})

test('tells the two Jokers apart on a phone’s slate', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openScenario(page, 'Short game over')
    await page.locator('.summary .close').click()
    await page.getByRole('button', { name: 'Slate', exact: true }).click()
    const signs = page.getByRole('dialog', { name: 'Slate' }).locator('tbody .sign')
    await expect(signs.filter({ hasText: /^J/ })).toHaveText(['JI', 'JII'])
})

test('settles the tied row after the last deal', async ({ page }) => {
    await openScenario(page, 'Short game over')
    await expect(page.locator('.summary')).toContainText(
        'Tied rows settled: Obenabe: Ana takes 2 sticks, Carmen 2 potatoes'
    )
    await expect(page.locator('.score-sheet .tied')).toHaveCount(0)
})

test('shows the pack of 1850 when it is chosen', async ({ page }) => {
    await createGame(page)
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByLabel('Swiss, 1850').check()
    await page.keyboard.press('Escape')
    const pictures = page.locator('.hand .card .art img')
    await expect(pictures).toHaveCount(12)
    await expect(async () => {
        const loaded = await pictures.evaluateAll((images) =>
            images.every((image) => image instanceof HTMLImageElement && image.naturalWidth > 0)
        )
        expect(loaded).toBe(true)
    }).toPass()
})

test('draws a suit sign of the 1850 pack until its picture loads', async ({ page }) => {
    let blocked = true
    await page.route(/sign-roses.*\.webp/, (route) =>
        blocked && route.request().resourceType() === 'image' ? route.abort() : route.continue()
    )
    await createGame(page)
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByLabel('Swiss, 1850').check()
    await page.keyboard.press('Escape')
    await page.locator('.action-area .option', { hasText: 'Roses' }).click()
    const icon = page.locator('.header .icon')
    await expect(icon.locator('svg')).toBeVisible()
    blocked = false
    await expect(icon.locator('img')).toBeVisible()
    await expect(icon.locator('svg')).toHaveCount(0)
})
