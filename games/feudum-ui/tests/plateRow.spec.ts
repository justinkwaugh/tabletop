import type { Locator } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import {
    EveryWidth,
    expectPlateTargets,
    expectPressable,
    expectTargetSize,
    meets
} from './pressable.js'
import { openFixture, scenario, type ScenarioTable } from './scenarioTable.js'

/**
 * Measured on a 1440 x 900 desk before the plate closed up: its pictures were 40 px and their
 * numbers 20.
 */
const DeskHeightBefore = 64
const DeskStep = 60
const DeskApart = 10
const PhoneHeight = 27
const LeastNumber = 11

declare global {
    interface Window {
        heldSeen?: Set<string> | undefined
    }
}

const Phones = [
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const

const plate = (table: ScenarioTable) => table.page.locator('[data-own-plate]')
const items = (table: ScenarioTable) => plate(table).locator('[data-plate-cell]')
const held = (table: ScenarioTable) => plate(table).locator('[data-plate-cell="held"]')
const choices = (table: ScenarioTable) => plate(table).locator('[data-plate-choices]')
const choice = (table: ScenarioTable, key: string) =>
    choices(table).locator(`[data-plate-choice="${key}"]`)

function heldKeys(table: ScenarioTable): Promise<string[]> {
    return table.page.evaluate(() => {
        const player = window.feudumFixture.host.state.players.find(
            ({ playerId }) => playerId === window.feudumFixture.seat
        )
        if (!player) {
            throw new Error('The fixture seats the viewer')
        }
        return [
            ...player.regionTiles.map((tileId) => `tile:${tileId}`),
            ...(['ship', 'submersible', 'flying-machine'] as const)
                .filter((vessel) => player.vessels[vessel] > 0)
                .map((vessel) => `vessel:${vessel}`)
        ]
    })
}

async function expectOneRow(table: ScenarioTable): Promise<void> {
    const boxes = await items(table).evaluateAll((all) =>
        all.map((one) => {
            const { top, left, right } = one.getBoundingClientRect()
            return { top, left, right }
        })
    )
    expect(boxes.length).toBeGreaterThanOrEqual(9)
    const tops = boxes.map(({ top }) => top)
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1)
    boxes.slice(1).forEach(({ left }, at) => {
        expect(left).toBeGreaterThanOrEqual(boxes[at].right)
    })
    const box = await boxOf(plate(table))
    const column = await boxOf(table.page.locator('[data-table-header]'))
    expect(box.x).toBeGreaterThanOrEqual(column.x)
    expect(box.x + box.width).toBeLessThanOrEqual(column.x + column.width)
    expect(boxes[0].left).toBeGreaterThanOrEqual(box.x)
    expect(boxes.at(-1)?.right).toBeLessThanOrEqual(box.x + box.width)
    const drawn = await plate(table)
        .locator('[data-plate-number]')
        .evaluateAll((all) =>
            all.map((one) => ({
                size: parseFloat(getComputedStyle(one).fontSize),
                right: one.getBoundingClientRect().right,
                next: one.closest('[data-plate-cell]')?.nextElementSibling?.getBoundingClientRect()
                    .left
            }))
        )
    for (const { size, right, next } of drawn) {
        expect(size).toBeGreaterThanOrEqual(LeastNumber)
        expect(right).toBeLessThanOrEqual((next ?? box.x + box.width) + 0.5)
    }
}

for (const fixture of ['plate-most', 'plate-five', 'writs-mat'] as const) {
    scenario(
        `S87 Contract, The own plate: every picture stands in one row, with ${fixture}`,
        fixture,
        async (table) => {
            await table.boardAtRest()
            await expectOneRow(table)
            const { height } = await boxOf(plate(table))
            expect(height).toBeLessThanOrEqual(DeskHeightBefore * 0.8)
        },
        ['desk', 'laptop', 'tablet', 'tall', 'slim']
    )

    scenario(
        `S87 Contract, The own plate: on a phone every picture stands in one row, with ${fixture}`,
        fixture,
        async (table) => {
            for (const size of Phones) {
                await table.page.setViewportSize(size)
                await table.boardAtRest()
                await expectOneRow(table)
                expect((await boxOf(plate(table))).height).toBeLessThanOrEqual(PhoneHeight)
            }
        },
        ['phone']
    )
}

