import { expect, test, type Locator, type Page } from '@playwright/test'
import type { Point } from '@tabletop/common'
import type { WrapperFixtureProps } from '../src/lib/components/tests/scalingWrapper.fixture.js'

async function mountWrapper(page: Page, props: WrapperFixtureProps = {}) {
    await page.goto('/session-test.html')
    await page.evaluate(async (props) => {
        const { mountWrapper } = await import(
            new URL('/src/lib/components/tests/scalingWrapper.fixture.ts', location.href).href
        )
        mountWrapper(props)
    }, props)
}

function viewportOffset(board: Locator) {
    return board.evaluate((element) => {
        const surface = element.closest('.scaling-surface')
        if (!surface) throw new Error('Missing scaling surface')
        const style = getComputedStyle(surface)
        const boardBounds = element.getBoundingClientRect()
        const surfaceBounds = surface.getBoundingClientRect()
        return {
            x: boardBounds.x - surfaceBounds.x - parseFloat(style.paddingLeft),
            y: boardBounds.y - surfaceBounds.y - parseFloat(style.paddingTop)
        }
    })
}

test('trackpad pan hands remaining movement and momentum to the enclosing table', async ({
    page
}) => {
    await mountWrapper(page, { scrollable: true })
    const board = page.getByTestId('board')
    const table = page.getByTestId('table-scroll')
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
    await table.evaluate((element) => {
        element.scrollLeft = 400
    })
    await board.dispatchEvent('wheel', { deltaY: -200, clientX: 200, clientY: 150 })
    await expect
        .poll(async () => (await board.boundingBox())?.width)
        .toBeCloseTo(375 * Math.exp(0.6), 1)
    await board.dispatchEvent('wheel', { deltaX: -20, clientX: 200, clientY: 150 })
    expect(await table.evaluate((element) => element.scrollLeft)).toBe(400)
    await board.dispatchEvent('wheel', { deltaX: -250, clientX: 200, clientY: 150 })
    const afterPan = await table.evaluate((element) => element.scrollLeft)
    expect(afterPan).toBeLessThan(400)
    expect(afterPan).toBeGreaterThan(0)
    let expectedScroll = afterPan
    for (const deltaX of [-30, -15, -5]) {
        await board.dispatchEvent('wheel', { deltaX, clientX: 200, clientY: 150 })
        expectedScroll += deltaX
        await expect
            .poll(() => table.evaluate((element) => element.scrollLeft))
            .toBe(expectedScroll)
    }
})

async function touchDrag(target: Locator, from: Point, ...path: Point[]) {
    await target.evaluate(
        (element, { from, path }) => {
            const touchAt = (point: Point) =>
                new Touch({ identifier: 1, target: element, clientX: point.x, clientY: point.y })
            const dispatch = (type: string, touches: Touch[]) =>
                element.dispatchEvent(
                    new TouchEvent(type, {
                        touches,
                        changedTouches: touches,
                        bubbles: true,
                        cancelable: true
                    })
                )
            dispatch('touchstart', [touchAt(from)])
            let current = from
            for (const to of path) {
                for (let step = 1; step <= 5; step++) {
                    dispatch('touchmove', [
                        touchAt({
                            x: current.x + ((to.x - current.x) * step) / 5,
                            y: current.y + ((to.y - current.y) * step) / 5
                        })
                    ])
                }
                current = to
            }
        },
        { from, path }
    )
}

async function doubleTap(page: Page, point: Point) {
    await page.touchscreen.tap(point.x, point.y)
    await page.touchscreen.tap(point.x, point.y)
}

type TouchStep = { type: 'touchstart' | 'touchmove' | 'touchend'; touches: Point[] }

function tapSteps(point: Point): TouchStep[] {
    return [
        { type: 'touchstart', touches: [point] },
        { type: 'touchend', touches: [] }
    ]
}

async function touchSequence(page: Page, steps: TouchStep[]) {
    await page.evaluate((steps) => {
        const first = steps[0].touches[0]
        const target = document.elementFromPoint(first.x, first.y)
        if (!target) throw new Error('Nothing under the touch')
        for (const { type, touches } of steps) {
            const list = touches.map(
                (point, identifier) =>
                    new Touch({ identifier, target, clientX: point.x, clientY: point.y })
            )
            target.dispatchEvent(
                new TouchEvent(type, {
                    touches: list,
                    changedTouches: list,
                    bubbles: true,
                    cancelable: true
                })
            )
        }
    }, steps)
}

async function centre(target: Locator) {
    const box = await target.boundingBox()
    if (!box) throw new Error('Missing element')
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function mountBoardWithPieces(page: Page, props: WrapperFixtureProps = {}) {
    await mountWrapper(page, { expandable: true, boardWithPieces: true, ...props })
    await expect.poll(async () => (await page.getByTestId('board').boundingBox())?.width).toBe(375)
}

function fullScreenView(page: Page) {
    return page.getByRole('dialog', { name: 'Full screen view' })
}

async function expectNoFullScreen(page: Page) {
    await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    )
    await expect(fullScreenView(page)).toHaveCount(0, { timeout: 0 })
}

test('a mouse double-click on the board leaves full screen alone', async ({ page }) => {
    await mountBoardWithPieces(page)
    const { x, y } = await centre(page.getByTestId('board'))
    await page.mouse.dblclick(x, y)
    await expectNoFullScreen(page)
})

