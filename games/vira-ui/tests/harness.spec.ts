import { expect, test, type Page } from '@playwright/test'

// Plays through a hand in the dev harness, where one person takes every seat in turn.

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
    await expect(page.locator('.action-area')).toContainText('open the bidding')
}

const area = (page: Page) => page.locator('.action-area')
// The bid menu, open at the start of a turn to bid.
const bidMenu = (page: Page) => page.getByRole('dialog', { name: 'Bids' })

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
    await area(page).locator('button', { hasText: 'Surrender' }).click()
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
    await expect(area(page)).toContainText('Play a card')
    const card = page.locator('.hand .card.selectable').first()
    await card.click()
    await card.click()
    await expect(page.locator('.trick .card')).toHaveCount(1)
    await expect(page.locator('.panel.active .player')).toHaveText('Cora')
})

test('shows a player their own discards only until play starts, and nobody else ever', async ({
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
    await expect(area(page)).toContainText('Play a card')
    await expect(page.locator('.me .plate .name')).toHaveText('Bert')
    await expect(discards).toHaveCount(0)
    await expect(exchange.locator('.card')).toHaveCount(0)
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
    await expect(area(page)).toContainText('Björn bid 7-spel. You may hold it')
    await bidMenu(page)
        .getByRole('button', { name: /^Hold\. 7-spel:/ })
        .click()
    await area(page).locator('button', { hasText: 'Bid 7-spel' }).click()
    await expect(area(page)).toContainText('Anna bid 7-spel. Choose a higher bid')
    await expect(area(page)).not.toContainText('hold')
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
    await expect(area(page)).toContainText('Play Solo 8 in Preference, hearts trumps')
    await expect(bidMenu(page)).toHaveCount(0)
})

test('names trumps among the turned cards, and draws them first', async ({ page }) => {
    await openScenario(page, 'Vingel')
    await expect(area(page)).toContainText('Name trumps from the cards turned up for Vingel 6')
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
    await expect(area(page)).toContainText('Play Vingel 6, spades trumps')
    await expect(page.locator('[aria-label="Turned up for trumps"]')).toHaveCount(0)
    await expect(page.locator('.hand [data-card="spades-K"]')).toHaveCount(1)
    await expect(page.locator('.hand [data-card="hearts-9"]')).toHaveCount(1)
})

test('turns again for new trumps after the first exchange', async ({ page }) => {
    await openScenario(page, 'Turning again')
    await expect(area(page)).toContainText('Or turn again, with no pinnar to pay')
    await area(page).locator('button', { hasText: 'Turn again' }).click()
    await expect(page.locator('.center [aria-label="Turned up for trumps"]')).toHaveCount(1)
    await expect(area(page)).toContainText('Choose at least 1 card')
})

test('makes a köpmisär declarer discard one more before the opponents buy', async ({ page }) => {
    await openScenario(page, 'Kopmisar')
    await expect(area(page)).toContainText('click 3 cards in your hand to discard')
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
    await expect(area(page)).toContainText('Play Köpmisär 3, or surrender?')
    await expect(area(page).locator('button', { hasText: 'Exchange again' })).toHaveCount(0)
    await expect(page.locator('.stock .count')).toHaveText('7')
})

test('shows the stakes of the contract being played', async ({ page }) => {
    await openScenario(page, 'Early end')
    const stakes = page.locator('.stakes')
    await expect(stakes).toContainText('7-spel: take 7 tricks or more')
    await expect(stakes).toContainText('1 pinne each (Preference trumps)')
    await expect(stakes).toContainText('Pool: won +1 bet, lost −1 bet, codille −2 betar')
})

test('shows a contract’s terms when its name is pointed at, and keeps them on a click', async ({
    page
}) => {
    await createGame(page)
    const terms = page.locator('[aria-label="Contract terms"]:popover-open')
    await bidMenu(page).locator('th.name button', { hasText: 'Vingel 7' }).hover()
    await expect(terms).toContainText('Vingel 7')
    await expect(terms).toContainText('The top 2 cards of the stock are turned face up')
    await expect(terms).toContainText('After a second turn: won 0 betar')
    await page.mouse.move(5, 5)
    await expect(terms).toHaveCount(0)
    // Named in the action area, the high bid shows its terms on a click, until Escape.
    const begar = bidMenu(page).getByRole('button', { name: /^Begär:/ })
    await begar.click()
    await begar.click()
    await expect(area(page)).toContainText('bid Begär')
    await area(page).locator('p button.contract', { hasText: 'Begär' }).click()
    await page.mouse.move(5, 5)
    await expect(terms).toContainText('Name trumps, exchange any number of cards')
    await page.keyboard.press('Escape')
    await expect(terms).toHaveCount(0)
})

test('lists every contract, lowest first, behind the header’s question mark', async ({ page }) => {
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

test('bids on a phone from a list of the bids open, lowest first', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openScenario(page, 'Gok thief pass')
    // Open at the start of the turn, from the first bid above the gök.
    const menu = page.getByRole('dialog', { name: 'Bids' })
    await expect(menu).toBeVisible()
    await expect(menu.locator('li').first()).toContainText('7 Turné 7')
    // A contract's name unfolds its terms.
    await menu.locator('button.name', { hasText: 'Köpmisär 1' }).click()
    await expect(menu).toContainText('Buy exactly 1 card, then discard 2 more')
    // Under Click and confirm the first tap picks, the second bids.
    const turne = menu.getByRole('button', { name: /^Turné 7:/ })
    await turne.click()
    await expect(turne).toHaveClass(/picked/)
    await expect(area(page).locator('p').first()).toHaveText(
        'Bid Turné 7? Tap it again, or press Bid.'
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
    await expect(area(page)).toContainText('Play Gask 1 as misär, or surrender?')
    await expect(page.locator('.stakes')).toContainText('Gask 1: take no trick with 12 cards')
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
    await expect(summary).toContainText('Björn played Gök')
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
