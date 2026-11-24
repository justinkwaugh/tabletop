import { expect, test, type Page } from '@playwright/test'
import { actionArea, failOnPageErrors, map, openScenario, settle, table } from './table.js'

failOnPageErrors()

function gameColumn(page: Page) {
    return table(page).locator('.game-column')
}

// A sideways finger swipe at the point, as the device's own scrolling takes it.
async function swipe(page: Page, at: { x: number; y: number }, distance: number) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.synthesizeScrollGesture', {
        x: at.x,
        y: at.y,
        xDistance: distance,
        yDistance: 0,
        gestureSourceType: 'touch',
        speed: 1200
    })
    await cdp.detach()
}

async function doubleTap(page: Page, at: { x: number; y: number }) {
    await page.touchscreen.tap(at.x, at.y)
    await page.waitForTimeout(80)
    await page.touchscreen.tap(at.x, at.y)
}

// Nothing sticks out of the screen, and nothing in the game column scrolls sideways.
async function expectFitsTheScreen(page: Page) {
    const widths = await page.evaluate(() => {
        const column = document.querySelector('[data-game-ui="prairie-railroads"] .game-column')
        return {
            page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            column: column ? column.scrollWidth - column.clientWidth : -1
        }
    })
    expect(widths).toEqual({ page: 0, column: 0 })
}

const DENSE_PANELS = [
    'Initial auction',
    'Choose a card',
    'Growth fallback',
    'Railroad choice',
    'Build targets',
    'Delegation',
    'Offer stock own card',
    'Own share auction',
    'Game end'
]

test('opens on the game column, with the sidebar a swipe away', async ({ page }) => {
    await openScenario(page, 'Choose a card')
    const players = table(page).getByRole('tab', { name: 'Players' })
    const column = await gameColumn(page).boundingBox()
    expect(column?.x).toBeGreaterThanOrEqual(0)
    expect((column?.x ?? 0) + (column?.width ?? 0)).toBeLessThanOrEqual(391)
    await expect(players).not.toBeInViewport()

    const header = await actionArea(page).boundingBox()
    await swipe(page, { x: 200, y: (header?.y ?? 0) + 10 }, 380)
    await expect(players).toBeInViewport()
    await expectFitsTheScreen(page)
})

for (const scenario of DENSE_PANELS) {
    test(`${scenario}: fits 390 px with nothing scrolling sideways`, async ({ page }) => {
        await openScenario(page, scenario)
        await expectFitsTheScreen(page)
    })
}

test('every control in the action panel is tall enough to tap', async ({ page }) => {
    for (const scenario of [
        'Choose a card',
        'Railroad choice',
        'Growth fallback',
        'Initial auction'
    ]) {
        await openScenario(page, scenario)
        const heights = await actionArea(page)
            .locator('button')
            .evaluateAll((buttons) =>
                buttons.map((button) => button.getBoundingClientRect().height)
            )
        expect(heights.length).toBeGreaterThan(0)
        for (const height of heights) expect(height).toBeGreaterThanOrEqual(34)
    }
})

test('the map is drawn as one surface at its displayed size', async ({ page }) => {
    await openScenario(page, 'Build targets')
    await expect(map(page)).toHaveCount(1)
    // At rest the wrapper lays the map out at the scale it shows, so no transform scales it.
    await expect
        .poll(() =>
            map(page).evaluate((svg) => {
                let scale = 1
                for (let node = svg.parentElement; node; node = node.parentElement) {
                    const transform = getComputedStyle(node).transform
                    if (transform !== 'none') scale *= new DOMMatrix(transform).a
                    if (node.matches('.board-frame')) break
                }
                return Math.abs(scale - 1) < 0.02
            })
        )
        .toBe(true)
})

test('a double tap on the map opens full screen, but not on a target', async ({ page }) => {
    await openScenario(page, 'Build targets')
    const target = table(page).locator('[data-link]').first()
    const box = await target.boundingBox()
    expect(box).not.toBeNull()
    await doubleTap(page, {
        x: (box?.x ?? 0) + (box?.width ?? 0) / 2,
        y: (box?.y ?? 0) + (box?.height ?? 0) / 2
    })
    await settle(page)
    await expect(page.getByRole('dialog')).toHaveCount(0)

    const surface = await map(page).boundingBox()
    // The map key's row along the bottom holds no target.
    await doubleTap(page, {
        x: (surface?.x ?? 0) + 8,
        y: (surface?.y ?? 0) + (surface?.height ?? 0) - 6
    })
    await expect(page.getByRole('dialog')).toHaveCount(1)
})
