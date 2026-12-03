import { expect, test, type Page } from '@playwright/test'
import {
    board,
    chooseBoardLook,
    collectPageErrors,
    litHexes,
    openScenario,
    pressHex,
    settled,
    tabTo
} from './helpers.js'

// Art plan, The terrain atlas: every map's ground opens on the classic sea by default; the player's
// board-look button switches it to the atlas, drawn from paths made ahead of time, and back, saves
// the choice to their account, and keeps it across a reload. At the desktop (1440 × 900) and phone
// (390 × 844) sizes.
collectPageErrors()

const consoleErrors = new WeakMap<Page, string[]>()

test.beforeEach(async ({ page }, testInfo) => {
    await page.setViewportSize(
        testInfo.project.use.hasTouch ? { width: 390, height: 844 } : { width: 1440, height: 900 }
    )
    const errors: string[] = []
    consoleErrors.set(page, errors)
    page.on('console', (message) => {
        // A phone's ResizeObserver loop comes from the harness's Scenarios dropdown, not the title.
        if (message.type() === 'error' && !/ResizeObserver loop/.test(message.text())) {
            errors.push(message.text())
        }
    })
})

test.afterEach(({ page }) => {
    expect(consoleErrors.get(page)).toEqual([])
})

/** Each map's building turn in the harness. */
const MAPS = [
    { map: 'USA', scenario: 'Yellow starts' },
    { map: 'Australia', scenario: 'Australia perth chain' },
    { map: 'Canada', scenario: 'Canada toronto' },
    { map: 'France', scenario: 'France paris ring' },
    { map: 'Germany', scenario: 'Germany berlin' }
]

function boardLookButton(page: Page) {
    return page.locator('[data-board-look-button]')
}

async function shoot(page: Page, name: string) {
    const png = await page.locator('[data-rtr-table] .grow-0.overflow-hidden').screenshot()
    await test.info().attach(name, { body: png, contentType: 'image/png' })
}

/**
 * Every place a name breaks a rule: on a hex, the map's title or the start legend (a few units
 * clear), or across the frame's neat line. Read from the drawn board, each name's box turned as
 * it is drawn.
 */
function nameFaults(page: Page): Promise<string[]> {
    return board(page).evaluate((svg) => {
        const box = (element: Element | null) =>
            element instanceof SVGGraphicsElement ? element.getBBox() : undefined
        const viewBox = svg instanceof SVGSVGElement ? svg.viewBox.baseVal : undefined
        const frameIn = 9.45
        const hexes = [...svg.querySelectorAll('g.ground > polygon:not([data-city-centre])')].map(
            (polygon) =>
                (polygon.getAttribute('points') ?? '')
                    .trim()
                    .split(/\s+/)
                    .map((pair) => pair.split(',').map(Number))
        )
        const inside = ([x, y]: number[], polygon: number[][]) => {
            let hit = false
            for (
                let index = 0, previous = polygon.length - 1;
                index < polygon.length;
                previous = index++
            ) {
                const [xi, yi] = polygon[index]
                const [xj, yj] = polygon[previous]
                if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
            }
            return hit
        }
        const obstacles = [
            box(svg.querySelector('[data-map-title]')),
            box(svg.querySelector('[data-start-legend]'))
        ]
        const faults: string[] = []
        for (const text of svg.querySelectorAll('[data-atlas-name]')) {
            const bounds = box(text)
            if (!bounds || !viewBox) continue
            const match = /rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)/.exec(
                text.getAttribute('transform') ?? ''
            )
            const [angle, cx, cy] = match ? match.slice(1).map(Number) : [0, 0, 0]
            const turn = (x: number, y: number) => {
                const radians = (angle * Math.PI) / 180
                const dx = x - cx
                const dy = y - cy
                return [
                    cx + dx * Math.cos(radians) - dy * Math.sin(radians),
                    cy + dx * Math.sin(radians) + dy * Math.cos(radians)
                ]
            }
            const points: number[][] = []
            for (let i = 0; i <= 12; i++) {
                for (let j = 0; j <= 4; j++) {
                    points.push(
                        turn(bounds.x + (bounds.width * i) / 12, bounds.y + (bounds.height * j) / 4)
                    )
                }
            }
            const name = text.textContent ?? ''
            if (
                points.some(
                    ([x, y]) =>
                        x < frameIn ||
                        y < frameIn ||
                        x > viewBox.width - frameIn ||
                        y > viewBox.height - frameIn
                )
            ) {
                faults.push(`${name} crosses the frame`)
            }
            if (points.some((point) => hexes.some((hex) => inside(point, hex))))
                faults.push(`${name} is on a hex`)
            if (
                points.some(([x, y]) =>
                    obstacles.some(
                        (o) => o && x > o.x && x < o.x + o.width && y > o.y && y < o.y + o.height
                    )
                )
            ) {
                faults.push(`${name} is on the title or the legend`)
            }
        }
        return faults
    })
}

