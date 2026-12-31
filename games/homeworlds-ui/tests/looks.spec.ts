import { expect, test } from '@playwright/test'
import { expectNoErrors, openScenario, power, press, settle, watchErrors } from './harness.js'

// A piece at rest shows its pre-rendered look, an image the page fetches. On the hosted site the
// fetch crosses the network, and an image yet to arrive draws nothing: the first time each move
// was seen, its pieces went missing. A piece is drawn as vectors until its look has arrived, and
// every look is fetched as the table opens.

declare global {
    interface Window {
        // The most pieces drawn as a look yet to arrive, on any frame.
        mostBlank: number
    }
}

// The images themselves, not the dev server's modules giving their URLs.
const LOOK = /\/looks\/[^?]+\.webp$/

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

test('no piece goes missing while its look is on its way', async ({ page }) => {
    await page.route(LOOK, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 400))
        await route.continue()
    })
    const fetched: string[] = []
    page.on('requestfinished', (request) => {
        if (LOOK.test(request.url())) fetched.push(request.url())
    })
    await openScenario(page, 'Middle game')
    await page.evaluate(() => {
        // An image's own element reports whether its file has arrived; one per file, as the
        // board's images share them.
        const files = new Map<string, HTMLImageElement>()
        const arrived = (href: string) => {
            let file = files.get(href)
            if (file === undefined) {
                file = new Image()
                file.src = href
                files.set(href, file)
            }
            return file.complete
        }
        window.mostBlank = 0
        const frame = () => {
            const images = [...document.querySelectorAll('svg.hw-board image')]
            const blank = images.filter((image) => {
                const href = image.getAttribute('href')
                return href !== null && href.includes('/looks/') && !arrived(href)
            })
            window.mostBlank = Math.max(window.mostBlank, blank.length)
            requestAnimationFrame(frame)
        }
        requestAnimationFrame(frame)
    })

    await press(page, 'Ship Medium yellow')
    await power(page, 'Move')
    await press(page, /^Bank /)
    await settle(page)
    expect(await page.evaluate(() => window.mostBlank)).toBe(0)
    // Every look of both views, each once: a star's front as well as all of it.
    await expect.poll(() => new Set(fetched).size, { timeout: 30_000 }).toBe(288)
})
