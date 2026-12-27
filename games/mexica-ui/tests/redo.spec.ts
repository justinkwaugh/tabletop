import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    choices,
    digFirstCanal,
    expectNoErrors,
    moveToFirstChoice,
    openScenario,
    press,
    settle,
    undoButton,
    watchErrors
} from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

function redoButton(page: Page) {
    return page.getByRole('button', { name: 'Redo', exact: true })
}

function replayButton(page: Page) {
    return page.getByRole('button', { name: 'Replay', exact: true })
}

const tool = (page: Page) => page.evaluate(() => window.mexicaSession.tool)
const canals = (page: Page) => page.evaluate(() => window.mexicaSession.gameState.canals)

// Digs a canal, then a second with the tool the first leaves picked.
async function digTwice(page: Page) {
    await digFirstCanal(page)
    const [first] = await choices(page)
    await press(page, first)
    await press(page, (await choices(page)).find((name) => name !== first) ?? first)
    await settle(page)
}

async function undo(page: Page) {
    await undoButton(page).click()
    await settle(page)
}

test('Redo takes a walk again, and is off with nothing to redo', async ({ page }) => {
    await openScenario(page, 'Middle game')
    await expect(redoButton(page)).toHaveCount(0)
    const before = await actionCount(page)
    await moveToFirstChoice(page)
    const walked = await page.evaluate(() => window.mexicaSession.gameState.players)
    await expect(redoButton(page)).toBeDisabled()

    await undo(page)
    expect(await actionCount(page)).toBe(before)
    // Undo keeps its place, off, so a press too many does not redo.
    await expect(undoButton(page)).toBeDisabled()
    await redoButton(page).click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    expect(await page.evaluate(() => window.mexicaSession.gameState.players)).toEqual(walked)
    await expect(redoButton(page)).toBeDisabled()
})

test('a redone dig keeps the canal tool picked; Undo during it takes it back', async ({ page }) => {
    await openScenario(page, 'Middle game')
    const before = await actionCount(page)
    await digFirstCanal(page)
    const dug = await canals(page)
    await undo(page)
    await redoButton(page).click()
    await settle(page)
    expect(await canals(page)).toEqual(dug)
    expect(await tool(page)).toBe('canal')

    await undo(page)
    await redoButton(page).click()
    expect(await page.evaluate(() => window.mexicaSession.updatingVisibleState)).toBe(true)
    await undoButton(page).click()
    await expect.poll(() => page.evaluate(() => window.mexicaSession.busy)).toBe(false)
    expect(await actionCount(page)).toBe(before)
    await expect(redoButton(page)).toBeEnabled()
})

test('several undone moves are redone from a list, the marks away until the last', async ({
    page
}) => {
    await openScenario(page, 'Middle game')
    const before = await actionCount(page)
    await digTwice(page)
    const dug = await canals(page)
    await undo(page)
    await undo(page)

    await redoButton(page).press('ArrowDown')
    const list = page.getByRole('dialog', { name: 'Redo up to' })
    await expect(list.getByRole('listitem')).toHaveText([
        /dug a double canal/i,
        /dug a double canal/i
    ])
    await page.evaluate(() => {
        const washes = () => [...document.querySelectorAll('svg.mx-board .wash')]
        const shown = () => washes().some((mark) => Number(getComputedStyle(mark).opacity) > 0)
        const seen: boolean[] = []
        const watch = () => {
            const session = window.mexicaSession
            if (session.busy && session.gameState.actionCount > 0) seen.push(shown())
            requestAnimationFrame(watch)
        }
        requestAnimationFrame(watch)
        Object.assign(window, { marksSeen: seen })
    })
    await list.getByRole('button', { name: /^2/ }).click()
    await expect.poll(() => actionCount(page)).toBe(before + 2)
    await expect.poll(() => page.evaluate(() => window.mexicaSession.busy)).toBe(false)
    expect(await canals(page)).toEqual(dug)
    const seen = await page.evaluate((): unknown => Reflect.get(window, 'marksSeen'))
    expect(seen).toContain(false)
    expect(seen).not.toContain(true)
    // The canal tool stays picked, and its squares are marked again.
    expect(await tool(page)).toBe('canal')
    await expect(page.locator('svg.mx-board .wash').first()).toHaveCSS('opacity', '1')
})

