import { expect, test, type Locator, type Page } from '@playwright/test'

// Plays through a hand in the dev harness, where one person takes every seat in turn.

async function createGame(page: Page, others = ['Bert', 'Cora']) {
    await page.goto('/')
    await page.locator('button', { hasText: '+' }).first().click()
    await page.getByPlaceholder('choose a name for your game').fill('Smoke')
    const names = page.getByPlaceholder('player name')
    for (const [index, name] of others.entries()) {
        await names.nth(index + 1).fill(name)
    }
    await page
        .getByPlaceholder('optional reproduction seed')
        .fill('0123456789abcdef0123456789abcdef')
    await page.locator('button', { hasText: 'Create Game' }).click()
    await expect(page.locator('.action-area')).toContainText('open the bidding')
}

const area = (page: Page) => page.locator('.action-area')
// The bid menu, open at the start of a turn to bid.
const bidMenu = (page: Page) => page.getByRole('dialog', { name: 'Bids' })
// A contract's terms, on show beside its name.
const shownTerms = (page: Page) => page.locator('[aria-label="Contract terms"]:popover-open')

function begarInPreference(page: Page) {
    return bidMenu(page).getByRole('button', { name: /^Begär in Preference:/ })
}

// Bert bids begär in Preference and both others pass.
async function winBegar(page: Page) {
    await begarInPreference(page).click()
    await area(page).locator('button', { hasText: 'Bid Begär in Preference' }).click()
    for (let pass = 0; pass < 2; pass++) {
        const button = area(page).locator('button', { hasText: /^Pass$/ })
        await expect(button).toBeVisible()
        await button.click()
    }
    await expect(area(page)).toContainText('draw as many from the stock')
}

test('deals thirteen cards each, and Forehand opens the bidding on the bid table', async ({
    page
}) => {
    await createGame(page)
    await expect(page.locator('.hand .slot')).toHaveCount(13)
    await expect(page.locator('.header')).toContainText('Bidding')
    // Every bid in the menu, tringel 9 included: all 40 contracts, 20 of them in three colours,
    // laid out as Gallardo's table, reading from 1 to 40.
    await expect(bidMenu(page).locator('button.bid')).toHaveCount(80)
    await expect(bidMenu(page).locator('th.name').first()).toHaveText('Begär')
    await expect(bidMenu(page).locator('th.name').last()).toHaveText('Solo vira')
    await expect(area(page).locator('button', { hasText: /^Pass$/ })).toHaveCount(0)
})

test('picks a bid, then confirms it; Undo takes back the pick first', async ({ page }) => {
    await createGame(page)
    await begarInPreference(page).click()
    await expect(begarInPreference(page)).toHaveClass(/picked/)
    // The action area names the pick, so it stays in view if the menu is closed.
    await expect(area(page)).toContainText('Bid Begär in Preference?')
    await page.locator('.header .undo').click()
    await expect(area(page)).toContainText('open the bidding')
    await area(page).locator('button', { hasText: 'Bids' }).click()
    await expect(begarInPreference(page)).not.toHaveClass(/picked/)
    await begarInPreference(page).click()
    await begarInPreference(page).click()
    await expect(area(page).locator('button', { hasText: /^Pass$/ })).toBeVisible()
})

test('exchanges marked cards, then the declarer chooses to play or surrender', async ({ page }) => {
    await createGame(page)
    await winBegar(page)
    await expect(area(page).locator('button', { hasText: 'Keep my hand' })).toBeVisible()
    for (let index = 0; index < 2; index++) {
        await page.locator('.hand .card.selectable:not(.marked)').first().click()
    }
    await area(page).locator('button', { hasText: 'Exchange 2 cards' }).click()
    await expect(area(page)).toContainText('Surrendering pays')
    await expect(area(page).locator('button', { hasText: 'Exchange again' })).toBeDisabled()
    await expect(page.locator('.strip')).toContainText('11')
})

test('a surrender ends the hand and shows its summary with the unused stock', async ({ page }) => {
    await createGame(page)
    await winBegar(page)
    await area(page).locator('button', { hasText: 'Keep my hand' }).click()
    // It asks first, as it cannot be undone: Cancel leaves the choice as it was.
    const question = page.getByRole('dialog', { name: 'Surrender' })
    await area(page).getByRole('button', { name: 'Surrender' }).click()
    await expect(question).toContainText('Surrender Begär in Preference')
    await expect(question).toContainText('you can’t undo it')
    await question.getByRole('button', { name: 'Cancel' }).click()
    await expect(question).toBeHidden()
    await expect(area(page)).toContainText('or surrender.')
    await area(page).getByRole('button', { name: 'Surrender' }).click()
    await question.getByRole('button', { name: 'Surrender' }).click()
    const summary = page.locator('.summary')
    await expect(summary).toContainText('Surrendered')
    await expect(summary.locator('.stock .card')).toHaveCount(13)
    await expect(page.locator('.header')).toContainText('Hand 2/9')
    // The next hand's bid menu waits for its button while the summary shows.
    await expect(bidMenu(page)).toBeHidden()
    await expect(area(page).locator('button', { hasText: 'Bids' })).toBeVisible()
    // A wheel over a summary with nothing to scroll zooms the table, as it does anywhere else.
    const box = await summary.boundingBox()
    const width = async () => (await page.locator('.table').boundingBox())?.width ?? 0
    const before = await width()
    await page.mouse.move((box?.x ?? 0) + 40, (box?.y ?? 0) + 40)
    await page.mouse.wheel(0, -100)
    await expect.poll(width).toBeGreaterThan(before)
    await summary.locator('.close').click()
    await expect(summary).toHaveCount(0)
})

test('plays a card with two clicks after the opponents keep their hands', async ({ page }) => {
    await createGame(page)
    await winBegar(page)
    await area(page).locator('button', { hasText: 'Keep my hand' }).click()
    await area(page)
        .locator('button', { hasText: /^Play$/ })
        .click()
    for (const opponent of ['Cora', 'Developer']) {
        await expect(page.locator('.panel.active .player')).toHaveText(opponent)
        await area(page).locator('button', { hasText: 'Keep my hand' }).click()
    }
    await expect(area(page)).toContainText('Choose a card, then choose it again to play it')
    const card = page.locator('.hand .card.selectable').first()
    await card.click()
    await card.click()
    await expect(page.locator('.trick .card')).toHaveCount(1)
    await expect(page.locator('.panel.active .player')).toHaveText('Cora')
})

test('shows a player their own discards only until the first card is led, and nobody else ever', async ({
    page
}) => {
    await createGame(page)
    await winBegar(page)
    for (let index = 0; index < 2; index++) {
        await page.locator('.hand .card.selectable:not(.marked)').first().click()
    }
    await area(page).locator('button', { hasText: 'Exchange 2 cards' }).click()
    const discards = page.locator('[aria-label="Your discards"] .card')
    await expect(discards).toHaveCount(2)
    await page.locator('button', { hasText: 'History' }).first().click()
    const exchange = page.locator('.history .entry', { hasText: 'Bert exchanged' })
    await expect(exchange.locator('.card')).toHaveCount(4)

    await area(page)
        .locator('button', { hasText: /^Play$/ })
        .click()
    await expect(page.locator('.me .plate .name')).toHaveText('Cora')
    await expect(discards).toHaveCount(0)
    await expect(exchange).toContainText('Bert exchanged 2 cards')
    await expect(exchange.locator('.card')).toHaveCount(0)

    await area(page).locator('button', { hasText: 'Keep my hand' }).click()
    await expect(page.locator('.me .plate .name')).toHaveText('Developer')
    await area(page).locator('button', { hasText: 'Keep my hand' }).click()
    await expect(area(page)).toContainText('Choose a card, then choose it again to play it')
    await expect(page.locator('.me .plate .name')).toHaveText('Bert')
    await expect(discards).toHaveCount(2)
    await expect(exchange.locator('.card')).toHaveCount(4)

    // Bert leads, the others follow, and his next turn comes round.
    for (const [player, next] of [
        ['Bert', 'Cora'],
        ['Cora', 'Developer'],
        ['Developer', /./]
    ] as const) {
        await expect(page.locator('.me .plate .name')).toHaveText(player)
        const card = page.locator('.hand .card.selectable').first()
        await card.click()
        await card.click()
        await expect(page.locator('.me .plate .name')).toHaveText(next)
        await expect(discards).toHaveCount(0)
        await expect(exchange.locator('.card')).toHaveCount(0)
    }
    while ((await page.locator('.me .plate .name').textContent()) !== 'Bert') {
        const player = (await page.locator('.me .plate .name').textContent()) ?? ''
        const card = page.locator('.hand .card.selectable').first()
        await card.click()
        await card.click()
        await expect(page.locator('.me .plate .name')).not.toHaveText(player)
    }
    await expect(discards).toHaveCount(0)
    await expect(exchange.locator('.card')).toHaveCount(0)
})

test('returns the last buyer’s own cards to the stock when History steps back from the first lead', async ({
    page
}) => {
    await createGame(page)
    // Cora outbids Bert, so Bert, who leads, is the last to buy.
    await begarInPreference(page).click()
    await area(page).locator('button', { hasText: 'Bid Begär in Preference' }).click()
    await bidMenu(page)
        .getByRole('button', { name: /^7-spel in Preference:/ })
        .click()
    await area(page).locator('button', { hasText: 'Bid 7-spel in Preference' }).click()
    for (const player of ['Developer', 'Bert']) {
        await expect(page.locator('.me .plate .name')).toHaveText(player)
        await area(page)
            .locator('button', { hasText: /^Pass$/ })
            .click()
    }
    await area(page).locator('button', { hasText: 'Keep my hand' }).click()
    await area(page)
        .locator('button', { hasText: /^Play$/ })
        .click()
    await expect(page.locator('.me .plate .name')).toHaveText('Developer')
    await area(page).locator('button', { hasText: 'Keep my hand' }).click()
    await expect(page.locator('.me .plate .name')).toHaveText('Bert')
    for (let index = 0; index < 2; index++) {
        await page.locator('.hand .card.selectable:not(.marked)').first().click()
    }
    await area(page).locator('button', { hasText: 'Exchange 2 cards' }).click()
    await expect(area(page)).toContainText('Choose a card, then choose it again to play it')
    await expect(page.locator('.me .plate .name')).toHaveText('Bert')

    const flown = page.locator('.table').evaluate(
        (table) =>
            new Promise<number>((resolve) => {
                let most = 0
                const observer = new MutationObserver(() => {
                    most = Math.max(most, table.querySelectorAll('.flights .flying').length)
                })
                observer.observe(table, { childList: true, subtree: true })
                setTimeout(() => {
                    observer.disconnect()
                    resolve(most)
                }, 1500)
            })
    )
    await page.getByRole('button', { name: 'step backwards' }).click()
    // Two cards back to the stock, two back from the discards.
    expect(await flown).toBe(4)
})