test.describe('touch', () => {
    test.use({ hasTouch: true })

    test('double tapping the board away from its pieces enters and leaves full screen, swallowing the second click', async ({
        page
    }) => {
        await mountBoardWithPieces(page)
        const board = page.getByTestId('board')
        const boardTaps = page.getByTestId('board-taps')
        await doubleTap(page, await centre(board))
        await expect(fullScreenView(page)).toBeVisible()
        await expect(boardTaps).toHaveText('1')
        await doubleTap(page, await centre(board))
        await expectNoFullScreen(page)
        await expect(boardTaps).toHaveText('2')
    })

    for (const piece of ['button-piece', 'role-piece', 'pointer-piece']) {
        test(`double tapping a ${piece} leaves full screen alone`, async ({ page }) => {
            await mountBoardWithPieces(page)
            await doubleTap(page, await centre(page.getByTestId(piece)))
            await expectNoFullScreen(page)
        })
    }

    test('double tapping a disabled piece enters full screen', async ({ page }) => {
        await mountBoardWithPieces(page)
        await doubleTap(page, await centre(page.getByTestId('disabled-piece')))
        await expect(fullScreenView(page)).toBeVisible()
    })

    test('a tap on a piece then a tap just beside it is not a double tap', async ({ page }) => {
        await mountBoardWithPieces(page)
        const piece = await centre(page.getByTestId('pointer-piece'))
        await page.touchscreen.tap(piece.x, piece.y)
        await page.touchscreen.tap(piece.x, piece.y + 25)
        await expectNoFullScreen(page)
    })

    test('a drag or a pinch between two taps is not a double tap', async ({ page }) => {
        await mountBoardWithPieces(page)
        const point = await centre(page.getByTestId('board'))
        const beside = { x: point.x + 20, y: point.y }
        await touchSequence(page, [
            ...tapSteps(point),
            { type: 'touchstart', touches: [point] },
            { type: 'touchmove', touches: [beside] },
            { type: 'touchend', touches: [] }
        ])
        await expectNoFullScreen(page)
        await touchSequence(page, [
            ...tapSteps(point),
            { type: 'touchstart', touches: [point] },
            { type: 'touchstart', touches: [point, beside] },
            { type: 'touchend', touches: [point] },
            { type: 'touchend', touches: [] },
            ...tapSteps(point)
        ])
        await expectNoFullScreen(page)
    })

    for (const flung of ['board', 'table'] as const) {
        test(`a tap that stops a flung ${flung} is not the first of a double tap`, async ({
            page
        }) => {
            await mountBoardWithPieces(
                page,
                flung === 'board' ? { maxScale: 2 } : { scrollable: true }
            )
            const board = page.getByTestId('board')
            if (flung === 'table')
                await page.getByTestId('table-scroll').evaluate((element) => {
                    element.scrollLeft = 400
                })
            const point = await centre(board)
            if (flung === 'board')
                for (let step = 0; step < 3; step++)
                    await board.dispatchEvent('wheel', {
                        deltaY: -200,
                        clientX: point.x,
                        clientY: point.y
                    })
            await touchSequence(page, [
                { type: 'touchstart', touches: [{ x: point.x - 60, y: point.y }] },
                ...[-30, 0, 30, 60].map((offset): TouchStep => ({
                    type: 'touchmove',
                    touches: [{ x: point.x + offset, y: point.y }]
                })),
                { type: 'touchend', touches: [] }
            ])
            await doubleTap(page, point)
            await expectNoFullScreen(page)
            await page.waitForTimeout(400)
            await doubleTap(page, await centre(board))
            await expect(fullScreenView(page)).toBeVisible()
        })
    }

    test('double tapping a wrapper that cannot expand leaves it in place', async ({ page }) => {
        await mountBoardWithPieces(page, { expandable: false })
        await doubleTap(page, await centre(page.getByTestId('board')))
        await expectNoFullScreen(page)
    })

    test('dragging a fitted board inside a vertical body scrolls each axis in the scroller that moves along it', async ({
        page
    }) => {
        await mountWrapper(page, { scrollable: true, verticalBody: true })
        const board = page.getByTestId('board')
        const table = page.getByTestId('table-scroll')
        const body = page.getByTestId('body-scroll')
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
        await table.evaluate((element) => {
            element.scrollLeft = 400
        })
        await touchDrag(board, { x: 100, y: 150 }, { x: 250, y: 150 })
        expect(await table.evaluate((element) => element.scrollLeft)).toBe(250)
        await touchDrag(board, { x: 200, y: 200 }, { x: 200, y: 120 })
        expect(await body.evaluate((element) => element.scrollTop)).toBe(80)
        expect(await table.evaluate((element) => element.scrollLeft)).toBe(250)
    })

    test('a mostly upright drag on a fitted board scrolls the page only upright, and a diagonal one both ways', async ({
        page
    }) => {
        await mountWrapper(page, { scrollable: true, verticalBody: true })
        const board = page.getByTestId('board')
        const table = page.getByTestId('table-scroll')
        const body = page.getByTestId('body-scroll')
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
        await table.evaluate((element) => {
            element.scrollLeft = 400
        })
        await touchDrag(board, { x: 200, y: 200 }, { x: 210, y: 180 }, { x: 230, y: 120 })
        expect(await body.evaluate((element) => element.scrollTop)).toBe(80)
        expect(await table.evaluate((element) => element.scrollLeft)).toBe(400)
        await touchDrag(board, { x: 200, y: 200 }, { x: 240, y: 160 })
        expect(await body.evaluate((element) => element.scrollTop)).toBe(120)
        expect(await table.evaluate((element) => element.scrollLeft)).toBe(360)
    })

    test('a zoomed drag that pans sideways and then meets the map edge scrolls the page upright', async ({
        page
    }) => {
        await mountWrapper(page, { scrollable: true, verticalBody: true })
        const board = page.getByTestId('board')
        const table = page.getByTestId('table-scroll')
        const body = page.getByTestId('body-scroll')
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
        await table.evaluate((element) => {
            element.scrollLeft = 400
        })
        await board.dispatchEvent('wheel', { deltaY: -200, clientX: 200, clientY: 150 })
        await expect
            .poll(async () => (await board.boundingBox())?.width)
            .toBeCloseTo(375 * Math.exp(0.6), 1)
        await touchDrag(board, { x: 200, y: 250 }, { x: 240, y: 250 }, { x: 240, y: -350 })
        expect(await body.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
        expect(await table.evaluate((element) => element.scrollLeft)).toBe(400)
    })

    test('a drag that has handed off to the table keeps scrolling the table when it reverses', async ({
        page
    }) => {
        await mountWrapper(page, { scrollable: true })
        const board = page.getByTestId('board')
        const table = page.getByTestId('table-scroll')
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
        await table.evaluate((element) => {
            element.scrollLeft = 400
        })
        await board.dispatchEvent('wheel', { deltaY: -200, clientX: 200, clientY: 150 })
        await expect
            .poll(async () => (await board.boundingBox())?.width)
            .toBeCloseTo(375 * Math.exp(0.6), 1)
        await touchDrag(board, { x: 100, y: 150 }, { x: 350, y: 150 })
        const handedOff = await table.evaluate((element) => element.scrollLeft)
        expect(handedOff).toBeLessThan(400)
        const boardAtEdge = await viewportOffset(board)
        await touchDrag(board, { x: 350, y: 150 }, { x: 400, y: 150 }, { x: 300, y: 150 })
        expect((await viewportOffset(board)).x).toBeCloseTo(boardAtEdge.x)
        expect(await table.evaluate((element) => element.scrollLeft)).toBe(handedOff + 50)
    })
})

test('full screen keeps the table and page behind it from scrolling', async ({ page }) => {
    await mountWrapper(page, {
        maxScale: 2,
        expandable: true,
        scrollable: true,
        controls: 'bottom-right'
    })
    const board = page.getByTestId('board')
    const table = page.getByTestId('table-scroll')
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
    await page.evaluate(() => {
        document.body.append(
            Object.assign(document.createElement('div'), { style: 'height:3000px' })
        )
        window.scrollTo(0, 50)
    })
    await table.evaluate((element) => {
        element.scrollLeft = 400
    })
    await page.getByLabel('Enter full screen').click()
    await expect.poll(async () => (await board.boundingBox())?.width).toBeCloseTo(880)
    await board.dispatchEvent('wheel', { deltaX: -250, deltaY: 30, clientX: 640, clientY: 360 })
    const zoomIn = page.getByLabel('Zoom in')
    await zoomIn.hover()
    await page.mouse.wheel(0, 400)
    await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    )
    expect(await table.evaluate((element) => element.scrollLeft)).toBe(400)
    expect(await page.evaluate(() => window.scrollY)).toBe(50)
    await page.getByLabel('Exit full screen').click()
    await board.dispatchEvent('wheel', { deltaX: -250, clientX: 200, clientY: 150 })
    await expect.poll(() => table.evaluate((element) => element.scrollLeft)).toBeLessThan(400)
})

