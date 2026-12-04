import { expect, test } from '@playwright/test'
import {
    actionArea,
    createGame,
    failOnPageErrors,
    header,
    playOpeningsByHand,
    press,
    session,
    table
} from './table.js'

failOnPageErrors()

test('the History tab lists each opening auction, jumps to one, and returns to the live table', async ({
    page
}) => {
    await createGame(page)
    await playOpeningsByHand(page)
    await expect(header(page)).toHaveText(/Your turn/i)

    await press(page, table(page).getByRole('tab', { name: 'History' }))
    const auctions = table(page).getByRole('button', { name: 'Show this initial auction' })
    await expect(auctions).toHaveCount(4)
    await expect(table(page).locator('.history .entry').nth(1)).toContainText(
        /bought a B&O share for \$\d+/
    )

    await press(page, auctions.nth(1))
    await expect(header(page)).toHaveText(/History/i)
    await expect(actionArea(page).getByLabel('This step')).toContainText(/passed/)
    expect(await session(page, (s) => s.gameState.machineState)).toBe('ShareBidding')

    await press(page, table(page).getByRole('button', { name: 'go to current' }).first())
    await expect(header(page)).toHaveText(/Your turn/i)
    await expect(header(page)).toContainText('Pick an Action')
    await expect(table(page).locator('.action-area')).toHaveCount(0)
})
