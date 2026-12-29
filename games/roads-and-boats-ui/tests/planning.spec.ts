import { expect, test, type Page } from '@playwright/test'
import type { TileId } from '@tabletop/roads-and-boats'
import {
    DESK,
    PHONE,
    actionCount,
    expectNoErrors,
    openScenario,
    settle,
    watchErrors
} from './harness.js'

test.use(DESK)
test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const MINT = '1,4'

// The harness loads another table for every seat.
async function reseat(page: Page, work: () => Promise<unknown>) {
    const left = await page.evaluateHandle(() => window.roadsSession)
    await work()
    await expect
        .poll(() => page.evaluate((before) => window.roadsSession !== before, left))
        .toBe(true)
    await settle(page)
}

// Each player has a table of their own, and the harness plays the host.
async function sitAs(page: Page, playerId: string) {
    const view = page.getByLabel('Protected view', { exact: true })
    if (!(await view.isVisible())) {
        await page.getByRole('button', { name: 'Options' }).click()
        const mode = page.getByLabel('Protected mode', { exact: true })
        await reseat(page, () => mode.check({ force: true }))
        await page.mouse.click(4, 90)
        await expect(mode).toBeHidden()
    }
    if ((await view.inputValue()) !== playerId) {
        await reseat(page, () => view.selectOption(playerId))
    }
}

// Waits until what was done shows on the player's own table.
async function act(page: Page, work: () => Promise<unknown>) {
    const checksum = () => page.evaluate(() => window.roadsSession.gameState.actionChecksum)
    const before = await checksum()
    await work()
    await expect.poll(checksum).not.toBe(before)
    await settle(page)
}

const press = (page: Page, name: string | RegExp) =>
    act(page, () => page.getByRole('button', { name }).first().click())
const finish = (page: Page) => press(page, /^Done( \d+ left)?$/)

const move = (page: Page, transporterId: string, to: TileId) =>
    act(page, () =>
        page.evaluate(
            ([id, tile]) => {
                const { cargo, map, gameState } = window.roadsSession
                cargo.take(gameState.transporter(id))
                const mark = map.marks.find((one) => one.tile === tile)
                if (!mark) throw Error(`${id} cannot go to ${tile}`)
                mark.press()
            },
            [transporterId, to]
        )
    )

const recorded = (page: Page) =>
    page.evaluate(() => window.roadsSession.recordedGameState.actionCount)
const planned = (page: Page) =>
    page.evaluate(() => window.roadsSession.plannedSteps.map(({ action }) => action.type))
const tileOfPiece = (page: Page, id: string) =>
    page.evaluate((one) => window.roadsSession.gameState.transporter(one).place, id)
const undo = (page: Page) => press(page, /^Undo$/)

test('a move that others hold up is planned, and what is free is played at once', async ({
    page
}) => {
    await openScenario(page, 'Online wait for others')
    await sitAs(page, 'ann')
    await move(page, 'ann:7', MINT)
    expect(await planned(page)).toEqual(['move'])
    await expect(page.locator('.slip')).toHaveCount(0)
    await expect(page.getByText('Your plan waits for')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Choose the donkey.*waits for/ })).toHaveCount(1)

    const before = await recorded(page)
    await move(page, 'ann:8', '0,4')
    expect(await planned(page)).toEqual(['move'])
    expect(await recorded(page)).toBe(before + 1)

    await sitAs(page, 'cleo')
    expect(await tileOfPiece(page, 'ann:7')).toBe('0,4/0')
    expect(await tileOfPiece(page, 'ann:8')).toBe('0,4/0')
    await finish(page)
    await expect.poll(() => tileOfPiece(page, 'ann:7')).toBe('1,4/0')
})

