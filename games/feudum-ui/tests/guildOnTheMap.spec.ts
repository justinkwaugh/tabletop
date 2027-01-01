import { expect, type Locator } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import type { BoundingBox } from '@tabletop/common'
import { test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { edgeGlow, mapPlace, unmarkedTargets } from './mapPlace.js'
import { ZoomRow } from './locators.js'
import { expectPressable, meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'
import { faultsOf, groundOf, targetOf } from './tailedTabs.js'

const touched = { hasTouch: true, isMobile: true }
const Sizes = [
    { name: '1440x900', use: { viewport: { width: 1440, height: 900 } } },
    { name: '1024x768', use: { viewport: { width: 1024, height: 768 }, ...touched } },
    { name: '768x1024', use: { viewport: { width: 768, height: 1024 }, ...touched } },
    { name: '375x812', use: { viewport: { width: 375, height: 812 }, ...touched } },
    { name: '390x844', use: { viewport: { width: 390, height: 844 }, ...touched } },
    { name: '812x375', use: { viewport: { width: 812, height: 375 }, ...touched } },
    { name: '667x375', use: { viewport: { width: 667, height: 375 }, ...touched } }
] as const

/** The size where the farms stand too close for their tabs. */
const Numbered = '1024x768'

const Farms = ['space:space.sea.2', 'space:space.island.3'] as const
/** The haversack has room for them all, and one doesn't fit. */
const Rewarded = ['guild-farmer-trade', 'guild-farmer-trade-short'].flatMap((fixture) =>
    Farms.map((farm) => [fixture, farm] as const)
)
/** R-4.6.3 */
const Deploys = 3
const WholeAt: readonly string[] = ['1440x900', '812x375']

const reward = (table: ScenarioTable, food: number) =>
    table.popup().locator(`[data-picture="reward"]:has([data-reward-food="${food}"])`)
const rewards = (table: ScenarioTable) => table.popup().locator('[data-picture="reward"]')
const discOf = (table: ScenarioTable, farm: string) =>
    table.pick(farm).locator(':scope > rect').first()
const goodsOf = (table: ScenarioTable, farm: string) =>
    table.page.locator(`[data-goods-plate="${farm.replace('space:', '')}"]`)
const veiled = (table: ScenarioTable) => table.page.locator('[data-board-surface] [data-dim-veil]')

async function tradeAtFarms(table: ScenarioTable, fixture = 'guild-farmer-trade') {
    await openFixture(table.page, fixture)
    await table.playCard('Guild')
    await table.settled()
    await table.pressPick('guild:farmer')
    await table.settled()
    await table.boardAtRest(table.lit())
}

async function pressFarm(table: ScenarioTable, farm: string) {
    await table.pressPick(farm)
    await expect(table.popup()).toHaveCount(1)
    await expect(table.popup()).toHaveAttribute('data-board-popup', farm)
    await table.boardAtRest(table.popup())
}

const sentTypes = (table: ScenarioTable) =>
    table.page.evaluate(() => window.feudumFixture.host.actions.map(({ type }) => type))

const within = (box: BoundingBox, frame: BoundingBox) =>
    box.x >= frame.x - 1 &&
    box.y >= frame.y - 1 &&
    box.x + box.width <= frame.x + frame.width + 1 &&
    box.y + box.height <= frame.y + frame.height + 1

async function glowsFor(table: ScenarioTable, ring: BoundingBox, view: BoundingBox) {
    const past = [
        { edge: 'left', by: view.x - ring.x },
        { edge: 'right', by: ring.x + ring.width - view.x - view.width },
        { edge: 'top', by: view.y - ring.y },
        { edge: 'bottom', by: ring.y + ring.height - view.y - view.height }
    ] as const
    const middle = { x: ring.x + ring.width / 2, y: ring.y + ring.height / 2 }
    for (const { edge } of past.filter(({ by }) => by > 1)) {
        for (const glow of await edgeGlow(table, edge).all()) {
            const { x, y, width, height } = await boxOf(glow)
            const level =
                edge === 'left' || edge === 'right'
                    ? middle.y >= y - 1 && middle.y <= y + height + 1
                    : middle.x >= x - 1 && middle.x <= x + width + 1
            if (level) {
                return true
            }
        }
    }
    return false
}

for (const { name, use } of Sizes) {
    test.describe(name, () => {
        test.use(use)
        const touch = 'hasTouch' in use

        test('S46 R-4.6.3 each farm in view has its tab of goods, each good with its number, by its own ring', async ({
            page
        }) => {
            const table = new ScenarioTable(page, touch)
            await tradeAtFarms(table)
            await expect(table.lit()).toHaveCount(2)
            const { scale, rest } = await mapPlace(table)
            expect(Math.abs(scale / rest - 1), 'the table against its rest').toBeLessThan(0.005)
            const ground = await groundOf(page)
            expect(faultsOf(ground)).toEqual([])
            if (name === Numbered) {
                expect(ground.tabs).toEqual([])
                await expect(page.locator('[data-chip="haul-count"]')).toHaveText(['4', '3'])
                await expect(page.locator('[data-played-haul]')).toHaveCount(0)
            } else {
                expect(ground.counts).toBe(0)
                expect(ground.tabs.map(targetOf).toSorted()).toEqual([...Farms].toSorted())
                const countsOf = (farm: string) => table.chip(farm).locator('[data-chip-count]')
                await expect(countsOf(Farms[0])).toHaveText(['2', '2'])
                await expect(countsOf(Farms[1])).toHaveText(['3'])
            }
            const row = await boxOf(page.locator(ZoomRow))
            for (const farm of Farms) {
                const spaceId = farm.replace('space:', '')
                for (const part of [
                    `[data-goods-plate="${spaceId}"]`,
                    `[data-motion="marker:${spaceId}:ruler"]`
                ]) {
                    const box = await boxOf(page.locator(`[data-board-surface] ${part}`))
                    expect(within(box, ground.view), `${part} is whole in the view`).toBe(true)
                    expect(meets(box, row), `${part} is under the zoom row`).toBe(false)
                }
            }
            await expectPressable(table, table.lit())
            await expectPressable(
                table,
                page.locator('[data-board-surface] [data-chip-of^="space:"] rect[data-chip-press]')
            )
        })

        test('S46 R-4.6.3 a farm pressed: the map is bright, no ring lit, and the other farm’s press takes its place', async ({
            page
        }) => {
            const table = new ScenarioTable(page, touch)
            await tradeAtFarms(table)
            await expect(veiled(table).first()).toBeAttached()
            const before = await sentTypes(table)
            for (const farm of [...Farms, Farms[0]]) {
                await pressFarm(table, farm)
                await expect(rewards(table)).toHaveCount(farm === Farms[0] ? 3 : 2)
                await expect(table.lit()).toHaveCount(0)
                await expect(veiled(table)).toHaveCount(0)
            }
            await table.press(table.undo())
            await expect(table.popup()).toHaveCount(0)
            await expect(table.lit()).toHaveCount(2)
            expect(await sentTypes(table)).toEqual(before)
        })

        test('S46 R-4.6.3 a reward’s part that is none is not drawn', async ({ page }) => {
            const table = new ScenarioTable(page, touch)
            await tradeAtFarms(table)
            await pressFarm(table, Farms[0])
            const read = await rewards(table).evaluateAll((all) =>
                all.map((one) => ({
                    named: one.getAttribute('aria-label'),
                    parts: [...one.querySelectorAll('[data-reward-part]')].map(
                        (part) =>
                            `${part.getAttribute('data-reward-part')} ${part.lastElementChild?.textContent}`
                    )
                }))
            )
            expect(read).toEqual([
                { named: '2 shillings', parts: ['shilling 2'] },
                { named: '1 food, 1 shilling', parts: ['food 1', 'shilling 1'] },
                { named: '2 food', parts: ['food 2'] }
            ])
        })

        for (const [fixture, farm] of Rewarded) {
            test(`S46 R-4.6.3 the reward by ${farm}, ${fixture}: whole in the view, off both farms and their goods, every guild board and every control, its tail to it`, async ({
                page
            }) => {
                const table = new ScenarioTable(page, touch)
                await tradeAtFarms(table, fixture)
                const { scale } = await mapPlace(table)
                await pressFarm(table, farm)
                const place = await mapPlace(table)
                expect(place.scale / scale).toBeCloseTo(1, 2)
                const panel = await boxOf(table.popup().locator('[data-popup-panel]'))
                expect(within(panel, place.view)).toBe(true)
                const other = Farms[farm === Farms[0] ? 1 : 0]
                const kept: Record<string, Locator> = {
                    'its farm': discOf(table, farm),
                    'its goods': goodsOf(table, farm),
                    'the other farm': discOf(table, other),
                    'the other farm’s goods': goodsOf(table, other),
                    'the zoom row': page.locator(ZoomRow),
                    'the played card': page.locator('[data-played-slot] [data-played-card]').first()
                }
                for (const [named, part] of Object.entries(kept)) {
                    expect(meets(panel, await boxOf(part)), `over ${named}`).toBe(false)
                }
                for (const board of await page
                    .locator('[data-board-surface] rect[data-guild-board]')
                    .all()) {
                    const named = await board.getAttribute('data-guild-board')
                    expect(meets(panel, await boxOf(board)), `over the ${named} board`).toBe(false)
                }
                for (const part of [discOf(table, farm), kept['its goods']]) {
                    expect(within(await boxOf(part), place.view)).toBe(true)
                }
                await expect(table.popup().locator('[data-popup-tail]')).toHaveCount(1)
                await expectPressable(table, rewards(table))
                for (const one of await rewards(table).all()) {
                    const { width, height } = await boxOf(one)
                    expect(Math.min(width, height)).toBeGreaterThanOrEqual(touch ? 44 : 32)
                }
            })
        }

        test('S46 R-1.1-H2 a reward that doesn’t fit is dark; its press shakes it in a red ring, says nothing and sends nothing', async ({
            page
        }) => {
            const table = new ScenarioTable(page, touch)
            await tradeAtFarms(table, 'guild-farmer-trade-short')
            await pressFarm(table, Farms[0])
            const before = await sentTypes(table)
            const short = reward(table, 2)
            await expect(short).toHaveAccessibleName('2 food: The haversack holds 1 food.')
            await expect(short).toHaveAttribute('aria-disabled', 'true')
            await expect(short).not.toHaveClass(/refused/)
            const stood = await boxOf(table.popup())
            const { x, y, width, height } = await boxOf(short)
            const at = [x + width / 2, y + height / 2] as const
            await (touch ? page.touchscreen.tap(...at) : page.mouse.click(...at))
            await expect(short).toHaveClass(/refused/)
            await expect(short).not.toHaveClass(/refused/)
            await expect(page.getByText('The haversack holds')).toHaveCount(0)
            await expect(page.locator('[data-refusal]')).toHaveCount(0)
            const stands = await boxOf(table.popup())
            for (const side of ['x', 'y', 'width', 'height'] as const) {
                expect(Math.abs(stands[side] - stood[side])).toBeLessThanOrEqual(1)
            }
            expect(await sentTypes(table)).toEqual(before)
            await table.press(reward(table, 1))
            await table.settled()
            expect((await sentTypes(table)).slice(before.length)).toContain(ActionType.GuildAction)
        })

        test('S44 R-4.6.3 a tamed monster’s spaces: each whole in the view or with its own glow, the map its size, no sentence', async ({
            page
        }) => {
            const table = new ScenarioTable(page, touch)
            await openFixture(page, 'guild-knight-trade')
            const { scale: rest } = await mapPlace(table)
            await table.playCard('Guild')
            await table.settled()
            await table.pressPick('guild:knight')
            await table.openOnGrown('trade')
            await table.boardAtRest(table.grownGuild().first())
            await table.press(table.tradePiece('row:seat'))
            const chip = page.locator('[data-tame-chip="behemoth"] [data-chip-press]').first()
            await table.boardAtRest(chip)
            await table.press(chip)
            await expect(table.grownGuild()).toHaveCount(0)
            await table.boardAtRest(table.lit())
            const spaces = Object.keys(await table.litChips())
            expect(spaces).toHaveLength(Deploys)
            const { scale, view } = await mapPlace(table)
            expect(scale / rest).toBeCloseTo(1, 2)
            expect(await unmarkedTargets(table)).toEqual([])
            const row = await boxOf(page.locator(ZoomRow))
            const shown: string[] = []
            for (const space of spaces) {
                const ring = await boxOf(discOf(table, space))
                if (within(ring, view) && !meets(ring, row)) {
                    shown.push(space)
                } else {
                    expect(await glowsFor(table, ring, view), `${space} has no glow`).toBe(true)
                }
            }
            if (WholeAt.includes(name)) {
                expect(shown).toEqual(spaces)
            }
            await expect(table.popup()).toHaveCount(0)
            await table.pressPick(spaces[1])
            await table.settled()
            expect(await sentTypes(table)).toContain(ActionType.GuildAction)
        })
    })
}
