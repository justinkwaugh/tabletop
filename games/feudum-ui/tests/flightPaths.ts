import { expect, type Locator } from '@playwright/test'
import { assertExists, type Point } from '@tabletop/common'
import { boxOf } from './helpers.js'
import type { ScenarioTable } from './scenarioTable.js'

export async function pathsOf(
    table: ScenarioTable,
    row: string,
    act: () => Promise<void>
): Promise<Point[][]> {
    await table.page.evaluate((wanted) => {
        const seen: Record<string, Point[]> = {}
        Object.assign(window, { flightPaths: seen })
        const sample = () => {
            for (const copy of document.querySelectorAll(`[data-flight-row="${wanted}"]`)) {
                const side = copy.querySelector('[data-flight-side]')
                // A copy is hidden until it has been placed.
                if (side && getComputedStyle(side).visibility === 'visible') {
                    const { x, y, width, height } = side.getBoundingClientRect()
                    const path = (seen[copy.getAttribute('data-flight') ?? ''] ??= [])
                    path.push({ x: x + width / 2, y: y + height / 2 })
                }
            }
            requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
    }, row)
    await act()
    await table.settled()
    return table.page.evaluate(() => Object.values(Reflect.get(window, 'flightPaths')))
}

export async function boardPathsOf(
    table: ScenarioTable,
    kind: string,
    act: () => Promise<void>
): Promise<Point[][]> {
    await table.page.evaluate((wanted) => {
        const seen: Record<string, Point[]> = {}
        Object.assign(window, { boardPaths: seen })
        const sample = () => {
            for (const token of document.querySelectorAll(`[data-token="${wanted}"]`)) {
                if (Number(getComputedStyle(token).opacity) > 0) {
                    const { x, y, width, height } = token.getBoundingClientRect()
                    const path = (seen[token.getAttribute('data-transient') ?? ''] ??= [])
                    path.push({ x: x + width / 2, y: y + height / 2 })
                }
            }
            requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
    }, kind)
    await act()
    await table.settled()
    return table.page.evaluate(() => Object.values(Reflect.get(window, 'boardPaths')))
}

export async function pathOf(
    table: ScenarioTable,
    row: string,
    act: () => Promise<void>
): Promise<Point[]> {
    const [path] = await pathsOf(table, row, act)
    assertExists(path, 'A copy flew')
    expect(path.length).toBeGreaterThan(2)
    return path
}

export async function middleOf(target: Locator): Promise<Point> {
    const { x, y, width, height } = await boxOf(target)
    return { x: x + width / 2, y: y + height / 2 }
}

export function apart(one: Point | undefined, other: Point): number {
    assertExists(one, 'The copy was drawn')
    return Math.hypot(one.x - other.x, one.y - other.y)
}