async function openScenario(page: Page, name: string) {
    await page.goto('/')
    await page.locator('button', { hasText: 'Scenarios' }).click()
    await page
        .locator('li', { hasText: new RegExp(`^\\s*${name}`) })
        .first()
        .click()
}

test('tells a player ahead of the high bidder that they may hold, and the next one not', async ({
    page
}) => {
    await openScenario(page, 'Holding a bid')
    await expect(area(page)).toContainText(
        'Björn bid 7-spel. Choose the same bid to hold, a higher bid, or pass.'
    )
    await bidMenu(page)
        .getByRole('button', { name: /^Hold\. 7-spel:/ })
        .click()
    await area(page).locator('button', { hasText: 'Bid 7-spel' }).click()
    await expect(area(page)).toContainText('Anna bid 7-spel. Choose a higher bid, or pass.')
    await expect(area(page)).not.toContainText('hold')
})

test('gives the turn back when a held bid is undone, and on again when it is redone', async ({
    page
}) => {
    await openScenario(page, 'Holding a bid')
    const mayHold = 'Björn bid 7-spel. Choose the same bid to hold, a higher bid, or pass.'
    const held = 'Anna bid 7-spel. Choose a higher bid, or pass.'
    await bidMenu(page)
        .getByRole('button', { name: /^Hold\. 7-spel:/ })
        .click()
    await area(page).locator('button', { hasText: 'Bid 7-spel' }).click()
    await expect(area(page)).toContainText(held)
    await reversal(page, 'Undo').click()
    await expect(area(page)).toContainText(mayHold)
    await reversal(page, 'Redo').click()
    await expect(area(page)).toContainText(held)
    await reversal(page, 'Undo').click()
    await area(page)
        .locator('button', { hasText: /^Pass$/ })
        .click()
    await expect(area(page)).toContainText('Choose trumps for 7-spel')
    await expect(page.locator('.header')).toContainText('Björn')
})

test('stands the pawn on the high bid in the next player’s menu, and names it at the seat', async ({
    page
}) => {
    await openScenario(page, 'Holding a bid')
    await bidMenu(page)
        .getByRole('button', { name: /^9-spel in Preference:/ })
        .click()
    await area(page).locator('button', { hasText: 'Bid 9-spel in Preference' }).click()
    await expect(area(page)).toContainText('bid 9-spel in Preference')
    await expect(bidMenu(page).locator('.pawn')).toHaveCount(1)
    await expect(
        bidMenu(page).locator('tr', { hasText: '9-spel' }).locator('td.high .pawn')
    ).toHaveCount(1)
    await expect(page.locator('.table .badge', { hasText: '9-spel in Preference' })).toHaveCount(1)
})

test('an exchange flies the discards beside the hand and settles a full hand', async ({ page }) => {
    await openScenario(page, 'Declarers exchange')
    const slots = page.locator('.hand .slot')
    for (const index of [9, 10, 11, 12]) {
        await slots.nth(index).click()
    }
    await area(page).locator('button', { hasText: 'Exchange 4 cards' }).click()
    await expect(area(page)).toContainText('Exchange again')
    await expect(page.locator('.flights .flying')).toHaveCount(0)
    await expect(slots).toHaveCount(13)
    await expect(page.locator('[aria-label="Your discards"] .card')).toHaveCount(4)
    const hidden = await slots.evaluateAll(
        (elements) => elements.filter((element) => getComputedStyle(element).opacity !== '1').length
    )
    expect(hidden).toBe(0)
})

test('lets the declarer of a solo upgrade it in the bid menu', async ({ page }) => {
    await openScenario(page, 'Upgrading a solo')
    await expect(area(page)).toContainText('You won the auction with Solo 7')
    await bidMenu(page)
        .getByRole('button', { name: /^Solo 8 in Preference:/ })
        .click()
    await area(page).locator('button', { hasText: 'Upgrade to Solo 8 in Preference' }).click()
    // In Preference the game names hearts, and the menu closes.
    await expect(area(page)).toContainText(
        'Choose whether to play Solo 8 in Preference (hearts trumps) or surrender.'
    )
    await expect(bidMenu(page)).toHaveCount(0)
})

test('offers the winner of a plain solo vira only its own bids in color and in Preference', async ({
    page
}) => {
    await createGame(page)
    const soloVira = bidMenu(page).getByRole('button', { name: /^Solo vira:/ })
    await soloVira.click()
    await soloVira.click()
    for (const player of ['Cora', 'Developer']) {
        await expect(page.locator('.me .plate .name')).toHaveText(player)
        await area(page)
            .locator('button', { hasText: /^Pass$/ })
            .click()
    }
    await expect(area(page).locator('p').first()).toHaveText(
        'You won the auction with Solo vira. Choose it in color or in Preference and confirm it to upgrade, or keep it.'
    )
})

test('prompts a player to choose, never to click or tap, with a mouse or on a phone', async ({
    page
}) => {
    const prompts = [
        { scenario: 'Upgrading a solo', prompt: 'Choose a higher one of its kind' },
        { scenario: 'Gask trumps or misar', prompt: 'Choose trumps for Gask 1' },
        { scenario: 'Buy again', prompt: 'Or choose at least 1 card to exchange again' },
        {
            scenario: 'Early end',
            prompt: 'Choose a card, then choose it again to play it, or drag it onto the table.'
        }
    ]
    for (const viewport of [
        { width: 1280, height: 900 },
        { width: 390, height: 844 }
    ]) {
        await page.setViewportSize(viewport)
        for (const { scenario, prompt } of prompts) {
            await openScenario(page, scenario)
            await expect(area(page)).toContainText(prompt)
            await expect(area(page)).not.toContainText(/\b(click|tap)/i)
        }
        // The prompt follows To play cards, whose choices are named as in the other card games.
        const gear = page.locator('.header').getByRole('button', { name: 'Settings' })
        const settings = page.getByRole('dialog', { name: 'Settings' })
        await gear.click()
        await expect(settings.getByLabel('One click')).toHaveCount(2)
        await expect(settings.getByLabel('Click and confirm')).toHaveCount(2)
        await settings.getByLabel('One click').first().check()
        await page.keyboard.press('Escape')
        await expect(area(page)).toContainText('Choose a card to play, or drag it onto the table.')
        await gear.click()
        await settings.getByLabel('Click and confirm').first().check()
        await page.keyboard.press('Escape')
        await page.locator('.hand .card.selectable').first().click()
        await expect(area(page)).toContainText('Choose the raised card again to play it')
        await expect(area(page)).not.toContainText(/\b(click|tap)/i)
    }
})

test('names trumps among the turned cards, and draws them first', async ({ page }) => {
    await openScenario(page, 'Vingel')
    await expect(area(page)).toContainText('Choose trumps from the cards turned up for Vingel 6')
    // They lie face up in the middle of the table, where the tricks will be played.
    const turned = page.locator('.center [aria-label="Turned up for trumps"]')
    await expect(turned.locator('.turned-card')).toHaveCount(2)
    // Left to right: the common suit, then hearts, which are Preference.
    await expect(area(page).locator('button.suit')).toHaveText([/Spades/, /Hearts/])
    await area(page).locator('button', { hasText: 'Spades' }).click()
    const slots = page.locator('.hand .slot')
    await slots.nth(12).click({ position: { x: 6, y: 30 } })
    const exchange = area(page).locator('button', { hasText: /Exchange|Keep/ })
    await expect(exchange).toBeDisabled()
    await slots.nth(11).click({ position: { x: 6, y: 30 } })
    await area(page).locator('button', { hasText: 'Exchange 2 cards' }).click()
    await expect(area(page)).toContainText(
        'Choose whether to play Vingel 6 (spades trumps) or surrender.'
    )
    await expect(page.locator('[aria-label="Turned up for trumps"]')).toHaveCount(0)
    await expect(page.locator('.hand [data-card="spades-K"]')).toHaveCount(1)
    await expect(page.locator('.hand [data-card="hearts-9"]')).toHaveCount(1)
})

test('turns again for new trumps after the first exchange', async ({ page }) => {
    await openScenario(page, 'Turning again')
    await expect(area(page)).toContainText('Or choose to turn again, with no pinnar to pay')
    const contract = page.locator('.header button.contract')
    await expect(contract).not.toContainText('omköp')
    await area(page).locator('button', { hasText: 'Turn again' }).click()
    await expect(page.locator('.center [aria-label="Turned up for trumps"]')).toHaveCount(1)
    await expect(area(page)).toContainText('Choose at least 1 card')
    // Everyone sees, from here on, that the pool's rates have changed.
    await expect(contract).toContainText('after omköp')
    await contract.hover()
    await expect(shownTerms(page)).toContainText(
        'Won 0, lost −3, codille −5 betar, after a second turn'
    )
    await expect(shownTerms(page)).not.toContainText('You may turn again')
})

test('makes a köpmisär declarer discard one more before the opponents buy', async ({ page }) => {
    await openScenario(page, 'Kopmisar')
    await expect(area(page)).toContainText('Or choose 3 cards to exchange again (omköp)')
    await area(page).locator('button', { hasText: 'Play' }).click()
    await expect(area(page)).toContainText('Choose 1 card to discard, and play the misär with 12')
    await page
        .locator('.hand .slot')
        .nth(12)
        .click({ position: { x: 6, y: 30 } })
    await area(page).locator('button', { hasText: 'Discard 1 card' }).click()
    // The harness moves to Björn, who buys from what is left.
    await expect(area(page)).toContainText('Choose up to 10 cards to discard')
})

