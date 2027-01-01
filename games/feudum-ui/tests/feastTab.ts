import type { Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { expectFramed, meets } from './pressable.js'
import { boardsPrinted } from './printedBoards.js'
import type { ScenarioTable } from './scenarioTable.js'

const TabHeight = { desk: 38, phone: 30 } as const
const Finger = 44
/** A tab stands its 1 px gap off its board; a hair of rounding besides. */
const TabSlack = 2

export const middleOf = ({ x, y, width, height }: BoundingBox) => ({
    x: x + width / 2,
    y: y + height / 2
})

/** A tablet has a desk's boards: its short side is no phone's. */
function isPhone({ page }: ScenarioTable): boolean {
    const { width = 0, height = 0 } = page.viewportSize() ?? {}
    return Math.min(width, height) < 500
}

async function expectNoneMeets(at: BoundingBox, others: Locator): Promise<void> {
    const wrong: string[] = []
    for (const other of await others.all()) {
        if ((await other.isVisible()) && meets(at, await boxOf(other))) {
            wrong.push(await other.evaluate((element) => element.outerHTML.slice(0, 100)))
        }
    }
    expect(wrong).toEqual([])
}

export async function expectFeastTabOutside(
    table: ScenarioTable,
    opponentId?: string
): Promise<void> {
    const named = (attribute: string) =>
        table.grownGuild().locator(opponentId ? `[${attribute}="${opponentId}"]` : `[${attribute}]`)
    const tab = named('data-feast-tab')
    const strip = named('data-guild-feast')
    await table.boardAtRest(tab)
    const board = await boxOf(table.grownGuild())
    const at = await boxOf(tab)
    const own = await boxOf(strip)
    expect(meets(at, board)).toBe(false)
    if (isPhone(table)) {
        expect(at.height).toBeCloseTo(TabHeight.phone, 0)
        expect(board.y - at.y - at.height).toBeLessThanOrEqual(TabSlack)
        expect(at.x).toBeLessThanOrEqual(middleOf(own).x)
        expect(at.x + at.width).toBeGreaterThanOrEqual(middleOf(own).x)
        expect(own.y + own.height - at.y).toBeGreaterThanOrEqual(Finger)
    } else {
        expect(at.height).toBeCloseTo(TabHeight.desk, 0)
        expect(Math.abs(middleOf(at).y - middleOf(own).y)).toBeLessThanOrEqual(TabSlack)
        const beside = Math.min(
            Math.abs(at.x - board.x - board.width),
            Math.abs(board.x - at.x - at.width)
        )
        expect(beside).toBeLessThanOrEqual(TabSlack)
    }
    await expectFramed(table, [tab, strip])
    await expectNoneMeets(at, table.page.locator('[data-own-plate], [data-played-slot]'))
    // A board drawn in code leaves its ⌕ another place than the print does.
    if (boardsPrinted() || !isPhone(table)) {
        await expectNoneMeets(
            at,
            table.page.locator('[data-board-surface] [data-guild-lens] circle')
        )
    }
    await expectNoneMeets(
        at,
        table
            .grownGuild()
            .locator(
                [
                    '[data-trade-piece][data-trade-role="lit"]',
                    '[data-trade-tab]',
                    '[data-wine-chip]',
                    '[data-guild-open]:not([data-guild-feast])',
                    ...(opponentId
                        ? [
                              `[data-guild-feast]:not([data-guild-feast="${opponentId}"])`,
                              `[data-feast-tab]:not([data-feast-tab="${opponentId}"])`
                          ]
                        : [])
                ].join(', ')
            )
    )
}