for (const [reveal, expected] of [
    [
        { x: 600, y: 50, width: 50, height: 50 },
        { x: -250, y: 0 }
    ],
    [
        { x: 10, y: 10, width: 10, height: 10 },
        { x: 0, y: 0 }
    ]
] as const) {
    test(`revealing a ${expected.x ? 'hidden' : 'visible'} region pans only as far as needed, keeping the scale`, async ({
        page
    }) => {
        await mountWrapper(page, {
            maxScale: 2,
            focus: { x: 0, y: 0, width: 400, height: 300 },
            reveal
        })
        const board = page.getByTestId('board')
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(1000)
        await page.getByTestId('reveal').click()
        await expect.poll(async () => (await viewportOffset(board)).x).toBeCloseTo(expected.x)
        expect((await viewportOffset(board)).y).toBeCloseTo(expected.y)
        expect((await board.boundingBox())?.width).toBe(1000)
    })
}

for (const focus of [undefined, { x: 200, y: 200, width: 300, height: 200 }]) {
    test(`the scale read as reactive state follows the view ${focus ? 'focused on a region' : 'fitted whole'}, then zoomed`, async ({
        page
    }) => {
        await mountWrapper(page, { maxScale: 2, focus })
        const board = page.getByTestId('board')
        const read = async () => Number(await page.getByTestId('scale').textContent())
        const drawn = async () => ((await board.boundingBox())?.width ?? 0) / 1000
        const fitted = 0.375
        if (focus) await expect.poll(read).toBeGreaterThan(fitted)
        else await expect.poll(read).toBe(fitted)
        const rested = await read()
        expect(rested).toBeCloseTo(await drawn(), 3)
        await page.mouse.move(200, 150)
        await page.mouse.wheel(0, -100)
        await expect.poll(read).toBeGreaterThan(rested)
        await expect
            .poll(async () => Math.abs((await read()) - (await drawn())))
            .toBeLessThan(0.001)
    })
}

test('mouse wheel zooms and dragging pans without clicking the board', async ({ page }) => {
    await mountWrapper(page)
    const board = page.getByTestId('board')
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
    await page.mouse.move(200, 150)
    await page.mouse.wheel(0, -200)
    await expect
        .poll(async () => (await board.boundingBox())?.width)
        .toBeCloseTo(375 * Math.exp(0.6), 1)
    const before = await board.boundingBox()
    if (!before) throw new Error('Missing board')
    await page.mouse.down()
    await page.mouse.move(250, 190, { steps: 5 })
    await page.mouse.up()
    const after = await board.boundingBox()
    if (!after) throw new Error('Missing board')
    expect(after.x).toBeCloseTo(before.x + 50)
    expect(after.y).toBeCloseTo(before.y + 40)
    await expect(page.locator('output')).toHaveText('0')
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('')
    expect(
        await board.evaluate((element) => {
            const style = getComputedStyle(element)
            return (
                style.getPropertyValue('user-select') ||
                style.getPropertyValue('-webkit-user-select')
            )
        })
    ).toBe('none')
    await page.mouse.click(250, 190)
    await expect(page.locator('output')).toHaveText('1')
    await page.mouse.wheel(0, 2000)
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
})

test('smooth trackpad gestures pan, including their faster continuation, and pinch zooms', async ({
    page
}) => {
    await mountWrapper(page)
    const board = page.getByTestId('board')
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
    await page.mouse.move(200, 150)
    await page.mouse.wheel(0, -200)
    await expect
        .poll(async () => (await board.boundingBox())?.width)
        .toBeCloseTo(375 * Math.exp(0.6), 1)
    const before = await board.boundingBox()
    if (!before) throw new Error('Missing board')
    await board.dispatchEvent('wheel', { deltaY: 10, deltaX: 8, clientX: 200, clientY: 150 })
    await board.dispatchEvent('wheel', { deltaY: 60, clientX: 200, clientY: 150 })
    await expect.poll(async () => (await board.boundingBox())?.y).toBeCloseTo(before.y - 70)
    const after = await board.boundingBox()
    if (!after) throw new Error('Missing board')
    expect(after.width).toBeCloseTo(before.width)
    expect(after.x).toBeCloseTo(before.x - 8)
    expect(after.y).toBeCloseTo(before.y - 70)
    await board.dispatchEvent('wheel', { deltaY: -20, ctrlKey: true, clientX: 200, clientY: 150 })
    await expect
        .poll(async () => (await board.boundingBox())?.width)
        .toBeCloseTo(before.width * Math.exp(0.12), 1)
})

