import { expect, test, type Page } from '@playwright/test'
import { BOARD_LOOKS, PRAIRIE_MAP } from '@tabletop/prairie-railroads'
import { boardLayout } from '../src/lib/utils/boardLayout.js'
import { ground } from '../src/lib/utils/ground.js'
import {
    actionArea,
    boardLookButton,
    chooseBoardLook,
    failOnPageErrors,
    holdNextSave,
    map,
    openScenario,
    releaseSave,
    session,
    settle,
    table
} from './table.js'

// Contract, Map: the player's board look. The atlas draws Kansas washed among its neighbours, with
// rivers, hills and their names; classic draws the ground as it was before the atlas: a hatched
// surround and flat land under a faint grid. Both stand in the same frame and margin, so the
// drawing, every place, target and hit area are the same in both. A button beside the map's zoom
// and full-screen buttons switches the look at once and saves it to the player's preferences. At
// 1280 px and on a 390 px phone with touch (the Playwright projects).

failOnPageErrors()

// The colours of the ground before the atlas, which classic keeps.
const CLASSIC = {
    sea: 'rgb(196, 211, 214)',
    hatch: 'rgb(174, 193, 197)',
    land: 'rgb(247, 243, 231)',
    landEdge: 'rgb(181, 171, 149)',
    gridLine: 'rgb(231, 222, 198)'
}

// What the ground draws, read from the map on screen.
function drawnGround(page: Page) {
    return map(page).evaluate((svg) => {
        const layer = svg.querySelector('g.ground')
        const sea = svg.querySelector('g.ground > rect')
        const land = svg.querySelector('g.ground > path')
        const style = (element: Element | null | undefined) =>
            element ? getComputedStyle(element) : undefined
        const attributes = (element: Element | null | undefined, names: string[]) =>
            Object.fromEntries(names.map((name) => [name, element?.getAttribute(name) ?? null]))
        const patternId = /^url\(#(.+)\)$/.exec(sea?.getAttribute('fill') ?? '')?.[1]
        const pattern = patternId ? svg.querySelector(`[id="${patternId}"]`) : null
        const gridLines = [...svg.querySelectorAll('.grid line')].map((line) => {
            const computed = getComputedStyle(line)
            return `${computed.stroke} ${computed.strokeOpacity}`
        })
        return {
            look: layer?.getAttribute('data-board-look'),
            children: [...(layer?.children ?? [])].map((child) => child.tagName),
            texts: layer?.querySelectorAll('text').length ?? -1,
            paths: layer?.querySelectorAll('path').length ?? -1,
            gradients: layer?.querySelectorAll('linearGradient').length ?? -1,
            sea: attributes(sea, ['x', 'y', 'width', 'height', 'rx']),
            pattern: {
                tag: pattern?.tagName,
                ...attributes(pattern, ['width', 'height', 'patternUnits', 'patternTransform']),
                fill: style(pattern?.querySelector('rect'))?.fill,
                hatch: style(pattern?.querySelector('line'))?.stroke,
                hatchWidth: style(pattern?.querySelector('line'))?.strokeWidth,
                hatchLine: attributes(pattern?.querySelector('line'), ['x1', 'y1', 'x2', 'y2'])
            },
            land: {
                d: land?.getAttribute('d'),
                fill: style(land)?.fill,
                stroke: style(land)?.stroke,
                strokeWidth: style(land)?.strokeWidth
            },
            gridLines: [...new Set(gridLines)],
            nameHalos: [
                ...new Set(
                    [...svg.querySelectorAll('text.name')].map((text) =>
                        text instanceof SVGElement ? getComputedStyle(text).stroke : ''
                    )
                )
            ]
        }
    })
}

test('A fresh harness with no saved choice opens on the classic board', async ({ page }) => {
    await openScenario(page, 'Build targets')
    expect(await savedBoardLook(page)).toBeUndefined()
    expect(await session(page, (shown) => shown.boardLook)).toBe('classic')
    await expect(boardLookButton(page)).toHaveAccessibleName('Board look: classic')
    await expect(groundLayer(page)).toHaveAttribute('data-board-look', 'classic')
    expect(await savedBoardLook(page)).toBeUndefined()
})

test('Classic: the ground is the hatched surround and the flat land drawn before the atlas', async ({
    page
}) => {
    await openScenario(page, 'Build targets')
    await chooseBoardLook(page, 'classic')
    const { extent } = ground(PRAIRIE_MAP)
    expect(await drawnGround(page)).toEqual({
        look: 'classic',
        children: ['defs', 'rect', 'path'],
        // No geography names, rivers, hills or wash.
        texts: 0,
        paths: 1,
        gradients: 0,
        // The surround fills the drawing out to today's frame, its corners under the frame's.
        sea: {
            x: String(extent.x),
            y: String(extent.y),
            width: String(extent.width),
            height: String(extent.height),
            rx: '10'
        },
        pattern: {
            tag: 'pattern',
            width: '7',
            height: '7',
            patternUnits: 'userSpaceOnUse',
            patternTransform: 'rotate(45)',
            fill: CLASSIC.sea,
            hatch: CLASSIC.hatch,
            hatchWidth: '1.5px',
            hatchLine: { x1: '0', y1: '0', x2: '0', y2: '7' }
        },
        land: {
            d: boardLayout(PRAIRIE_MAP).landOutline,
            fill: CLASSIC.land,
            stroke: CLASSIC.landEdge,
            strokeWidth: '1.6px'
        },
        // The faint grid in its pale line, and each place's name on a halo of the flat land.
        gridLines: [`${CLASSIC.gridLine} 1`],
        nameHalos: [CLASSIC.land]
    })
})

test('Atlas: the ground is Kansas washed among its neighbours, with rivers, hills and names', async ({
    page
}) => {
    await openScenario(page, 'Build targets')
    await chooseBoardLook(page, 'atlas')
    const drawn = await drawnGround(page)
    expect(drawn.look).toBe('atlas')
    expect(drawn.texts).toBe(ground(PRAIRIE_MAP).names.length)
    expect(drawn.gradients).toBe(1)
    expect(drawn.paths).toBeGreaterThan(1)
    expect(drawn.pattern.tag).toBeUndefined()
    expect(drawn.land.d).toBe(ground(PRAIRIE_MAP).land)
    expect(drawn.gridLines).toEqual(['rgb(43, 36, 24) 0.12'])
})

// Resolves once the web fonts the drawing uses have loaded. A face is fetched only when text in it
// is laid out (a look switch lays out new text), so the wait follows a frame; without it a capture
// can measure the fallback face and the next one the real one, and the boxes of every grid number
// and name differ by a pixel or more between two captures of the same drawing.
async function fontsLoaded(page: Page) {
    await page.evaluate(async () => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        await document.fonts.ready
    })
}

