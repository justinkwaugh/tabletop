import { expect, test, type Page } from '@playwright/test'

test.use({ hasTouch: true })

/**
 * A 300px scroller over a sidebar, game column and end column that rest at 0, 265 and 530, driven as
 * the board or an inner scroller drives it: touches on the page, movement through the pager.
 */
async function mountPages(page: Page) {
    await page.goto('/session-test.html')
    await page.evaluate(async () => {
        const { pageSideways, sidewaysPagesOf } = await import(
            new URL('/src/lib/utils/sidewaysPages.ts', location.href).href
        )
        document.body.style.margin = '0'
        document.body.innerHTML = `
            <div id="scroller" style="width: 300px; overflow: auto; scroll-snap-type: x mandatory">
                <div style="display: flex; width: max-content">
                    <div id="side" style="width: 280px; height: 50px; scroll-snap-align: start; scroll-snap-stop: always"></div>
                    <div style="width: 270px; height: 50px; scroll-snap-align: center; scroll-snap-stop: always"></div>
                    <div style="width: 280px; height: 50px; scroll-snap-align: end; scroll-snap-stop: always"></div>
                </div>
            </div>`
        const scroller = document.getElementById('scroller') as HTMLElement
        pageSideways(scroller)
        const pager = sidewaysPagesOf(scroller)
        const touch = (type: string, down: boolean) => {
            const target = document.getElementById('side') as HTMLElement
            const touches = down
                ? [new Touch({ identifier: 1, target, clientX: 0, clientY: 0 })]
                : []
            target.dispatchEvent(new TouchEvent(type, { touches, bubbles: true }))
        }
        const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
        Object.assign(window, {
            pages: {
                left: () => scroller.scrollLeft,
                snapping: () => scroller.style.scrollSnapType !== 'none',
                press: () => touch('touchstart', true),
                lift: () => touch('touchend', false),
                async drag(fingerDelta: number, steps: number, stepMs: number) {
                    const moved: number[] = []
                    for (let step = 0; step < steps; step++) {
                        moved.push(pager.scrollWithFinger(fingerDelta / steps))
                        await pause(stepMs)
                    }
                    return moved
                },
                pause
            }
        })
    })
}

type Pages = {
    left(): number
    snapping(): boolean
    press(): void
    lift(): void
    drag(fingerDelta: number, steps: number, stepMs: number): Promise<number[]>
    pause(ms: number): Promise<void>
}

const left = (page: Page) => page.evaluate(() => (Reflect.get(window, 'pages') as Pages).left())

test('a long slow swipe from the first page stops at the middle one and rests there', async ({
    page
}) => {
    await mountPages(page)
    await page.evaluate(async () => {
        const pages = Reflect.get(window, 'pages') as Pages
        pages.press()
        await pages.drag(-600, 15, 20)
        await pages.pause(150)
        pages.lift()
    })
    await expect.poll(() => left(page)).toBe(265)
    await expect
        .poll(() => page.evaluate(() => (Reflect.get(window, 'pages') as Pages).snapping()))
        .toBe(true)
})

test('a short slow swipe glides back to its page', async ({ page }) => {
    await mountPages(page)
    await page.evaluate(async () => {
        const pages = Reflect.get(window, 'pages') as Pages
        pages.press()
        await pages.drag(-30, 6, 20)
        await pages.pause(150)
        pages.lift()
    })
    await expect.poll(() => left(page)).toBe(0)
})

test('a short quick flick turns to the next page', async ({ page }) => {
    await mountPages(page)
    await page.evaluate(async () => {
        const pages = Reflect.get(window, 'pages') as Pages
        pages.press()
        await pages.drag(-30, 3, 10)
        pages.lift()
    })
    await expect.poll(() => left(page)).toBe(265)
})

test("a lifted swipe's fling moves nothing while it glides", async ({ page }) => {
    await mountPages(page)
    const flung = await page.evaluate(async () => {
        const pages = Reflect.get(window, 'pages') as Pages
        pages.press()
        await pages.drag(-600, 15, 20)
        pages.lift()
        return pages.drag(-100, 3, 5)
    })
    expect(flung).toEqual([0, 0, 0])
    await expect.poll(() => left(page)).toBe(265)
})

test('a touch during a glide lands it on its page at once, snapping again', async ({ page }) => {
    await mountPages(page)
    const landed = await page.evaluate(async () => {
        const pages = Reflect.get(window, 'pages') as Pages
        pages.press()
        await pages.drag(-600, 15, 20)
        await pages.pause(150)
        pages.lift()
        await pages.pause(50)
        pages.press()
        return { left: pages.left(), snapping: pages.snapping() }
    })
    expect(landed).toEqual({ left: 265, snapping: true })
})

test('a swipe whose lift never arrived settles as the next finger lands', async ({ page }) => {
    await mountPages(page)
    const landed = await page.evaluate(async () => {
        const pages = Reflect.get(window, 'pages') as Pages
        pages.press()
        await pages.drag(-150, 6, 20)
        await pages.pause(150)
        pages.press()
        return { left: pages.left(), snapping: pages.snapping() }
    })
    expect(landed).toEqual({ left: 265, snapping: true })
})