for (const maximum of [1, 2]) {
    test(`manual zoom respects maximum ${maximum}`, async ({ page }) => {
        await mountWrapper(page, { maxScale: maximum })
        const board = page.getByTestId('board')
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
        await page.mouse.move(200, 150)
        await page.mouse.wheel(0, -2000)
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(1000 * maximum)
        await page.mouse.wheel(0, 2000)
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
    })
}

test('a board drawn below the cover scale rests filling its short side and still zooms out to fit whole', async ({
    page
}) => {
    await mountWrapper(page, { coverBelowScale: 0.3, boardWidth: 2000, boardHeight: 500 })
    const board = page.getByTestId('board')
    await expect.poll(async () => (await board.boundingBox())?.height).toBe(300)
    expect((await viewportOffset(board)).x).toBeCloseTo(-400)
    await page.mouse.move(200, 150)
    await page.mouse.wheel(0, 2000)
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(400)
})

test('a board drawn at or above the cover scale rests whole', async ({ page }) => {
    await mountWrapper(page, { coverBelowScale: 0.3, boardWidth: 1000, boardHeight: 500 })
    const board = page.getByTestId('board')
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(400)
})

for (const mode of ['pan', 'pinch', 'gesture']) {
    test(`${mode} renders a burst of trackpad updates once per frame`, async ({ page }) => {
        await mountWrapper(page, { maxScale: 2 })
        const board = page.getByTestId('board')
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
        await board.dispatchEvent('wheel', { deltaY: -200, clientX: 200, clientY: 150 })
        await expect
            .poll(async () => (await board.boundingBox())?.width)
            .toBeCloseTo(375 * Math.exp(0.6), 1)
        const result = await board.evaluate(async (element, mode) => {
            const content = element.parentElement?.parentElement
            if (!content) throw new Error('Missing transform container')
            const before = element.getBoundingClientRect()
            let writes = 0
            const observer = new MutationObserver((records) => (writes += records.length))
            observer.observe(content, { attributes: true, attributeFilter: ['style'] })
            if (mode === 'gesture')
                element.dispatchEvent(
                    Object.assign(new Event('gesturestart', { bubbles: true, cancelable: true }), {
                        scale: 1
                    })
                )
            for (let index = 0; index < 12; index++) {
                element.dispatchEvent(
                    mode === 'gesture'
                        ? Object.assign(
                              new Event('gesturechange', { bubbles: true, cancelable: true }),
                              { scale: 1 + (index + 1) / 100 }
                          )
                        : new WheelEvent('wheel', {
                              bubbles: true,
                              cancelable: true,
                              deltaX: mode === 'pan' ? 1 : 0,
                              deltaY: mode === 'pinch' ? -1 : 0,
                              ctrlKey: mode === 'pinch',
                              clientX: 200,
                              clientY: 150
                          })
                )
            }
            if (mode === 'gesture')
                element.dispatchEvent(new Event('gestureend', { bubbles: true }))
            await new Promise(requestAnimationFrame)
            await new Promise(requestAnimationFrame)
            observer.disconnect()
            const after = element.getBoundingClientRect()
            return {
                writes,
                beforeWidth: before.width,
                afterWidth: after.width,
                movement: after.x - before.x
            }
        }, mode)
        expect(result.writes).toBe(1)
        if (mode === 'pan') expect(result.movement).toBeCloseTo(-12, 1)
        else
            expect(result.afterWidth).toBeCloseTo(
                result.beforeWidth * (mode === 'pinch' ? Math.exp(0.072) : Math.pow(1.12, 1.2)),
                1
            )
    })
}

for (const transition of ['modal mount', 'fullscreen'] as const) {
    test(`first painted frame is settled on ${transition}`, async ({ page }) => {
        await page.goto('/session-test.html')
        if (transition === 'fullscreen') {
            await mountWrapper(page, { expandable: true })
            await expect
                .poll(async () => (await page.getByTestId('board').boundingBox())?.width)
                .toBe(375)
        }
        const frames = await page.evaluate(async (transition) => {
            const { mountWrapper } = await import(
                new URL('/src/lib/components/tests/scalingWrapper.fixture.ts', location.href).href
            )
            if (transition === 'modal mount') mountWrapper({ modal: true })
            else {
                const button = document.querySelector('[aria-label="Enter full screen"]')
                if (!(button instanceof HTMLElement)) throw new Error('Missing fullscreen control')
                button.click()
            }
            const frames: { width: number; x: number; y: number }[] = []
            for (let index = 0; index < 5; index++) {
                await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
                const board = document.querySelector('[data-testid="board"]')
                if (!board) throw new Error('Missing board')
                const bounds = board.getBoundingClientRect()
                frames.push({ width: bounds.width, x: bounds.x, y: bounds.y })
            }
            return frames
        }, transition)
        expect(frames).toEqual(frames.map(() => frames.at(-1)))
    })
}

for (const [overpan, gestureOverpanReach, expected] of [
    ['none', undefined, { x: 0, y: 0 }],
    ['x', undefined, { x: 200, y: 0 }],
    ['both', undefined, { x: 200, y: 150 }],
    ['focus', undefined, { x: 0, y: 0 }],
    ['focus', 0.3, { x: 120, y: 90 }]
] as const) {
    test(`dragging a slightly zoomed map with ${overpan} overpan${gestureOverpanReach ? ` reaching ${gestureOverpanReach}` : ''} brings edges at most to its reach`, async ({
        page
    }) => {
        await mountWrapper(page, { overpan, gestureOverpanReach })
        const board = page.getByTestId('board')
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
        const drag = async () => {
            await page.mouse.move(200, 150)
            await page.mouse.down()
            await page.mouse.move(600, 450, { steps: 5 })
            await page.mouse.up()
        }
        await drag()
        expect(await viewportOffset(board)).toEqual({ x: 12.5, y: 0 })
        await page.mouse.move(200, 150)
        await page.mouse.wheel(0, -60)
        await expect
            .poll(async () => (await board.boundingBox())?.width)
            .toBeCloseTo(375 * Math.exp(0.18), 1)
        await drag()
        const dragged = await viewportOffset(board)
        expect(dragged.x).toBeCloseTo(expected.x)
        expect(dragged.y).toBeCloseTo(expected.y)
        await page.mouse.move(200, 150)
        await page.mouse.wheel(0, 2000)
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
        expect(await viewportOffset(board)).toEqual({ x: 12.5, y: 0 })
    })
}

