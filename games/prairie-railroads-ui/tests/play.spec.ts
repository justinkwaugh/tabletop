import { expect, test, type Page } from '@playwright/test'
import type { PrairieGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        prairieSession: PrairieGameSession
    }
}

const pageErrors = new WeakMap<Page, string[]>()

test.beforeEach(({ page }) => {
    const errors: string[] = []
    pageErrors.set(page, errors)
    page.on('pageerror', (error) => errors.push(error.message))
})

test.afterEach(({ page }) => {
    expect(pageErrors.get(page)).toEqual([])
})

// Exposes the session the table's components read, so the test drives play through it.
async function createGame(page: Page) {
    await page.route('**/model/sessionContext.svelte.ts*', async (route) => {
        const response = await route.fetch()
        const body = await response.text()
        expect(body).toContain('return getContext();')
        await route.fulfill({
            response,
            body: body.replace(
                'return getContext();',
                'return window.prairieSession = getContext();'
            )
        })
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'New game', exact: true }).click()
    await page.getByPlaceholder('choose a name for your game').fill('Prairie')
    await page
        .getByPlaceholder('optional reproduction seed')
        .fill('0123456789abcdef0123456789abcdef')
    const names = page.getByPlaceholder('player name')
    const seats = ['Dana', 'Rhys', 'Ann', 'Tovah', 'Imre']
    // The first seat is the harness user.
    for (let i = 1; i < (await names.count()); i++) await names.nth(i).fill(seats[i])
    await page.getByRole('button', { name: 'Create Game', exact: true }).click()
    await expect
        .poll(() => page.evaluate(() => !!window.prairieSession), { timeout: 20_000 })
        .toBe(true)
}

function machineState(page: Page) {
    return page.evaluate(() => window.prairieSession.gameState.machineState)
}

// Hotseat play: every seat is local, so whoever is active acts through the session. The opener
// of each initial offering bids the smallest bid and the others pass; each new shareholder lays
// the first free segment on offer.
async function playInitialOffering(page: Page) {
    for (let step = 0; step < 60 && (await machineState(page)) !== 'ChoosingCard'; step++) {
        await page.evaluate(async () => {
            const session = window.prairieSession
            const view = session.auctionView
            if (session.bidding && view) {
                if (view.openerId === view.currentBidderId) {
                    await session.placeBid(view.smallestBid)
                } else {
                    await session.passBid()
                }
            } else if (session.linkTargets.length > 0) {
                await session.clickLink(session.linkTargets[0])
            }
        })
        await page.waitForTimeout(100)
    }
}

test('plays the initial offerings to the first card choice', async ({ page }) => {
    await createGame(page)
    await expect.poll(() => machineState(page)).toBe('Bidding')

    await playInitialOffering(page)
    await expect.poll(() => machineState(page)).toBe('ChoosingCard')
    const choice = await page.evaluate(() => ({
        open: window.prairieSession.gameState.openRailroads().length,
        cards: window.prairieSession.cardChoices.length,
        mayDraw: window.prairieSession.mayDraw
    }))
    expect(choice.open).toBeGreaterThan(0)
    expect(choice.cards).toBeGreaterThan(0)
    expect(choice.mayDraw).toBe(true)
    await page.screenshot({ path: test.info().outputPath('first-card-choice.png') })
})