test('lets a köpmisär declarer buy exactly the same number again', async ({ page }) => {
    await openScenario(page, 'Kopmisar')
    const again = area(page).locator('button', { hasText: 'Exchange again' })
    await expect(again).toHaveText('Exchange again: 0 of 3 chosen')
    await expect(again).toBeDisabled()
    const slots = page.locator('.hand .slot')
    for (const index of [0, 1, 2]) {
        await slots.nth(index).click({ position: { x: 6, y: 30 } })
    }
    await expect(again).toHaveText('Exchange again: 3 cards')
    // A fourth card cannot be chosen.
    await slots.nth(3).click({ position: { x: 6, y: 30 } })
    await expect(again).toHaveText('Exchange again: 3 cards')
    await again.click()
    await expect(area(page)).toContainText('Choose whether to play Köpmisär 3 or surrender.')
    await expect(page.locator('.header button.contract')).toHaveText(
        'Anna: Köpmisär 3, after omköp'
    )
    // Both exchanges are used, so only the discard is left.
    await page.locator('.header button.contract').hover()
    await expect(shownTerms(page)).toContainText('Discard 1 card before play')
    await expect(shownTerms(page)).not.toContainText('omköp')
    await expect(area(page).locator('button', { hasText: 'Exchange again' })).toHaveCount(0)
    await expect(page.locator('.stock .count')).toHaveText('7')
})

test('shows what the hand being played stakes when the header’s contract is pointed at', async ({
    page
}) => {
    await openScenario(page, 'Early end')
    await page.locator('.header button.contract').hover()
    const terms = shownTerms(page)
    await expect(terms).toContainText('7 tricks or more')
    await expect(terms).toContainText('1 in Preference, per opponent')
    await expect(terms).toContainText('Won +1, lost −1, codille −2 betar')
    // Only what still applies: the exchanges are over.
    await expect(terms).not.toContainText('exchange')
})

test('shows a contract’s terms when its name is pointed at, and keeps them on a click', async ({
    page
}) => {
    await createGame(page)
    const terms = shownTerms(page)
    await bidMenu(page).locator('th.name button', { hasText: 'Vingel 7' }).hover()
    await expect(terms).toContainText('Vingel 7')
    await expect(terms).toContainText('Turn up the stock’s top 2 cards')
    await expect(terms).toContainText('After a second turn: won 0')
    await page.mouse.move(5, 5)
    await expect(terms).toHaveCount(0)
    // Terms kept open by a click give way to the next name pointed at.
    await bidMenu(page).locator('th.name button', { hasText: 'Vingel 7' }).click()
    await page.mouse.move(5, 5)
    await expect(terms).toContainText('Vingel 7')
    await bidMenu(page).locator('th.name button', { hasText: 'Solo 9' }).hover()
    await expect(terms).toHaveCount(1)
    await expect(terms).toContainText('Solo 9')
    await page.mouse.move(5, 5)
    await expect(terms).toHaveCount(0)
    // Named in the action area, the high bid shows its terms over the open bid menu.
    const begar = bidMenu(page).getByRole('button', { name: /^Begär:/ })
    await begar.click()
    await begar.click()
    await expect(area(page)).toContainText('bid Begär')
    await expect(bidMenu(page)).toBeVisible()
    const named = area(page).locator('p button.contract', { hasText: 'Begär' })
    await named.hover()
    await expect(terms).toContainText('Name trumps, then exchange any number of cards')
    await expect(bidMenu(page)).toBeVisible()
    // A click keeps them, until Escape or a click outside.
    await named.click()
    await page.mouse.move(5, 5)
    await expect(terms).toContainText('Name trumps, then exchange any number of cards')
    await page.keyboard.press('Escape')
    await expect(terms).toHaveCount(0)
    await named.click()
    await expect(terms).toHaveCount(1)
    await page.mouse.click(5, 895)
    await expect(terms).toHaveCount(0)
})

test('closes a contract’s terms on Escape before the bid menu under them', async ({ page }) => {
    await createGame(page)
    await bidMenu(page).locator('th.name button', { hasText: 'Gök' }).click()
    await expect(shownTerms(page)).toContainText('unless they did the same')
    await page.keyboard.press('Escape')
    await expect(shownTerms(page)).toHaveCount(0)
    await expect(bidMenu(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(bidMenu(page)).toBeHidden()
})

test('bids from the contracts alone in a narrower window, as on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 820 })
    await createGame(page)
    await bidMenu(page).getByRole('button', { name: 'Gask 2', exact: true }).click()
    const panel = bidMenu(page).getByRole('region', { name: 'The contract' })
    await expect(panel).toContainText('Keep 2 cards')
    await expect(panel.locator('.bid')).toHaveText([/Plain/, /In color/, /Preference/])
    await panel.getByRole('button', { name: /^Gask 2:/ }).click()
    await expect(area(page).locator('p').first()).toContainText('Bid Gask 2? Choose it again')
})

test('lists every contract, lowest first, behind the header’s list button', async ({ page }) => {
    await createGame(page)
    await page.getByRole('button', { name: 'Contracts' }).click()
    const items = page.getByRole('dialog', { name: 'Contracts' }).locator('li')
    await expect(items).toHaveCount(40)
    await expect(items.first()).toContainText('1 Begär')
    await expect(items.nth(5)).toContainText('6 Gök')
    await expect(items.last()).toContainText('40 Solo vira')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Contracts' })).toBeHidden()
})

test('reminds of the rules behind the header’s question mark, the pool’s rates among them', async ({
    page
}) => {
    await createGame(page)
    const ask = page.getByRole('button', { name: 'Rules reminder' })
    await ask.click()
    const rules = page.getByRole('dialog', { name: 'Rules reminder' })
    for (const title of ['The deal', 'Bidding', 'Before play', 'Omköp', 'Play', 'Payment']) {
        await expect(rules.getByRole('heading', { name: title, exact: true })).toHaveCount(1)
    }
    // The pool as Gallardo's table has it: every contract, then the exceptions.
    const pool = rules.locator('tbody tr')
    await expect(pool.first()).toHaveText(/All contracts except…\s*\+1\s*−1\s*−2\s*0\s*−3\s*−5/)
    await expect(pool.nth(1)).toHaveText(/Gök\s*\+1\s*−2\s*−4\s*•\s*•\s*•/)
    await expect(pool.filter({ hasText: 'Vingel 6, 7' })).toHaveText(/\+1\s*−2\s*−4\s*0\s*−6\s*−10/)
    await page.keyboard.press('Escape')
    await expect(rules).toBeHidden()
    await ask.click()
    await expect(rules).toBeVisible()
    await page.mouse.click(5, 895)
    await expect(rules).toBeHidden()
})

test('bids on a phone from the printed table, a contract at a time', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openScenario(page, 'Gok thief pass')
    // Open at the start of the turn, from the first bid above the gök, in the printed columns.
    const menu = page.getByRole('dialog', { name: 'Bids' })
    await expect(menu).toBeVisible()
    await expect(menu.locator('.head')).toHaveText(
        /Positive buy\s*Gambling\s*Negative buy\s*Gask\s*Positive solo/
    )
    await expect(menu.locator('.contract').first()).toHaveAccessibleName('Turné 7')
    expect(await menu.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)
    // A contract tells its terms, and a bid closed to the player cannot be made.
    const panel = menu.getByRole('region', { name: 'The contract' })
    await expect(panel).toContainText('Choose a contract')
    await menu.getByRole('button', { name: 'Köpmisär 1', exact: true }).click()
    await expect(panel).toContainText(
        'Exchange exactly 1 card, once or twice (omköp), then discard 2 more'
    )
    await expect(panel).not.toContainText('codille')
    await panel.getByRole('button', { name: 'More' }).click()
    await expect(panel).toContainText('codille')
    await panel.getByRole('button', { name: 'Less' }).click()
    await menu.getByRole('button', { name: '8-spel', exact: true }).click()
    await expect(panel.locator('.bid')).toHaveCount(3)
    // The panel never covers the contract it tells of.
    await menu.getByRole('button', { name: 'Solo vira', exact: true }).click()
    const cell = await menu.locator('.contract.shown').boundingBox()
    const foot = await panel.boundingBox()
    expect((cell?.y ?? 0) + (cell?.height ?? 0)).toBeLessThanOrEqual(foot?.y ?? 0)
    // Under Click and confirm the first tap picks, the second bids.
    await menu.getByRole('button', { name: 'Turné 7', exact: true }).click()
    const turne = panel.getByRole('button', { name: /^Turné 7:/ })
    await turne.click()
    await expect(turne).toHaveClass(/picked/)
    await expect(area(page).locator('p').first()).toHaveText(
        'Bid Turné 7? Choose it again, or press Bid.'
    )
    await turne.click()
    // The harness moves to Anna, who is told of the bid.
    await expect(area(page)).toContainText('Cecilia bid Turné 7.')
})

test('says who dealt the first hand at the foot of the history', async ({ page }) => {
    await openScenario(page, 'Holding a bid')
    await page.locator('button', { hasText: 'History' }).first().click()
    await expect(page.locator('.history li').last()).toContainText(
        /Cecilia dealt hand 1\. 2.? was turned: hearts are Preference/
    )
})

test('keeps a gask’s cards, takes the stock, then names trumps or plays misär', async ({
    page
}) => {
    await openScenario(page, 'Gask keeping')
    const keep = area(page).locator('button', { hasText: /^Keep/ })
    await expect(keep).toHaveText('Keep: 0 of 2 chosen')
    await expect(keep).toBeDisabled()
    for (const card of ['hearts-A', 'hearts-K']) {
        await page.locator(`.hand [data-card="${card}"]`).click({ position: { x: 6, y: 30 } })
    }
    await expect(page.locator('.hand .card.kept')).toHaveCount(2)
    await keep.click()
    await expect(page.locator('.hand .slot')).toHaveCount(15)
    await expect(page.locator('[aria-label="Your discards"] .card')).toHaveCount(11)
    await expect(page.locator('.stock .count')).toHaveText('0')
    await expect(area(page).locator('button', { hasText: 'Misär' })).toBeVisible()
    await area(page).locator('button', { hasText: 'Misär' }).click()
    await expect(area(page)).toContainText('Choose 2 cards to discard, and play the misär with 13')
})

test('plays a gask as a misär, named as such', async ({ page }) => {
    await openScenario(page, 'Gask trumps or misar')
    await area(page).locator('button', { hasText: 'Misär' }).click()
    await expect(area(page)).toContainText('Choose 2 cards to discard, and play the misär with 12')
    const slots = page.locator('.hand .slot')
    for (const index of [12, 13]) {
        await slots.nth(index).click({ position: { x: 6, y: 30 } })
    }
    await area(page).locator('button', { hasText: 'Discard 2 cards' }).click()
    await expect(area(page)).toContainText('Choose whether to play Gask 1 as misär or surrender.')
    await page.locator('.header button.contract').hover()
    await expect(shownTerms(page)).toContainText('No trick, with 12 cards at no trumps')
})

