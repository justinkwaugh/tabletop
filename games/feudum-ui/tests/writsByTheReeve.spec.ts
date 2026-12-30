import type { Locator, Page } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { undo, ZoomRow } from './locators.js'
import { expectPressable, meets } from './pressable.js'
import { boardsPrinted } from './printedBoards.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'
import {
    foldBack,
    foldedWrits,
    holdWrits,
    lowerWrit,
    raisedWrit,
    writAt,
    writPress,
    writsHeld
} from './writSteps.js'

const Sideways = ['sideways', 'narrow'] as const
const Held = 'writ.mandate.5'
/** In px. */
const Corner = 8

const grown = (page: Page) => page.locator('[data-guild-grown="merchant"]')
const offer = (page: Page) => page.locator('[data-pick^="reeve:"]')
const presses = (page: Page): Locator[] => [
    offer(page).locator('[data-chip-press]'),
    offer(page).locator('[data-decline] [role="button"]')
]
const sent = (page: Page) =>
    page.evaluate(() =>
        window.feudumFixture.host.actions
            .filter(({ source }) => source === 'user')
            .map(({ type }) => type)
    )

async function atRest(table: ScenarioTable): Promise<void> {
    await table.settled()
    await table.boardAtRest()
}

async function expectAsked({ page }: ScenarioTable): Promise<void> {
    await expect(grown(page)).toHaveCount(1)
    for (const press of presses(page)) {
        await expect(press).toHaveCount(1)
    }
}

/** The one place where something of the question lies under another control. */
const AtTheFoot =
    'a board drawn in code asks at its foot here, its chip by the zoom row and its cross under the opened writs'
const skipsNarrowUnprinted = (page: Page) =>
    test.skip(!boardsPrinted() && page.viewportSize()?.width === 667, AtTheFoot)

const view = (page: Page) => page.locator('[data-board-view]')

async function expectInTheCorner(table: ScenarioTable, count = 1): Promise<BoundingBox> {
    const { page } = table
    await expect(foldedWrits(table)).toHaveCount(1)
    await expect(page.locator('[data-writs-count]')).toHaveText(`${count}`)
    const [back, shown] = [await boxOf(foldedWrits(table)), await boxOf(view(page))]
    expect(shown.x + shown.width - back.x - back.width).toBeCloseTo(Corner, 0)
    expect(shown.y + shown.height - back.y - back.height).toBeCloseTo(Corner, 0)
    await expectPressable(table, foldedWrits(table))
    for (const other of [
        grown(page),
        page.locator('[data-played-card]'),
        page.locator(ZoomRow),
        undo(page)
    ]) {
        expect(meets(back, await boxOf(other))).toBe(false)
    }
    return back
}

scenario(
    'the writs stand folded at the map’s right foot while the reeve is asked, clear of the board and the card',
    'reeve-asked-writ',
    async (table) => {
        await atRest(table)
        await expectAsked(table)
        await expectInTheCorner(table)
        await expect(table.page.locator('[data-mat-writ]')).toHaveCount(0)
    },
    Sideways
)

scenario(
    'one press opens them and one folds them, and neither moves the board nor hides its question',
    'reeve-asked-writ',
    async (table) => {
        const { page } = table
        skipsNarrowUnprinted(page)
        await atRest(table)
        const before = [await boxOf(grown(page)), await boxOf(view(page))]
        const actions = await sent(page)
        await table.press(foldedWrits(table))
        await atRest(table)
        await expectPressable(table, writPress(table, Held))
        await expect(foldedWrits(table)).toHaveCount(0)
        const [writ, fold] = [await boxOf(writPress(table, Held)), await boxOf(foldBack(table))]
        expect(fold.x - writ.x - writ.width).toBeCloseTo(Corner, 0)
        await expectAsked(table)
        for (const press of presses(page)) {
            await expectPressable(table, press)
        }
        expect([await boxOf(grown(page)), await boxOf(view(page))]).toEqual(before)
        await table.press(foldBack(table))
        await atRest(table)
        await expectInTheCorner(table)
        await expect(writAt(table, Held)).toHaveCount(0)
        expect(await sent(page)).toEqual(actions)
    },
    Sideways
)

