import { expect, test, type Page } from '@playwright/test'
import {
    ERAS,
    ERA_DEFINITIONS,
    UrRuntime,
    isLimitedEra,
    landHoldings,
    landValue
} from '@tabletop/ur-1830-bc'
import { LAND_TYPE_NAME, MARKET_ORDER } from '../src/lib/utils/landTypes.js'
import {
    actionCount,
    expectNoErrors,
    marked,
    openScenario,
    pressArea,
    settle,
    undoButton,
    watchErrors
} from './harness.js'

// The automated scenarios of docs/ui-interaction-visual-contract.md, by intent.

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const wash = (page: Page) => page.locator('path.spotlight-wash')

// Clicks the middle of a lit area with the mouse, through anything drawn over it.
async function clickArea(page: Page, mark: string) {
    const box = await marked(page, mark).first().boundingBox()
    if (!box) throw new Error(`No ${mark} area on screen`)
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await settle(page)
}

test('spotlight: a state card lights its land until the pointer leaves', async ({ page }) => {
    await openScenario(page, 'Settlement second round')
    await expect(wash(page)).toHaveCount(0)
    await page.getByRole('group', { name: 'Sumer' }).hover()
    await expect(wash(page)).toHaveCount(1)
    await page.mouse.move(5, 5)
    await expect(wash(page)).toHaveCount(0)
})

test('spotlight and choices: the wash takes no press', async ({ page }) => {
    await openScenario(page, 'Settlement second round')
    await page.evaluate(() => {
        window.urSession.spotlight = { kingdomId: window.urSession.gameState.kingdoms[0].id }
    })
    await expect(wash(page)).toHaveCount(1)
    // The water and the sea's figure stay bright: drawn after both washes.
    const waterAbove = await page.evaluate(() => {
        const washPath = document.querySelector('path.spotlight-wash')
        const choiceWash = document.querySelector('path.choice-wash')
        const sea = document.querySelector('.sea')
        return (
            !!washPath &&
            !!choiceWash &&
            !!sea &&
            !!(washPath.compareDocumentPosition(sea) & 4) &&
            !!(choiceWash.compareDocumentPosition(sea) & 4)
        )
    })
    expect(waterAbove).toBe(true)
    const before = await actionCount(page)
    await clickArea(page, 'buy')
    await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
})

test('history trace: the shown step is outlined, above the wash, and gone in Live View', async ({
    page
}) => {
    await openScenario(page, 'State turn mid game')
    // Back to the latest step that happened somewhere on the map.
    for (let step = 0; step < 20 && (await page.locator('g.trace').count()) === 0; step++) {
        await page.getByRole('button', { name: 'step backwards' }).first().click()
        await settle(page)
    }
    await expect(page.locator('g.trace')).not.toHaveCount(0)
    await page.evaluate(() => {
        window.urSession.spotlight = { kingdomId: window.urSession.gameState.kingdoms[0].id }
    })
    const above = await page.evaluate(() => {
        const washPath = document.querySelector('path.spotlight-wash')
        const trace = document.querySelector('g.trace')
        return !!washPath && !!trace && !!(washPath.compareDocumentPosition(trace) & 4)
    })
    expect(above).toBe(true)

    await page.getByRole('button', { name: 'go to current' }).first().click()
    await settle(page)
    await expect(page.locator('g.trace')).toHaveCount(0)
})

test('operating state: the state taking its turn is outlined in gold', async ({ page }) => {
    await openScenario(page, 'State turn mid game')
    const operating = page.locator('.chart.operating')
    await expect(operating).toHaveCount(1)
    const kingdomId = await page.evaluate(() => window.urSession.turnKingdomId)
    expect((await operating.getAttribute('aria-label'))?.toLowerCase()).toBe(kingdomId)
})

test('sea forecast: shown as the board stands, hidden while the water flows or after the end', async ({
    page
}) => {
    await openScenario(page, 'Settlement second round')
    await expect(page.locator('[data-sea]')).toHaveCount(1)
    await openScenario(page, 'Water to distribute')
    await expect(page.locator('[data-sea]')).toHaveCount(0)
    await openScenario(page, 'Game end')
    await expect(page.locator('[data-sea]')).toHaveCount(0)
})

