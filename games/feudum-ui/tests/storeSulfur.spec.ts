import { expect } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import { boxOf } from './helpers.js'
import { EveryWidth, expectPressable } from './pressable.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

const Desert3 = 'space:space.desert.3'
const Finger = 44

const box = (table: ScenarioTable) => table.page.locator('[data-plate-sulfur]')
const ways = (table: ScenarioTable) => box(table).locator('[data-sulfur-to-barrel]')
const stored = (table: ScenarioTable) =>
    table.page.evaluate(() => {
        const { host, seat } = window.feudumFixture
        const player = host.state.players.find(({ playerId }) => playerId === seat)
        return { barrel: player?.barrel, supply: player?.goods.sulfur, last: host.actions.at(-2) }
    })

scenario(
    'R-4.10.2 Contract, The own plate: favours taken unseen bring sulfur, and the box under the plate asks where it goes',
    'cards-harvest-sulfur',
    async (table) => {
        await table.playCard('Harvest')
        await table.pressPick(Desert3)
        await expect(box(table)).toHaveCount(0)
        await table.press(table.popup().getByRole('button', { name: /^Favours/ }))
        await expect(ways(table)).toHaveCount(4)
        await expectPressable(table, ways(table))
        for (const way of await ways(table).all()) {
            const { width, height } = await boxOf(way)
            expect(Math.min(width, height)).toBeGreaterThanOrEqual(Finger)
        }
        const plate = await boxOf(table.page.locator('[data-own-plate]'))
        expect((await boxOf(box(table))).y).toBeGreaterThanOrEqual(plate.y + plate.height)

        await table.press(
            box(table).getByRole('button', {
                name: '1 sulfur to your supply · 2 sulfur into your barrel'
            })
        )
        await expect(box(table)).toHaveCount(0)
        expect(await stored(table)).toMatchObject({
            barrel: 2,
            supply: 1,
            last: { type: ActionType.StoreSulfur, toBarrel: 2 }
        })
        await table.press(table.undo())
        await expect(ways(table)).toHaveCount(4)
    },
    EveryWidth
)

scenario(
    'R-4.12.3 Contract, The own plate: a ruler is asked once a dawn’s landscapes are collected',
    'dawn-store-sulfur',
    async (table) => {
        await expect(table.page.locator('[data-collect-stand]')).toHaveCount(0)
        await expect(ways(table)).toHaveCount(2)
        await expectPressable(table, ways(table))
        await table.press(ways(table).last())
        await expect(box(table)).toHaveCount(0)
        expect(
            await table.page.evaluate(() => window.feudumFixture.host.actions.at(-1))
        ).toMatchObject({ type: ActionType.StoreSulfur, toBarrel: 1 })
    },
    EveryWidth
)