// The drawing's size, every place, name, target, chip, the key and the frame on screen, and what a
// press at and around each target's ring lands on.
async function figures(page: Page) {
    await fontsLoaded(page)
    return map(page).evaluate((svg) => {
        const box = (element: Element) => {
            const rect = element.getBoundingClientRect()
            return [rect.x, rect.y, rect.width, rect.height].map(
                (value) => Math.round(value * 10) / 10
            )
        }
        const boxes = (selector: string) =>
            [...svg.querySelectorAll(selector)].map(
                (element) =>
                    `${element.getAttribute('aria-label') ?? element.getAttribute('data-city') ?? element.textContent}: ${box(element).join(' ')}`
            )
        const presses: string[] = []
        for (const target of svg.querySelectorAll('[role="button"]')) {
            const ring = target.querySelector('.focus-ring, .ring')
            if (!(ring instanceof SVGGraphicsElement)) continue
            const bounds = ring.getBBox()
            const screen = ring.getScreenCTM()
            if (!screen) continue
            for (const [dx, dy] of [
                [0, 0],
                [20, 0],
                [-20, 0],
                [0, 20],
                [0, -20]
            ]) {
                const at = new DOMPoint(
                    bounds.x + bounds.width / 2 + dx,
                    bounds.y + bounds.height / 2 + dy
                ).matrixTransform(screen)
                if (at.x < 0 || at.y < 0 || at.x > innerWidth || at.y > innerHeight) continue
                const hit = document.elementFromPoint(at.x, at.y)?.closest('[role="button"]')
                presses.push(
                    `${target.getAttribute('aria-label')} ${dx},${dy}: ${hit?.getAttribute('aria-label') ?? 'nothing'}`
                )
            }
        }
        return {
            viewBox: svg.getAttribute('viewBox'),
            size: [svg.getAttribute('width'), svg.getAttribute('height')],
            drawing: box(svg),
            targets: boxes('[role="button"]'),
            places: boxes('[data-city]'),
            names: boxes('text.name'),
            frame: boxes('.frame > rect'),
            grid: boxes('.grid text'),
            presses
        }
    })
}