test('the list opens and redoes in full screen too', async ({ page }) => {
    await openScenario(page, 'Middle game')
    const before = await actionCount(page)
    await digTwice(page)
    await undo(page)
    await undo(page)
    await page.locator('.lake').getByRole('button', { name: 'Enter full screen' }).click()
    await expect(page.locator('dialog .band')).toBeVisible()
    await expect(page.locator('.band')).toHaveCount(1)
    await redoButton(page).press('ArrowDown')
    await page
        .getByRole('dialog', { name: 'Redo up to' })
        .getByRole('button', { name: /^2/ })
        .click()
    await expect.poll(() => actionCount(page)).toBe(before + 2)
    await expect.poll(() => page.evaluate(() => window.mexicaSession.busy)).toBe(false)
})

test('another move than the undone ones leaves them to replay', async ({ page }) => {
    await openScenario(page, 'Middle game')
    const before = await actionCount(page)
    await digTwice(page)
    await undo(page)
    await undo(page)
    await page.evaluate(() => window.mexicaSession.letGo())
    const moves = await choices(page)
    await press(page, moves[moves.length - 1])
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)

    await expect(redoButton(page)).toHaveCount(0)
    await replayButton(page).click()
    const list = page.getByRole('dialog', { name: 'Replay up to' })
    await expect(list.getByRole('listitem')).toHaveCount(2)
    await list.getByRole('button', { name: 'Clear the list' }).click()
    await expect(list).toHaveCount(0)
    await expect(redoButton(page)).toBeDisabled()
})

test('holding Undo lists the moves to take back at once', async ({ page }) => {
    await openScenario(page, 'Middle game')
    const before = await actionCount(page)
    await digTwice(page)
    const hold = await undoButton(page).boundingBox()
    if (hold === null) throw new Error('Undo is not on the page')
    await page.mouse.move(hold.x + hold.width / 2, hold.y + hold.height / 2)
    await page.mouse.down()
    const list = page.getByRole('dialog', { name: 'Undo up to' })
    await expect(list.getByRole('listitem')).toHaveCount(2)
    await page.mouse.up()
    // Letting go of the button neither undoes nor closes the list.
    await expect(list).toBeVisible()
    expect(await actionCount(page)).toBe(before + 2)
    await list.getByRole('button', { name: /^2/ }).click()
    await expect.poll(() => actionCount(page)).toBe(before)
    await settle(page)
    await expect(list).toHaveCount(0)
    await expect(redoButton(page)).toBeEnabled()
})

test('Restart turn takes back a turn of several moves once confirmed', async ({ page }) => {
    await openScenario(page, 'Middle game')
    const before = await actionCount(page)
    const restart = page.locator('.title').getByRole('button', { name: 'Restart turn' })
    await digFirstCanal(page)
    // Undo does as much for a single move.
    await expect(restart).toHaveCount(0)
    await page.evaluate(() => window.mexicaSession.letGo())
    await moveToFirstChoice(page)

    await restart.click()
    const question = page.getByRole('dialog', { name: 'Restart turn' })
    await expect(question).toContainText('It takes back your last 2 moves.')
    await question.getByRole('button', { name: 'Cancel' }).click()
    expect(await actionCount(page)).toBe(before + 2)

    await restart.click()
    await question.getByRole('button', { name: 'Restart turn' }).click()
    await expect.poll(() => actionCount(page)).toBe(before)
    await settle(page)
    // A fresh start: nothing picked, though the turn's first move was a dig.
    expect(await tool(page)).toBeUndefined()
    await expect(restart).toHaveCount(0)
    await expect(redoButton(page)).toBeEnabled()
})
