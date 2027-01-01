import type { Locator } from '@playwright/test'
import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

async function expectTableFillsTheView(table: ScenarioTable) {
    await table.boardAtRest()
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const surface = await boxOf(table.page.locator('[data-board-surface]'))
    expect(Math.abs(surface.y - view.y), 'the table starts at the view’s top').toBeLessThanOrEqual(
        1
    )
    expect(
        Math.abs(surface.y + surface.height - (view.y + view.height)),
        'the table ends at the view’s foot'
    ).toBeLessThanOrEqual(1)
    return view
}

async function expectViewEndsAt(view: { y: number; height: number }, foot: Locator) {
    const under = await boxOf(foot)
    expect(Math.abs(under.y - 14 - (view.y + view.height))).toBeLessThanOrEqual(1)
}

scenario(
    'S40 Contract, Desk layout: the table fills its view through a Guild pick, the view ending 14 px above what stands under it',
    'guild-pick',
    async (table) => {
        await expectTableFillsTheView(table)
        await table.playCard('Guild')
        const card = table.playedSlot().locator('[data-played-card]').first()
        const lit = await expectTableFillsTheView(table)
        await expectViewEndsAt(lit, card)
        // At 1440 and 1280 px wide the view holds one side's boards; the Merchant's is a drag away.
        await table.pressPick('guild:merchant')
        const grown = await expectTableFillsTheView(table)
        await expectViewEndsAt(grown, card)
    },
    ['desktop', 'laptop', 'tablet']
)
