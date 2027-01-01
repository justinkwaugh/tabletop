import { expect, test } from '@playwright/test'
import { boxOf } from './helpers.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

interface Grow {
    readonly duration: number
    readonly properties: readonly string[]
    readonly atPlace: { readonly x: number; readonly y: number; readonly long: number }
}

declare global {
    interface Window {
        feudumGrow?: Grow
    }
}

const Grown = '[data-guild-grown], [data-guild-read]'
const Sizes = [
    { name: 'an upright phone', width: 375, height: 812, touch: true },
    { name: 'a desk', width: 1440, height: 900, touch: false }
] as const
const Ways = ['read', 'picked'] as const

async function watchGrow(table: ScenarioTable, back = false): Promise<void> {
    await table.page.evaluate(
        ({ selector, back }) => {
            window.feudumGrow = undefined
            const look = () => {
                const board = document.querySelector(selector)
                const [grow] = board?.getAnimations() ?? []
                if (!board || !(grow?.effect instanceof KeyframeEffect)) {
                    requestAnimationFrame(look)
                    return
                }
                const at = grow.currentTime
                const duration = Number(grow.effect.getTiming().duration)
                grow.pause()
                grow.currentTime = back ? duration - 0.001 : 0
                const { x, y, width, height } = board.getBoundingClientRect()
                const frames = grow.effect.getKeyframes()
                const named = new Set(frames.flatMap((frame) => Object.keys(frame)))
                window.feudumGrow = {
                    duration,
                    properties: [...named].filter(
                        (key) => !['offset', 'computedOffset', 'easing', 'composite'].includes(key)
                    ),
                    atPlace: { x: x + width / 2, y: y + height / 2, long: Math.max(width, height) }
                }
                grow.currentTime = at
                grow.play()
            }
            requestAnimationFrame(look)
        },
        { selector: Grown, back }
    )
}

const seenGrow = async ({ page }: ScenarioTable): Promise<Grow | undefined> => {
    await expect.poll(() => page.evaluate(() => window.feudumGrow)).toBeDefined()
    return page.evaluate(() => window.feudumGrow)
}

async function grow(table: ScenarioTable, way: (typeof Ways)[number]): Promise<void> {
    const { page } = table
    if (way === 'read') {
        await table.press(page.locator('[data-guild-lens="merchant"]'))
    } else {
        await table.pressPick('guild:merchant')
    }
    await expect(page.locator(Grown)).toBeVisible()
}

for (const { name, width, height, touch } of Sizes) {
    for (const way of Ways) {
        test.describe(`a guild ${way} on ${name}`, () => {
            test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

            test('Contract, Animation plan: grows out of where its board slid in to, in 0.4 s, by a transform alone, and a read one goes back as it came', async ({
                page
            }) => {
                await openFixture(page, 'guild-pick')
                const table = new ScenarioTable(page, touch)
                await table.playCard('Guild')
                await table.boardAtRest()
                const slot = await boxOf(
                    page.locator('[data-board-surface] [data-guild-board="merchant"]')
                )
                const expectAtSlot = (seen: Grow | undefined) => {
                    expect(seen?.duration).toBe(400)
                    expect(seen?.properties).toEqual(['transform'])
                    const { x = 0, y = 0, long = 0 } = seen?.atPlace ?? {}
                    expect(Math.abs(x - slot.x - slot.width / 2)).toBeLessThan(2)
                    expect(Math.abs(y - slot.y - slot.height / 2)).toBeLessThan(2)
                    expect(Math.abs(long - slot.width)).toBeLessThan(4)
                }
                await watchGrow(table)
                await grow(table, way)
                expectAtSlot(await seenGrow(table))
                await table.boardAtRest(page.locator(Grown))
                await watchGrow(table, true)
                if (way === 'read') {
                    await table.press(page.locator(Grown))
                    await expect(page.locator(Grown)).toHaveCount(0)
                    expectAtSlot(await seenGrow(table))
                    return
                }
                await table.press(table.undo())
                await expect(page.locator(Grown)).toHaveCount(0)
                expect(await page.evaluate(() => window.feudumGrow?.duration ?? 0)).toBe(0)
            })

            test('Contract, Animation plan: is placed, with no grow, under reduced motion', async ({
                page
            }) => {
                await page.emulateMedia({ reducedMotion: 'reduce' })
                await openFixture(page, 'guild-pick')
                const table = new ScenarioTable(page, touch)
                await table.playCard('Guild')
                await table.boardAtRest()
                await watchGrow(table)
                await grow(table, way)
                await table.boardAtRest(page.locator(Grown))
                const seen = await page.evaluate(() => window.feudumGrow)
                expect(seen?.duration ?? 0).toBeLessThanOrEqual(1)
                await watchGrow(table, true)
                await table.press(way === 'read' ? page.locator(Grown) : table.undo())
                await expect(page.locator(Grown)).toHaveCount(0)
                const back = await page.evaluate(() => window.feudumGrow)
                expect(back?.duration ?? 0).toBeLessThanOrEqual(1)
            })
        })
    }
}