const drawnCells = (table: ScenarioTable) =>
    items(table).evaluateAll((all) =>
        all.map((one) => {
            const picture = one.querySelector('[data-plate-piece]')?.getBoundingClientRect()
            const number = one.querySelector('[data-plate-number]')
            if (!picture) {
                throw new Error('Each cell draws its picture')
            }
            return {
                digits: number?.textContent?.length ?? 0,
                left: picture.left,
                end: (number ?? one).getBoundingClientRect().right
            }
        })
    )

for (const fixture of ['plate-most', 'plate-five'] as const) {
    scenario(
        `Contract, The own plate: a desk's row stands open, each picture well clear of the number before it, beside the turn line, with ${fixture}`,
        fixture,
        async (table) => {
            await table.boardAtRest()
            await expectOneRow(table)
            const cells = await drawnCells(table)
            for (const [at, { left }] of cells.slice(1).entries()) {
                const before = cells[at]
                if (before.digits === 1) {
                    expect(left - before.left).toBeCloseTo(DeskStep, 0)
                }
                if (before.digits > 0) {
                    expect(left - before.end).toBeGreaterThanOrEqual(DeskApart)
                }
            }
            const [title, row] = [
                await boxOf(table.page.locator('[data-table-header] .title')),
                await boxOf(plate(table))
            ]
            expect(row.y).toBeLessThan(title.y + title.height)
            expect(row.x).toBeGreaterThanOrEqual(title.x + title.width)
        },
        ['desk', 'laptop']
    )
}

scenario(
    "Contract, The own plate: a tablet's row closes up beside the turn line before it goes under it, and nothing is drawn as one picture that has the room",
    'undo-two-cards',
    async (table) => {
        await table.boardAtRest()
        const title = await boxOf(table.page.locator('[data-table-header] .title'))
        const row = await boxOf(plate(table))
        expect(row.y).toBeLessThan(title.y + title.height)
        expect(row.x).toBeGreaterThanOrEqual(title.x + title.width)
        await openFixture(table.page, 'plate-five')
        await table.boardAtRest()
        await expectOneRow(table)
        await expect(held(table)).toHaveCount(0)
    },
    ['tablet']
)

scenario(
    'Contract, The own plate: a tile and a ship by themselves are each a press of their own at every phone width',
    'plate-five',
    async (table) => {
        for (const size of Phones) {
            await table.page.setViewportSize(size)
            await table.boardAtRest()
            const presses = plate(table).locator('button[data-plate-cell]')
            await expect(presses).toHaveCount(2)
            await expectPressable(table, presses)
            await expectTargetSize(table, presses)
        }
    },
    ['phone']
)

scenario(
    'Contract, The own plate: more tiles and vessels than the row has room for stand as one picture, whose press opens each of them to press',
    'plate-most',
    async (table) => {
        await table.boardAtRest()
        const keys = await heldKeys(table)
        expect(keys).toHaveLength(9)
        await expect(held(table)).toHaveAttribute('data-plate-count', '9')
        await expect(held(table)).toHaveAttribute('aria-expanded', 'false')
        await expectPlateTargets(table, held(table))
        await expect(choices(table)).toHaveCount(0)

        await table.press(held(table))
        await expect(held(table)).toHaveAttribute('aria-expanded', 'true')
        const shown = await choices(table)
            .locator('button[data-plate-choice]')
            .evaluateAll((all) => all.map((one) => one.getAttribute('data-plate-choice')))
        expect(shown).toEqual(keys)
        const all = await choices(table).locator('button[data-plate-choice]').all()
        const boxes = await Promise.all(all.map((one) => boxOf(one)))
        const column = await boxOf(table.page.locator('[data-table-header]'))
        for (const [at, box] of boxes.entries()) {
            await expectPlateTargets(table, all[at])
            expect(box.x).toBeGreaterThanOrEqual(column.x)
            expect(box.x + box.width).toBeLessThanOrEqual(column.x + column.width)
            expect(boxes.slice(at + 1).some((other) => meets(box, other))).toBe(false)
        }

        await table.page.keyboard.press('Escape')
        await expect(choices(table)).toHaveCount(0)
        await table.press(held(table))
        await expect(choices(table)).toHaveCount(1)
        await table.press(table.page.locator('[data-table-header] .title'))
        await expect(choices(table)).toHaveCount(0)
        await expect(held(table)).not.toHaveAttribute('data-plate-picked', '')

        const [, tile] = keys
        for (const again of [choice(table, tile), held(table)]) {
            await table.press(held(table))
            await table.press(choice(table, tile))
            await expect(held(table)).toHaveAttribute('data-plate-picked', '')
            await expect(choice(table, tile)).toHaveAttribute('aria-pressed', 'true')
            await expect(table.plateGood('food')).toHaveCount(1)
            await table.press(again)
            await expect(held(table)).not.toHaveAttribute('data-plate-picked', '')
            await expect(choices(table)).toHaveCount(0)
        }

        await table.press(held(table))
        await table.press(choice(table, 'vessel:submersible'))
        await expect(choices(table)).toHaveCount(0)
        await expect(table.lit().first()).toBeAttached()
        await table.press(held(table))
        await table.press(choice(table, 'vessel:submersible'))

        await table.press(held(table))
        await table.press(choice(table, tile))
        const sent = () => table.page.evaluate(() => window.feudumFixture.host.actions)
        const before = (await sent()).length
        await table.press(table.plateGood('food'))
        expect(
            (await sent())
                .slice(before)
                .filter(({ source }) => source === 'user')
                .map(({ type }) => type)
        ).toEqual([ActionType.SpendRegionTile])
        await expect(table.ownCell(tile)).toHaveCount(0)
        for (const key of keys.filter((one) => one !== tile)) {
            await expect(table.ownCell(key)).toHaveCount(1)
        }
    },
    EveryWidth
)

