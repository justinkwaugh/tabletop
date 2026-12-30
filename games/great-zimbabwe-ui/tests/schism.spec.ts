import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    cattleOf,
    expectNoErrors,
    openScenario,
    pressSquare,
    settle,
    undoButton,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

async function adore(page: Page, name: string) {
    await page.getByRole('button', { name: 'Take a card' }).click()
    await page
        .getByTestId('gz-cards')
        .locator('li')
        .filter({ hasText: name })
        .getByRole('button', { name: /^Adore/ })
        .click()
}

function levelAt(page: Page, cell: string) {
    return page.evaluate(([at]) => window.gzSession.gameState.monumentAt(at)?.level, [cell])
}

test('Anyanwu asks which monument rises, and one press takes the god and raises it', async ({
    page
}) => {
    await openScenario(page, 'Schism anyanwu')
    const before = await actionCount(page)
    await adore(page, 'Anyanwu')
    await expect(page.getByTestId('gz-god-in-hand')).toBeVisible()
    await expect(page.getByText('Press the monument to raise to level 3.')).toBeVisible()
    expect(await page.evaluate(() => [...window.gzSession.sunCells].sort())).toEqual(['5,9', '8,7'])
    expect(await actionCount(page)).toBe(before)

    await undoButton(page).click()
    await expect(page.getByTestId('gz-god-in-hand')).toHaveCount(0)
    expect(await actionCount(page)).toBe(before)

    await adore(page, 'Anyanwu')
    await pressSquare(page, '5,9')
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    expect(await levelAt(page, '5,9')).toBe(3)
    expect(await levelAt(page, '8,7')).toBe(2)
    await expect(page.getByTestId('gz-god-in-hand')).toHaveCount(0)
})

test('Ogun brings the Blacksmith unpriced, and the first one placed sets its price', async ({
    page
}) => {
    await openScenario(page, 'Schism ogun')
    const held = () =>
        page.evaluate(() =>
            window.gzSession.gameState.technologies.map((card) => [card.cardId, card.price ?? 0])
        )
    const blacksmith = page.getByRole('button', { name: /^Blacksmith, / })
    await expect(blacksmith).toHaveClass(/blocked/)
    const before = await actionCount(page)
    await adore(page, 'Ogun')
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    await expect(page.getByTestId('gz-god-in-hand')).toHaveCount(0)
    expect(await held()).toEqual([['blacksmith:1', 0]])
    await expect(page.getByRole('button', { name: 'Set prices' })).toHaveCount(0)

    await expect(blacksmith).not.toHaveClass(/blocked/)
    await blacksmith.click()
    const [site] = await page.evaluate(() => [...window.gzSession.siteCells])
    await pressSquare(page, site)
    const picker = page.getByTestId('gz-placement-picker')
    await expect(picker.getByText('Set the price of its goods')).toBeVisible()
    await picker.getByRole('button', { name: '2 cattle' }).click()
    await settle(page)
    expect(await held()).toEqual([['blacksmith:1', 2]])
})

test('a ritual knife is drawn from two resources, both marked used', async ({ page }) => {
    await openScenario(page, 'Schism blacksmith')
    await pressSquare(page, '6,10')
    const ritual = page.getByTestId('gz-ritual')
    await expect(ritual).toBeVisible()
    const cells = await page.evaluate(() => {
        const [good] = window.gzSession.ritual?.goods ?? []
        return [good.good.resourceCell, good.good.secondResourceCell]
    })
    expect(cells.every((cell) => cell !== undefined)).toBe(true)
    await ritual.getByRole('button', { name: /^Raise for/ }).click()
    await settle(page)
    expect(await page.evaluate(() => Object.keys(window.gzSession.gameState.used).sort())).toEqual(
        [...cells].sort()
    )
    expect(await levelAt(page, '6,10')).toBe(2)
})

