import { expect, type Locator, type Page } from '@playwright/test'
import type { TakGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        takSession: TakGameSession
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
            body: body.replace('return getContext();', 'return window.takSession = getContext();')
        })
    })
}

async function ready(page: Page) {
    await expect.poll(() => page.evaluate(() => !!window.takSession)).toBe(true)
    await expect(page.getByRole('group', { name: 'Tak board' })).toBeVisible()
    await settle(page)
}

export async function openScenario(page: Page, name: string, { clock = false } = {}) {
    await exposeSession(page)
    if (clock) await page.clock.install()
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText(name, { exact: true }).click()
    await ready(page)
}

export async function createGame(page: Page) {
    await exposeSession(page)
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'New game', exact: true }).click()
    await page.getByPlaceholder('choose a name for your game').fill('Table')
    await page
        .getByPlaceholder('optional reproduction seed')
        .fill('0123456789abcdef0123456789abcdef')
    const names = page.getByPlaceholder('player name')
    for (let i = 1; i < (await names.count()); i++) await names.nth(i).fill(`Player ${i + 1}`)
    await page.getByRole('button', { name: 'Create Game', exact: true }).click()
    // The form's modal dialog keeps the board inert, out of reach of the keyboard, until it has
    // closed.
    await expect(page.locator('dialog[open][class*="backdrop:"]')).toHaveCount(0)
    await ready(page)
}

export async function settle(page: Page) {
    await expect.poll(() => page.evaluate(() => window.takSession.updatingVisibleState)).toBe(false)
}

export function actionCount(page: Page) {
    return page.evaluate(() => window.takSession.gameState.actionCount)
}

export function undoButton(page: Page) {
    return page.getByRole('button', { name: 'UNDO', exact: true })
}

// Taps a board button by keyboard, which reaches it wherever a piece stands over it.
export function press(page: Page, name: string) {
    return page.getByRole('button', { name, exact: true }).press('Enter')
}

// A space's place on the board: column A as 0, row 1 as 0.
export function space(name: string) {
    return { col: name.charCodeAt(0) - 'A'.charCodeAt(0), row: Number(name.slice(1)) - 1 }
}

export function stackAt(page: Page, name: string) {
    return page.evaluate(
        (coords) => [...window.takSession.gameState.board.stackAt(coords)],
        space(name)
    )
}

export function isWallAt(page: Page, name: string) {
    return page.evaluate(
        (coords) => window.takSession.gameState.board.isWallAt(coords),
        space(name)
    )
}

// The pieces the game holds on the board, and the pieces drawn there, the faint hover aside.
export function piecesHeld(page: Page) {
    return page.evaluate(() => window.takSession.gameState.board.piecesOnBoard())
}

export function piecesDrawn(page: Page) {
    return page.locator('svg.tak-board g.piece:not(.ghost)').count()
}

// Walls drawn standing, by the look each piece is drawn with.
export function wallsDrawn(page: Page) {
    return page.locator('svg.tak-board g.piece:not(.ghost) use[href*="-wall-"]').count()
}

export function activePlayer(page: Page) {
    return page.evaluate(() => window.takSession.gameState.activePlayerIds[0])
}

// The panel's prompt row.
export function panel(page: Page) {
    return page.locator('.panel').first()
}

const VIEW_OPTIONS = new Set(['Coordinates', 'Shaped pieces', 'On the points'])

// A view toggle by its name; for an option in the view menu, the menu is opened first.
export async function viewControl(page: Page, name: string): Promise<Locator> {
    if (!VIEW_OPTIONS.has(name)) return page.getByRole('button', { name, exact: true }).first()
    const option = page.getByRole('menuitemcheckbox', { name, exact: true })
    if (!(await option.isVisible())) {
        await page.getByRole('button', { name: 'View options', exact: true }).first().click()
    }
    await expect(option).toBeVisible()
    return option
}

export async function closeViewMenu(page: Page) {
    const menu = page.getByRole('menu', { name: 'View options' })
    if (!(await menu.isVisible())) return
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
}

// Switches a view toggle or option, the view menu closed again after.
export async function toggleView(page: Page, name: string) {
    await (await viewControl(page, name)).click()
    await closeViewMenu(page)
}