test('a fitted map moves up until it is clear of what covers its bottom, and comes back after', async ({
    page
}) => {
    await mountWrapper(page, { coveredBottom: 120 })
    const board = page.getByTestId('board')
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
    const drag = async (distance: number) => {
        await page.mouse.move(200, 150)
        await page.mouse.down()
        await page.mouse.move(200, 150 + distance, { steps: 5 })
        await page.mouse.up()
    }
    expect(await viewportOffset(board)).toEqual({ x: 12.5, y: 0 })
    await drag(-50)
    expect(await viewportOffset(board)).toEqual({ x: 12.5, y: -50 })
    await drag(-140)
    expect(await viewportOffset(board)).toEqual({ x: 12.5, y: -120 })
    await drag(140)
    expect(await viewportOffset(board)).toEqual({ x: 12.5, y: 0 })
    await drag(-140)
    await page.getByTestId('uncover').click()
    await expect.poll(() => viewportOffset(board)).toEqual({ x: 12.5, y: 0 })
    await drag(-50)
    expect(await viewportOffset(board)).toEqual({ x: 12.5, y: 0 })
})

for (const [coveredBottom, expected] of [
    [100, 150],
    [220, 80]
] as const) {
    test(`a zoomed map comes to the middle, or clear of a cover of ${coveredBottom}`, async ({
        page
    }) => {
        await mountWrapper(page, { overpan: 'both', coveredBottom })
        const board = page.getByTestId('board')
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
        await page.mouse.move(200, 150)
        await page.mouse.wheel(0, -60)
        const height = 300 * Math.exp(0.18)
        await expect.poll(async () => (await board.boundingBox())?.height).toBeCloseTo(height, 1)
        await page.mouse.down()
        await page.mouse.move(200, -250, { steps: 5 })
        await page.mouse.up()
        expect((await viewportOffset(board)).y + height).toBeCloseTo(expected, 1)
    })
}

for (const [overpan, expected] of [
    ['none', { x: 0, y: 0 }],
    ['focus', { x: 150, y: 100 }]
] as const) {
    test(`focusing an edge target with ${overpan} overpan`, async ({ page }) => {
        await mountWrapper(page, {
            scrollable: true,
            overpan,
            focus: { x: 0, y: 0, width: 100, height: 100 }
        })
        const board = page.getByTestId('board')
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(1000)
        const focused = await viewportOffset(board)
        expect(focused.x).toBeCloseTo(expected.x)
        expect(focused.y).toBeCloseTo(expected.y)
    })
}

// A wide, short target at half scale in the 400×300 pane: centred, its middle sits at the middle
// of the 256px below the inset; top-aligned, its top edge sits on the inset.
for (const [align, expectedTop] of [
    [undefined, 44 + 256 / 2 - 50 / 2],
    ['top', 44]
] as const) {
    test(`focusing a short target ${align ? `aligned ${align}` : 'centred'} below an inset`, async ({
        page
    }) => {
        await mountWrapper(page, {
            overpan: 'focus',
            insetTop: 44,
            focus: { x: 100, y: 200, width: 800, height: 100 },
            focusOptions: { align }
        })
        const board = page.getByTestId('board')
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(500)
        const boardTop = (await board.boundingBox())!.y
        const paneTop = (await page.getByTestId('pane').boundingBox())!.y
        expect(boardTop + 200 * 0.5 - paneTop).toBeCloseTo(expectedTop)
    })
}

test('gestures shrink a focus overpan but never grow it, handing outward movement to the table', async ({
    page
}) => {
    await mountWrapper(page, {
        scrollable: true,
        overpan: 'focus',
        focus: { x: 0, y: 0, width: 100, height: 100 }
    })
    const board = page.getByTestId('board')
    const table = page.getByTestId('table-scroll')
    await table.evaluate((element) => {
        element.scrollLeft = 400
    })
    await expect.poll(async () => (await viewportOffset(board)).x).toBeCloseTo(150)
    await board.dispatchEvent('wheel', { deltaX: -20, clientX: 200, clientY: 150 })
    expect((await viewportOffset(board)).x).toBeCloseTo(150)
    expect(await table.evaluate((element) => element.scrollLeft)).toBe(380)
    await board.dispatchEvent('wheel', { deltaX: 50, clientX: 200, clientY: 150 })
    await expect.poll(async () => (await viewportOffset(board)).x).toBeCloseTo(100)
    expect(await table.evaluate((element) => element.scrollLeft)).toBe(380)
    await board.dispatchEvent('wheel', { deltaX: -30, clientX: 200, clientY: 150 })
    await expect.poll(() => table.evaluate((element) => element.scrollLeft)).toBe(350)
    expect((await viewportOffset(board)).x).toBeCloseTo(100)
    await page.mouse.move(200, 150)
    await page.mouse.down()
    await page.mouse.move(200, 110, { steps: 4 })
    await page.mouse.move(200, 250, { steps: 4 })
    await page.mouse.up()
    expect((await viewportOffset(board)).y).toBeCloseTo(60)
})

for (const [overpan, expected] of [
    ['none', { x: 0, y: 0 }],
    ['focus', { x: 632, y: 352 }]
] as const) {
    test(`full screen dragging with ${overpan} overpan stops at its reach`, async ({ page }) => {
        await mountWrapper(page, { maxScale: 2, expandable: true, overpan })
        const board = page.getByTestId('board')
        await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
        await page.getByLabel('Enter full screen').click()
        await expect.poll(async () => (await board.boundingBox())?.width).toBeCloseTo(880)
        await page.mouse.move(640, 360)
        await page.mouse.wheel(0, -200)
        await expect
            .poll(async () => (await board.boundingBox())?.width)
            .toBeCloseTo(880 * Math.exp(0.6), 1)
        for (let pass = 0; pass < 2; pass++) {
            await page.mouse.move(640, 360)
            await page.mouse.down()
            await page.mouse.move(1270, 715, { steps: 5 })
            await page.mouse.up()
        }
        const offset = await viewportOffset(board)
        expect(offset.x).toBeCloseTo(expected.x, 0)
        expect(offset.y).toBeCloseTo(expected.y, 0)
    })
}

