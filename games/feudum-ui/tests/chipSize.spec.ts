import { expect, type Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { boxOf, Target } from './helpers.js'
import { ZoomRow } from './locators.js'
import { chipSizeOn, EveryWidth, meets, shapeOf } from './pressable.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

const Desert1 = 'space:space.desert.1'
const Pilfers = ['iron', 'wood', 'food'].map((good) => `pilfer:space.desert.1:space:${good}`)

const bodyOf = (table: ScenarioTable, target: string) =>
    table.chip(target).locator('> rect').first()
const discOf = (table: ScenarioTable, target: string) =>
    table.page.locator(`[data-board-surface] [data-chip-of="${target}"] [data-decline] > circle`)
const pressesOf = (table: ScenarioTable) =>
    table.page.locator(
        '[data-board-surface] [data-chip-of^="pilfer:"] :is([data-chip-press], [data-decline] [role="button"])'
    )
const zoom = (table: ScenarioTable, name: 'Zoom in' | 'Zoom out') =>
    table.page.locator(`[data-board-view] button[aria-label="${name}"]`)

const boxesOf = async (targets: readonly Locator[]): Promise<BoundingBox[]> =>
    Promise.all(targets.map(boxOf))

const shapesOf = async (targets: readonly Locator[]): Promise<BoundingBox[]> =>
    Promise.all(targets.map(shapeOf))

async function expectChipSizes(table: ScenarioTable): Promise<void> {
    const size = chipSizeOn(table)
    await expect
        .poll(async () => {
            const chips = await shapesOf(Pilfers.map((target) => bodyOf(table, target)))
            const crosses = await shapesOf(Pilfers.map((target) => discOf(table, target)))
            return {
                chips: chips.map(({ height }) => Math.round(height)),
                crosses: crosses.map(({ height }) => Math.round(height))
            }
        })
        .toEqual({
            chips: Pilfers.map(() => size.chip),
            crosses: Pilfers.map(() => size.cross)
        })
}

function meetings(boxes: readonly BoundingBox[]): string[] {
    return boxes.flatMap((box, index) =>
        boxes
            .slice(index + 1)
            .filter((other) => meets(box, other))
            .map((other) => JSON.stringify([box, other]))
    )
}

scenario(
    'S30 R-3.7.4 Contract, Pick conventions: a chip and its cross keep their size on screen framed, zoomed in and zoomed out',
    'move-pilfers',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Desert1)
        await table.settled()
        await expectChipSizes(table)
        for (const _press of [1, 2]) {
            await zoom(table, 'Zoom in').click()
        }
        await expectChipSizes(table)
        const surface = table.page.locator('[data-board-surface]')
        for (let before = Infinity; before - (await boxOf(surface)).width > 1;) {
            before = (await boxOf(surface)).width
            await zoom(table, 'Zoom out').click()
            await table.boardAtRest(surface)
        }
        await expectChipSizes(table)
    },
    EveryWidth
)

scenario(
    'S30 R-3.7.4 Contract, Pick conventions: several pilfers stand in a column, whole in view, no chip, press or zoom row over another',
    'move-pilfers',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Desert1)
        await table.settled()
        await expectChipSizes(table)
        await table.boardAtRest(table.lit())
        await expect(table.page.locator('[data-board-surface] [data-pilfer-good]')).toHaveCount(0)
        const size = chipSizeOn(table)
        const chips = await shapesOf(Pilfers.map((target) => bodyOf(table, target)))
        const crosses = await shapesOf(Pilfers.map((target) => discOf(table, target)))
        for (const [index, under] of chips.slice(1).entries()) {
            const over = chips[index]
            expect(Math.round(under.x - over.x)).toBe(0)
            expect(Math.abs(under.y - over.y - over.height - size.gap)).toBeLessThan(1)
        }
        for (const [index, cross] of crosses.entries()) {
            const gap = cross.x - chips[index].x - chips[index].width
            expect(gap).toBeGreaterThanOrEqual(4)
            expect(gap).toBeLessThanOrEqual(7)
        }
        const view = await boxOf(table.page.locator('[data-board-view]'))
        for (const { x, y, width, height } of [...chips, ...crosses]) {
            expect(x).toBeGreaterThanOrEqual(view.x)
            expect(y).toBeGreaterThanOrEqual(view.y)
            expect(x + width).toBeLessThanOrEqual(view.x + view.width)
            expect(y + height).toBeLessThanOrEqual(view.y + view.height)
        }
        expect(meetings([...chips, ...crosses, await boxOf(table.page.locator(ZoomRow))])).toEqual(
            []
        )
        const presses = await boxesOf(await pressesOf(table).all())
        expect(presses).toHaveLength(6)
        // Boxes that share an edge don't overlap: a hair off each side leaves no rounding to judge.
        const inner = presses.map(({ x, y, width, height }) => ({
            x: x + 0.1,
            y: y + 0.1,
            width: width - 0.2,
            height: height - 0.2
        }))
        expect(meetings(inner)).toEqual([])
    },
    EveryWidth
)

scenario(
    'Contract, Pick conventions: alone by its piece, a chip and its cross take a press 44 px tall',
    'move-sulfur-pilfer',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Desert1)
        await table.settled()
        await expect
            .poll(async () => {
                const presses = await boxesOf(await pressesOf(table).all())
                return presses.map(({ height }) => Math.round(height))
            })
            .toEqual([Target, Target])
    },
    EveryWidth
)