for (const { map, scenario } of MAPS) {
    test(`${map}: the board is the terrain atlas, names clear of the map, and a lit hex still takes a press`, async ({
        page
    }) => {
        await openScenario(page, scenario)
        await chooseBoardLook(page, 'atlas')
        const ground = board(page).locator('g.ground')
        await expect(ground.locator('[data-water]')).toHaveCount(1)
        await expect(ground.locator('[data-lining]')).toHaveCount(3)
        await expect(ground.locator('[data-shoreline]')).toHaveCount(1)
        await expect(ground.locator('[data-land-border]')).toHaveCount(1)
        await expect(ground.locator('[data-atlas-frame]')).toHaveCount(1)
        await expect(ground.locator('[data-sea-hatch]')).toHaveCount(0)
        await expect(ground.locator('[data-frame]')).toHaveCount(0)
        expect(await ground.locator('[data-atlas-name]').count()).toBeGreaterThan(3)
        await page.evaluate(() => document.fonts.ready)
        expect(await nameFaults(page)).toEqual([])

        // The pick still dims the land and lights its hexes; a press on one is taken.
        await expect(board(page).locator('g.scrim path')).toHaveCount(1)
        expect(await litHexes(page).count()).toBeGreaterThan(0)
        await shoot(page, `${map} building, atlas`)
        const before = await page.evaluate(() => JSON.stringify(window.rtrSession.gameState.track))
        const offered = await page.evaluate(() => window.rtrSession.boardOffer.lit.length)
        await pressHex(page, litHexes(page).first())
        await expect
            .poll(() =>
                page.evaluate(
                    ([track, count]) =>
                        JSON.stringify(window.rtrSession.gameState.track) !== track ||
                        window.rtrSession.boardOffer.popup !== undefined ||
                        window.rtrSession.boardOffer.lit.length !== count,
                    [before, offered] as const
                )
            )
            .toBe(true)
    })
}

test('A fresh board opens on the classic sea, and its button switches to the atlas and back, at once', async ({
    page
}) => {
    await openScenario(page, 'Last journey')
    expect(await savedBoardLook(page)).toBeUndefined()
    const button = boardLookButton(page)
    const ground = board(page).locator('g.ground')
    await expect(button).toHaveAccessibleName('Board look: classic')
    await expect(ground).toHaveAttribute('data-board-look', 'classic')
    await expect(ground.locator('[data-sea-hatch]')).toHaveCount(1)
    await expect(ground.locator('[data-frame]')).toHaveCount(1)
    await expect(ground.locator('[data-water]')).toHaveCount(0)
    await expect(ground.locator('[data-atlas-name]')).toHaveCount(0)
    await shoot(page, 'classic')

    await chooseBoardLook(page, 'atlas')
    await expect(ground.locator('[data-sea-hatch]')).toHaveCount(0)
    await expect(ground.locator('[data-water]')).toHaveCount(1)
    await shoot(page, 'atlas')

    await chooseBoardLook(page, 'classic')
    await expect(ground.locator('[data-sea-hatch]')).toHaveCount(1)
    await expect(ground.locator('[data-water]')).toHaveCount(0)
})