const PaneSize = { width: 400, height: 300 }
const FullScreenViewSize = { width: 1264, height: 704 }

function boardPointAtViewCentre(board: Locator, insetTop: number) {
    return board.evaluate((element, insetTop) => {
        const view = element.closest('.scaling-surface')?.firstElementChild
        if (!view) throw new Error('Missing view')
        if (!(element instanceof HTMLElement)) throw new Error('Board is not an HTML element')
        const boardBounds = element.getBoundingClientRect()
        const viewBounds = view.getBoundingClientRect()
        const scale = boardBounds.width / element.offsetWidth
        return {
            scale,
            x: (viewBounds.x + viewBounds.width / 2 - boardBounds.x) / scale,
            y:
                (viewBounds.y + insetTop + (viewBounds.height - insetTop) / 2 - boardBounds.y) /
                scale
        }
    }, insetTop)
}

async function zoomAndPan(
    page: Page,
    board: Locator,
    centre: { x: number; y: number },
    pan: { x: number; y: number },
    zoomedWidth: (restedWidth: number) => number
) {
    const rested = (await board.boundingBox())?.width ?? 0
    await page.mouse.move(centre.x, centre.y)
    const wheelDelta = Math.round(Math.log(zoomedWidth(rested) / rested) / -0.003)
    await page.mouse.wheel(0, wheelDelta)
    await expect
        .poll(async () => (await board.boundingBox())?.width)
        .toBeCloseTo(rested * Math.exp(-wheelDelta * 0.003), 1)
    await page.mouse.down()
    await page.mouse.move(centre.x + pan.x, centre.y + pan.y, { steps: 5 })
    await page.mouse.up()
}

for (const insetTop of [0, 44]) {
    test(`leaving full screen with inset ${insetTop} keeps the zoomed view centred, zoomed out until the area it showed fits`, async ({
        page
    }) => {
        await mountWrapper(page, { maxScale: 2, expandable: true, insetTop })
        const board = page.getByTestId('board')
        await expect.poll(async () => (await board.boundingBox())?.width).toBeGreaterThan(0)
        const paneRest = await boardPointAtViewCentre(board, insetTop)
        await page.getByLabel('Enter full screen').click()
        await expect
            .poll(async () => (await boardPointAtViewCentre(board, insetTop)).scale)
            .toBeGreaterThan(paneRest.scale * 2)
        await zoomAndPan(
            page,
            board,
            { x: 640, y: 360 },
            { x: 100, y: 60 },
            (rested) => rested * Math.exp(0.6)
        )
        const expanded = await boardPointAtViewCentre(board, insetTop)
        await page.getByLabel('Exit full screen').click()
        const fitted =
            expanded.scale *
            Math.min(
                PaneSize.width / FullScreenViewSize.width,
                (PaneSize.height - insetTop) / (FullScreenViewSize.height - insetTop)
            )
        await expect
            .poll(async () => (await boardPointAtViewCentre(board, insetTop)).scale)
            .toBeCloseTo(fitted, 2)
        const collapsed = await boardPointAtViewCentre(board, insetTop)
        expect(collapsed.x).toBeCloseTo(expanded.x, 0)
        expect(collapsed.y).toBeCloseTo(expanded.y, 0)
    })
}

test('entering full screen keeps the zoomed view centred at its scale', async ({ page }) => {
    await mountWrapper(page, { maxScale: 2, expandable: true })
    const board = page.getByTestId('board')
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
    const widthAboveFullScreenFit = 1600
    await zoomAndPan(
        page,
        board,
        { x: 200, y: 150 },
        { x: 40, y: 30 },
        () => widthAboveFullScreenFit
    )
    const collapsed = await boardPointAtViewCentre(board, 0)
    await page.getByLabel('Enter full screen').click()
    await expect
        .poll(
            async () =>
                await page
                    .getByTestId('board')
                    .evaluate(
                        (element) =>
                            element.closest('.scaling-surface')?.getBoundingClientRect().width
                    )
        )
        .toBe(1280)
    await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    )
    const expanded = await boardPointAtViewCentre(board, 0)
    expect(expanded.scale).toBeCloseTo(collapsed.scale, 3)
    expect(expanded.x).toBeCloseTo(collapsed.x, 0)
    expect(expanded.y).toBeCloseTo(collapsed.y, 0)
})

test('a resizing pane keeps the zoomed view centred at its scale', async ({ page }) => {
    await mountWrapper(page, { maxScale: 2 })
    const board = page.getByTestId('board')
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
    await zoomAndPan(
        page,
        board,
        { x: 200, y: 150 },
        { x: 40, y: 30 },
        (rested) => rested * Math.exp(0.6)
    )
    const before = await boardPointAtViewCentre(board, 0)
    await page.getByTestId('pane').evaluate((element) => {
        element.style.width = '300px'
        element.style.height = '200px'
    })
    await expect
        .poll(async () => (await boardPointAtViewCentre(board, 0)).x)
        .toBeCloseTo(before.x, 0)
    const after = await boardPointAtViewCentre(board, 0)
    expect(after.scale).toBeCloseTo(before.scale, 3)
    expect(after.y).toBeCloseTo(before.y, 0)
})

