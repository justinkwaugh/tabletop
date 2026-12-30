import { expect, type Locator, type Page } from '@playwright/test'
import type { HorselessGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        horselessSession: HorselessGameSession
    }
}

export const DESK = { viewport: { width: 1440, height: 900 }, hasTouch: false, isMobile: false }
// What the browser's own bars leave of a phone.
export const PHONE = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true }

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
                'return window.horselessSession = getContext();'
            )
        })
    })
}

export async function openScenario(page: Page, name: string) {
    await exposeSession(page)
    await page.goto('/')
    const item = page.getByText(name, { exact: true })
    await expect(async () => {
        await page.getByRole('button', { name: 'Scenarios' }).click()
        await expect(item).toBeVisible({ timeout: 1000 })
    }).toPass()
    await item.click()
    await expect.poll(() => page.evaluate(() => !!window.horselessSession)).toBe(true)
    await page.evaluate(async () => {
        await document.fonts.ready
    })
    await settle(page)
}

export async function settle(page: Page) {
    await expect.poll(() => page.evaluate(() => window.horselessSession.busy)).toBe(false)
}

export function actionCount(page: Page): Promise<number> {
    return page.evaluate(() => window.horselessSession.gameState.actionCount)
}

function isPhone(page: Page): boolean {
    return page.viewportSize()?.width === PHONE.viewport.width
}

export function press(page: Page, target: Locator) {
    return isPhone(page) ? target.tap() : target.click()
}

/** Where the middle of a square of the factory floor lies on the screen, once the view holds still. */
async function squareAt(page: Page, x: number, y: number) {
    const floor = page.locator('svg.factory')
    let last = ''
    await expect(async () => {
        const now = JSON.stringify(await floor.boundingBox())
        const isSteady = now === last
        last = now
        expect(isSteady).toBe(true)
    }).toPass({ intervals: [50] })
    const box = await floor.boundingBox()
    const view = await floor.getAttribute('viewBox')
    if (!box || !view) throw Error('No factory is on screen')
    const [left, top, width, height] = view.split(' ').map(Number)
    const square = 40
    return {
        x: box.x + (((x + 0.5) * square - left) / width) * box.width,
        y: box.y + (((y + 0.5) * square - top) / height) * box.height
    }
}

export async function pressSquare(page: Page, x: number, y: number) {
    const at = await squareAt(page, x, y)
    if (isPhone(page)) await page.touchscreen.tap(at.x, at.y)
    else await page.mouse.click(at.x, at.y)
}

export async function hoverSquare(page: Page, x: number, y: number) {
    const at = await squareAt(page, x, y)
    await page.mouse.move(at.x, at.y, { steps: 3 })
}

type Square = readonly [x: number, y: number]

export async function dragSquare(page: Page, from: Square, to: Square) {
    const start = await squareAt(page, ...from)
    const end = await squareAt(page, ...to)
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move((start.x + end.x) / 2, (start.y + end.y) / 2, { steps: 4 })
    await page.mouse.move(end.x, end.y, { steps: 4 })
    await page.mouse.up()
}

export function planned(page: Page) {
    return page.evaluate(() => {
        const { plan } = window.horselessSession.works
        return {
            stations: plan.stations.map(({ type, x, y }) => ({ type, x, y })),
            arrows: plan.indicators.length,
            floor: plan.expansion !== undefined
        }
    })
}

/** Drags a part from the belt to a square of the floor, or to a point of the screen. */
export async function dragPart(page: Page, part: Locator, to: Square | { x: number; y: number }) {
    await part.scrollIntoViewIfNeeded()
    const box = await part.boundingBox()
    if (!box) throw Error('The part is not on the belt')
    const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    const end = 'x' in to ? to : await squareAt(page, ...to)
    if (!isPhone(page)) {
        await page.mouse.move(start.x, start.y)
        await page.mouse.down()
        await page.mouse.move(end.x, end.y, { steps: 6 })
        await page.mouse.up()
        return
    }
    const client = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove', x: number, y: number) =>
        client.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y }] })
    // The part hovers this far above the finger.
    const finger = end.y + 52
    await touch('touchStart', start.x, start.y)
    for (const share of [0.1, 0.2, 0.4, 0.6, 0.8, 1]) {
        await touch('touchMove', start.x, start.y + (finger - start.y) * share)
    }
    await touch('touchMove', end.x, finger)
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
