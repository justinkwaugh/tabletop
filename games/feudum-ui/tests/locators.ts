import type { Page } from '@playwright/test'

export const panel = (page: Page) => page.locator('[data-action-panel]')
export const primary = (page: Page) => panel(page).locator('[data-primary]')
export const surface = (page: Page) => page.locator('[data-board-surface]')
export const lit = (page: Page) => page.locator('[data-pick-role="lit"]')
export const bright = (page: Page) => page.locator('[data-bright]')
export const enlarged = (page: Page) => page.locator('[data-enlarged]')
export const popup = (page: Page) => page.locator('[data-board-popup]')
export const seatLayer = (page: Page) => page.locator('[data-table-layer="seat"]')
export const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true })
export const stepBack = (page: Page) => page.locator('button[aria-label="step backwards"]:visible')
export const stepForward = (page: Page) =>
    page.locator('button[aria-label="step forwards"]:visible')

export const ZoomRow = '[data-board-view] [data-zoom-row]'
