import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    armies,
    expectNoErrors,
    openScenario,
    panel,
    region,
    settle,
    special,
    tableOverrun,
    undoButton,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

// The player's own faction comes first, and holds the hand.
function myFaction(page: Page) {
    return page.getByTestId('pp-players').locator('.rug').first()
}

test('a campaign is planned on the map, a press at a time, and sent once', async ({ page }) => {
    await openScenario(page, 'Campaign')
    const before = await actionCount(page)
    await special(page, 'Campaign').first().click()
    const map = page.getByTestId('pp-map')
    await region(page, 'Herat').click()
    await expect(map.getByRole('img', { name: 'Russian armies in Herat: 3' })).toBeVisible()
    await panel(page).getByRole('button', { name: 'Fewer' }).click()
    await expect(map.getByRole('img', { name: 'Russian armies in Herat: 2' })).toBeVisible()

    await undoButton(page).click()
    await expect(map.getByRole('img', { name: 'Russian armies in Herat: 3' })).toBeVisible()
    expect(await actionCount(page)).toBe(before)

    // Units are eliminated on the map too, and nowhere else.
    await panel(page).getByRole('button', { name: 'British', exact: true }).click()
    await map.getByRole('button', { name: 'British armies in Herat: 1' }).click()
    await expect(map.getByRole('img', { name: 'Russian armies in Herat: 2' })).toBeVisible()
    await expect(panel(page).getByRole('button', { name: 'Carry out the campaign' })).toBeVisible()
    await undoButton(page).click()

    await panel(page).getByRole('button', { name: 'March', exact: true }).click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    expect(await armies(page, 'herat', 'russian')).toBe(3)
    await undoButton(page).click()
    await settle(page)
    expect(await armies(page, 'persia', 'russian')).toBe(3)
})

test('a second road is built on the connection that holds the first', async ({ page }) => {
    await openScenario(page, 'Building roads')
    const connection = page.getByRole('button', { name: 'Build between Persia–Herat' })
    const roads = () =>
        page.evaluate(
            () => window.ppSession.gameState.units.roads['persia-herat']?.['british'] ?? 0
        )
    await connection.click()
    await settle(page)
    expect(await roads()).toBe(1)
    await connection.click()
    await settle(page)
    expect(await roads()).toBe(2)
    await expect(connection).toHaveCount(0)
})

test('a card of the market is bought from its sheet, and Undo returns it', async ({ page }) => {
    await openScenario(page, 'Mid game')
    const before = await actionCount(page)
    await page.getByTestId('pp-market').getByRole('button', { name: 'Money Lenders' }).click()
    const sheet = page.getByRole('dialog', { name: 'Money Lenders' })
    await sheet.getByRole('button', { name: /^Buy/ }).click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    await expect(sheet).toHaveCount(0)
    await expect(myFaction(page).getByRole('button', { name: 'Money Lenders' })).toBeVisible()
    await undoButton(page).click()
    await settle(page)
    expect(await actionCount(page)).toBe(before)
})

test('a card is played from its sheet to either end of the tableau', async ({ page }) => {
    await openScenario(page, 'Mid game')
    const tableau = () =>
        page.evaluate(() =>
            window.ppSession.gameState
                .getPlayerState(window.ppSession.gameState.activePlayerIds[0])
                .tableau.map(({ cardId }) => cardId)
        )
    const before = await tableau()
    await myFaction(page).getByRole('button', { name: 'William Moorcroft' }).click()
    await page.getByRole('dialog').getByRole('button', { name: /left/ }).click()
    await settle(page)
    const after = await tableau()
    expect(after).toHaveLength(before.length + 1)
    expect(after.slice(1)).toEqual(before)
})

test('the player chooses which of two level market cards takes the last rupee', async ({
    page
}) => {
    await openScenario(page, 'Last rupee')
    const before = await actionCount(page)
    await special(page, 'Assassinate').first().click()
    await page
        .getByTestId('pp-ring')
        .getByRole('button', { name: /^Ghaem Magham Farahani/ })
        .click()
    const strike = panel(page).getByRole('button', { name: 'Assassinate and discard' })
    await expect(strike).toBeDisabled()
    await panel(page).getByRole('button', { name: 'Opium Fields' }).click()
    await expect(strike).toBeEnabled()
    await undoButton(page).click()
    await expect(strike).toBeDisabled()
    await panel(page).getByRole('button', { name: 'Army of the Indus' }).click()
    await strike.click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    const held = await page.evaluate(() =>
        window.ppSession.gameState.market.map((row) => row[4]?.rupees)
    )
    expect(held).toEqual([3, 2])
})