// Same words, and the same numbers to within half a pixel. Roughly three seconds after a scenario
// opens, the map's measured width settles by a hundredth of a pixel, which moves every box on it
// by a tenth or so and snaps a name's box (its text is about 6 px tall on a phone) from 6.3 to 6
// high, whichever look is on show. That is no difference between the looks, but a place, name or
// target that moved by a pixel or more would be one.
function sameFigures(actual: unknown, expected: unknown): boolean {
    const number = /-?\d+(?:\.\d+)?/g
    const words = (value: unknown) => JSON.stringify(value).replace(number, '#')
    const numbers = (value: unknown) => (JSON.stringify(value).match(number) ?? []).map(Number)
    const [have, want] = [numbers(actual), numbers(expected)]
    return (
        words(actual) === words(expected) &&
        have.length === want.length &&
        have.every((value, index) => Math.abs(value - want[index]) <= 0.5)
    )
}

function expectSameFigures(actual: unknown, expected: unknown) {
    // A real difference fails with the usual diff of the two.
    if (!sameFigures(actual, expected)) expect(actual).toEqual(expected)
}

for (const scenario of ['Build targets', 'Growth fallback']) {
    test(`Both looks: in ${scenario} the drawing, every place, target and hit area are the same`, async ({
        page
    }) => {
        await openScenario(page, scenario)
        const seen = []
        for (const look of [...BOARD_LOOKS, ...BOARD_LOOKS]) {
            await chooseBoardLook(page, look)
            await settle(page)
            seen.push({ look, ...(await figures(page)) })
        }
        const [first, ...rest] = seen
        expect(first.targets.length).toBeGreaterThan(0)
        expect(first.presses.length).toBeGreaterThan(0)
        for (const other of rest) {
            expectSameFigures({ ...other, look: first.look }, first)
        }
    })
}

function groundLayer(page: Page) {
    return map(page).locator('g.ground')
}

// Presses the button as the device would: a tap on a touch screen, a click otherwise.
async function pressBoardLook(page: Page) {
    if (test.info().project.use.hasTouch) await boardLookButton(page).tap()
    else await boardLookButton(page).click()
}

// The board-look button's box and the zoom bar's, on screen.
function controlBoxes(page: Page) {
    return table(page).evaluate((root) => {
        const look = root.querySelector('[data-board-look-button]')?.getBoundingClientRect()
        const bar = root
            .querySelector('button[aria-label="Zoom in"]')
            ?.parentElement?.getBoundingClientRect()
        const edges = (box: DOMRect | undefined) =>
            box
                ? {
                      left: box.left,
                      right: box.right,
                      top: box.top,
                      bottom: box.bottom,
                      height: box.height
                  }
                : null
        return { look: edges(look), bar: edges(bar) }
    })
}

// The button stands level with the zoom bar, just past its inner end, and as tall.
async function expectBesideZoomBar(page: Page, side: 'left' | 'right') {
    const { look, bar } = await controlBoxes(page)
    expect(look).not.toBeNull()
    expect(bar).not.toBeNull()
    if (!look || !bar) return
    expect(Math.abs(look.top - bar.top)).toBeLessThanOrEqual(1)
    expect(Math.abs(look.height - bar.height)).toBeLessThanOrEqual(1)
    const gap = side === 'left' ? look.left - bar.right : bar.left - look.right
    expect(gap).toBeGreaterThanOrEqual(2)
    expect(gap).toBeLessThanOrEqual(8)
}

test('The board-look button stands beside the zoom bar and switches the ground both ways at once', async ({
    page
}) => {
    await openScenario(page, 'Build targets')
    const button = boardLookButton(page)
    await expect(button).toBeVisible()
    await expectBesideZoomBar(page, 'left')
    await expect(button.locator('svg')).toHaveCount(1)
    await expect(button).toHaveAccessibleName('Board look: classic')
    await expect(groundLayer(page)).toHaveAttribute('data-board-look', 'classic')

    await pressBoardLook(page)
    await expect(button).toHaveAccessibleName('Board look: atlas')
    await expect(groundLayer(page)).toHaveAttribute('data-board-look', 'atlas')
    await pressBoardLook(page)
    await expect(button).toHaveAccessibleName('Board look: classic')
    await expect(groundLayer(page)).toHaveAttribute('data-board-look', 'classic')
})