test('counts a gask misär’s tricks as a misär’s, not against the gask’s target', async ({
    page
}) => {
    await openScenario(page, 'Gask trumps or misar')
    await area(page).locator('button', { hasText: 'Misär' }).click()
    const slots = page.locator('.hand .slot')
    for (const index of [12, 13]) {
        await slots.nth(index).click({ position: { x: 6, y: 30 } })
    }
    await area(page).locator('button', { hasText: 'Discard 2 cards' }).click()
    await area(page)
        .locator('button', { hasText: /^Play$/ })
        .click()
    await expect(page.locator('.strip .progress')).toHaveText('Anna has taken no trick')
})

test('offers a thief pass over a gök to a player short of low guards', async ({ page }) => {
    await openScenario(page, 'Gok thief pass')
    await expect(area(page)).toContainText(
        'To pass a gök you should hold a low guard in 2 suits; you hold one in 1 suit: 2'
    )
    // Her guard, the 2 of diamonds, is drawn as the history draws cards.
    await expect(area(page).locator('.note .card')).toHaveCount(1)
    await expect(area(page).locator('.note .card')).toHaveClass(/red/)
    const pass = area(page).locator('button', { hasText: 'Thief pass' })
    await expect(pass).toHaveAttribute('title', /you pay your partner 3 pinnar/)
    await pass.click()
    // Anna, next, holds the one low guard she needs: an honest pass.
    await expect(area(page)).toContainText('you hold one in 1 suit')
    await expect(area(page).locator('button', { hasText: /^Pass$/ })).toBeVisible()
})

test('shows the low guards over a gök only to the player who holds them', async ({ page }) => {
    await openScenario(page, 'Gok thief pass')
    await expect(area(page)).toContainText('you hold one in 1 suit: 2')
    // Viewed as a waiting player, Cecilia's guards, cards and count alike, are nowhere to be seen.
    await page.locator('button', { hasText: 'Options' }).click()
    await page.getByText('Non-active view').click()
    await expect(page.getByText(/^Viewing as/)).toBeVisible()
    await expect(area(page)).toContainText('Waiting for Cecilia to bid over Gök, or pass.')
    await expect(area(page).locator('.note')).toHaveCount(0)
    await expect(area(page).locator('.card')).toHaveCount(0)
    await expect(page.getByText(/you hold (one|none)/)).toHaveCount(0)
    await expect(area(page).locator('button', { hasText: 'Thief pass' })).toHaveCount(0)
})

test('makes the thief pay once the gök is won', async ({ page }) => {
    await openScenario(page, 'Gok last card')
    for (const seat of ['Anna', 'Björn', 'Cecilia']) {
        await expect(page.locator('.me .plate .name')).toHaveText(seat)
        const card = page.locator('.hand .card.selectable').first()
        await card.click()
        await card.click()
    }
    const summary = page.locator('.summary')
    await expect(summary).toContainText('Björn won')
    await expect(summary).toContainText(
        'Cecilia passed the gök as a thief, holding low guards in 1 of the 2 suits needed, and pays Anna 3 pinnar'
    )
})

test('keeps the bid menu on a phone inside the screen, above the hand', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    const cards = page.locator('.hand .slot')
    await expect(cards).toHaveCount(13)
    await expect(async () => {
        const menu = await bidMenu(page).boundingBox()
        const card = await cards.first().boundingBox()
        if (!menu || !card) throw new Error('The menu and the hand should both show')
        expect(menu.x).toBeGreaterThanOrEqual(0)
        expect(menu.x + menu.width).toBeLessThanOrEqual(390)
        expect(menu.y + menu.height).toBeLessThanOrEqual(card.y)
    }).toPass({ timeout: 5000 })
})

const reversal = (page: Page, name: string) =>
    page.locator('.header').getByRole('button', { name, exact: true })

// The declarer of Solo 7 upgrades to Solo 8 and names spades: two actions of one turn.
async function upgradeAndNameSpades(page: Page) {
    await openScenario(page, 'Upgrading a solo')
    await bidMenu(page)
        .getByRole('button', { name: /^Solo 8:/ })
        .click()
    await area(page).locator('button', { hasText: 'Upgrade to Solo 8' }).click()
    await area(page).locator('button', { hasText: 'Spades' }).click()
    await expect(area(page)).toContainText(
        'Choose whether to play Solo 8 (spades trumps) or surrender.'
    )
}

test('redoes an undone bid, with Undo and Redo keeping their places', async ({ page }) => {
    await createGame(page)
    await expect(reversal(page, 'Undo')).toHaveCount(0)
    await expect(reversal(page, 'Redo')).toHaveCount(0)
    await begarInPreference(page).click()
    await area(page).locator('button', { hasText: 'Bid Begär in Preference' }).click()
    await expect(area(page)).toContainText('bid Begär in Preference')
    await expect(reversal(page, 'Redo')).toBeDisabled()
    await reversal(page, 'Undo').click()
    await expect(area(page)).toContainText('open the bidding')
    await expect(reversal(page, 'Undo')).toBeDisabled()
    await reversal(page, 'Redo').click()
    await expect(area(page)).toContainText('bid Begär in Preference')
    await expect(reversal(page, 'Redo')).toBeDisabled()
})

test('restarts a declarer’s turn after asking, and redoes it from a list of its steps', async ({
    page
}) => {
    await upgradeAndNameSpades(page)
    await reversal(page, 'Restart turn').click()
    const question = page.getByRole('dialog', { name: 'Restart turn' })
    await expect(question).toContainText('last 2 actions')
    await question.getByRole('button', { name: 'Restart turn' }).click()
    await expect(area(page)).toContainText('You won the auction with Solo 7')
    await expect(reversal(page, 'Restart turn')).toHaveCount(0)
    await reversal(page, 'Redo').click({ button: 'right' })
    const list = page.getByRole('dialog', { name: 'Redo up to' })
    await expect(list.locator('li').nth(0)).toContainText('upgraded to Solo 8')
    await expect(list.locator('li').nth(1)).toContainText('named spades trumps')
    await list.locator('button.step').nth(1).click()
    await expect(area(page)).toContainText(
        'Choose whether to play Solo 8 (spades trumps) or surrender.'
    )
})

test('lists the steps Undo may go back through', async ({ page }) => {
    await upgradeAndNameSpades(page)
    await reversal(page, 'Undo').click({ button: 'right' })
    const list = page.getByRole('dialog', { name: 'Undo up to' })
    await expect(list.locator('li').nth(0)).toContainText('named spades trumps')
    await list.locator('button.step').nth(1).click()
    await expect(area(page)).toContainText('You won the auction with Solo 7')
})

test('offers undone steps to replay once the declarer has chosen otherwise', async ({ page }) => {
    await upgradeAndNameSpades(page)
    await reversal(page, 'Undo').click()
    await reversal(page, 'Undo').click()
    await expect(area(page)).toContainText('You won the auction with Solo 7')
    await bidMenu(page)
        .getByRole('button', { name: /^Solo 9:/ })
        .click()
    await area(page).locator('button', { hasText: 'Upgrade to Solo 9' }).click()
    await expect(reversal(page, 'Redo')).toHaveCount(0)
    await reversal(page, 'Replay').click()
    const list = page.getByRole('dialog', { name: 'Replay up to' })
    await list.locator('button.step', { hasText: 'named spades trumps' }).click()
    await expect(area(page)).toContainText(
        'Choose whether to play Solo 9 (spades trumps) or surrender.'
    )
})