test('Ekwensu’s plaque pays his player’s craftsman for another player', async ({ page }) => {
    await openScenario(page, 'Schism ekwensu')
    await pressSquare(page, '5,9')
    const ritual = page.getByTestId('gz-ritual')
    await expect(ritual.getByTestId('gz-plaque')).toHaveText(
        'Ekwensu covers − 3 + cattle owed to Amina’s craftsmen'
    )
    await ritual.getByRole('button', { name: 'Raise for 0 cattle' }).click()
    await settle(page)
    expect(await cattleOf(page, 'shaka')).toBe(1)
    expect(await page.evaluate(() => window.gzSession.gameState.ekwensuPlaque)).toBe(9)
    expect(await levelAt(page, '5,9')).toBe(2)
})

test('the player sets how much the plaque pays, down to what they can pay themselves', async ({
    page
}) => {
    await openScenario(page, 'Schism ekwensu')
    await pressSquare(page, '5,9')
    const ritual = page.getByTestId('gz-ritual')
    const less = ritual.getByRole('button', { name: 'Less from the plaque' })
    await expect(ritual.getByRole('button', { name: 'More from the plaque' })).toBeDisabled()
    await less.click()
    await expect(less).toBeDisabled()
    await expect(ritual.getByRole('button', { name: 'Raise for 1 cattle' })).toBeVisible()
    await undoButton(page).click()
    await expect(ritual.getByRole('button', { name: 'Raise for 0 cattle' })).toBeVisible()
    await less.click()
    await ritual.getByRole('button', { name: 'Raise for 1 cattle' }).click()
    await settle(page)
    expect(await cattleOf(page, 'shaka')).toBe(0)
    expect(await page.evaluate(() => window.gzSession.gameState.ekwensuPlaque)).toBe(10)
})

test('a gift laid on Aja’s card leaves the plaques alone', async ({ page }) => {
    await openScenario(page, 'Schism aja')
    await page.getByRole('button', { name: 'Bid more' }).click()
    await page.getByRole('button', { name: 'Bid 2 on Aja' }).click()
    await settle(page)
    const gifts = await page.evaluate(() => {
        const state = window.gzSession.gameState
        return {
            onCard: state.gods[0].cattle,
            plaques: state.generosity?.plaques.map((plaque) => plaque.cattle),
            highest: state.generosity?.highestGift
        }
    })
    expect(gifts).toEqual({ onCard: 2, plaques: [0, 0, 0, 0, 0], highest: 2 })
})

test('Yemoja’s player raises another empire’s monument and scores the level', async ({ page }) => {
    await openScenario(page, 'Schism yemoja')
    await pressSquare(page, '5,9')
    const ritual = page.getByTestId('gz-ritual')
    await expect(ritual.getByText('Raise Amina’s monument to level 2')).toBeVisible()
    await ritual.getByRole('button', { name: /^Raise for/ }).click()
    await settle(page)
    const monument = await page.evaluate(() => window.gzSession.gameState.monumentAt('5,9'))
    expect(monument).toMatchObject({ playerId: 'amina', level: 2, guestLevels: [2] })
    const points = await page.evaluate(() =>
        window.gzSession.standings.map((standing) => [standing.playerId, standing.victoryPoints])
    )
    expect(Object.fromEntries(points)).toMatchObject({ shaka: 3, amina: 1 })
})

test('Oya’s player builds a monument after raising, and nothing more', async ({ page }) => {
    await openScenario(page, 'Schism oya')
    const tile = page.locator('.tile.monument')
    await pressSquare(page, '5,9')
    await page
        .getByTestId('gz-ritual')
        .getByRole('button', { name: /^Raise for/ })
        .click()
    await settle(page)
    await expect(page.getByText('You may build the monument Oya allows.')).toBeVisible()
    await expect(tile).not.toHaveClass(/blocked/)
    await tile.click()
    await pressSquare(page, '8,7')
    await settle(page)
    expect(await levelAt(page, '8,7')).toBe(1)
    await expect(tile).toHaveClass(/blocked/)
    await expect(page.getByText('End your turn.')).toBeVisible()
})