test('Undo takes back what is planned before anything that was played', async ({ page }) => {
    await openScenario(page, 'Online wait for others')
    await sitAs(page, 'ann')
    await move(page, 'ann:8', '0,4')
    await move(page, 'ann:7', MINT)
    await move(page, 'ann:6', MINT)
    await undo(page)
    expect(await planned(page)).toEqual(['move'])
    await press(page, /^Redo$/)
    expect(await planned(page)).toEqual(['move', 'move'])
    for (const left of [['move'], []]) {
        await undo(page)
        expect(await planned(page)).toEqual(left)
    }
    expect(await tileOfPiece(page, 'ann:8')).toBe('0,4/0')
    await undo(page)
    expect(await tileOfPiece(page, 'ann:8')).toBe('0,3/0')
    expect(await actionCount(page)).toBe(0)
})

test('Undo reaches what was played before somebody else was done, past a plan', async ({
    page
}) => {
    await openScenario(page, 'Online wait for others')
    await sitAs(page, 'ann')
    await move(page, 'ann:8', '0,4')
    await move(page, 'ann:7', MINT)
    await sitAs(page, 'ben')
    await finish(page)

    await sitAs(page, 'ann')
    expect(await planned(page)).toEqual(['move'])
    const listed = () => page.evaluate(() => window.roadsSession.undoableTargets.length)
    expect(await listed()).toBe(2)
    await undo(page)
    expect(await planned(page)).toEqual([])
    const home = await tileOfPiece(page, 'ann:8')
    await undo(page)
    expect(await tileOfPiece(page, 'ann:8')).not.toBe(home)
})

test('a planned step that somebody spoils can be left out, and the rest goes on', async ({
    page
}) => {
    await openScenario(page, 'Online wait for others')
    await sitAs(page, 'ann')
    await move(page, 'ann:7', MINT)
    await press(page, /^Load gold/)
    await move(page, 'ann:6', MINT)

    await sitAs(page, 'cleo')
    await press(page, /^Make/)
    await finish(page)

    await sitAs(page, 'ann')
    const slip = page.locator('.slip')
    await expect(slip).toContainText('ProfessorPlumbob')
    await expect(slip).toContainText('The donkey can no longer load 1 gold.')
    await expect(page.getByText('Your plan has to change')).toBeVisible()
    expect(await tileOfPiece(page, 'ann:7')).toBe('1,4/0')
    await press(page, 'Leave it out')
    await expect(slip).toHaveCount(0)
    expect(await tileOfPiece(page, 'ann:6')).toBe('1,4/0')
})

test('a slip names who spoiled a step while the one before it still waits', async ({ page }) => {
    await openScenario(page, 'Online wait for others')
    await sitAs(page, 'ann')
    await move(page, 'ann:7', MINT)
    await press(page, /^Load gold/)
    expect(await planned(page)).toEqual(['move', 'moveGoods'])

    await sitAs(page, 'cleo')
    await press(page, /^Make/)

    await sitAs(page, 'ann')
    expect(await planned(page)).toEqual(['move', 'moveGoods'])
    const slip = page.locator('.slip')
    await expect(slip).toContainText('ProfessorPlumbob')
    await expect(slip).toContainText('The donkey can no longer load 1 gold.')
})

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`on a ${screen}`, () => {
        test.use(use)

        test('a turn planned to its end says what is still to come', async ({ page }) => {
            await openScenario(page, 'Online wait for others')
            await sitAs(page, 'ann')
            await move(page, 'ann:7', MINT)
            await finish(page)
            await finish(page)
            await expect(page.getByText('Your turn is done')).toBeVisible()
            const list = page.getByRole('region', { name: 'Still to come' })
            await expect(list).toContainText('Waits for ProfessorPlumbob')
            await expect(list).toContainText('move a')
            await expect(page.getByText('You can still change it with Undo.')).toBeVisible()
            await press(page, 'Undo')
            expect(await page.evaluate(() => window.roadsSession.working)).toBe('building')
            expect(await planned(page)).toEqual(['move', 'endPhase'])
        })
    })
}
