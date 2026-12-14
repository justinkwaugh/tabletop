import { expect, type Page } from '@playwright/test'
import type { ZimbabweGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        gzSession: ZimbabweGameSession
        gzPoses?: string[]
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
            body: body.replace('return getContext();', 'return window.gzSession = getContext();')
        })
    })
}

export async function openScenario(page: Page, name: string) {
    await exposeSession(page)
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText(name, { exact: true }).click()
    await expect.poll(() => page.evaluate(() => !!window.gzSession)).toBe(true)
    await expect(page.getByTestId('gz-board')).toBeVisible()
    await settle(page)
}

export async function settle(page: Page) {
    await expect.poll(() => page.evaluate(() => window.gzSession.updatingVisibleState)).toBe(false)
    await expect.poll(() => page.evaluate(() => window.gzSession.busy)).toBe(false)
}

export function actionCount(page: Page) {
    return page.evaluate(() => window.gzSession.gameState.actionCount)
}

export function undoButton(page: Page) {
    return page.getByRole('button', { name: 'Undo', exact: true })
}

export function pressTargets(page: Page) {
    return page.locator('[data-testid^="gz-press-"]')
}

export function reachableSquares(page: Page) {
    return pressTargets(page).evaluateAll((targets) =>
        targets
            .filter((target) => {
                const rect = target.getBoundingClientRect()
                const hit = document.elementFromPoint(
                    rect.x + rect.width / 2,
                    rect.y + rect.height / 2
                )
                return hit === target
            })
            .map((target) => target.getAttribute('data-testid') ?? '')
    )
}

// Presses a square by keyboard, which reaches it wherever a piece stands over it.
export async function pressSquare(page: Page, cell: string) {
    await page.getByTestId(`gz-press-${cell}`).dispatchEvent('keydown', { key: 'Enter' })
    await settle(page)
}

export function activePlayer(page: Page) {
    return page.evaluate(() => window.gzSession.gameState.activePlayerIds[0])
}

export function cattleOf(page: Page, playerId: string) {
    return page.evaluate(([id]) => window.gzSession.gameState.cattle(id), [playerId])
}

// Places a craftsman on the nth marked square; `price` is asked of a type new to the player.
export async function placeCraftsman(
    page: Page,
    craftsman: { name: string; type: string },
    target: number,
    price?: number
) {
    if ((await page.evaluate(() => window.gzSession.craftsmanType)) !== craftsman.type) {
        await page.getByRole('button', { name: new RegExp(`^${craftsman.name},`) }).click()
    }
    await pressTargets(page).nth(target).dispatchEvent('keydown', { key: 'Enter' })
    const picker = page.getByTestId('gz-placement-picker')
    const press = price === undefined ? 'Place here' : `${price} cattle`
    await picker.getByRole('button', { name: press }).click()
    await settle(page)
}
