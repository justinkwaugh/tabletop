import { expect } from '@playwright/test'
import { boxOf } from './helpers.js'
import type { ScenarioTable } from './scenarioTable.js'

/** The desert's farm. */
export async function expectOverItsFarm(table: ScenarioTable): Promise<void> {
    const panel = await boxOf(table.popup().locator('[data-popup-panel]'))
    const farm = await boxOf(
        table.page.locator('[data-board-surface] [data-motion="disc:space.desert.3"]')
    )
    expect(panel.y + panel.height).toBeLessThanOrEqual(farm.y)
    const view = await boxOf(table.page.locator('[data-board-view]'))
    expect(panel.x).toBeGreaterThanOrEqual(view.x)
    expect(panel.y).toBeGreaterThanOrEqual(view.y)
    expect(panel.x + panel.width).toBeLessThanOrEqual(view.x + view.width)
}
