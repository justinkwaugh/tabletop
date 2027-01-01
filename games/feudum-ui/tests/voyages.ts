import type { Locator } from '@playwright/test'
import type { ScenarioTable } from './scenarioTable.js'

/** R-3.7.5 By a Repeat of the first: its one step sends. */
export async function repeatMove(table: ScenarioTable): Promise<void> {
    await playMoveAgain(table)
    await table.pressPick('space:space.forest.2')
    await table.settled()
}

/** R-3.15 Its step is still to press. */
export async function playMoveAgain(table: ScenarioTable): Promise<void> {
    await table.playCard('Repeat')
    await table.replay('Move')
}

export const voyageDisc = (table: ScenarioTable): Locator =>
    table.page.locator('[data-world="voyage:p1"]')

export const voyageChipPress = (table: ScenarioTable): Locator =>
    table.page.locator('[data-board-surface] [data-pick="voyage:1"] [data-chip-press]')

export const voyageCross = (table: ScenarioTable): Locator =>
    table.page.locator('[data-board-surface] [data-pick="voyage:1"] [data-decline]')
