import { expect, type Page } from '@playwright/test'
import type { LwGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        lwSession: LwGameSession
    }
}

// What the Playwright specs share: a hotseat game in the harness, with the session on the window.

export const SEATS = ['Dana', 'Rhys', 'Ann', 'Tovah', 'Imre']

// The Develop confirm names the choice: "Develop Fast I · $8".
export const DEVELOP_CONFIRM = /^Develop .+ · \$\d+$/
// The capacity confirm: "Done buying · $n" or "Buy nothing", and under Buy and Ship "Done, on to
// selling · $n" or "Nothing to buy, on to selling".
export const FINISH_BUYING = /^(Done|Buy nothing|Nothing to buy)/

// `players` picks the Player Count; the form's own choice (four) otherwise.
export async function createGame(
    page: Page,
    options: string[] = [],
    seatNames: string[] = SEATS,
    players?: number
) {
    await page.route('**/model/sessionContext.svelte.ts*', async (route) => {
        const response = await route.fetch()
        const body = await response.text()
        expect(body).toContain('return getContext();')
        await route.fulfill({
            response,
            body: body.replace('return getContext();', 'return window.lwSession = getContext();')
        })
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'New game', exact: true }).click()
    await page.getByPlaceholder('choose a name for your game').fill('Locomotive Werks')
    await page
        .getByPlaceholder('optional reproduction seed')
        .fill('0123456789abcdef0123456789abcdef')
    if (players !== undefined) {
        await page.getByRole('button', { name: String(players), exact: true }).click()
    }
    const names = page.getByPlaceholder('player name')
    const seats = await names.count()
    // The first seat is the harness host, whose name is fixed.
    for (const [i, name] of seatNames.entries())
        if (i > 0 && i < seats) await names.nth(i).fill(name)
    for (const option of options) {
        await page.locator('label', { hasText: option }).click()
    }
    await page.getByRole('button', { name: 'Create Game', exact: true }).click()
    await expect.poll(() => page.evaluate(() => !!window.lwSession), { timeout: 20_000 }).toBe(true)
}

// Waits until the last press has been applied and drawn, however slow the machine.
export async function settle(page: Page) {
    await page.waitForTimeout(150)
    await expect
        .poll(() => page.evaluate(() => window.lwSession.busy), { timeout: 20_000 })
        .toBe(false)
}

export function machineState(page: Page) {
    return page.evaluate(() => window.lwSession.gameState.machineState)
}

export function round(page: Page) {
    return page.evaluate(() => window.lwSession.gameState.roundManager.series.length)
}

export function actingSeat(page: Page) {
    return page.evaluate(() => {
        const session = window.lwSession
        const playerId = session.gameState.activePlayerIds[0] ?? ''
        return {
            name: session.getPlayerName(playerId),
            first: playerId === session.game.players[0]?.id
        }
    })
}
