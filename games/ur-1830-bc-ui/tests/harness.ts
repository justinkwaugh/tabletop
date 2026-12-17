import { expect, type Page } from '@playwright/test'
import type { UrGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        urSession: UrGameSession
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
            body: body.replace('return getContext();', 'return window.urSession = getContext();')
        })
    })
}

export async function openScenario(page: Page, name: string) {
    await exposeSession(page)
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText(name, { exact: true }).click()
    await expect.poll(() => page.evaluate(() => !!window.urSession)).toBe(true)
    await expect(page.getByRole('img', { name: 'The land between the rivers' })).toBeVisible()
    await settle(page)
}

export async function settle(page: Page) {
    await expect.poll(() => page.evaluate(() => window.urSession.updatingVisibleState)).toBe(false)
}

export function actionCount(page: Page) {
    return page.evaluate(() => window.urSession.gameState.actionCount)
}

export function undoButton(page: Page) {
    return page.getByRole('button', { name: 'Undo', exact: true })
}

// The areas the board lights for a press, as `mark` names them.
export function marked(page: Page, mark: string) {
    return page.locator(`polygon.target[data-mark=${mark}]`)
}

// Presses a lit area by keyboard, which reaches it wherever a piece stands over it.
export async function pressArea(page: Page, mark: string, index = 0) {
    await marked(page, mark).nth(index).dispatchEvent('keydown', { key: 'Enter' })
    await settle(page)
}
