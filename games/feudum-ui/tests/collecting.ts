import type { Locator, Page } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import { openFixture, ScenarioTable } from './scenarioTable.js'

export const Stand = '[data-collect-stand]'

export const Asked =
    '[data-pick^="space:"]:is([data-pick-role="lit"], [data-pick-role="picked"], [data-pick-role="leaving"])'

export type CollectPress = 'take' | 'leave' | 'barrel'

export async function openCollecting(
    page: Page,
    fixture: string,
    touch: boolean
): Promise<ScenarioTable> {
    await openFixture(page, fixture)
    const table = new ScenarioTable(page, touch)
    await table.boardAtRest(page.locator(Stand))
    return table
}

export const landscapeOf = (page: Page, spaceId: string): Locator =>
    page.locator(`[data-pick="space:${spaceId}"]`)

/** In a box two share, an answered one's row stays beside the other's. */
export const Chip = '[data-collect-space]:has([data-collect])'

export const chipOf = (page: Page, spaceId: string): Locator =>
    page.locator(`[data-collect-space="${spaceId}"]:has([data-collect])`)

export async function askedOn(page: Page): Promise<readonly string[]> {
    return page
        .locator(Asked)
        .evaluateAll((picks) =>
            picks.map((pick) => (pick.getAttribute('data-pick') ?? '').replace('space:', ''))
        )
}

export async function mineOn(page: Page): Promise<string> {
    const mine = page.locator('[data-collect-space]:has([data-collect="barrel"])').first()
    return (await mine.getAttribute('data-collect-space')) ?? ''
}

export async function pressChip(
    table: ScenarioTable,
    spaceId: string,
    press: CollectPress
): Promise<void> {
    const button = chipOf(table.page, spaceId).locator(`[data-collect="${press}"]`)
    if ((await button.count()) === 0) {
        await table.panTo(landscapeOf(table.page, spaceId))
    }
    await table.press(button)
    await table.boardAtRest()
}

export const collectionsSent = (page: Page) =>
    page.evaluate(
        (type) => window.feudumFixture.host.actions.filter((action) => action.type === type),
        ActionType.CollectLandscapes
    )
