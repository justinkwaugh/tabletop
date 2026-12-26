import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    openScenario,
    panel,
    piecesDrawn,
    piecesHeld,
    press,
    settle,
    stackAt,
    viewControl,
    watchErrors
} from './harness.js'

// Overlaps between the pointer, the keyboard, toggles, view switches and a move playing.

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

// A piece the animator has moved from where it stands, and the piece a hover previews.
const moving = 'svg.tak-board g.piece > g[transform]'
const ghost = 'svg.tak-board g.piece.ghost'

// Starts placing a stone on E1, without waiting for it to land.
async function startPlacing(page: Page) {
    await page.evaluate(() => void window.takSession.chooseSpace({ col: 4, row: 0 }))
    await expect(page.locator(moving).first()).toBeAttached()
}

function preferences(page: Page) {
    return page.evaluate(() => JSON.stringify(window.takSession.preferences.values))
}

async function expectAllDrawn(page: Page) {
    await settle(page)
    expect(await piecesDrawn(page)).toBe(await piecesHeld(page))
}

test('the pointer previews the stone on hover, in the kind chosen, and drops it at the click', async ({
    page
}) => {
    await openScenario(page, 'Capstone and walls')
    const target = page.getByRole('button', { name: 'place a flat on E1' })
    await target.hover()
    await expect(page.locator(ghost)).toHaveCount(1)
    await expect(page.locator(`${ghost} use[href*="-flat-"]`)).toHaveCount(1)
    await page.mouse.move(5, 5)
    await expect(page.locator(ghost)).toHaveCount(0)

    await page.getByRole('radio', { name: 'wall', exact: true }).click()
    await page.getByRole('button', { name: 'place a wall on E1' }).hover()
    await expect(page.locator(`${ghost} use[href*="-wall-"]`)).toHaveCount(1)
    await page.mouse.down()
    await page.mouse.up()
    await expect(page.locator(ghost)).toHaveCount(0)
    await expect.poll(() => actionCount(page)).toBe(1)
    await expectAllDrawn(page)
})

test('no hover preview while a stack is lifted', async ({ page }) => {
    await openScenario(page, 'Capstone and walls')
    await press(page, 'lift the stack on C3')
    await page.getByRole('button', { name: 'drop a piece on C2' }).hover()
    await page.mouse.move(5, 5)
    await expect(page.locator(ghost)).toHaveCount(0)
})

test('keyboard focus and Enter lift, carry and drop', async ({ page }) => {
    await openScenario(page, 'Capstone and walls')
    await page.getByRole('button', { name: 'lift the stack on C3' }).focus()
    await page.keyboard.press('Enter')
    await expect(panel(page)).toContainText('Carrying 3:')
    await page.getByRole('button', { name: 'drop a piece on C4' }).focus()
    await page.keyboard.press('Enter')
    await expect(panel(page)).toContainText('Carrying 2:')
    await page.getByRole('button', { name: 'drop a piece on C5' }).focus()
    await page.keyboard.press('Enter')
    await expect.poll(() => actionCount(page)).toBe(1)
    expect(await stackAt(page, 'C5')).toHaveLength(2)
    await expectAllDrawn(page)
})

test('taps made while the hand is still moving all count', async ({ page }) => {
    await openScenario(page, 'Capstone and walls')
    await press(page, 'lift the stack on C3')
    await press(page, 'drop a piece on C2')
    await press(page, 'drop a piece on C1')
    await expect.poll(() => actionCount(page)).toBe(1)
    expect(await stackAt(page, 'C2')).toHaveLength(2)
    expect(await stackAt(page, 'C1')).toHaveLength(2)
    await expectAllDrawn(page)
})

test('a tap off the choices puts the lifted stack back', async ({ page }) => {
    await openScenario(page, 'Capstone and walls')
    await press(page, 'lift the stack on C3')
    await press(page, 'drop a piece on C2')
    await page.locator('svg.tak-board').click({ position: { x: 4, y: 4 } })
    await expect(panel(page)).not.toContainText('Carrying')
    await expectAllDrawn(page)
    expect(await actionCount(page)).toBe(0)
})

for (const toggle of [
    'Coordinates',
    'Shaped pieces',
    'On the points',
    'Top-down view',
    'Corner on',
    'Turn clockwise'
]) {
    test(`${toggle} mid-move lands the move as the view changes`, async ({ page }) => {
        await openScenario(page, 'Capstone and walls')
        const control = await viewControl(page, toggle)
        await startPlacing(page)
        const before = await preferences(page)
        await control.click()
        // A change of view first decodes the images it draws, the move playing on meanwhile.
        await expect.poll(() => preferences(page), { intervals: [5] }).not.toBe(before)
        await expect(page.locator(moving)).toHaveCount(0, { timeout: 100 })
        await expectAllDrawn(page)
    })
}

test('a toggle while a stack is lifted keeps it lifted', async ({ page }) => {
    await openScenario(page, 'Capstone and walls')
    await press(page, 'lift the stack on C3')
    await press(page, 'drop a piece on C2')
    await page.getByRole('button', { name: 'Corner on' }).click()
    await settle(page)
    await expect(panel(page)).toContainText('Carrying 2:')
    await press(page, 'drop a piece on C1')
    await expect.poll(() => actionCount(page)).toBe(1)
    await expectAllDrawn(page)
})

test('a switch of view mid-move stops it and shows the switched state', async ({ page }) => {
    await openScenario(page, 'Capstone and walls')
    await startPlacing(page)
    // As a change of representation publishes: the same game, shown at once.
    await page.evaluate(() => {
        const session = window.takSession
        const context = Reflect.get(session, 'gameContext')
        Reflect.get(session, 'presenter').publishNow('view-switch', () =>
            context.restoreFrom(context.clone())
        )
    })
    await expect(page.locator(moving)).toHaveCount(0, { timeout: 100 })
    await expectAllDrawn(page)
})

test('opening a game shows the board at rest', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText('Tall stacks', { exact: true }).click()
    const board = page.locator('svg.tak-board').first()
    await board.waitFor()
    await page.waitForTimeout(100)
    const early = await board.screenshot()
    await page.waitForTimeout(900)
    const late = await board.screenshot()
    expect(early.equals(late)).toBe(true)
})