test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    // A finger drawn across the screen in steps, as the browser sees a real touch.
    async function swipe(page: Page, from: [number, number], to: [number, number]) {
        const touch = await page.context().newCDPSession(page)
        const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: [number, number]) =>
            touch.send('Input.dispatchTouchEvent', {
                type,
                touchPoints: at ? [{ x: at[0], y: at[1] }] : []
            })
        await send('touchStart', from)
        const steps = 12
        for (let step = 1; step <= steps; step++) {
            await send('touchMove', [
                from[0] + ((to[0] - from[0]) * step) / steps,
                from[1] + ((to[1] - from[1]) * step) / steps
            ])
            await page.waitForTimeout(16)
        }
        await send('touchEnd')
    }

    const scrolled = (page: Page) =>
        page.locator('.table-scroller').evaluate((scroller) => ({
            left: Math.round(scroller.scrollLeft),
            end: scroller.scrollWidth - scroller.clientWidth
        }))

    test('pages between the table and the players, a swipe each way', async ({ page }) => {
        await openScenario(page, 'Declarers exchange')
        const column = page.locator('.game-column')
        await expect(area(page)).toBeVisible()
        await expect.poll(async () => (await scrolled(page)).left).toBeGreaterThan(300)
        // At rest the table has the whole screen.
        const box = await column.boundingBox()
        expect(box && Math.round(box.width)).toBe(390)
        const { end } = await scrolled(page)
        await swipe(page, [60, 420], [330, 420])
        // It rests at the row's 8px margin.
        await expect.poll(async () => (await scrolled(page)).left).toBeLessThanOrEqual(8)
        await expect(page.locator('.side-column')).toBeInViewport({ ratio: 0.9 })
        await swipe(page, [300, 500], [40, 500])
        await expect.poll(async () => (await scrolled(page)).left).toBe(end)
    })

    test('drags a card onto the table without turning the page', async ({ page }) => {
        await openScenario(page, 'Petite misar last card')
        const card = page.locator('.hand .slot').last()
        await expect(card).toBeVisible()
        await expect.poll(async () => (await scrolled(page)).left).toBeGreaterThan(300)
        const { left } = await scrolled(page)
        const cards = await page.locator('.hand .slot').count()
        const box = await card.boundingBox()
        if (!box) throw new Error('The card should show')
        const from: [number, number] = [box.x + box.width / 2, box.y + box.height / 2]
        await swipe(page, from, [from[0] + 60, from[1] - 260])
        await expect(page.locator('.hand .slot')).not.toHaveCount(cards)
        expect((await scrolled(page)).left).toBe(left)
    })

    test('keeps the table still while a card is dragged sideways along the hand', async ({
        page
    }) => {
        await openScenario(page, 'Early end')
        const card = page.locator('.hand .slot').first()
        await expect(card).toBeVisible()
        await expect.poll(async () => (await scrolled(page)).left).toBeGreaterThan(300)
        const { left } = await scrolled(page)
        const box = await card.boundingBox()
        if (!box) throw new Error('The card should show')
        const from: [number, number] = [box.x + 15, box.y + 50]
        await swipe(page, from, [from[0] + 200, from[1] - 30])
        // Long enough for a page to turn, had it begun to.
        await page.waitForTimeout(400)
        expect((await scrolled(page)).left).toBe(left)
        await expect(card).toBeVisible()
    })

    test('lays a hand of 26 cards in two rows, each card’s index in view', async ({ page }) => {
        await openScenario(page, 'Vira with 26 cards')
        await expect(page.locator('.hand .slot')).toHaveCount(26)
        await expect(page.locator('.hand .row')).toHaveCount(2)
        const lefts = await page
            .locator('.hand .row')
            .first()
            .locator('.slot')
            .evaluateAll((slots) => slots.map((slot) => slot.getBoundingClientRect().left))
        const steps = lefts.slice(1).map((left, index) => left - lefts[index])
        // A card's index is a quarter of its width.
        const box = await page.locator('.hand .slot').first().boundingBox()
        expect(Math.min(...steps)).toBeGreaterThan((box?.width ?? Infinity) / 4)
    })

    test('chooses a card of the upper row by a tap on its number, on phones of every height', async ({
        page
    }) => {
        await page.setViewportSize({ width: 390, height: 664 })
        await openScenario(page, 'Vira with 26 cards')
        await expect(page.locator('.hand .slot')).toHaveCount(26)
        const five = page.locator('.hand .row').first().locator('[data-card="hearts-5"]')
        const number = await five.locator('.rank').first().boundingBox()
        if (!number) throw new Error('The card should show its number')
        await page.touchscreen.tap(number.x + number.width / 2, number.y + number.height / 2)
        await expect(five.locator('.card')).toHaveClass(/marked/)
        await page.locator('.header .undo').tap()
        await expect(page.locator('.hand .card.marked')).toHaveCount(0)

        const covered = () =>
            page.locator('.hand .slot').evaluateAll((slots) =>
                slots.flatMap((slot) => {
                    const box = slot.querySelector('.rank')?.getBoundingClientRect()
                    const top =
                        box &&
                        document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
                    return top && slot.contains(top) ? [] : [slot.getAttribute('data-card')]
                })
            )
        for (const [width, height] of [
            [360, 640],
            [375, 667],
            [390, 600],
            [390, 664],
            [390, 740],
            [390, 844],
            [430, 740]
        ] as const) {
            await page.setViewportSize({ width, height })
            await expect.poll(covered, `${width}×${height}`).toEqual([])
        }
    })

    test('names a card in the middle of the table when the pointer rests on it', async ({
        page
    }) => {
        await openScenario(page, 'Vingel')
        const turned = page.locator('.center .turned-card .face:not(.back)').first()
        await expect(turned).toBeVisible()
        const title = await turned.evaluate((face) => {
            const box = face.getBoundingClientRect()
            return document
                .elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
                ?.closest('[title]')
                ?.getAttribute('title')
        })
        expect(title).toMatch(/ of (clubs|diamonds|hearts|spades)$/)
    })

    // The boxes that the text of each element `selector` finds is drawn in.
    const textBoxes = (page: Page, selector: string) =>
        page.locator(selector).evaluateAll((elements) =>
            elements.flatMap((element) => {
                const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
                const boxes: {
                    text: string
                    left: number
                    right: number
                    top: number
                    bottom: number
                }[] = []
                while (text.nextNode()) {
                    const range = document.createRange()
                    range.selectNodeContents(text.currentNode)
                    const { left, right, top, bottom } = range.getBoundingClientRect()
                    if (right > left) {
                        const content = text.currentNode.textContent?.trim() ?? ''
                        boxes.push({ text: content, left, right, top, bottom })
                    }
                }
                return boxes
            })
        )

    const PhoneSizes = [
        { width: 360, height: 640 },
        { width: 390, height: 844 },
        { width: 430, height: 932 }
    ]
    const LongNames = ['Maximiliana Featherstonehaugh', 'Bartholomew Wolfeschlegelstein']

    test('shortens a long name at a side seat, clear of the table’s centre', async ({ page }) => {
        await createGame(page, LongNames)
        const expectClearCentre = async () => {
            for (const size of PhoneSizes) {
                await page.setViewportSize(size)
                await expect(page.locator('.table.portrait')).toBeVisible()
                const plates = await page.locator('.seat.left .plate, .seat.right .plate').all()
                expect(plates).toHaveLength(2)
                const centre = await textBoxes(page, '.strip')
                expect(centre.length).toBeGreaterThan(0)
                for (const plate of plates) {
                    const box = await plate.boundingBox()
                    if (!box) throw new Error('The plate should show')
                    const covered = centre.filter(
                        ({ left, right, top, bottom }) =>
                            left < box.x + box.width &&
                            right > box.x &&
                            top < box.y + box.height &&
                            bottom > box.y
                    )
                    expect.soft(covered, `at ${size.width}x${size.height}`).toEqual([])
                }
            }
        }
        // One long name sits at the left, then the other at the right.
        await expect(page.locator('.seat.left .name')).toHaveText(LongNames[1])
        await expectClearCentre()
        await page.setViewportSize({ width: 1280, height: 900 })
        await begarInPreference(page).click()
        await pressInArea(page, /^Bid Begär in Preference/)
        await expect(page.locator('.seat.right .name')).toHaveText(LongNames[0])
        await expectClearCentre()
    })

    test('keeps a long name inside its column of the hand summary', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 })
        await createGame(page, LongNames)
        await winBegar(page)
        await pressInArea(page, /^Keep my hand/)
        await area(page).getByRole('button', { name: 'Surrender' }).click()
        await page
            .getByRole('dialog', { name: 'Surrender' })
            .getByRole('button', { name: 'Surrender' })
            .click()
        await expect(page.locator('.summary')).toBeVisible()
        for (const size of PhoneSizes) {
            await page.setViewportSize(size)
            await expect(page.locator('.table.portrait')).toBeVisible()
            const outside = await page
                .locator('.summary thead th[scope="col"]')
                .evaluateAll((columns) =>
                    columns.flatMap((column) => {
                        const range = document.createRange()
                        range.selectNodeContents(column)
                        const name = range.getBoundingClientRect()
                        const box = column.getBoundingClientRect()
                        return name.left < box.left - 0.5 || name.right > box.right + 0.5
                            ? [column.textContent]
                            : []
                    })
                )
            expect.soft(outside, `at ${size.width}x${size.height}`).toEqual([])
        }
    })

    test('keeps every seat as tall when play starts', async ({ page }) => {
        const rows = () =>
            page
                .locator('.table .facts')
                .evaluateAll((facts) =>
                    facts.map((row) => (row instanceof HTMLElement ? row.offsetHeight : 0))
                )
        await openScenario(page, 'Buy again')
        await expect(page.locator('.table .facts')).toHaveCount(3)
        await expect(page.locator('.table .won')).toHaveCount(0)
        const before = await rows()
        await pressInArea(page, /^Play$/)
        for (const player of ['Björn', 'Cecilia']) {
            await expect(page.locator('.me .plate .name')).toHaveText(player)
            await pressInArea(page, /^Keep my hand/)
        }
        await expect(page.locator('.table .won')).toHaveCount(3)
        expect(await rows()).toEqual(before)
    })

    test('shows a hand’s whole summary on a short phone, the stock in one row', async ({
        page
    }) => {
        await page.setViewportSize({ width: 360, height: 640 })
        await openScenario(page, 'Ouverte royale')
        await area(page).getByRole('button', { name: 'Surrender' }).click()
        await page
            .getByRole('dialog', { name: 'Surrender' })
            .getByRole('button', { name: 'Surrender' })
            .click()
        const summary = page.locator('.summary')
        await expect(summary.locator('.stock .card')).toHaveCount(13)
        const tops = await summary
            .locator('.stock .card')
            .evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().top))
        expect(new Set(tops.map(Math.round)).size).toBe(1)
        expect(await summary.evaluate((node) => node.scrollHeight - node.clientHeight)).toBe(0)
        // The zoom controls give way to it, and return once it is closed.
        await expect(page.getByRole('button', { name: 'Zoom in' })).toHaveCount(0)
        await summary.locator('.close').click()
        await expect(page.getByRole('button', { name: 'Zoom in' })).toBeVisible()
    })
})

test('adds up to zero on every line of the score sheet, to the pool shared out at the end', async ({
    page
}) => {
    await openScenario(page, 'Last deal')
    const sheet = page.getByLabel('Score sheet')
    await expect(sheet).toContainText('In the pool: 48 pinnar (6 betar)')
    // The virapulla on the table holds as many, in the three players' colours.
    const chips = page.locator('.pool .chip rect')
    await expect(chips).toHaveCount(6)
    const colors = await chips.evaluateAll((all) => all.map((chip) => chip.getAttribute('fill')))
    expect(new Set(colors).size).toBe(3)
    // Each hand says what its trumps were worth, by that hand's own Preference.
    await expect(sheet.locator('tbody .how').first()).toHaveText(
        /^(Common|Second|Preference) · Codille$/
    )
    // What each hand did carries its sign; a total only when it is a debt.
    await expect(sheet.locator('tbody tr').first().locator('td').last()).toHaveText('+16')
    await expect(sheet.locator('tfoot tr').first()).toHaveText(/Total\s*0\s*−16\s*−32\s*48/)
    // On my turn the action area names the card played before it, drawn as the history draws it.
    const played = area(page).locator('.played')
    await expect(played).toHaveText(/^Cecilia played 7/)
    await expect(played.getByRole('img', { name: '7 of spades' })).toBeVisible()
    await page.locator('button.card.selectable').first().dblclick()
    await expect(sheet).toContainText('Pool shared out')
    const sums = await sheet.locator('tr:not(.note)').evaluateAll((rows) =>
        rows.slice(1).map((row) =>
            [...row.querySelectorAll('td')]
                .slice(-4)
                .map((cell) => Number(cell.textContent?.trim().replace('−', '-')))
                .reduce((sum, value) => sum + value, 0)
        )
    )
    expect(sums).toEqual(sums.map(() => 0))
    // Six hands, the pool shared out, and the total.
    expect(sums).toHaveLength(8)
    await sheet.screenshot({ path: test.info().outputPath('sheet.png') })
})