test('While the map’s atlas ground loads, every land hex is drawn in the plain land fill, and takes its terrain once it lands', async ({
    page
}) => {
    await openScenario(page, 'Australia perth chain')
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    let requests = 0
    await page.route('**/ground/data/australia.*', async (route) => {
        requests++
        await held
        await route.continue()
    })
    const ground = board(page).locator('g.ground')
    const hexCount = await page.evaluate(() => window.rtrSession.boardFrame.map.hexes.length)
    const plainHex = await page.evaluate(
        () => window.rtrSession.boardFrame.map.hexes.find((hex) => hex.terrain === 'plain')?.id
    )
    expect(plainHex).toBeDefined()

    await chooseBoardLook(page, 'atlas')
    await expect.poll(() => requests).toBeGreaterThan(0)
    await expect(ground.locator('[data-water]')).toHaveCount(0)
    await expect(ground.locator('[data-land-hex]')).toHaveCount(hexCount)
    await expect(ground.locator(`[data-land-hex="${plainHex}"]`)).toHaveAttribute(
        'fill',
        'var(--rtr-plain)'
    )
    await expect(ground.locator('[data-mountain-veil]').first()).toBeAttached()
    await expect(ground.locator('[data-alps-hatch]')).toHaveCount(1)
    await expect(ground.locator('[data-buffer-stop]').first()).toBeAttached()
    await expect(board(page).locator('[data-map-title]')).toHaveCount(1)

    release()
    await expect(ground.locator('[data-water]')).toHaveCount(1)
    await expect(ground.locator('[data-land-hex]')).toHaveCount(hexCount)
    await expect(ground.locator(`[data-land-hex="${plainHex}"]`)).not.toHaveAttribute(
        'fill',
        'var(--rtr-plain)'
    )
})

test('A failed atlas ground load keeps every land hex and mark on the board, and the next choice of atlas loads it again', async ({
    page
}) => {
    await openScenario(page, 'Australia perth chain')
    // A dropped connection: the map's ground chunk fails until the route lets it through.
    let failing = true
    let aborted = 0
    await page.route('**/ground/data/australia.*', async (route) => {
        if (failing) {
            aborted++
            await route.abort()
        } else {
            await route.continue()
        }
    })
    const ground = board(page).locator('g.ground')
    const hexCount = await page.evaluate(() => window.rtrSession.boardFrame.map.hexes.length)
    const plainHex = await page.evaluate(
        () => window.rtrSession.boardFrame.map.hexes.find((hex) => hex.terrain === 'plain')?.id
    )
    expect(plainHex).toBeDefined()
    // The browser's own line for the aborted request is expected here, and only it.
    const errors = consoleErrors.get(page) ?? []
    const failedLoad = (text: string) => /Failed to load resource/.test(text)

    await chooseBoardLook(page, 'atlas')
    await expect.poll(() => aborted).toBeGreaterThan(0)
    await expect.poll(() => errors.filter(failedLoad).length).toBeGreaterThan(0)
    await expect(ground.locator('[data-land-hex]')).toHaveCount(hexCount)
    await expect(ground.locator(`[data-land-hex="${plainHex}"]`)).toHaveAttribute(
        'fill',
        'var(--rtr-plain)'
    )
    await expect(ground.locator('[data-land-border]')).toHaveCount(1)
    await expect(ground.locator('[data-mountain-veil]').first()).toBeAttached()
    await expect(ground.locator('[data-alps-hatch]')).toHaveCount(1)
    await expect(ground.locator('[data-buffer-stop]').first()).toBeAttached()
    await expect(ground.locator('[data-water]')).toHaveCount(0)
    await expect(board(page).locator('[data-map-title]')).toHaveCount(1)
    errors.splice(0, errors.length, ...errors.filter((text) => !failedLoad(text)))

    failing = false
    await chooseBoardLook(page, 'classic')
    await chooseBoardLook(page, 'atlas')
    await expect(ground.locator('[data-water]')).toHaveCount(1)
    await expect(ground.locator('[data-land-hex]')).toHaveCount(hexCount)
    await expect(ground.locator(`[data-land-hex="${plainHex}"]`)).not.toHaveAttribute(
        'fill',
        'var(--rtr-plain)'
    )
})