test('content drawn at its view scale is laid out at that scale once the view settles', async ({
    page
}) => {
    await mountWrapper(page, { renderAtViewScale: true })
    const board = page.getByTestId('board')
    const drawn = () =>
        board.evaluate((element) => {
            const zoomed = element.parentElement as HTMLElement
            return {
                zoom: Number(zoomed.style.zoom),
                transform: (zoomed.parentElement as HTMLElement).style.transform,
                ownWidth: (element as HTMLElement).offsetWidth
            }
        })
    // The 1000 px board fits the 400 px view at 0.375 and is laid out there, not stretched to it
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
    expect(await drawn()).toMatchObject({ zoom: 0.375, ownWidth: 1000 })
    expect((await drawn()).transform).toContain('scale(1)')

    await board.dispatchEvent('wheel', { deltaY: -200, clientX: 200, clientY: 150 })
    const zoomedWidth = 375 * Math.exp(0.6)
    await expect.poll(async () => (await board.boundingBox())?.width).toBeCloseTo(zoomedWidth, 1)
    const before = await board.boundingBox()
    await expect.poll(async () => (await drawn()).zoom).toBeCloseTo(zoomedWidth / 1000, 3)
    expect((await drawn()).transform).toContain('scale(1)')
    // Redrawing moves nothing on screen, and the content still takes clicks
    const after = await board.boundingBox()
    expect(after!.x).toBeCloseTo(before!.x, 0)
    expect(after!.width).toBeCloseTo(before!.width, 0)
    await board.click()
    await expect(page.locator('output')).toHaveText('1')
})

test('a small board rests at full size unless it may fit larger, and still zooms to the max', async ({
    page
}) => {
    await mountWrapper(page, { maxScale: 2, boardWidth: 100, boardHeight: 80 })
    const board = page.getByTestId('board')
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(100)
    await page.reload()
    await mountWrapper(page, { maxScale: 2, maxFitScale: 1.5, boardWidth: 100, boardHeight: 80 })
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(150)
    await board.dispatchEvent('wheel', { deltaY: -400, clientX: 200, clientY: 150 })
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(200)
})

