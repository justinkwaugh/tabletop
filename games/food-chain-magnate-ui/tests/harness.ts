import { expect, type Page } from '@playwright/test'
import type { FoodChainGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        fcmSession: FoodChainGameSession
    }
}

const pageErrors = new WeakMap<Page, string[]>()

export function watchErrors(page: Page) {
    const errors: string[] = []
    pageErrors.set(page, errors)
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
    })
}

export function expectNoErrors(page: Page) {
    expect(pageErrors.get(page)).toEqual([])
}

// The harness keeps the session in a Svelte context, out of a test's reach.
async function exposeSession(page: Page) {
    await page.route('**/model/sessionContext.svelte.ts*', async (route) => {
        const response = await route.fetch()
        const body = await response.text()
        expect(body).toContain('return getContext();')
        await route.fulfill({
            response,
            body: body.replace('return getContext();', 'return window.fcmSession = getContext();')
        })
    })
}

export async function openScenario(page: Page, name: string) {
    await exposeSession(page)
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText(name, { exact: true }).click()
    await expect.poll(() => page.evaluate(() => !!window.fcmSession)).toBe(true)
    await expect(page.getByTestId('fcm-board')).toBeVisible()
    await settle(page)
}

export async function settle(page: Page) {
    await expect.poll(() => page.evaluate(() => window.fcmSession.updatingVisibleState)).toBe(false)
    await expect.poll(() => page.evaluate(() => window.fcmSession.busy)).toBe(false)
}

export function actionCount(page: Page) {
    return page.evaluate(() => window.fcmSession.gameState.actionCount)
}

export function undoButton(page: Page) {
    return page.getByRole('button', { name: 'Undo', exact: true })
}