scenario(
    'a writ raised from them has the table, and the question and the open row are back as it is put back',
    'reeve-asked-writ',
    async (table) => {
        const { page } = table
        await atRest(table)
        await table.press(foldedWrits(table))
        await table.press(writPress(table, Held))
        await atRest(table)
        await expect(raisedWrit(table)).toHaveCount(1)
        await expect(offer(page)).toHaveCount(0)
        await lowerWrit(table)
        await atRest(table)
        await expectAsked(table)
        await expect(foldBack(table)).toHaveCount(1)
        await expect(foldedWrits(table)).toHaveCount(0)
        await expect(writAt(table, Held)).toHaveCount(1)
    },
    Sideways
)

const Three = ['writ.mandate.3', 'writ.mandate.4', Held] as const

scenario(
    'three writs, the most a seat keeps, leave the question to be pressed, folded and opened',
    'reeve-asked-writ',
    async (table) => {
        const { page } = table
        test.skip(!boardsPrinted(), AtTheFoot)
        await holdWrits(table, ...Three)
        await atRest(table)
        await expectAsked(table)
        await expectInTheCorner(table, Three.length)
        for (const press of presses(page)) {
            await expectPressable(table, press)
        }
        await table.press(foldedWrits(table))
        await atRest(table)
        for (const press of [...Three.map((writ) => writPress(table, writ)), ...presses(page)]) {
            await expectPressable(table, press)
        }
    },
    Sideways
)

scenario(
    'the row open, Undo takes back the card, and the hand is back with its writ',
    'reeve-asked-writ',
    async (table) => {
        const { page } = table
        await atRest(table)
        await table.press(foldedWrits(table))
        await table.press(undo(page))
        await atRest(table)
        await expect(offer(page)).toHaveCount(0)
        await expect(table.hand()).toHaveCount(1)
        await expect(page.locator('[data-writs-fold]')).toHaveCount(0)
        expect(await writsHeld(table)).toEqual([Held])
    },
    Sideways
)

scenario(
    'the row open, the answer is sent as ever, and the writs are in one place still',
    'reeve-asked-writ',
    async (table) => {
        const { page } = table
        await atRest(table)
        await table.press(foldedWrits(table))
        await atRest(table)
        await table.press(presses(page)[0])
        await atRest(table)
        expect((await sent(page)).at(-1)).toBe(ActionType.PlaceDisc)
        await expect(grown(page)).toHaveCount(0)
        await expect(page.locator('[data-writs-fold]')).toHaveCount(1)
    },
    Sideways
)

scenario(
    'no other seat and no onlooker has them on its page',
    'reeve-asked-writ',
    async (table) => {
        const { page } = table
        await atRest(table)
        await expect(foldedWrits(table)).toHaveCount(1)
        await page.evaluate(() => {
            const { host, seat, show } = window.feudumFixture
            return show(host.order.find((playerId) => playerId !== seat) ?? seat)
        })
        await atRest(table)
        await expect(page.locator('[data-writs-fold]')).toHaveCount(0)
        await page.evaluate(() => window.feudumFixture.showSpectator())
        await atRest(table)
        await expect(page.locator('[data-writs-fold]')).toHaveCount(0)
    },
    Sideways
)

scenario(
    'the answer sent, the writs are in one place still',
    'reeve-asked-writ',
    async (table) => {
        const { page } = table
        await atRest(table)
        await table.press(presses(page)[0])
        await atRest(table)
        expect((await sent(page)).at(-1)).toBe(ActionType.PlaceDisc)
        await expect(grown(page)).toHaveCount(0)
        await expect(page.locator('[data-writs-count]')).toHaveText('1')
    },
    Sideways
)

scenario(
    'in full screen too',
    'reeve-asked-writ',
    async (table) => {
        const { page } = table
        skipsNarrowUnprinted(page)
        await atRest(table)
        await page.getByRole('button', { name: 'Enter full screen' }).tap()
        await atRest(table)
        await expectAsked(table)
        await expect(foldedWrits(table)).toHaveCount(1)
        await expectPressable(table, foldedWrits(table))
        expect(meets(await boxOf(foldedWrits(table)), await boxOf(grown(page)))).toBe(false)
    },
    Sideways
)