async function watchChoices(table: ScenarioTable): Promise<() => Promise<string[]>> {
    await table.page.evaluate(() => {
        const seen = new Set<string>()
        window.heldSeen = seen
        const look = () => {
            const shown = document.querySelector('[data-plate-choices]')
            if (shown) {
                const seat = shown.closest('[data-own-plate]')?.getAttribute('data-own-plate')
                const keys = [...shown.querySelectorAll('[data-plate-choice]')].map((one) =>
                    one.getAttribute('data-plate-choice')
                )
                seen.add([seat, ...keys].join(' '))
            }
            if (window.heldSeen === seen) {
                requestAnimationFrame(look)
            }
        }
        look()
    })
    return () =>
        table.page.evaluate(() => {
            const seen = [...(window.heldSeen ?? [])]
            window.heldSeen = undefined
            return seen
        })
}

scenario(
    'Contract, The own plate: on a shared screen the open tiles and vessels close as the turn passes, forward and back, and none of one seat’s shows on the next’s plate',
    'plate-held-by-two',
    async (table) => {
        await table.page.evaluate(() => window.feudumFixture.showAll())
        await table.boardAtRest()
        const seatShown = () => plate(table).getAttribute('data-own-plate')
        const shown = () =>
            choices(table)
                .locator('[data-plate-choice]')
                .evaluateAll((all) => all.map((one) => one.getAttribute('data-plate-choice') ?? ''))
        // The keyboard's press, so no pointer closes the choice on its way.
        const byKey = async (press: Locator) => {
            await press.focus()
            await table.page.keyboard.press('Enter')
            await table.settled()
        }

        const first = await seatShown()
        await table.playCard('Move')
        await table.boardAtRest()
        await table.press(held(table))
        const theirs = await shown()
        expect(theirs.length).toBeGreaterThan(2)
        const seen = await watchChoices(table)
        await byKey(table.forfeit())
        await expect(plate(table)).not.toHaveAttribute('data-own-plate', first ?? '')
        await table.boardAtRest()
        await expect(choices(table)).toHaveCount(0)
        await expect(held(table)).toHaveAttribute('aria-expanded', 'false')
        expect((await seen()).filter((one) => one !== [first, ...theirs].join(' '))).toEqual([])

        const next = await seatShown()
        await table.press(held(table))
        const own = await shown()
        expect(own.length).toBeGreaterThan(2)
        expect(own.filter((key) => key.startsWith('tile:') && theirs.includes(key))).toEqual([])
        const seenBack = await watchChoices(table)
        await byKey(table.undo())
        await expect(plate(table)).toHaveAttribute('data-own-plate', first ?? '')
        await table.boardAtRest()
        await expect(choices(table)).toHaveCount(0)
        await expect(held(table)).toHaveAttribute('aria-expanded', 'false')
        expect((await seenBack()).filter((one) => one !== [next, ...own].join(' '))).toEqual([])
    },
    ['laptop', 'phone', 'sideways']
)