test('deals the classic pack when a player chooses it, faces and backs, and the minimalist one again', async ({
    page
}) => {
    await openScenario(page, 'Declarers exchange')
    const faces = page.locator('.hand .card .face')
    await expect(faces).toHaveCount(13)
    await expect(faces.locator('img')).toHaveCount(0)
    await page.locator('.header').getByRole('button', { name: 'Settings' }).click()
    const settings = page.getByRole('dialog', { name: 'Settings' })
    await settings.getByLabel('Classic, 1894').check()
    await expect(faces.locator('img')).toHaveCount(13)
    await expect
        .poll(() =>
            page
                .locator('.card .face img, .back .face.classic img')
                .evaluateAll((images) =>
                    images.every(
                        (image) => image instanceof HTMLImageElement && image.naturalWidth === 300
                    )
                )
        )
        .toBe(true)
    await expect(page.locator('.back .face:not(.classic)')).toHaveCount(0)
    // Cards keep their names and can be chosen as before.
    const card = page.locator('.hand .card').first()
    await expect(card).toHaveAccessibleName(/ of (clubs|diamonds|hearts|spades)$/)
    await settings.getByLabel('Minimalist').check()
    await expect(faces.locator('img')).toHaveCount(0)
    // The minimalist card's large suit sign stands in its middle.
    const offCentre = await faces.first().evaluate((face) => {
        const pip = face.querySelector('.pip')?.getBoundingClientRect()
        const box = face.getBoundingClientRect()
        return pip
            ? Math.hypot(
                  pip.x + pip.width / 2 - box.x - box.width / 2,
                  pip.y + pip.height / 2 - box.y - box.height / 2
              )
            : Infinity
    })
    expect(offCentre).toBeLessThan(0.5)
})

const caption = (page: Page) => page.locator('.trick .caption')

async function setKeepTricks(page: Page) {
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByLabel('Don’t clear tricks').check()
    await page.keyboard.press('Escape')
}

const historyButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function playFirstCard(page: Page) {
    const card = page.locator('.hand .card.selectable').first()
    await card.click()
    await card.click()
}

// Each card that flies over the table until it rests: its name, how long it was drawn, and how far
// from a pile of won tricks it was last seen.
function flownCards(page: Page) {
    return page.locator('.table').evaluate(
        (table) =>
            new Promise<{ card: string; seconds: number; fromPile: number }[]>((resolve) => {
                const seen = new Map<string, { from: number; to: number; fromPile: number }>()
                const start = performance.now()
                const middle = (element: Element) => {
                    const box = element.getBoundingClientRect()
                    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
                }
                const sample = () => {
                    const now = performance.now()
                    const piles = [...table.querySelectorAll('.pile')].map(middle)
                    for (const flying of table.querySelectorAll('.flights .flying')) {
                        const card =
                            flying.querySelector('[title]')?.getAttribute('title') ?? 'back'
                        const at = middle(flying)
                        const fromPile = Math.min(
                            ...piles.map((pile) => Math.hypot(pile.x - at.x, pile.y - at.y))
                        )
                        seen.set(card, { from: seen.get(card)?.from ?? now, to: now, fromPile })
                    }
                    if (now - start < 1500) {
                        requestAnimationFrame(sample)
                        return
                    }
                    resolve(
                        [...seen].map(([card, { from, to, fromPile }]) => ({
                            card,
                            seconds: (to - from) / 1000,
                            fromPile
                        }))
                    )
                }
                sample()
            })
    )
}

const trickTitles = (page: Page) =>
    page
        .locator('.trick .card')
        .evaluateAll((cards) => cards.map((card) => card.getAttribute('title') ?? ''))

// A step is done within 200ms, give or take a few frames of a slow machine.
const StepBudget = 0.3

async function expectTrickPiled(flown: ReturnType<typeof flownCards>, onTable: string[]) {
    const cards = await flown
    expect(cards).toHaveLength(3)
    expect(cards.map(({ card }) => card)).toEqual(expect.arrayContaining(onTable))
    for (const { seconds, fromPile } of cards) {
        expect(seconds).toBeLessThan(StepBudget)
        expect(fromPile).toBeLessThan(40)
    }
}

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test.describe(`won tricks left on the table, motion preference ${reducedMotion}`, () => {
        test.use({ contextOptions: { reducedMotion } })

        test('names the winner again after history goes from one won trick to another', async ({
            page
        }) => {
            await openScenario(page, 'Early end')
            await setKeepTricks(page)
            await expect(caption(page)).toHaveCSS('opacity', '1')
            const current = await caption(page).textContent()
            for (let turn = 0; turn < 3; turn++) {
                await historyButton(page, 'go to my previous turn').click()
                await page.waitForTimeout(400)
            }
            await historyButton(page, 'go to current').click()
            await page.waitForTimeout(600)
            await expect(caption(page)).toHaveText(current ?? '')
            await expect(caption(page)).toHaveCSS('opacity', '1')
            await expect(page.locator('.trick .ring')).toHaveCSS('opacity', '1')
        })
    })

    test.describe(`won tricks cleared, motion preference ${reducedMotion}`, () => {
        test.use({ contextOptions: { reducedMotion } })

        test('flies all three cards to the winner’s pile when history completes a trick', async ({
            page
        }) => {
            await openScenario(page, 'Early end')
            await historyButton(page, 'step backwards').click()
            await expect(page.locator('.trick .card')).toHaveCount(2)
            await page.waitForTimeout(400)
            const onTable = await trickTitles(page)
            const flown = flownCards(page)
            await historyButton(page, 'step forwards').click()
            await expectTrickPiled(flown, onTable)
            await expect(page.locator('.trick .card')).toHaveCount(0)
            await expect(page.locator('.flights .flying')).toHaveCount(0)
        })

        test('leaves the table as the step does when “Don’t clear tricks” is turned on during it', async ({
            page
        }) => {
            await openScenario(page, 'Early end')
            await historyButton(page, 'step backwards').click()
            await expect(page.locator('.trick .card')).toHaveCount(2)
            await page.waitForTimeout(400)
            const counts = await keepTricksInFlight(page, '[aria-label="step forwards"]')
            expect(counts).toEqual([0])
            await expectWonTrickInView(page)
        })
    })
}

async function leadAfterOpponentsBuy(page: Page) {
    await openScenario(page, 'Buy again')
    await area(page)
        .locator('button', { hasText: /^Play$/ })
        .click()
    for (const player of ['Björn', 'Cecilia']) {
        await expect(page.locator('.me .plate .name')).toHaveText(player)
        await area(page).locator('button', { hasText: 'Keep my hand' }).click()
    }
}

async function expectWonTrickInView(page: Page) {
    await expect(page.locator('.trick .card')).toHaveCount(3)
    const drawn = await page.locator('.trick .fly').evaluateAll((cards) =>
        cards.map((card) => {
            const { opacity, transform } = getComputedStyle(card)
            return { opacity, transform }
        })
    )
    expect(drawn).toEqual(Array(3).fill({ opacity: '1', transform: 'none' }))
    await expect(caption(page)).toHaveCSS('opacity', '1')
    await expect(page.locator('.trick .ring')).toHaveCSS('opacity', '1')
}

// The fewest cards drawn in the trick at any moment of the next `ms`.
const fewestInTrick = (page: Page, ms: number) =>
    page.locator('.trick').evaluate(
        (trick, ms) =>
            new Promise<number>((resolve) => {
                const start = performance.now()
                let fewest = Infinity
                const sample = () => {
                    fewest = Math.min(fewest, trick.querySelectorAll('.card').length)
                    if (performance.now() - start < ms) {
                        requestAnimationFrame(sample)
                    } else {
                        resolve(fewest)
                    }
                }
                sample()
            }),
        ms
    )

// Clicks `trigger` and turns on "Don't clear tricks" once cards are flying; the numbers of cards
// then drawn in the trick while they fly.
const keepTricksInFlight = (page: Page, trigger: string) =>
    page.evaluate(
        (trigger) =>
            new Promise<number[]>((resolve) => {
                const setting = [...document.querySelectorAll('label')]
                    .find((label) => label.textContent?.includes('Don’t clear tricks'))
                    ?.querySelector('input')
                const counts = new Set<number>()
                let turnedOn = false
                const sample = () => {
                    const flying = document.querySelector('.flights .flying') !== null
                    if (turnedOn && !flying) {
                        resolve([...counts])
                        return
                    }
                    if (turnedOn) {
                        counts.add(document.querySelectorAll('.trick .card').length)
                    } else if (flying) {
                        setting?.click()
                        turnedOn = true
                    }
                    requestAnimationFrame(sample)
                }
                document.querySelector<HTMLElement>(trigger)?.click()
                sample()
            }),
        trigger
    )

test('keeps a won trick in view when “Don’t clear tricks” is turned on while it is cleared', async ({
    page
}) => {
    await leadAfterOpponentsBuy(page)
    for (let count = 1; count <= 2; count++) {
        await playFirstCard(page)
        await expect(page.locator('.trick .card')).toHaveCount(count)
        await page.waitForTimeout(700)
    }
    await playFirstCard(page)
    await expect(caption(page)).toHaveCSS('opacity', '1')
    await page.waitForTimeout(300)
    // Until the trick has gone to its pile and the state has changed.
    const fewest = fewestInTrick(page, 3000)
    await setKeepTricks(page)
    expect(await fewest).toBe(3)
    await expectWonTrickInView(page)
})

test.describe('with reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } })

    test('flies all three cards to the winner’s pile when a played card completes a trick', async ({
        page
    }) => {
        await leadAfterOpponentsBuy(page)
        for (let count = 1; count <= 2; count++) {
            await playFirstCard(page)
            await expect(page.locator('.trick .card')).toHaveCount(count)
            await page.waitForTimeout(400)
        }
        const onTable = await trickTitles(page)
        const flown = flownCards(page)
        await playFirstCard(page)
        await expectTrickPiled(flown, onTable)
        await expect(page.locator('.trick .card')).toHaveCount(0)
    })

    test('keeps a won trick in view when “Don’t clear tricks” is turned on as it goes', async ({
        page
    }) => {
        await leadAfterOpponentsBuy(page)
        for (let count = 1; count <= 2; count++) {
            await playFirstCard(page)
            await expect(page.locator('.trick .card')).toHaveCount(count)
            await page.waitForTimeout(400)
        }
        await page.locator('.hand .card.selectable').first().click()
        expect(await keepTricksInFlight(page, '.hand .card.selectable')).toEqual([0])
        await expectWonTrickInView(page)
    })
})

