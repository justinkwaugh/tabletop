import type { Locator } from '@playwright/test'
import { expect } from './errorWatch.js'
import { FeedStands } from './feedGround.js'
import { boxOf } from './helpers.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'
import { writPress } from './writSteps.js'

/** A tablet held upright leaves the table little more than half its width beside the seats. */
const Uprights = ['slim', 'tall'] as const

const plate = ({ page }: ScenarioTable) => page.locator('[data-own-plate]')
const feeding = ({ page }: ScenarioTable) => page.locator('button[data-tile-pays]')
const good = ({ page }: ScenarioTable, kind: 'food' | 'barrel') =>
    page.locator(`[data-plate-good="${kind}"]`)
const way = ({ page }: ScenarioTable, feed: string) =>
    page.locator(`[data-feed="${feed}"]:enabled`).first()

async function expectWhole(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const drawn = [
        plate(table),
        ...(await plate(table).locator('[data-plate-cell]').all()),
        ...(await table.page.locator('[data-plate-choices], [data-plate-goods-box]').all())
    ]
    for (const one of drawn) {
        const box = await boxOf(one)
        expect(box.x).toBeGreaterThanOrEqual(view.x)
        expect(box.x + box.width).toBeLessThanOrEqual(view.x + view.width)
    }
    expect(await sideScroll(table, 0)).toEqual([])
}

/** Once each has been asked to go this much further. */
const sideScroll = (table: ScenarioTable, by: number): Promise<string[]> =>
    table.page.locator('[data-game-stack]').evaluate((stack, by) => {
        const scrolled: string[] = []
        for (let round = stack.parentElement; round; round = round.parentElement) {
            round.scrollLeft += by
            if (round.scrollLeft !== 0) {
                scrolled.push(round.className)
            }
        }
        return scrolled
    }, by)

async function press(table: ScenarioTable, target: Locator): Promise<void> {
    await table.press(target)
    await expectWhole(table)
}

for (const fixture of [
    'nourish-one-tile',
    'nourish-tile',
    'nourish-pair-tiles',
    'nourish-many-tiles'
] as const) {
    scenario(
        `R-4.3.3 on an upright tablet the plate, its tiles and the good one asks of stand whole, with ${fixture}`,
        fixture,
        async (table) => {
            await table.boardAtRest(table.page.locator(FeedStands))
            await expectWhole(table)
            await press(table, feeding(table).first())
            await expect(good(table, 'barrel')).toHaveCount(1)
        },
        Uprights
    )
}

scenario(
    'R-4.3.3 on an upright tablet the plate stands whole, and the table still, from the first pawn fed to the second tile’s question',
    'nourish-either',
    async (table) => {
        await table.boardAtRest(table.page.locator(FeedStands))
        await press(table, way(table, 'food'))
        await press(table, feeding(table).first())
        await press(table, good(table, 'barrel'))
        await press(table, way(table, 'wine'))
        await press(table, feeding(table).nth(1))
        await expect(good(table, 'barrel')).toHaveCount(1)
    },
    Uprights
)

for (const fixture of ['plate-most', 'writs-mat'] as const) {
    scenario(
        `Contract, The own plate: on an upright tablet the plate stands whole and nothing scrolls the table sideways, with ${fixture}`,
        fixture,
        async (table) => {
            await expectWhole(table)
            expect(await sideScroll(table, 40)).toEqual([])
        },
        Uprights
    )
}

scenario(
    'R-4.4.4 on an upright tablet the plate stands whole at the writ limit, and as a mandate raised there asks for a tile',
    'writs-limit-drawn',
    async (table) => {
        await table.playCard('Tax')
        await table.press(table.forfeit())
        await expectWhole(table)
        await press(table, writPress(table, 'writ.mandate.5'))
        await expect(feeding(table)).toHaveCount(1)
    },
    Uprights
)