test('rupees leave a market card as they are taken, one a press', async ({ page }) => {
    await openScenario(page, 'Commerce')
    const before = await actionCount(page)
    await page
        .getByTestId('pp-ring')
        .getByRole('button', { name: /^Commerce with/ })
        .click()
    const market = page.getByTestId('pp-market')
    const card = market.locator('.tile', {
        has: page.getByRole('button', { name: /^Nomadic Warlord/ })
    })
    await expect(card).toContainText('Take 1')
    await card.getByRole('button').click()
    await expect(card.getByRole('img', { name: '3 rupees' })).toBeVisible()
    await expect(card).toContainText('Take 1 more')
    await card.getByRole('button').click()
    await expect(card.getByRole('img', { name: '2 rupees' })).toBeVisible()
    await undoButton(page).click()
    await expect(card.getByRole('img', { name: '3 rupees' })).toBeVisible()
    expect(await actionCount(page)).toBe(before)
    await panel(page).getByRole('button', { name: 'Take 1 rupee' }).click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    await expect(card.getByRole('img', { name: '3 rupees' })).toBeVisible()
})

test('with every cube in play, moving none is a button of its own', async ({ page }) => {
    await openScenario(page, 'No cubes left')
    const before = await actionCount(page)
    await expect(panel(page)).toContainText('Choose a cube to move to Transcaspian as a tribe')
    await expect(panel(page).locator('.choice', { hasText: 'Transcaspian' })).toHaveCount(0)
    // Only the cards that hold a cube are lit, and one of them is in view.
    const lit = page.getByTestId('pp-ring').locator('.pressable')
    await expect(lit).toHaveCount(2)
    await lit.filter({ hasText: 'Claude Wade' }).getByRole('button').first().click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    await undoButton(page).click()
    await settle(page)
    await panel(page).getByRole('button', { name: 'Leave them where they are' }).click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    // The card's Informants still ask for a spy.
    await expect(panel(page)).toContainText('as a spy')
})

test('a price named in a refusal is declined or accepted with one press', async ({ page }) => {
    await openScenario(page, 'Asked for a card')
    const before = await actionCount(page)
    await panel(page)
        .getByRole('button', { name: /^Offer to settle/ })
        .click()
    await settle(page)
    const accept = panel(page).getByRole('button', { name: 'Accept', exact: true })
    await panel(page).getByRole('button', { name: 'Decline', exact: true }).click()
    await settle(page)
    await expect(accept).toHaveCount(0)
    await undoButton(page).click()
    await settle(page)
    await accept.click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 2)
    await expect(panel(page)).toContainText('Your actions are taken')
    await expect(myFaction(page)).toContainText('Madali Khan')
})

test('a purge asks each player once for the tableau and once for the hand', async ({ page }) => {
    await openScenario(page, 'Hand limit')
    const before = await actionCount(page)
    const keepHand = panel(page).getByRole('button', { name: 'Keep the whole hand' })
    await keepHand.click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    await expect(panel(page)).toContainText('Choose the Military card')
    await panel(page).getByRole('button', { name: 'Cannon' }).click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 2)
    await expect(keepHand).toBeVisible()
})

test('ending the turn asks first when it would end the game', async ({ page }) => {
    await openScenario(page, 'Last topple slipping away')
    const before = await actionCount(page)
    const endTurn = panel(page).getByRole('button', { name: 'End turn' })
    const question = page.getByTestId('pp-end-game')
    await expect(panel(page)).toContainText('That is the last Topple, so the game ends.')
    await endTurn.click()
    await question.getByRole('button', { name: 'Keep playing' }).click()
    await expect(question).toHaveCount(0)
    expect(await actionCount(page)).toBe(before)
    await endTurn.click()
    await question.getByRole('button', { name: 'End the game' }).click()
    await expect(page.getByTestId('pp-end')).toContainText('slipped off the market')
})

test('the header stays level with the market’s while the table scrolls', async ({ page }) => {
    await openScenario(page, 'Mid game')
    const top = (selector: string) =>
        page.locator(selector).evaluate((element) => element.getBoundingClientRect().top)
    const market = await top('[data-testid=pp-market] header')
    expect(await top('.game-column header')).toBe(market)
    await page.getByTestId('pp-column').evaluate((column) => column.scrollTo(0, 200))
    expect(await top('.game-column header')).toBe(market)
})

test('the game that ends on supremacy names the winner over the papers', async ({ page }) => {
    await openScenario(page, 'Game end')
    const end = page.getByTestId('pp-end')
    await expect(end.getByRole('heading')).toHaveText('the_railroad_baron_42 wins')
    await expect(end.getByRole('img', { name: /^Anarchy in Asia/i })).toBeVisible()
    await expect(undoButton(page)).toHaveCount(0)
})

test('only the columns scroll, never the whole table', async ({ page }) => {
    await openScenario(page, 'Mid game')
    for (const tab of ['Factions', 'History']) {
        await page.getByText(tab, { exact: true }).click()
        expect(await tableOverrun(page)).toBe(0)
    }
})
