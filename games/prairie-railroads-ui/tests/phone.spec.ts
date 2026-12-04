import { expect, test, type Page } from '@playwright/test'
import {
    SCENARIOS,
    actionArea,
    failOnPageErrors,
    map,
    openScenario,
    settle,
    table
} from './table.js'

failOnPageErrors()

// A sideways finger drag across the screen at the height, rightwards for a positive distance, as
// the layout's pager takes it: a finger down, moving in steps, then lifted.
async function swipe(page: Page, y: number, distance: number) {
    const cdp = await page.context().newCDPSession(page)
    const width = page.viewportSize()?.width ?? 390
    const from = distance > 0 ? 20 : width - 20
    const steps = 20
    await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: from, y }]
    })
    for (let step = 1; step <= steps; step++) {
        await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: from + (distance * step) / steps, y }]
        })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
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

// Scenario 17 of the UI contract: the platform's default layout on a phone, every scenario
// fitting 390 px.
test('17. Phone: opens on the game column, with the sidebar and the railroads a swipe away', async ({
    page
}) => {
    await openScenario(page, 'Choose a card')
    const players = table(page).getByRole('tab', { name: 'Players' })
    const railroads = table(page).locator('.railroad-pane').getByRole('heading', {
        name: 'Railroads'
    })
    // The platform's layout opens its scroller with the game column centred. The game column is
    // 90% of the screen wide, so the sidebar's last few pixels peek in at the left edge and the
    // railroads' pane at the right, 5 vw each less the gaps.
    await expect
        .poll(() =>
            page.evaluate(() => {
                const root = document.querySelector('[data-game-ui="prairie-railroads"]')
                const column = root?.querySelector('.game-column')
                const sidebar = column?.previousElementSibling
                const end = column?.nextElementSibling
                if (!column || !sidebar || !end) return undefined
                const columnBox = column.getBoundingClientRect()
                return {
                    columnLeft: Math.round(columnBox.left),
                    columnWidth: Math.round(columnBox.width),
                    peek: Math.round(sidebar.getBoundingClientRect().right),
                    endPeek: Math.round(innerWidth - end.getBoundingClientRect().left)
                }
            })
        )
        .toEqual({ columnLeft: 19, columnWidth: 351, peek: 11, endPeek: 12 })
    await expect(players).not.toBeInViewport()
    // Only the pane's edge shows, a few pixels of its heading among it.
    await expect(railroads).not.toBeInViewport({ ratio: 0.2 })

    // Each swipe turns one page: right to the sidebar, then left twice to the railroads.
    const header = await actionArea(page).boundingBox()
    const y = (header?.y ?? 0) + 10
    await swipe(page, y, 340)
    await expect(players).toBeInViewport()
    await expectFitsTheScreen(page)
    await swipe(page, y, -340)
    await expect(players).not.toBeInViewport()
    await swipe(page, y, -340)
    await expect(railroads).toBeInViewport({ ratio: 1 })
    await expectFitsTheScreen(page)
})

for (const scenario of SCENARIOS) {
    test(`17. Phone: ${scenario} fits 390 px with nothing scrolling sideways`, async ({ page }) => {
        await openScenario(page, scenario)
        await expectFitsTheScreen(page)
    })
}

// The controls the title draws outside the map: the turn header's Undo, the action panel's
// buttons and bid field, the railroad cards' choices and the history's turn headings. The
// zoom strip, the sidebar tabs and the history strip are the platform's, at its sizes.
const TITLE_CONTROLS = [
    '.header button',
    '.action-area button',
    '.action-area input',
    '.railroad-pane button',
    '.history [role="button"]'
].join(', ')

async function controlHeights(page: Page): Promise<string[]> {
    return table(page)
        .locator(TITLE_CONTROLS)
        .evaluateAll((controls) =>
            controls
                .filter((control) => control.getBoundingClientRect().width > 0)
                .map(
                    (control) =>
                        `${control.getAttribute('aria-label') ?? control.textContent?.trim()} ${Math.round(control.getBoundingClientRect().height)}`
                )
        )
}

test('17. Phone: every control the title draws is tall enough to tap', async ({ page }) => {
    test.setTimeout(120_000)
    for (const scenario of [
        'Choose a card',
        'Railroad choice',
        'Growth fallback',
        'Initial auction',
        'Offer stock auction',
        'Double build',
        'Game end tied'
    ]) {
        await openScenario(page, scenario)
        await table(page).getByRole('tab', { name: 'Players' }).click({ force: true })
        const shown = await controlHeights(page)
        await table(page).getByRole('tab', { name: 'History' }).click({ force: true })
        const heights = [...shown, ...(await controlHeights(page))]
        expect(heights.length).toBeGreaterThan(0)
        const short = heights.filter((entry) => Number(entry.split(' ').at(-1)) < 34)
        expect(short, scenario).toEqual([])
    }
})

test('17. Phone: the map is drawn as one surface at its displayed size', async ({ page }) => {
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

test('17. Phone: a double tap on the map opens full screen, but not on a target', async ({
    page
}) => {
    await openScenario(page, 'Build targets')
    // A lit segment in the part of the map in view.
    const surface = await table(page).locator('.board-frame').boundingBox()
    const targets = await table(page).locator('[data-link]').all()
    let box: Awaited<ReturnType<(typeof targets)[number]['boundingBox']>> = null
    for (const target of targets) {
        const candidate = await target.boundingBox()
        const centre = candidate && {
            x: candidate.x + candidate.width / 2,
            y: candidate.y + candidate.height / 2
        }
        if (
            surface &&
            centre &&
            centre.x > surface.x + 20 &&
            centre.x < surface.x + surface.width - 20 &&
            centre.y > surface.y + 20 &&
            centre.y < surface.y + surface.height - 20
        ) {
            box = candidate
            break
        }
    }
    expect(box).not.toBeNull()
    await doubleTap(page, {
        x: (box?.x ?? 0) + (box?.width ?? 0) / 2,
        y: (box?.y ?? 0) + (box?.height ?? 0) / 2
    })
    await settle(page)
    await expect(page.getByRole('dialog')).toHaveCount(0)

    const drawn = await map(page).boundingBox()
    // The map key's row along the bottom holds no target; tap it where it is in view.
    await doubleTap(page, {
        x: Math.max(drawn?.x ?? 0, surface?.x ?? 0) + 8,
        y:
            Math.min(
                (drawn?.y ?? 0) + (drawn?.height ?? 0),
                (surface?.y ?? 0) + (surface?.height ?? 0)
            ) - 6
    })
    await expect(page.getByRole('dialog')).toHaveCount(1)
})
