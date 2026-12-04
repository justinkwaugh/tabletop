import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    openScenario,
    power,
    press,
    settle,
    watchErrors
} from './harness.js'

// What is drawn by a system or a stack rides with it through a step without an action, rather
// than standing where it was and jumping as the step lands.

declare global {
    interface Window {
        // How far the anchor travelled in the step, and the largest jump of a rider from it.
        riding: { travel: number; jump: number } | undefined
    }
}

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

async function discover(page: Page) {
    await press(page, 'Ship Medium yellow')
    await power(page, 'Move')
    await press(page, /^Bank /)
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
}

// Each frame while the step plays, where the rider nearest `anchor` stands from it. A rider that
// rides moves smoothly with it; one left behind jumps by as far as the anchor moved, as the step
// lands.
async function trackRider(page: Page, rider: string, anchor: string) {
    await page.evaluate(
        ({ rider, anchor }) => {
            type At = { x: number; y: number }
            const centre = (element: Element): At => {
                const box = element.getBoundingClientRect()
                return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
            }
            const distance = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y)
            const riders = () => [...document.querySelectorAll(rider)].map(centre)
            // The anchor nearest the first rider, before the step.
            const start = riders()[0]!
            const near = [...document.querySelectorAll(anchor)].toSorted(
                (a, b) => distance(centre(a), start) - distance(centre(b), start)
            )[0]!
            const anchored: At[] = []
            const offsets: At[] = []
            window.riding = undefined
            const began = performance.now()
            const frame = () => {
                const at = centre(near)
                const closest = riders().toSorted((a, b) => distance(a, at) - distance(b, at))[0]
                anchored.push(at)
                if (closest) offsets.push({ x: closest.x - at.x, y: closest.y - at.y })
                if (performance.now() - began < 600) {
                    requestAnimationFrame(frame)
                    return
                }
                window.riding = {
                    travel: Math.max(...anchored.map((point) => distance(point, anchored[0]!))),
                    jump: Math.max(
                        0,
                        ...offsets
                            .slice(1)
                            .map((offset, index) => distance(offset, offsets[index]!))
                    )
                }
            }
            requestAnimationFrame(frame)
        },
        { rider, anchor }
    )
}

async function riding(page: Page) {
    await expect.poll(() => page.evaluate(() => window.riding !== undefined)).toBe(true)
    return page.evaluate(() => window.riding!)
}

test('a catastrophe badge rides with its system as a discovery is undone', async ({ page }) => {
    await openScenario(page, 'Catastrophe')
    await discover(page)
    await trackRider(page, 'svg.hw-board .catastrophe', 'svg.hw-board polygon.ring')
    await page.evaluate(() => window.hwSession.undo())
    const { travel, jump } = await riding(page)
    expect(travel).toBeGreaterThan(30)
    expect(jump).toBeLessThan(6)
})

test('a stack count seen from above rides with its stack as a discovery is undone', async ({
    page
}) => {
    await openScenario(page, 'Twin stars')
    await page.getByRole('button', { name: 'Top-down view' }).click()
    await settle(page)
    await discover(page)
    await trackRider(page, 'svg.hw-board .stack-rider', 'svg.hw-board g.pyramid')
    await page.evaluate(() => window.hwSession.undo())
    const { travel, jump } = await riding(page)
    expect(travel).toBeGreaterThan(30)
    expect(jump).toBeLessThan(6)
})