type CardPlace = 'flying' | 'hand' | 'discards' | 'turned' | 'trick'
type FilmFrame = {
    ms: number
    // Where each named card is drawn, by its full name.
    cards: Record<string, { place: CardPlace; x: number; y: number }[]>
    // Card backs in view: in the stock's pile, in the other players' hands, and in flight.
    stockBacks: number
    seatBacks: number
    flyingBacks: number
}
type Film = {
    frames: FilmFrame[]
    // For each card or packet that flew: how long it was in view before it set off, and out of view
    // after it was first seen, until it was taken away.
    flights: { waited: number; hidden: number }[]
}

// Films the table, frame by frame, while `act` moves cards, until they have been at rest a moment.
async function filmCards(page: Page, act: () => Promise<void>): Promise<Film> {
    const film = page.locator('.table').evaluate(
        (table) =>
            new Promise<Film>((resolve) => {
                const places: [string, CardPlace][] = [
                    ['.flights', 'flying'],
                    ['.hand', 'hand'],
                    ['.discards', 'discards'],
                    ['.turned', 'turned'],
                    ['.trick', 'trick']
                ]
                const inView = (element: Element) => {
                    let opacity = 1
                    for (
                        let node: Element | null = element;
                        node && node !== table;
                        node = node.parentElement
                    ) {
                        opacity *= Number(getComputedStyle(node).opacity)
                    }
                    return opacity > 0.5
                }
                // In board pixels from the board's foot: it is scaled to the room it has, and on
                // phones a change of height moves its top.
                const middle = (element: Element) => {
                    const board = table.getBoundingClientRect()
                    const scale =
                        board.width / (table instanceof HTMLElement ? table.offsetWidth : 1)
                    const box = element.getBoundingClientRect()
                    return {
                        x: (box.x + box.width / 2 - board.x) / scale,
                        y: (box.y + box.height / 2 - board.bottom) / scale
                    }
                }
                const frames: FilmFrame[] = []
                const flights = new Map<
                    Element,
                    {
                        from: { x: number; y: number }
                        left: boolean
                        waited: number
                        hidden: number
                    }
                >()
                const start = performance.now()
                let last = start
                let restingSince: number | undefined
                let moved = false
                const busy = () =>
                    table.closest('.vira-table')?.getAttribute('aria-busy') === 'true'
                const sample = () => {
                    const now = performance.now()
                    const cards: FilmFrame['cards'] = {}
                    for (const [selector, place] of places) {
                        for (const card of table.querySelectorAll(`${selector} .card`)) {
                            if (inView(card)) {
                                const name = card.getAttribute('aria-label') ?? ''
                                cards[name] = [...(cards[name] ?? []), { place, ...middle(card) }]
                            }
                        }
                    }
                    const flying = [...table.querySelectorAll('.flights .flying')]
                    for (const card of flying) {
                        const at = middle(card)
                        const flight = flights.get(card)
                        if (!flight) {
                            if (inView(card)) {
                                flights.set(card, { from: at, left: false, waited: 0, hidden: 0 })
                            }
                            continue
                        }
                        flight.left ||= Math.hypot(at.x - flight.from.x, at.y - flight.from.y) > 1
                        flight.waited += flight.left ? 0 : now - last
                        flight.hidden += inView(card) ? 0 : now - last
                    }
                    const backs = (selector: string) =>
                        [...table.querySelectorAll(selector)].filter(inView).length
                    frames.push({
                        ms: now - start,
                        cards,
                        stockBacks: backs('.stock .pile > .back'),
                        seatBacks: backs('.backs > .back'),
                        flyingBacks: backs('.flights .packet-back')
                    })
                    last = now
                    const moving =
                        flying.length > 0 ||
                        JSON.stringify(cards) !== JSON.stringify(frames.at(-2)?.cards ?? cards)
                    moved ||= flying.length > 0 || busy()
                    if (moving || busy() || !moved) {
                        restingSince = undefined
                    } else {
                        restingSince ??= now
                    }
                    if (
                        (restingSince !== undefined && now - restingSince > 300) ||
                        now - start > 10_000
                    ) {
                        resolve({
                            frames,
                            flights: [...flights.values()].map(({ waited, hidden }) => ({
                                waited,
                                hidden
                            }))
                        })
                        return
                    }
                    requestAnimationFrame(sample)
                }
                sample()
            })
    )
    await act()
    return film
}

// The cards drawn in two places in one frame.
function cardsSeenTwice({ frames }: Film): string[] {
    const twice = frames.flatMap(({ cards }) =>
        Object.entries(cards)
            .filter(([, places]) => places.length > 1)
            .map(([name, places]) => `${name}: ${places.map(({ place }) => place).join(', ')}`)
    )
    return [...new Set(twice)]
}

// The cards in view at the end that went out of view after they were first seen.
function cardsThatVanished({ frames }: Film): string[] {
    return Object.keys(frames.at(-1)?.cards ?? {}).filter((name) => {
        const first = frames.findIndex(({ cards }) => cards[name] !== undefined)
        return frames.slice(first).some(({ cards }) => cards[name] === undefined)
    })
}

// A flight is seen to move within this many milliseconds of coming into view, on a slow machine.
const SetOffBudget = 150

function expectFlightsToSetOffAtOnce({ flights }: Film) {
    expect(flights.length).toBeGreaterThan(0)
    expect.soft(Math.max(...flights.map(({ waited }) => waited))).toBeLessThan(SetOffBudget)
}

async function markCards(page: Page, count: number) {
    for (let marked = 0; marked < count; marked++) {
        await page
            .locator('.hand .slot:has(.selectable:not(.marked))')
            .first()
            .click({ position: { x: 7, y: 30 } })
    }
    await expect(page.locator('.hand .card.marked')).toHaveCount(count)
    const names = await page
        .locator('.hand .card.marked')
        .evaluateAll((cards) => cards.map((card) => card.getAttribute('aria-label') ?? ''))
    // The last card marked rises to its full height once the pointer has left it.
    await page.mouse.move(5, 5)
    await page.waitForTimeout(250)
    return names
}

const pressInArea = (page: Page, name: RegExp) =>
    area(page).locator('button', { hasText: name }).click()

const myDiscards = (page: Page) => page.locator('[aria-label="Your discards"] .card')

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test.describe(`cards changing hands, motion preference ${reducedMotion}`, () => {
        test.use({ contextOptions: { reducedMotion } })

        test('shows each exchanged card once, from my hand to its place among my discards', async ({
            page
        }) => {
            await openScenario(page, 'Declarers exchange')
            const marked = await markCards(page, 8)
            const film = await filmCards(page, () => pressInArea(page, /^Exchange 8 cards/))
            await expect(myDiscards(page)).toHaveCount(8)
            expect.soft(cardsSeenTwice(film)).toEqual([])
            expect.soft(cardsThatVanished(film)).toEqual([])
            expectFlightsToSetOffAtOnce(film)
            for (const name of marked) {
                const sightings = film.frames.flatMap(({ cards }) => cards[name] ?? [])
                const setOff = sightings.findIndex(({ place }) => place === 'flying')
                const [held, flown] = [sightings[setOff - 1], sightings[setOff]]
                // It sets off from where it stood, raised, and stays where it landed.
                if (reducedMotion === 'no-preference') {
                    expect(Math.abs((flown?.y ?? 0) - (held?.y ?? Infinity))).toBeLessThan(4)
                }
                const landed = sightings.filter(({ place }) => place === 'discards')
                const end = landed.at(-1)
                expect(end).toBeDefined()
                for (const { x, y } of landed) {
                    expect(Math.hypot(x - (end?.x ?? 0), y - (end?.y ?? 0))).toBeLessThan(1)
                }
            }
        })

        test('shows each card once as thirteen are discarded', async ({ page }) => {
            await openScenario(page, 'Vira with 26 cards')
            await markCards(page, 13)
            const film = await filmCards(page, () => pressInArea(page, /^Discard 13 cards/))
            await expect(myDiscards(page)).toHaveCount(13)
            expect.soft(cardsSeenTwice(film)).toEqual([])
            expect.soft(cardsThatVanished(film)).toEqual([])
            expectFlightsToSetOffAtOnce(film)
        })

        test('shows each card once as a discard is undone', async ({ page }) => {
            await openScenario(page, 'Vira with 26 cards')
            await markCards(page, 13)
            await pressInArea(page, /^Discard 13 cards/)
            await expect(area(page)).toContainText('Choose trumps')
            await expect(myDiscards(page)).toHaveCount(13)
            const film = await filmCards(page, () =>
                page.locator('.header').getByRole('button', { name: 'Undo', exact: true }).click()
            )
            await expect(page.locator('.hand .slot')).toHaveCount(26)
            await expect(myDiscards(page)).toHaveCount(0)
            expect.soft(cardsSeenTwice(film)).toEqual([])
            expect.soft(cardsThatVanished(film)).toEqual([])
        })

        test('shows each card once as history steps back and forward over an exchange', async ({
            page
        }) => {
            await openScenario(page, 'Declarers exchange')
            await markCards(page, 8)
            await pressInArea(page, /^Exchange 8 cards/)
            await expect(myDiscards(page)).toHaveCount(8)
            await expect(area(page)).toContainText('Exchange again')
            const back = await filmCards(page, () => historyButton(page, 'step backwards').click())
            const forward = await filmCards(page, () =>
                historyButton(page, 'step forwards').click()
            )
            for (const film of [back, forward]) {
                expect.soft(cardsSeenTwice(film)).toEqual([])
                expect.soft(cardsThatVanished(film)).toEqual([])
                expectFlightsToSetOffAtOnce(film)
            }
            await expect(page.locator('.hand .slot')).toHaveCount(13)
        })

        test('shows each card once as history replays an exchange', async ({ page }) => {
            await openScenario(page, 'Declarers exchange')
            await markCards(page, 8)
            await pressInArea(page, /^Exchange 8 cards/)
            await expect(area(page)).toContainText('Exchange again')
            await historyButton(page, 'step backwards').click()
            await page.waitForTimeout(500)
            const film = await filmCards(page, () =>
                historyButton(page, 'step forwards').click({ modifiers: ['Shift'] })
            )
            expect.soft(cardsSeenTwice(film)).toEqual([])
            expect.soft(cardsThatVanished(film)).toEqual([])
            expectFlightsToSetOffAtOnce(film)
        })

        test('shows each card turned up for trumps once as it is drawn', async ({ page }) => {
            await openScenario(page, 'Vingel')
            await pressInArea(page, /Spades/)
            await markCards(page, 3)
            const film = await filmCards(page, () => pressInArea(page, /^Exchange 3 cards/))
            await expect(page.locator('.hand [data-card="hearts-9"]')).toHaveCount(1)
            expect(film.frames[0]?.cards['9 of hearts']?.[0]?.place).toBe('turned')
            expect.soft(cardsSeenTwice(film)).toEqual([])
            expect.soft(cardsThatVanished(film)).toEqual([])
            expectFlightsToSetOffAtOnce(film)
        })

        test('takes the stock off its pile as it goes to the hand', async ({ page }) => {
            await openScenario(page, 'Gask keeping')
            for (const card of ['hearts-A', 'hearts-K']) {
                await page
                    .locator(`.hand [data-card="${card}"]`)
                    .click({ position: { x: 6, y: 30 } })
            }
            const film = await filmCards(page, () => pressInArea(page, /^Keep 2 cards/))
            await expect(page.locator('.hand .slot')).toHaveCount(15)
            expect.soft(cardsSeenTwice(film)).toEqual([])
            expectFlightsToSetOffAtOnce(film)
            const inHandAtFirst = Object.keys(film.frames[0]?.cards ?? {})
            const stockFlying = film.frames.filter(
                ({ cards, flyingBacks }) =>
                    flyingBacks > 0 ||
                    Object.entries(cards).some(
                        ([name, places]) =>
                            !inHandAtFirst.includes(name) &&
                            places.some(({ place }) => place === 'flying')
                    )
            )
            expect(stockFlying.length).toBeGreaterThan(0)
            expect(Math.max(...stockFlying.map(({ stockBacks }) => stockBacks))).toBe(0)
        })

        test('shows each card once as a gask 0 discards the whole hand for the stock', async ({
            page
        }) => {
            await createGame(page)
            await bidMenu(page)
                .getByRole('button', { name: /^Gask 0:/ })
                .click()
            await pressInArea(page, /^Bid Gask 0/)
            for (const player of ['Cora', 'Developer']) {
                await expect(page.locator('.me .plate .name')).toHaveText(player)
                await pressInArea(page, /^Pass$/)
            }
            await expect(page.locator('.me .plate .name')).toHaveText('Bert')
            const film = await filmCards(page, () => pressInArea(page, /^Keep Gask 0/))
            await expect(myDiscards(page)).toHaveCount(13)
            expect.soft(cardsSeenTwice(film)).toEqual([])
            expect.soft(cardsThatVanished(film)).toEqual([])
            expectFlightsToSetOffAtOnce(film)
        })
    })
}

