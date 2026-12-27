import { expect, type Page } from '@playwright/test'
import type { AntiquityGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        antiquitySession: AntiquityGameSession
    }
}

export const PHONE = { viewport: { width: 390, height: 720 }, hasTouch: true, isMobile: true }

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
            body: body.replace(
                'return getContext();',
                'return window.antiquitySession = getContext();'
            )
        })
    })
}

export async function openScenario(page: Page, name: string) {
    await exposeSession(page)
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText(name, { exact: true }).click()
    await expect.poll(() => page.evaluate(() => !!window.antiquitySession)).toBe(true)
    await page.evaluate(async () => {
        await document.fonts.ready
    })
    await settle(page)
}

export async function settle(page: Page) {
    await expect.poll(() => page.evaluate(() => window.antiquitySession.busy)).toBe(false)
}

export function actionCount(page: Page): Promise<number> {
    return page.evaluate(() => window.antiquitySession.gameState.actionCount)
}

export function map(page: Page) {
    return page.locator('svg.map')
}

export function hex(page: Page, id: string) {
    return page.getByRole('button', { name: `Hex ${id}`, exact: true })
}

export function targets(page: Page): Promise<string[]> {
    return page.evaluate(() => [...window.antiquitySession.land.targets.keys()])
}
