import { expect, test, type Page } from '@playwright/test'
import { choices, expectNoErrors, openScenario, settle, watchErrors } from './harness.js'

// What happens on the page while a move plays: marks put up then belong to the state being
// left, and a mask in flight follows the masks it flies between.

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

type Seen = { updating: boolean; opacities: string[] }

declare global {
    interface Window {
        seen: Seen[]
    }
}

const COST_SPOTS = 'svg.mx-board :is(.cost-spot, .cost-number)'

async function moveCostsOff(page: Page) {
    if (await page.evaluate(() => window.mexicaSession.moveCosts)) {
        await page.evaluate(() => window.mexicaSession.toggleMoveCosts())
    }
}

test('cost spots switched on during a walk start hidden', async ({ page }) => {
    await openScenario(page, 'Jump over')
    await moveCostsOff(page)
    await page.evaluate((spots) => {
        window.seen = []
        window.mexicaSession.addGameStateChangeListener(async ({ action }) => {
            if (action === undefined) return
            // Once the walk plays, and two frames on, so the spots are drawn.
            setTimeout(() => {
                window.mexicaSession.toggleMoveCosts()
                requestAnimationFrame(() =>
                    requestAnimationFrame(() => {
                        window.seen.push({
                            updating: window.mexicaSession.updatingVisibleState,
                            opacities: [...document.querySelectorAll(spots)].map(
                                (node) => getComputedStyle(node).opacity
                            )
                        })
                    })
                )
            }, 150)
        })
    }, COST_SPOTS)
    const [to] = await choices(page)
    await page.getByRole('button', { name: to, exact: true }).press('Enter')
    await expect.poll(() => page.evaluate(() => window.seen.length)).toBe(1)
    await settle(page)
    const [during] = await page.evaluate(() => window.seen)
    expect(during.updating).toBe(true)
    expect(during.opacities.length).toBeGreaterThan(0)
    expect(new Set(during.opacities)).toEqual(new Set(['0']))
    // The new state's spots show once it is.
    const shown = await page.evaluate(
        (spots) =>
            [...document.querySelectorAll(spots)].map((node) => getComputedStyle(node).opacity),
        COST_SPOTS
    )
    expect(shown.length).toBeGreaterThan(0)
    expect(new Set(shown)).toEqual(new Set(['1']))
})

test('a cost pill hovered again during a walk starts hidden', async ({ page }) => {
    await openScenario(page, 'Jump over')
    await moveCostsOff(page)
    const [to] = await choices(page)
    const box = await page.getByRole('button', { name: to, exact: true }).boundingBox()
    expect(box).not.toBeNull()
    const x = (box?.x ?? 0) + (box?.width ?? 0) / 2
    const y = (box?.y ?? 0) + (box?.height ?? 0) / 2
    await page.mouse.move(x, y)
    await expect(page.locator('svg.mx-board .hover-cost')).toHaveCount(1)
    await page.mouse.down()
    await page.mouse.up()
    await page.mouse.move(5, 5)
    await page.mouse.move(x, y)
    const during = await page.evaluate(() => ({
        updating: window.mexicaSession.updatingVisibleState,
        opacities: [...document.querySelectorAll('svg.mx-board .hover-cost')].map(
            (node) => getComputedStyle(node).opacity
        )
    }))
    await settle(page)
    expect(during.updating).toBe(true)
    expect(during.opacities).toEqual(['0'])
})

// The supply's mask: the figure before its "+1".
function supplyCentre() {
    const label = document.querySelector('svg.mx-board .supply text.plus')
    const rect = label?.previousElementSibling?.getBoundingClientRect()
    return rect === undefined
        ? undefined
        : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

function flierCentre() {
    const rect = document.querySelector('.flier')?.getBoundingClientRect()
    return rect === undefined
        ? undefined
        : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

type Centre = { x: number; y: number }

function distance(from: Centre | undefined, to: Centre | undefined): number {
    if (from === undefined || to === undefined) throw new Error('Nothing drawn to measure')
    return Math.hypot(to.x - from.x, to.y - from.y)
}

test('a mask flying back to the supply lands on it after the page changes size', async ({
    page
}) => {
    await openScenario(page, 'Middle game', { clock: true })
    await page.locator('.tray button[title^="Take an action token"]').click()
    await settle(page)
    const before = await page.evaluate(supplyCentre)
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500))
    await page.clock.runFor(20)
    // Undo flies the mask back from the card to the supply, within QUICK.
    await page.evaluate(() => void window.mexicaSession.undo())
    await page.clock.runFor(40)
    await expect(page.locator('.flier')).toHaveCount(1)
    // A resize moves the supply at once, as a turned phone or a fullscreen change does; a zoom
    // moves it the same way over its own frames.
    const size = page.viewportSize()
    await page.setViewportSize({ width: size?.width ?? 1280, height: (size?.height ?? 900) - 260 })
    // The board lays itself out again a moment after the page has its new size.
    await expect
        .poll(async () => distance(before, await page.evaluate(supplyCentre)))
        .toBeGreaterThan(20)
    await page.clock.runFor(120)
    const supply = await page.evaluate(supplyCentre)
    const flier = await page.evaluate(flierCentre)
    await page.clock.resume()
    await settle(page)
    // The mask, nearly landed, is over where the supply is now.
    expect(distance(flier, supply)).toBeLessThan(12)
})