/** The board look the harness's preference store holds for the signed-in developer, if any. */
function savedBoardLook(page: Page): Promise<string | undefined> {
    return page.evaluate(() => {
        const saved = Object.entries(localStorage)
            .filter(([key]) => key.startsWith('tabletop:harness:preferences:'))
            .map(([, value]) => /"boardLook":"(\w+)"/.exec(value)?.[1])
        return saved.find((look) => look !== undefined)
    })
}

test('The board look is saved to the player’s preferences and kept across a reload', async ({
    page
}) => {
    await openScenario(page, 'Last journey')
    expect(await savedBoardLook(page)).toBeUndefined()
    await chooseBoardLook(page, 'atlas')
    await expect.poll(() => savedBoardLook(page)).toBe('atlas')

    await openScenario(page, 'Last journey')
    await expect(boardLookButton(page)).toHaveAccessibleName('Board look: atlas')
    await expect(board(page).locator('g.ground')).toHaveAttribute('data-board-look', 'atlas')

    await chooseBoardLook(page, 'classic')
    await expect.poll(() => savedBoardLook(page)).toBe('classic')
    await openScenario(page, 'Last journey')
    await expect(board(page).locator('g.ground')).toHaveAttribute('data-board-look', 'classic')
})

test('The board-look button is reached and pressed by keyboard, in full screen too', async ({
    page
}) => {
    test.skip(
        !!test.info().project.use.hasTouch,
        'A phone has no keyboard; its press is tested above'
    )
    await openScenario(page, 'Last journey')
    const button = boardLookButton(page)
    expect(await tabTo(page, button, 80)).toBe(true)
    await page.keyboard.press('Enter')
    await expect(board(page).locator('g.ground')).toHaveAttribute('data-board-look', 'atlas')
    await page.keyboard.press('Space')
    await expect(board(page).locator('g.ground')).toHaveAttribute('data-board-look', 'classic')

    await page.getByRole('button', { name: 'Enter full screen' }).click()
    const dialog = page.getByRole('dialog', { name: 'Full screen view' })
    await expect(dialog).toBeVisible()
    await settled(page)
    const inDialog = dialog.locator('[data-board-look-button]')
    await expect(inDialog).toBeVisible()
    await inDialog.focus()
    await page.keyboard.press('Enter')
    await expect(board(page).locator('g.ground')).toHaveAttribute('data-board-look', 'atlas')
})

test('On a phone the board-look button stands beside the zoom bar, and a tap switches the look', async ({
    page
}) => {
    test.skip(!test.info().project.use.hasTouch, 'The phone layout')
    await openScenario(page, 'Last journey')
    const button = boardLookButton(page)
    const bar = page.getByRole('button', { name: 'Zoom in' }).locator('..')
    const [buttonBox, barBox] = await Promise.all([button.boundingBox(), bar.boundingBox()])
    expect(buttonBox && barBox).toBeTruthy()
    if (!buttonBox || !barBox) return
    expect(buttonBox.x).toBeGreaterThan(barBox.x + barBox.width)
    expect(buttonBox.x - (barBox.x + barBox.width)).toBeLessThan(8)
    expect(buttonBox.y).toBeCloseTo(barBox.y, 0)
    await button.tap()
    await expect(board(page).locator('g.ground')).toHaveAttribute('data-board-look', 'atlas')
})
