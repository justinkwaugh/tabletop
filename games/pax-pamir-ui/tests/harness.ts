import { expect, type Page } from '@playwright/test'
import type { PaxGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        ppSession: PaxGameSession
    }
}

const pageErrors = new WeakMap<Page, string[]>()

export function watchErrors(page: Page) {
    const errors: string[] = []
    pageErrors.set(page, errors)
    page.on('pageerror', (error) => errors.push(error.message))
    // The session reports a listener's failure on the console and goes on.
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
    })
}

export function expectNoErrors(page: Page) {
    expect(pageErrors.get(page)).toEqual([])
}

// Exposes the session on the window, as the harness keeps it in a Svelte context.
async function exposeSession(page: Page) {
    await page.route('**/model/sessionContext.svelte.ts*', async (route) => {
        const response = await route.fetch()
        const body = await response.text()
        expect(body).toContain('return getContext();')
        await route.fulfill({
            response,
            body: body.replace('return getContext();', 'return window.ppSession = getContext();')
        })
    })
}

export async function openScenario(page: Page, name: string) {
    await exposeSession(page)
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText(name, { exact: true }).click()
    await expect.poll(() => page.evaluate(() => !!window.ppSession)).toBe(true)
    await expect(page.getByTestId('pp-map')).toBeVisible()
    await settle(page)
}

export async function settle(page: Page) {
    await expect.poll(() => page.evaluate(() => window.ppSession.updatingVisibleState)).toBe(false)
    await expect.poll(() => page.evaluate(() => window.ppSession.busy)).toBe(false)
}

export function actionCount(page: Page) {
    return page.evaluate(() => window.ppSession.gameState.actionCount)
}

export function armies(page: Page, region: string, empire: string) {
    return page.evaluate(
        ([region, empire]) => window.ppSession.gameState.units.armies[region]?.[empire] ?? 0,
        [region, empire] as const
    )
}

export const panel = (page: Page) => page.getByTestId('pp-panel')

export const undoButton = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true })

// The way into a special action, on the player’s own cards in the ring of tableaus.
export const special = (page: Page, name: string) =>
    page.getByTestId('pp-ring').getByRole('button', { name: new RegExp(`^${name} with `) })

export const region = (page: Page, name: string) =>
    page.getByTestId('pp-map').getByRole('button', { name, exact: true })

// How far the whole table scrolls. Only its columns should.
export function tableOverrun(page: Page) {
    return page
        .locator('.table-scroller')
        .evaluate((table) => table.scrollHeight - table.clientHeight)
}
