import { expect, test } from '@playwright/test'
import { startInEarlierPanes } from './earlierPanes.js'

test.beforeEach(({ page }) => startInEarlierPanes(page))

test('1817 opens with a selection auction and starts companies by auction', async ({ page }) => {
    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1817')
    await page.getByLabel('Position', { exact: true }).selectOption('opening')
    const lots = page.getByRole('region', { name: 'Private auction' })
    await expect(lots.getByRole('button', { name: 'Auction Minor Coal Mine' })).toBeEnabled()
    await lots.getByRole('button', { name: 'Auction Minor Coal Mine' }).click()
    await lots.getByRole('button', { name: 'Bid', exact: true }).click()
    const bidding = page.getByRole('article', { name: 'Current auction' })
    await expect(bidding).toBeVisible()
    for (let pass = 0; pass < 2; pass++)
        await bidding.getByRole('button', { name: 'Pass', exact: true }).click()
    await expect(lots.getByRole('button', { name: 'Auction Minor Coal Mine' })).toHaveCount(0)
    for (let pass = 0; pass < 3; pass++)
        await lots.getByRole('button', { name: 'Pass', exact: true }).click()

    await page.getByRole('button', { name: 'Auction', exact: true }).click()
    await page.getByRole('button', { name: 'Auction Alton & Southern' }).click()
    const city = page.locator('[data-map-location="B5"]').filter({ visible: true }).first()
    await expect(city).toBeVisible()
    await city.click()
    const opening = page.getByLabel('Auction a company')
    await expect(opening).toContainText('Home Lansing')
    await opening.getByRole('button', { name: 'Bid', exact: true }).click()
    const auction = page.getByRole('article', { name: 'Company auction' })
    await expect(auction).toBeVisible()
    for (let pass = 0; pass < 2; pass++)
        await auction.getByRole('button', { name: 'Pass', exact: true }).click()
    await expect(page.getByRole('article', { name: 'Company auction' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Auction', exact: true })).toBeVisible()
    await page.getByRole('tab', { name: 'History', exact: true }).click()
    await expect(page.getByRole('list', { name: 'Action history' })).toContainText(
        'formed A&S with 2 shares'
    )
})

test('1817 auction bids can be typed', async ({ page }) => {
    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1817')
    await page.getByLabel('Position', { exact: true }).selectOption('opening')
    const lots = page.getByRole('region', { name: 'Private auction' })
    await lots.getByRole('button', { name: 'Auction Minor Coal Mine' }).click()
    await lots.getByRole('spinbutton', { name: 'Bid amount' }).fill('100')
    await lots.getByRole('button', { name: 'Bid', exact: true }).click()
    const bidding = page.getByRole('article', { name: 'Current auction' })
    await expect(bidding).toContainText('High bid $100')
    const raise = bidding.getByRole('spinbutton', { name: 'Bid amount' })
    await raise.fill('103')
    await expect(bidding.getByRole('button', { name: 'Bid', exact: true })).toBeDisabled()
    await raise.fill('125')
    await expect(bidding.getByRole('button', { name: 'Bid', exact: true })).toBeEnabled()
    // A cleared field must not bid the amount it last held.
    await raise.fill('')
    await expect(bidding.getByRole('button', { name: 'Bid', exact: true })).toBeDisabled()
    await raise.fill('125')
    await raise.press('Enter')
    await expect(bidding).toContainText('High bid $125')
    for (let pass = 0; pass < 2; pass++)
        await bidding.getByRole('button', { name: 'Pass', exact: true }).click()
    for (let pass = 0; pass < 3; pass++)
        await lots.getByRole('button', { name: 'Pass', exact: true }).click()

    await page.getByRole('button', { name: 'Auction', exact: true }).click()
    await page.getByRole('button', { name: 'Auction Alton & Southern' }).click()
    await page.locator('[data-map-location="B5"]').filter({ visible: true }).first().click()
    const opening = page.getByLabel('Auction a company')
    await opening.getByRole('spinbutton', { name: 'Bid amount' }).fill('250')
    await opening.getByRole('button', { name: 'Bid', exact: true }).click()
    const auction = page.getByRole('article', { name: 'Company auction' })
    await expect(auction).toContainText('High bid $250')
    const companyRaise = auction.getByRole('spinbutton', { name: 'Bid amount' })
    // Below the minimum the auction keeps its minimum as the bid, so the field must not bid.
    await companyRaise.fill('10')
    await expect(companyRaise).toHaveValue('10')
    await expect(auction.getByRole('button', { name: 'Bid', exact: true })).toBeDisabled()
    await companyRaise.fill('300')
    await auction.getByRole('button', { name: 'Bid', exact: true }).click()
    await expect(auction).toContainText('High bid $300')
})

test('1817 Volatility auctions its privates from the bottom tier of a pyramid', async ({
    page
}) => {
    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1817')
    await page.getByLabel('Position', { exact: true }).selectOption('optional-opening')
    const lots = page.getByRole('region', { name: 'Private auction' })
    const row = (number: number) =>
        lots.getByRole('group', { name: `Row ${number}`, exact: true }).getByRole('button')
    await expect(row(6)).toHaveCount(6)
    await expect(lots.getByRole('button', { name: 'Pass', exact: true })).toHaveCount(0)
    // Any lot can be read; one above the open row cannot be auctioned.
    await row(1).first().click()
    await expect(lots).toContainText('Row 1 · not open yet')
    await expect(lots.getByRole('button', { name: 'Bid', exact: true })).toHaveCount(0)
    // Selling the second lot leaves the first without a neighbour, so it is removed.
    await row(6).nth(1).click()
    await expect(lots).toContainText(/If sold, .+ leaves the game\./)
    await lots.getByRole('button', { name: 'Bid', exact: true }).click()
    const bidding = page.getByRole('article', { name: 'Current auction' })
    await expect(bidding).toContainText('Row 6 · being auctioned')
    // The pyramid opens over the bidding card.
    await bidding.getByRole('button', { name: 'Pyramid', exact: true }).click()
    const pyramid = page.getByRole('dialog', { name: 'Lot pyramid' })
    const pyramidRow6 = pyramid
        .getByRole('group', { name: 'Row 6', exact: true })
        .getByRole('button')
    await expect(pyramidRow6).toHaveCount(6)
    // Another open lot cannot be sold while this one is bid on, so it shows no sale.
    await pyramidRow6.nth(4).click()
    await expect(pyramid).toContainText('Row 6 · open')
    await expect(pyramid).not.toContainText('If sold')
    await pyramid.getByRole('button', { name: 'Close pyramid' }).click()
    await expect(pyramid).toHaveCount(0)
    await expect(bidding).toContainText(/High bid \$\d+/)
    await expect(bidding).not.toContainText('Passed')
    await bidding.getByRole('button', { name: 'Pass', exact: true }).click()
    await expect(bidding).toContainText('Passed')
    await bidding.getByRole('button', { name: 'Pass', exact: true }).click()
    await expect(page.getByRole('article', { name: 'Current auction' })).toHaveCount(0)
    // Sold and removed lots keep their slots.
    await expect(row(6)).toHaveCount(6)
    await expect(lots.getByRole('button', { name: /, Removed from the game$/ })).toHaveCount(1)
    await expect(lots.getByRole('button', { name: /, Sold to / })).toHaveCount(1)
    await page.getByRole('tab', { name: 'History', exact: true }).click()
    await expect(page.getByRole('list', { name: 'Action history' })).toContainText('removed')
})

test('1817 companies borrow during their turn and settle interest in a Loans step', async ({
    page
}) => {
    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1817')
    await page.getByLabel('Position', { exact: true }).selectOption('construction')
    const steps = page.getByRole('navigation', { name: 'Operating steps' })
    await expect(steps.getByRole('button', { name: 'Loans' })).toBeVisible()
    const loans = steps.getByLabel('Loans', { exact: true })
    await expect(loans).toContainText('Loans 0/5 · $5 each')
    await loans.getByRole('button', { name: 'Take loan ($100)' }).click()
    await expect(loans).toContainText('Loans 1/5 · $5 each · $5 interest')

    await steps.getByRole('button', { name: 'Station' }).click()
    const trains = page.getByRole('region', { name: 'Train purchases' })
    await expect(trains).toBeVisible()
    await trains.getByRole('button', { name: 'finish', exact: true }).click()

    const repayment = page.getByRole('region', { name: 'Loans' })
    await expect(repayment).toContainText('Paid $5 interest at $5 a loan')
    await expect(repayment.getByRole('button', { name: 'Repay a loan ($100)' })).toBeEnabled()
    await repayment.getByRole('button', { name: 'Repay a loan ($100)' }).click()
    await expect(repayment).toContainText('Loans 0/5')
    await repayment.getByRole('button', { name: 'Finish turn' }).click()
    await expect(page.getByRole('region', { name: 'Loans' })).toHaveCount(0)

    await page.getByRole('tab', { name: 'History', exact: true }).click()
    const history = page.getByRole('list', { name: 'Action history' })
    await expect(history).toContainText('Borrowed for')
    await expect(history).toContainText('Repaid a loan for')
})

test('1817 presidents in a cash crisis can go bankrupt after confirming', async ({ page }) => {
    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1817')
    await page.getByLabel('Position', { exact: true }).selectOption('bankruptcy')
    const trains = page.getByRole('region', { name: 'Train purchases' })
    await trains.getByRole('button', { name: 'finish', exact: true }).click()

    const crisis = page.getByRole('region', { name: 'Cash crisis' })
    await expect(crisis).toContainText('owes the bank $25')
    await crisis.getByRole('button', { name: 'Go bankrupt' }).click()
    await expect(crisis.getByRole('button', { name: 'Confirm bankruptcy' })).toBeVisible()
    await crisis.getByRole('button', { name: 'Back' }).click()
    await expect(crisis.getByRole('button', { name: 'Go bankrupt' })).toBeVisible()
    await crisis.getByRole('button', { name: 'Go bankrupt' }).click()
    await crisis.getByRole('button', { name: 'Confirm bankruptcy' }).click()
    await expect(page.getByRole('region', { name: 'Cash crisis' })).toHaveCount(0)

    await page.getByRole('tab', { name: 'History', exact: true }).click()
    const history = page.getByRole('list', { name: 'Action history' })
    await expect(history).toContainText('could not pay interest and was liquidated')
    await expect(history).toContainText('Went bankrupt')
    await page.getByRole('tab', { name: 'Players', exact: true }).click()
    await expect(page.getByText('Bankrupt', { exact: true })).toBeVisible()
})

test('1817 presidents act for a company in place of their stock turn', async ({ page }) => {
    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1817')
    await page.getByLabel('Position', { exact: true }).selectOption('trading')
    await page.getByRole('button', { name: 'Pass', exact: true }).first().click()
    await page.getByRole('button', { name: 'Company action', exact: true }).click()
    const corporate = page.getByRole('region', { name: 'Corporate actions' })
    await corporate.getByRole('button', { name: 'Take a loan for Boston and Albany' }).click()
    await expect(corporate).toContainText('Acting for Boston and Albany')
    await expect(corporate).toContainText('Loans 1/5')
    await expect(corporate).toContainText(/\$110 · \d+ in the market/)
    await corporate
        .getByRole('button', { name: 'Buy back a Boston and Albany share for $110' })
        .click()
    await expect(page.getByRole('region', { name: 'Corporate actions' })).toHaveCount(0)
    await page.getByRole('tab', { name: 'History', exact: true }).click()
    await expect(page.getByRole('list', { name: 'Action history' })).toContainText(
        'bought back 1 B&A share'
    )
})

test('1817 players short a company in their stock turn', async ({ page }) => {
    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1817')
    await page.getByLabel('Position', { exact: true }).selectOption('trading')
    for (let pass = 0; pass < 2; pass++)
        await page.getByRole('button', { name: 'Pass', exact: true }).first().click()
    await page.getByRole('button', { name: 'Short', exact: true }).click()
    const shorting = page.getByRole('region', { name: 'Short selling' })
    await shorting.getByRole('button', { name: 'Short Boston and Albany ($120)' }).click()
    await expect(page.getByRole('region', { name: 'Short selling' })).toHaveCount(0)
    await page.getByRole('tab', { name: 'History', exact: true }).click()
    await expect(page.getByRole('list', { name: 'Action history' })).toContainText('shorted B&A')
})

test('1817 companies convert in the merger round after an operating round', async ({ page }) => {
    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1817')
    await page.getByLabel('Position', { exact: true }).selectOption('construction')
    const merger = page.getByRole('region', { name: 'Merger round' })
    for (let turn = 0; turn < 2; turn++) {
        await page
            .getByRole('navigation', { name: 'Operating steps' })
            .getByRole('button', { name: 'Station' })
            .click()
        await page
            .getByRole('region', { name: 'Train purchases' })
            .getByRole('button', { name: 'finish', exact: true })
            .click()
        await page
            .getByRole('region', { name: 'Loans' })
            .getByRole('button', { name: 'Finish turn' })
            .click()
    }
    await expect(page.getByLabel('Game phase')).toContainText(/Merger round.* 1\.1/)
    await expect(merger).toContainText('Boston and Albany')
    await merger.getByRole('button', { name: 'Pass', exact: true }).click()
    await merger.getByRole('button', { name: 'Convert to 5 shares' }).click()
    await expect(merger).toContainText('3 treasury shares at $60')
    await merger.getByRole('button', { name: 'Buy a share ($60)' }).click()
    await merger.getByRole('button', { name: 'Buy a share ($60)' }).click()
    await merger.getByRole('button', { name: 'Pass', exact: true }).click()
    await merger.getByRole('button', { name: 'Take a loan' }).click()
    await merger.getByRole('button', { name: 'Buy 1 station' }).click()
    await expect(page.getByRole('region', { name: 'Merger round' })).toHaveCount(0)

    await page.getByRole('tab', { name: 'History', exact: true }).click()
    const history = page.getByRole('list', { name: 'Action history' })
    await expect(history.getByRole('listitem', { name: 'MR 1.1' })).toContainText('to 5 shares')
    await expect(history).toContainText('bought 1 station')
})

test('1817 companies are sold in the acquisition round after the merger round', async ({
    page
}) => {
    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1817')
    await page.getByLabel('Position', { exact: true }).selectOption('construction')
    for (let turn = 0; turn < 2; turn++) {
        await page
            .getByRole('navigation', { name: 'Operating steps' })
            .getByRole('button', { name: 'Station' })
            .click()
        await page
            .getByRole('region', { name: 'Train purchases' })
            .getByRole('button', { name: 'finish', exact: true })
            .click()
        await page
            .getByRole('region', { name: 'Loans' })
            .getByRole('button', { name: 'Finish turn' })
            .click()
    }
    const merger = page.getByRole('region', { name: 'Merger round' })
    for (let turn = 0; turn < 2; turn++)
        await merger.getByRole('button', { name: 'Pass', exact: true }).click()

    const sale = page.getByRole('region', { name: 'Acquisition round' })
    await expect(page.getByLabel('Game phase')).toContainText(/Acquisition round.* 1\.1/)
    await expect(sale).toContainText('Pittsburgh and Lake Erie')
    await sale.getByRole('button', { name: 'Offer for sale' }).click()
    await expect(sale).toContainText('no bids yet')
    await expect(sale).toContainText('Paid by Boston and Albany')
    await sale.getByRole('button', { name: 'Bid', exact: true }).click()
    await expect(sale).toContainText('Bought Pittsburgh and Lake Erie for $120')
    await sale.getByRole('button', { name: 'Finish' }).click()
    await expect(page.getByRole('region', { name: 'Acquisition round' })).toHaveCount(0)

    await page.getByRole('tab', { name: 'History', exact: true }).click()
    const history = page.getByRole('list', { name: 'Action history' })
    await expect(history.getByRole('listitem', { name: 'AR 1.1' })).toContainText('acquired PLE')
    await expect(history).toContainText('holders received $60 a share')
})

test('1817 companies use their private powers in their operating turn', async ({ page }) => {
    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1817')
    await page.getByLabel('Position', { exact: true }).selectOption('company-powers')
    await page.getByRole('button', { name: 'Use privates' }).click()
    const markers = page.getByLabel('Private markers')
    await markers.getByRole('button', { name: /Place bridge on Cincinnati/ }).click()
    await expect(page.locator('[data-map-location="G6"] [data-map-markers]').first()).toContainText(
        'Bridge'
    )
    await page.getByRole('tab', { name: 'History', exact: true }).click()
    await expect(page.getByRole('list', { name: 'Action history' })).toContainText(
        'marked Cincinnati with Union Bridge'
    )
})

test('1817 shows shorts, company sizes and loans, the interest rate and market zones', async ({
    page
}) => {
    await page.goto('/table')
    await page.getByLabel('Game', { exact: true }).selectOption('1817')
    await page.getByLabel('Position', { exact: true }).selectOption('shorts')
    const information = page.getByRole('button', { name: 'Open phase chart' }).first()
    await expect(information).toContainText(/Interest \$5\s*next \$\d+/)
    await expect(information).toContainText(/Loans \d+ left/)
    await page.getByRole('tab', { name: 'Spreadsheet', exact: true }).click()
    const sheet = page.getByRole('table', { name: 'Company share ownership' })
    await expect(sheet.getByRole('cell', { name: '-1 short' })).toHaveCount(2)
    await expect(sheet.getByRole('rowheader', { name: 'Size' })).toBeVisible()
    await expect(sheet.getByRole('rowheader', { name: 'Loans' })).toBeVisible()
    await page
        .getByRole('button', { name: 'Pane options for Table views pane 5', exact: true })
        .click()
    await page
        .locator('.widget-menu:popover-open')
        .getByRole('button', { name: 'Market', exact: true })
        .click()
    await expect(page.getByRole('tabpanel', { name: 'Market', exact: true })).toBeVisible()
    const zones = page.getByRole('definition').filter({ hasText: 'acquisition round' })
    await expect(zones).toHaveCount(2)
    await expect(
        page.locator('[aria-label="Market value 0, Liquidation"]').filter({ visible: true })
    ).toHaveCount(1)
})