// Keeps the table in one player's view, as in a hosted game, whoever is to act.
async function viewAs(page: Page, player: string) {
    await page.locator('#harness-options').click()
    await page.getByText('Protected mode', { exact: true }).click()
    await page.getByLabel('Protected view').selectOption({ label: player })
    await expect(page.locator('.me .plate .name')).toHaveText(player)
}

test('shows another player’s exchange with no more backs than there are cards', async ({
    page
}) => {
    await openScenario(page, 'Declarers exchange')
    await markCards(page, 8)
    await pressInArea(page, /^Exchange 8 cards/)
    await expect(area(page)).toContainText('Exchange again')
    await viewAs(page, 'Björn')
    await historyButton(page, 'step backwards').click()
    await page.waitForTimeout(500)
    const film = await filmCards(page, () =>
        historyButton(page, 'step forwards').click({ modifiers: ['Shift'] })
    )
    expectFlightsToSetOffAtOnce(film)
    const handBacks = film.frames.map(({ seatBacks, flyingBacks }) => seatBacks + flyingBacks)
    expect(Math.max(...handBacks)).toBe(26)
    // Each card that comes from the stock stays in Anna's hand.
    const fewest = handBacks.indexOf(Math.min(...handBacks))
    const returning = handBacks.slice(fewest)
    expect(returning).toEqual(returning.toSorted((a, b) => a - b))
})

test('keeps each packet dealt in view, from the dealer to its player’s hand', async ({ page }) => {
    await openScenario(page, 'Petite misar last card')
    const film = await filmCards(page, () => playFirstCard(page))
    await expect(page.locator('.header')).toContainText('Hand 2/9')
    expect(film.flights).toHaveLength(12)
    expectFlightsToSetOffAtOnce(film)
    expect(film.flights.map(({ hidden }) => hidden)).toEqual(Array(12).fill(0))
})

async function filmPlayedCard(page: Page) {
    const card = page.locator('.hand .card.selectable').first()
    await card.click()
    // It rises to its full height once the pointer has left it.
    await page.mouse.move(5, 5)
    await page.waitForTimeout(250)
    const raised = page.locator('.hand .card.chosen')
    const name = (await raised.getAttribute('aria-label')) ?? ''
    // Pressed without the pointer, which would lower the raised card as it passed over it.
    const film = await filmCards(page, () =>
        raised.evaluate((element: HTMLElement) => element.click())
    )
    return { name, film }
}

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test.describe(`my own card taken back, motion preference ${reducedMotion}`, () => {
        test.use({ contextOptions: { reducedMotion } })

        test('stays in view from the trick to my hand', async ({ page }) => {
            await leadAfterOpponentsBuy(page)
            const leader = (await page.locator('.me .plate .name').textContent()) ?? ''
            const takeBack = {
                Undo: page.locator('.header').getByRole('button', { name: 'Undo', exact: true }),
                history: historyButton(page, 'step backwards')
            }
            const { name } = await filmPlayedCard(page)
            await viewAs(page, leader)
            await page.keyboard.press('Escape')
            for (const [way, button] of Object.entries(takeBack).toReversed()) {
                await expect(page.locator('.vira-table')).toHaveAttribute('aria-busy', 'false')
                await expect(page.locator('.trick .card')).toHaveCount(1)
                const film = await filmCards(page, () => button.click())
                const places = film.frames.map(({ cards }) =>
                    (cards[name] ?? []).map(({ place }) => place).join()
                )
                expect
                    .soft(
                        places.filter((place, index) => place !== places[index - 1]),
                        way
                    )
                    .toEqual(['trick', 'flying', 'hand'])
                if (way === 'history') {
                    await historyButton(page, 'go to current').click()
                    await expect(page.locator('.trick .card')).toHaveCount(1)
                }
            }
        })
    })
}

// Three cards to the first trick, and the lead to the second.
const FirstLeads = 4

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    for (const keep of [true, false]) {
        test.describe(`played cards, “Don’t clear tricks” ${keep ? 'on' : 'off'}, motion preference ${reducedMotion}`, () => {
            test.use({ contextOptions: { reducedMotion } })

            test('shows each card played once, from where it stood raised to the trick', async ({
                page
            }) => {
                await leadAfterOpponentsBuy(page)
                if (keep) {
                    await setKeepTricks(page)
                }
                for (let count = 1; count <= FirstLeads; count++) {
                    const { name, film } = await filmPlayedCard(page)
                    expect.soft(cardsSeenTwice(film), `card ${count}`).toEqual([])
                    expect.soft(cardsThatVanished(film), `card ${count}`).not.toContain(name)
                    const sightings = film.frames.flatMap(({ cards }) => cards[name] ?? [])
                    const setOff = sightings.findIndex(({ place }) => place !== 'hand')
                    expect(setOff).toBeGreaterThan(0)
                    // Up the table from its raised place, never dropping back to the row first.
                    expect
                        .soft(sightings[setOff]?.y ?? 0, `card ${count}`)
                        .toBeLessThan((sightings[setOff - 1]?.y ?? 0) + 1)
                }
                await expect(page.locator('.trick .card')).toHaveCount(1)
            })

            test('shows each card once as history steps over the cards played and replays them', async ({
                page
            }) => {
                await leadAfterOpponentsBuy(page)
                if (keep) {
                    await setKeepTricks(page)
                }
                for (let count = 1; count <= FirstLeads; count++) {
                    await filmPlayedCard(page)
                }
                const steps = [
                    ...Array(FirstLeads).fill(['step backwards', []]),
                    ...Array(FirstLeads).fill(['step forwards', []]),
                    ...Array(FirstLeads).fill(['step backwards', []]),
                    ...Array(FirstLeads).fill(['step forwards', ['Shift']])
                ]
                for (const [index, [name, modifiers]] of steps.entries()) {
                    const film = await filmCards(page, () =>
                        historyButton(page, name).click({ modifiers })
                    )
                    expect
                        .soft(cardsSeenTwice(film), `step ${index + 1}: ${name} ${modifiers}`)
                        .toEqual([])
                }
            })

            test('keeps each card taken back in view until it is in the hand again', async ({
                page
            }) => {
                await leadAfterOpponentsBuy(page)
                if (keep) {
                    await setKeepTricks(page)
                }
                const played: string[] = []
                const playCards = async () => {
                    played.length = 0
                    for (let count = 1; count <= FirstLeads; count++) {
                        played.push((await filmPlayedCard(page)).name)
                    }
                }
                const takeBack = async (way: string, button: Locator) => {
                    for (const name of played.toReversed()) {
                        const film = await filmCards(page, () => button.click())
                        const last = film.frames.at(-1)?.cards[name] ?? []
                        expect
                            .soft(
                                last.map(({ place }) => place),
                                `${way}: ${name}`
                            )
                            .toEqual(['hand'])
                        expect.soft(cardsThatVanished(film), `${way}: ${name}`).toEqual([])
                        expect.soft(cardsSeenTwice(film), `${way}: ${name}`).toEqual([])
                    }
                }
                await playCards()
                await takeBack(
                    'Undo',
                    page.locator('.header').getByRole('button', { name: 'Undo', exact: true })
                )
                await playCards()
                await takeBack('history', historyButton(page, 'step backwards'))
            })
        })
    }
}