test('choice marks and invasion warning: risky sites are outlined, and building on one warns', async ({
    page
}) => {
    await openScenario(page, 'Invasion within reach')
    await expect(page.locator('.warning')).toHaveCount(0)
    await page.getByRole('button', { name: /^Reservoir ·/ }).click()
    expect(await marked(page, 'riskySite').count()).toBeGreaterThan(0)
    await pressArea(page, 'riskySite')
    await expect(page.locator('.warning')).toBeVisible()
    await expect(page.locator('[data-sea] rect')).toHaveAttribute('fill', /#/)

    await undoButton(page).click()
    await settle(page)
    await expect(page.locator('.warning')).toHaveCount(0)
})

test('choice marks: Undo puts a chosen card back and the marks go', async ({ page }) => {
    await openScenario(page, 'Risky sites')
    const before = await actionCount(page)
    await page.getByRole('button', { name: /^Reservoir ·/ }).click()
    expect(await marked(page, 'riskySite').count()).toBeGreaterThan(0)
    expect(await marked(page, 'site').count()).toBeGreaterThan(0)

    await undoButton(page).click()
    await settle(page)
    await expect(marked(page, 'riskySite')).toHaveCount(0)
    await expect(marked(page, 'site')).toHaveCount(0)
    expect(await actionCount(page)).toBe(before)
})

test('water send button: counts the water left until it can be sent', async ({ page }) => {
    await openScenario(page, 'Water to distribute')
    const button = page.getByRole('button', { name: /water left to place$/ })
    await expect(button).toBeVisible()
    await expect(button).toBeDisabled()
    expect(await marked(page, 'irrigate').count()).toBeGreaterThan(0)
})

test.describe('with motion', () => {
    test.use({ reducedMotion: 'no-preference' })

    test('cost tags: a purchase raises its price, undo raises none', async ({ page }) => {
        await openScenario(page, 'Settlement second round')
        await marked(page, 'buy').first().dispatchEvent('keydown', { key: 'Enter' })
        await expect(page.locator('text.cost')).not.toHaveCount(0)
        await settle(page)
        await expect(page.locator('text.cost')).toHaveCount(0)

        await undoButton(page).click()
        await page.waitForTimeout(100)
        await expect(page.locator('text.cost')).toHaveCount(0)
    })
})

async function watchAsNonActivePlayer(page: Page) {
    await page.evaluate(() => window.urSession.setViewingAsNonActivePlayer(true))
    await settle(page)
}

test('division: a waiting player sees the offers with nothing to press', async ({ page }) => {
    await openScenario(page, 'Dividing the nations')
    await watchAsNonActivePlayer(page)
    const division = page.locator('.watching')
    await expect(division.locator('tr', { hasText: 'Der' }).locator('.bid')).toHaveCount(1)
    await expect(page.getByText('Ninsun may take Ashur or offer on a later nation')).toBeVisible()
    await expect(division.getByRole('button')).toHaveCount(0)
})

test('nation auction: a waiting player sees the bidding with nothing to press', async ({
    page
}) => {
    await openScenario(page, 'Nation auction')
    await watchAsNonActivePlayer(page)
    const division = page.locator('.watching')
    await expect(page.getByText('Gudea bids for Der')).toBeVisible()
    await expect(division.locator('tr.stage', { hasText: 'High bid' })).toBeVisible()
    await expect(division.getByRole('button')).toHaveCount(0)
})

test('player cards: land by type in four squares, its value under the Land label', async ({
    page
}) => {
    await openScenario(page, 'State turn mid game')
    const state = UrRuntime.hydrator.hydrateState(
        await page.evaluate(() => JSON.parse(JSON.stringify(window.urSession.gameState)))
    )
    const cards = page.locator('.players .seal')
    await expect(cards).toHaveCount(state.players.length)
    for (const [index, player] of state.players.entries()) {
        const card = cards.nth(index)
        const holdings = landHoldings(state, player.playerId)
        const squares = card.getByRole('list', { name: 'Land held by type' }).getByRole('listitem')
        await expect(squares).toHaveText(
            MARKET_ORDER.map((type) => {
                const count = holdings.find((holding) => holding.type === type)?.count
                return `${count} ${LAND_TYPE_NAME[type]}`
            })
        )
        if (holdings.some((holding) => holding.count > 0)) {
            await expect(card.getByText(`${landValue(state, player.playerId)} SPL`)).toBeVisible()
        }
    }
})

test('cards left: a disc on each limited era gives the cards it has left', async ({ page }) => {
    await openScenario(page, 'State turn mid game')
    const state = UrRuntime.hydrator.hydrateState(
        await page.evaluate(() => JSON.parse(JSON.stringify(window.urSession.gameState)))
    )
    const stacks = ERAS.flatMap((era) =>
        isLimitedEra(era) && state.cardsLeft[era] > 0
            ? [{ left: state.cardsLeft[era], cards: ERA_DEFINITIONS[era].cards }]
            : []
    )
    const discs = page.locator('g.cards-left')
    await expect(discs.locator('text')).toHaveText(stacks.map(({ left }) => String(left)))
    await expect(discs.locator('title')).toHaveText(
        stacks.map(({ left, cards }) => `${left} of ${cards} cards left`)
    )
    await expect(page.getByRole('img', { name: 'Technology' }).getByText('unlimited')).toHaveCount(
        1
    )
})