// The board look the harness's preference store holds for the signed-in developer, if any.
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
    await openScenario(page, 'Build targets')
    expect(await savedBoardLook(page)).toBeUndefined()
    for (const look of ['atlas', 'classic'] as const) {
        await chooseBoardLook(page, look)
        await expect.poll(() => savedBoardLook(page)).toBe(look)
        await openScenario(page, 'Build targets')
        await expect(boardLookButton(page)).toHaveAccessibleName(`Board look: ${look}`)
        await expect(groundLayer(page)).toHaveAttribute('data-board-look', look)
    }
})

test('The board-look button is reached and pressed by keyboard, in full screen too', async ({
    page
}) => {
    test.skip(!!test.info().project.use.hasTouch, 'A phone has no keyboard; its tap is tested')
    await openScenario(page, 'Build targets')
    const button = boardLookButton(page)
    let reached = false
    for (let step = 0; step < 120 && !reached; step++) {
        await page.keyboard.press('Tab')
        reached = await button.evaluate((node) => node === document.activeElement)
    }
    expect(reached).toBe(true)
    await page.keyboard.press('Enter')
    await expect(groundLayer(page)).toHaveAttribute('data-board-look', 'atlas')
    await page.keyboard.press('Space')
    await expect(groundLayer(page)).toHaveAttribute('data-board-look', 'classic')

    await table(page).getByRole('button', { name: 'Enter full screen' }).click()
    const dialog = page.getByRole('dialog', { name: 'Full screen view' })
    await expect(dialog).toBeVisible()
    await settle(page)
    const inDialog = dialog.locator('[data-board-look-button]')
    await expect(inDialog).toBeVisible()
    await expectBesideZoomBar(page, 'right')
    await inDialog.focus()
    await page.keyboard.press('Enter')
    await expect(groundLayer(page)).toHaveAttribute('data-board-look', 'atlas')
})

test('In full screen the board-look button stands beside the zoom bar and switches the look', async ({
    page
}) => {
    await openScenario(page, 'Build targets')
    await table(page).getByRole('button', { name: 'Enter full screen' }).click()
    await expect(page.getByRole('dialog', { name: 'Full screen view' })).toBeVisible()
    await settle(page)
    await expectBesideZoomBar(page, 'right')
    await expect(groundLayer(page)).toHaveAttribute('data-board-look', 'classic')
    await pressBoardLook(page)
    await expect(groundLayer(page)).toHaveAttribute('data-board-look', 'atlas')
})

test('On a phone held sideways, full screen opens with no lit target under the map’s buttons', async ({
    page
}) => {
    test.skip(!test.info().project.use.hasTouch, 'A phone’s layout')
    await page.setViewportSize({ width: 844, height: 390 })
    await openScenario(page, 'Build targets')
    await table(page).getByRole('button', { name: 'Enter full screen' }).click()
    await expect(page.getByRole('dialog', { name: 'Full screen view' })).toBeVisible()
    await settle(page)
    await expectBesideZoomBar(page, 'right')
    const { look, bar } = await controlBoxes(page)
    const targets = await map(page)
        .getByRole('button')
        .evaluateAll((elements) =>
            elements.map((element) => {
                const { left, right, top, bottom } = element.getBoundingClientRect()
                return { left, right, top, bottom }
            })
        )
    expect(targets.length).toBeGreaterThan(0)
    for (const control of [look, bar]) {
        const covered = targets.filter(
            (target) =>
                control &&
                target.left < control.right &&
                target.right > control.left &&
                target.top < control.bottom &&
                target.bottom > control.top
        )
        expect(covered).toEqual([])
    }
})

test('The board-look button switches while a save is in flight, which holds every game control', async ({
    page
}) => {
    await openScenario(page, 'Initial auction')
    const panel = actionArea(page)
    const smallest = await session(page, (shown) => shown.auctionView?.smallestBid ?? 0)
    const before = await session(page, (shown) => shown.gameState.actionCount)
    await holdNextSave(page)
    const bid = panel.getByRole('button', { name: `Bid $${smallest}` })
    if (test.info().project.use.hasTouch) await bid.tap()
    else await bid.click()
    await expect
        .poll(() => session(page, (shown) => shown.gameState.actionCount))
        .toBeGreaterThan(before)
    expect(await session(page, (shown) => shown.busy)).toBe(true)
    await expect(panel.getByRole('button', { name: 'Pass', exact: true })).toBeDisabled()

    await expect(groundLayer(page)).toHaveAttribute('data-board-look', 'classic')
    await expect(boardLookButton(page)).toBeEnabled()
    await pressBoardLook(page)
    await expect(groundLayer(page)).toHaveAttribute('data-board-look', 'atlas')
    expect(await session(page, (shown) => shown.busy)).toBe(true)
    await releaseSave(page)
})
