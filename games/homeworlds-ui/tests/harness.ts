import { expect, type Page } from '@playwright/test'
import type { HomeworldsGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        hwSession: HomeworldsGameSession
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
            body: body.replace('return getContext();', 'return window.hwSession = getContext();')
        })
    })
}

async function ready(page: Page) {
    await expect.poll(() => page.evaluate(() => !!window.hwSession)).toBe(true)
    await expect(page.getByRole('group', { name: 'Homeworlds star map' })).toBeVisible()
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

// A new game where the players build their own homeworlds.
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
    await expect.poll(() => page.evaluate(() => window.hwSession.updatingVisibleState)).toBe(false)
}

export function actionCount(page: Page) {
    return page.evaluate(() => window.hwSession.gameState.actionCount)
}

export function undoButton(page: Page) {
    return page.getByRole('button', { name: 'UNDO', exact: true })
}

// Taps a board button by keyboard, which reaches it wherever a piece stands over it.
export function press(page: Page, name: string | RegExp) {
    return page
        .getByRole('button', { name, exact: typeof name === 'string' })
        .first()
        .press('Enter')
}

// Chooses a power from the prompt.
export function power(page: Page, name: string) {
    return page.getByRole('menuitem', { name, exact: true }).click()
}

// What the star map marks and draws now.
export function marks(page: Page) {
    return page.evaluate(() => {
        const count = (selector: string) =>
            document.querySelectorAll(`svg.hw-board ${selector}`).length
        return {
            ships: count('.mark.ship'),
            chosen: count('.mark.ship.chosen'),
            faded: count('.mark.ship.faded'),
            targets: count('.mark.target'),
            captures: count('.mark.capture'),
            lanes: count('.lane.open'),
            rings: count('.ring.open'),
            badges: count('.catastrophe')
        }
    })
}

export const EFFECTS = [
    'beam',
    'net',
    'build',
    'trail',
    'swirl',
    'tether',
    'boom',
    'sacrifice',
    'sparks',
    'ripple'
] as const

// Records each effect drawn on the star map from now until `seenEffects`.
export function watchEffects(page: Page) {
    return page.evaluate((names) => {
        const board = document.querySelector('svg.hw-board')
        if (board === null) throw Error('The star map is drawn')
        const seen = new Set<string>()
        Reflect.set(window, 'seenEffects', seen)
        const note = () => {
            for (const name of names) {
                const selector = name === 'ripple' ? '.ripples ellipse' : `g.${name}`
                if (board.querySelector(selector)) seen.add(name)
            }
        }
        Reflect.get(window, 'effectWatch')?.disconnect()
        const watch = new MutationObserver(note)
        watch.observe(board, { childList: true, subtree: true })
        Reflect.set(window, 'effectWatch', watch)
    }, EFFECTS)
}

export function seenEffects(page: Page) {
    return page.evaluate(() => {
        Reflect.get(window, 'effectWatch')?.disconnect()
        return [...(Reflect.get(window, 'seenEffects') as Set<string>)].toSorted()
    })
}

// The share of two screenshots' pixels that differ by more than anti-aliasing does.
export function differingShare(page: Page, a: Buffer, b: Buffer) {
    return page.evaluate(
        async ([a, b]) => {
            const pixels = async (data: string) => {
                const image = new Image()
                image.src = `data:image/png;base64,${data}`
                await image.decode()
                const canvas = document.createElement('canvas')
                canvas.width = image.width
                canvas.height = image.height
                const context = canvas.getContext('2d')
                if (context === null) throw Error('A canvas draws')
                context.drawImage(image, 0, 0)
                return context.getImageData(0, 0, canvas.width, canvas.height).data
            }
            const [p, q] = await Promise.all([pixels(a), pixels(b)])
            if (p.length !== q.length) return 1
            let differing = 0
            for (let i = 0; i < p.length; i += 4) {
                const most = Math.max(
                    Math.abs(p[i]! - q[i]!),
                    Math.abs(p[i + 1]! - q[i + 1]!),
                    Math.abs(p[i + 2]! - q[i + 2]!)
                )
                if (most > 24) differing += 1
            }
            return differing / (p.length / 4)
        },
        [a.toString('base64'), b.toString('base64')]
    )
}
