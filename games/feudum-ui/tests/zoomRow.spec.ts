import type { Locator, Page } from '@playwright/test'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { type MapPlace, mapPlace } from './mapPlace.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

const Screens = [
    { width: 1280, height: 800, touch: false },
    { width: 390, height: 844, touch: true }
] as const

const MostSteps = 9

const button = (page: Page, name: string) =>
    page.locator(ZoomRow).getByRole('button', { name, exact: true })

for (const { width, height, touch } of Screens) {
    test.describe(`Contract, The board's view: the zoom row at ${width}x${height}`, () => {
        test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

        async function open(page: Page): Promise<ScenarioTable> {
            await openFixture(page, 'cards-explore')
            const table = new ScenarioTable(page, touch)
            await table.boardAtRest()
            return table
        }

        test('steps the table round the middle of the view, to its own size and no further', async ({
            page
        }) => {
            const table = await open(page)
            const plus = button(page, 'Zoom in')
            const middleOf = ({ view, table: map, scale }: MapPlace) =>
                (view.x + view.width / 2 - map.x) / scale
            const from = await mapPlace(table)
            let place = from
            for (let press = 0; press < MostSteps; press += 1) {
                await table.press(plus)
                const now = await mapPlace(table)
                expect(now.scale).toBeGreaterThanOrEqual(place.scale - 0.001)
                expect(Math.abs(middleOf(now) - middleOf(from))).toBeLessThanOrEqual(2)
                place = now
            }
            expect(from.scale).toBeLessThan(0.99)
            expect(place.scale).toBeCloseTo(1, 3)
            await expect(plus).toHaveClass(/off/)
            await expect(button(page, 'Zoom out')).not.toHaveClass(/off/)
        })

        test('the minus goes to the smallest size, is grey there, and keeps the keyboard’s place', async ({
            page
        }) => {
            const table = await open(page)
            const minus = button(page, 'Zoom out')
            await minus.focus()
            const scales: number[] = []
            for (let press = 0; press < MostSteps; press += 1) {
                await page.keyboard.press('Enter')
                scales.push((await mapPlace(table)).scale)
            }
            expect(scales).toEqual(scales.toSorted((a, b) => b - a))
            expect(scales.at(-1)).toBeCloseTo(scales.at(-2) ?? 0, 4)
            await expect(minus).toHaveClass(/off/)
            await expect(minus).toBeFocused()
            await expect(button(page, 'Zoom in')).not.toHaveClass(/off/)
        })

        test('stands at the view’s lower left, its three buttons in one line', async ({ page }) => {
            await open(page)
            const view = await boxOf(page.locator('[data-board-view]'))
            const row = await boxOf(page.locator(ZoomRow))
            expect(row.x - view.x).toBeLessThanOrEqual(4)
            expect(view.y + view.height - row.y - row.height).toBeLessThanOrEqual(4)
            const buttons = page.locator(ZoomRow).locator('button')
            await expect(buttons).toHaveCount(3)
            const boxes = await Promise.all((await buttons.all()).map(boxOf))
            expect(new Set(boxes.map(({ y }) => Math.round(y))).size).toBe(1)
            const lefts = boxes.map(({ x }) => x)
            expect(lefts).toEqual(lefts.toSorted((a, b) => a - b))
            expect(new Set(lefts.map(Math.round)).size).toBe(3)
        })

        test('three presses a second each take their step', async ({ page }) => {
            const table = await open(page)
            const [plus, minus] = [button(page, 'Zoom in'), button(page, 'Zoom out')]
            const spent = async (zoom: Locator) =>
                (await zoom.getAttribute('class'))?.includes('off')
            while (!(await spent(minus))) {
                await table.press(minus)
                await table.boardAtRest()
            }
            let steps = 0
            for (; !(await spent(plus)); steps += 1) {
                await table.press(plus)
                await table.boardAtRest()
            }
            const largest = (await mapPlace(table)).scale
            for (let step = 0; step < steps; step += 1) {
                await table.press(minus)
                await table.boardAtRest()
            }
            expect(steps).toBeGreaterThan(2)
            await plus.evaluate(
                async (pressed, { presses, apart }) => {
                    const began = performance.now()
                    for (let press = 0; press < presses; press += 1) {
                        const due = began + press * apart
                        await new Promise((next) => setTimeout(next, due - performance.now()))
                        pressed.dispatchEvent(new MouseEvent('click', { bubbles: true }))
                    }
                },
                { presses: steps, apart: 1000 / 3 }
            )
            expect((await mapPlace(table)).scale).toBeCloseTo(largest, 3)
        })

        test('full screen opened right after a press stands as it opens without one', async ({
            page
        }) => {
            const opened = async (pressed: boolean) => {
                const table = await open(page)
                await page.locator(ZoomRow).evaluate((row, plusFirst) => {
                    const names = [...(plusFirst ? ['Zoom in'] : []), 'Enter full screen']
                    for (const name of names) {
                        row.querySelector(`[aria-label="${name}"]`)?.dispatchEvent(
                            new MouseEvent('click', { bubbles: true })
                        )
                    }
                }, pressed)
                await expect(page.locator('dialog:modal')).toHaveCount(1)
                return (await mapPlace(table)).scale
            }
            expect(await opened(true)).toBeCloseTo(await opened(false), 3)
        })

        test('a view that changes its size right after a press goes by what it shows, not by the step', async ({
            page
        }) => {
            const table = await open(page)
            const plus = button(page, 'Zoom in')
            await table.press(plus)
            const { scale: asked } = await mapPlace(table)
            await table.press(button(page, 'Zoom out'))
            await table.boardAtRest()
            await plus.dispatchEvent('click')
            await page.setViewportSize({ width: height, height: width })
            expect(Math.abs((await mapPlace(table)).scale - asked)).toBeGreaterThan(0.01)
        })

        test('while the table is held a press on the row is spent there', async ({ page }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, touch)
            const heardOf = () =>
                button(page, 'Zoom in').evaluate((plus) => {
                    let heard = 0
                    const hears = () => (heard += 1)
                    window.addEventListener('click', hears)
                    plus.dispatchEvent(new MouseEvent('click', { bubbles: true }))
                    window.removeEventListener('click', hears)
                    return heard
                })
            expect(await heardOf()).toBe(1)
            await table.playCard('Guild')
            await table.boardAtRest()
            await expect(button(page, 'Zoom in')).toHaveAttribute('aria-disabled', 'true')
            expect(await heardOf()).toBe(0)
        })
    })
}
