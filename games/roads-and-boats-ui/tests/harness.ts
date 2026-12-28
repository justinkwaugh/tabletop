import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import type { RoadsAndBoatsGameState, TileId, Transporter } from '@tabletop/roads-and-boats'
import type { RoadsAndBoatsGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        roadsSession: RoadsAndBoatsGameSession
    }
}

export const DESK = { viewport: { width: 1440, height: 900 }, hasTouch: false, isMobile: false }
export const PHONE = { viewport: { width: 390, height: 720 }, hasTouch: true, isMobile: true }
export const SIDEWAYS = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }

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
            body: body.replace('return getContext();', 'return window.roadsSession = getContext();')
        })
    })
}

type Change = (state: RoadsAndBoatsGameState) => void

async function serveChanged(page: Page, name: string, change: Change) {
    const file = `${name.toLowerCase().replaceAll(' ', '-')}.json`
    const path = new URL(`../src/scenarios/${file}`, import.meta.url)
    const scenario: { state: RoadsAndBoatsGameState } = JSON.parse(readFileSync(path, 'utf8'))
    change(scenario.state)
    await page.route(`**/scenarios/${file}*`, (route) =>
        route.fulfill({
            contentType: 'text/javascript',
            body: `export default ${JSON.stringify(scenario)}`
        })
    )
}

export async function openScenario(page: Page, name: string, change?: Change) {
    await exposeSession(page)
    if (change) await serveChanged(page, name, change)
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText(name, { exact: true }).click()
    await expect.poll(() => page.evaluate(() => !!window.roadsSession)).toBe(true)
    await page.evaluate(async () => {
        await document.fonts.ready
    })
    await settle(page)
}

export async function settle(page: Page) {
    await expect
        .poll(() =>
            page.evaluate(() => window.roadsSession.busy || window.roadsSession.animator.presenting)
        )
        .toBe(false)
}

export function actionCount(page: Page): Promise<number> {
    return page.evaluate(() => window.roadsSession.gameState.actionCount)
}

export function map(page: Page) {
    return page.locator('svg.map')
}

// Waits until the map no longer glides or zooms.
export async function mapAtRest(page: Page) {
    const rests = () =>
        map(page).evaluate(async (svg) => {
            const place = () => JSON.stringify(svg.getBoundingClientRect())
            const before = place()
            await new Promise((resolve) => setTimeout(resolve, 100))
            return place() === before
        })
    await expect.poll(rests).toBe(true)
}

export async function pressAt(page: Page, x: number, y: number) {
    if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(x, y)
    else await page.mouse.click(x, y)
}

// Presses a tile where the board draws it, off its middle by so many units of the board.
export async function pressTile(page: Page, tile: TileId, dx = 0, dy = 0) {
    await mapAtRest(page)
    const [q, r] = tile.split(',').map(Number)
    const at = await map(page).evaluate(
        (svg, { q, r, dx, dy }) => {
            if (!(svg instanceof SVGSVGElement)) throw Error('The map is an SVG')
            const shown = svg.getBoundingClientRect()
            const box = svg.viewBox.baseVal
            const scale = shown.width / box.width
            const width = 356
            const x = shown.left + (width * (q + r / 2) + dx - box.x) * scale
            const y = shown.top + ((width / Math.sqrt(3)) * 1.5 * r + dy - box.y) * scale
            return { x, y, isInSight: svg.contains(document.elementFromPoint(x, y)) }
        },
        { q, r, dx, dy }
    )
    expect(at.isInSight, `Tile ${tile} is in sight`).toBe(true)
    await pressAt(page, at.x, at.y)
}

export function placeTransporter(
    state: RoadsAndBoatsGameState,
    id: string,
    changes: Partial<Transporter>
) {
    const transporter = state.transporters.find((one) => one.id === id)
    if (!transporter) throw Error(`No transporter ${id}`)
    Object.assign(transporter, changes)
}