test('the bound full-screen state follows the view and sets it', async ({ page }) => {
    await mountWrapper(page, { expandable: true })
    const expanded = page.getByTestId('expanded')
    await expect(expanded).toHaveText('false')
    await page.keyboard.press('f')
    await expect(expanded).toHaveText('true')
    await expect(fullScreenView(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(expanded).toHaveText('false')
    await expect(fullScreenView(page)).toBeHidden()
    await page.getByTestId('expand').click()
    await expect(fullScreenView(page)).toBeVisible()
})

test('a board taken away in full screen leaves the bound state out of it', async ({ page }) => {
    await mountWrapper(page, { expandable: true })
    await page.keyboard.press('f')
    await expect(page.getByTestId('expanded')).toHaveText('true')
    await page.getByTestId('remove').dispatchEvent('click')
    await expect(page.getByTestId('board')).toHaveCount(0)
    await expect(page.getByTestId('expanded')).toHaveText('false')
})

test('entering full screen puts no control under the keyboard, and keeps one that is', async ({
    page
}) => {
    await mountWrapper(page, { expandable: true, panels: true })
    const board = page.getByTestId('board')
    await page.evaluate(() => {
        document.addEventListener('focusin', (event) => {
            if (event.target instanceof HTMLButtonElement) document.title += ' focused'
        })
    })
    await page.keyboard.press('f')
    await expect(fullScreenView(page)).toBeVisible()
    await page.keyboard.press('Space')
    await expect(page.getByTestId('panel-presses')).toHaveText('0')
    expect(await page.title()).not.toContain('focused')
    await page.keyboard.press('Escape')
    await board.focus()
    await page.keyboard.press('f')
    await expect(fullScreenView(page)).toBeVisible()
    await expect(board).toBeFocused()
})

for (const place of ['the page', 'full screen'] as const) {
    test(`panels lie round the board in ${place}, which fits the room they leave`, async ({
        page
    }) => {
        await mountWrapper(page, {
            expandable: true,
            panels: true,
            controls: 'bottom-right',
            settings: '--full-screen-padding: 0'
        })
        if (place === 'full screen') await page.keyboard.press('f')
        const frame = place === 'full screen' ? { width: 1280, height: 720 } : PaneSize
        const room = { x: 0, y: 40, width: frame.width - 60, height: frame.height - 70 }
        const box = (id: string) => page.getByTestId(id).boundingBox()
        await expect
            .poll(() => box('toolbar'))
            .toEqual({ x: 0, y: 0, width: frame.width, height: 40 })
        expect(await box('below')).toEqual({
            x: 0,
            y: frame.height - 30,
            width: frame.width,
            height: 30
        })
        expect((await box('beside'))?.x).toBe(room.width)
        await expect.poll(async () => (await box('board'))?.height).toBeCloseTo(room.height, 0)
        expect((await box('board'))?.y).toBeCloseTo(room.y, 0)
        const controls = await page
            .getByLabel('Enter full screen')
            .or(page.getByLabel('Exit full screen'))
            .locator('..')
            .boundingBox()
        const margin = place === 'full screen' ? 8 : 0
        expect(controls && controls.x + controls.width).toBe(room.width - margin)
        expect(controls && controls.y + controls.height).toBe(room.y + room.height - margin)
    })
}

test('in full screen a panel beside the board keeps the same margin from the edges as the board', async ({
    page
}) => {
    await mountWrapper(page, {
        expandable: true,
        panels: true,
        settings: '--full-screen-padding: 12px'
    })
    await page.keyboard.press('f')
    await expect(fullScreenView(page)).toBeVisible()
    await expect
        .poll(() => page.getByTestId('beside').boundingBox())
        .toMatchObject({ x: 1280 - 12 - 60, y: 40 + 12 })
    await expect
        .poll(async () => (await page.getByTestId('board').boundingBox())?.height)
        .toBeCloseTo(720 - 40 - 30 - 24, 0)
})

test('in full screen a place beside the board with nothing in it takes no room', async ({
    page
}) => {
    await mountWrapper(page, { expandable: true, panels: true, besideEmpty: true })
    await page.keyboard.press('f')
    await expect(fullScreenView(page)).toBeVisible()
    await expect
        .poll(async () => {
            const board = await page.getByTestId('board').boundingBox()
            return board && board.x + board.width / 2
        })
        .toBeCloseTo(1280 / 2, 0)
})

test('the controls and full screen take the look the game sets', async ({ page }) => {
    await mountWrapper(page, {
        expandable: true,
        controls: 'top-right',
        settings: [
            '--zoom-controls-background: rgb(1, 2, 3)',
            '--zoom-controls-border: 1px solid rgb(4, 5, 6)',
            '--zoom-controls-radius: 3px',
            '--zoom-controls-shadow: rgb(7, 8, 9) 0px 2px 0px 0px',
            '--zoom-controls-padding: 5px 6px',
            '--zoom-controls-margin: 10px 20px',
            '--zoom-controls-color: rgb(10, 11, 12)',
            '--zoom-controls-off-color: rgb(13, 14, 15)',
            '--full-screen-background: rgb(16, 17, 18)',
            '--full-screen-padding: 0'
        ].join(';')
    })
    const zoomOut = page.getByLabel('Zoom out')
    const controls = zoomOut.locator('..')
    await expect(controls).toHaveCSS('background-color', 'rgb(1, 2, 3)')
    await expect(controls).toHaveCSS('border', '1px solid rgb(4, 5, 6)')
    await expect(controls).toHaveCSS('border-radius', '3px')
    await expect(controls).toHaveCSS('box-shadow', 'rgb(7, 8, 9) 0px 2px 0px 0px')
    await expect(controls).toHaveCSS('padding', '5px 6px')
    await expect(page.getByLabel('Zoom in')).toHaveCSS('color', 'rgb(10, 11, 12)')
    await expect(zoomOut).toHaveCSS('color', 'rgb(13, 14, 15)')
    const inset = async (width: number) => {
        const box = await controls.boundingBox()
        return box && { top: box.y, right: width - box.x - box.width }
    }
    expect(await inset(PaneSize.width)).toEqual({ top: 10, right: 20 })
    await page.keyboard.press('f')
    await expect(fullScreenView(page)).toHaveCSS('background-color', 'rgb(16, 17, 18)')
    await expect.poll(async () => await inset(1280)).toEqual({ top: 10, right: 20 })
    await expect
        .poll(async () => (await page.getByTestId('board').boundingBox())?.height)
        .toBeCloseTo(720, 0)
})

test('a rule the game writes for its own dialogs reaches the view neither on the page nor in full screen', async ({
    page
}) => {
    await mountWrapper(page, { expandable: true })
    await page.addStyleTag({
        content:
            'html body dialog dialog { position: absolute; inset: 9px; width: 90px; max-width: 80vw; height: 90px; max-height: 80vh; margin: auto; padding: 7px; border: 2px solid red; border-radius: 10px; background: red; color: red }'
    })
    const view = page.locator('dialog dialog')
    const box = () => view.boundingBox()
    await expect.poll(box).toMatchObject(PaneSize)
    await expect(view).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(view).toHaveCSS('border-radius', '0px')
    await page.keyboard.press('f')
    await expect.poll(box).toEqual({ x: 0, y: 0, width: 1280, height: 720 })
    await expect(view).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.8)')
    await expect(view).toHaveCSS('padding', '0px')
    await expect(view).toHaveCSS('border-radius', '0px')
    await expect(view).toHaveCSS('color', 'rgb(0, 0, 0)')
})

for (const controls of ['top-left', 'bottom-left'] as const) {
    test(`the board takes presses along the side its ${controls} controls stand at`, async ({
        page
    }) => {
        await mountWrapper(page, { expandable: true, controls })
        await expect
            .poll(async () => (await page.getByTestId('board').boundingBox())?.width)
            .toBe(375)
        await page.mouse.click(60, controls === 'top-left' ? 60 : 240)
        await expect(page.locator('output')).toHaveText('1')
    })
}

test('a wrapper without controls draws none, and still enters full screen', async ({ page }) => {
    await mountWrapper(page, { maxScale: 2, expandable: true, controls: 'none' })
    await expect.poll(async () => (await page.getByTestId('board').boundingBox())?.width).toBe(375)
    await expect(page.getByLabel('Zoom in')).toHaveCount(0)
    await page.keyboard.press('f')
    await expect(fullScreenView(page)).toBeVisible()
    await expect(page.getByLabel('Exit full screen')).toHaveCount(0)
})

for (const controls of ['top-left', 'bottom-right'] as const) {
    test(`a toolbar as tall as the screen leaves the ${controls} controls in sight`, async ({
        page
    }) => {
        await mountWrapper(page, {
            expandable: true,
            panels: true,
            toolbarHeight: 900,
            controls,
            settings: '--zoom-controls-padding: 30px; --zoom-controls-margin: 20px'
        })
        await page.keyboard.press('f')
        const exit = page.getByLabel('Exit full screen')
        await expect(exit).toBeInViewport({ ratio: 1 })
        expect((await page.getByTestId('toolbar').boundingBox())?.y).toBe(0)
        await exit.click()
        await expect(fullScreenView(page)).toBeHidden()
    })
}

test('a zoomed view stays on what it showed when the board grows at its left and top', async ({
    page
}) => {
    await mountWrapper(page, { maxScale: 2, overpan: 'both', grown: { x: 200, y: 120 } })
    const board = page.getByTestId('board')
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
    await board.dispatchEvent('wheel', { deltaY: -200, clientX: 200, clientY: 150 })
    await expect.poll(async () => (await board.boundingBox())?.width).toBeGreaterThan(600)
    const before = await board.boundingBox()
    for (let press = 0; press < 2; press++) {
        await page.getByTestId('grow').click()
        await page.waitForTimeout(100)
        const after = await board.boundingBox()
        expect(after?.x).toBeCloseTo(before?.x ?? NaN, 0)
        expect(after?.y).toBeCloseTo(before?.y ?? NaN, 0)
        expect(after?.width).toBeCloseTo(before?.width ?? NaN, 0)
    }
})

test('an animated fit ends at the whole board though it grows meanwhile', async ({ page }) => {
    await mountWrapper(page, { maxScale: 2, overpan: 'both', grown: { x: 200, y: 120 } })
    const board = page.getByTestId('board')
    await expect.poll(async () => (await board.boundingBox())?.width).toBe(375)
    await board.dispatchEvent('wheel', { deltaY: -200, clientX: 200, clientY: 150 })
    await expect.poll(async () => (await board.boundingBox())?.width).toBeGreaterThan(600)
    await page.getByTestId('grow-and-fit').click()
    // 920 high with what it has grown, in a view of 300.
    await expect(page.getByTestId('scale')).toHaveText(/^0\.32608/)
})
