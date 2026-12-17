import { expect, test } from '@playwright/test'
import {
    actionCount,
    createGame,
    cutOff,
    expectNoErrors,
    openScenario,
    press,
    settle,
    undoButton,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const flights = (page: Parameters<typeof settle>[0]) =>
    page.getByRole('button', { name: /^fly to / })

test('a new game starts with three birds each and points to add a bird', async ({ page }) => {
    await createGame(page)
    expect(await page.evaluate(() => window.voloSession.gameState.board.birds.length)).toBe(6)
    expect(await page.getByRole('button', { name: /^add a bird at / }).count()).toBeGreaterThan(0)
})

test('holding a bird shows where it can fly, and Undo lets it go', async ({ page }) => {
    await openScenario(page, 'Line of three')
    await expect(flights(page)).toHaveCount(0)

    await press(page, 'hold D2')
    await expect(flights(page)).toHaveCount(4)

    await undoButton(page).click()
    await expect(flights(page)).toHaveCount(0)
    expect(await actionCount(page)).toBe(0)
})

test('a tap off the choices lets go of the held bird', async ({ page }) => {
    await openScenario(page, 'Line of three')
    await press(page, 'hold D2')
    await page.getByRole('group', { name: 'Volo board' }).click({ position: { x: 12, y: 12 } })
    await expect(flights(page)).toHaveCount(0)
})

test('while a bird is held, the other hold rings fade and a tap holds one of them', async ({
    page
}) => {
    await openScenario(page, 'Line of three')
    await press(page, 'hold D2')
    const faded = page.locator('.ring.role-flyable')
    await expect(faded.first()).toHaveCSS('opacity', '0.4')
    expect(await faded.count()).toBe(await page.locator('.ring.role-flyable.dim').count())

    // A tap lands on the piece's own outline: its box spans the looks' sheet it shows through.
    await page.getByRole('button', { name: 'hold J6', exact: true }).locator('path.hit').click()
    await expect(page.getByRole('button', { name: 'let go of J6', exact: true })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'hold D2', exact: true })).toHaveCount(1)
    await expect(
        page.getByRole('button', { name: 'hold the line to L6', exact: true })
    ).toHaveCount(1)
})

test('keyboard focus on a flight previews where the line lands', async ({ page }) => {
    await openScenario(page, 'Line of three')
    await press(page, 'hold D2')
    await expect(page.locator('.preview')).toHaveCount(0)

    await flights(page).first().focus()
    await expect(page.locator('.preview')).toHaveCount(1)
    await flights(page).first().blur()
    await expect(page.locator('.preview')).toHaveCount(0)
})

test('a line of three flies whole, and Undo holds it again', async ({ page }) => {
    await openScenario(page, 'Line of three')
    await press(page, 'hold J6')
    await press(page, 'hold the line to L6')
    await expect(flights(page)).toHaveCount(5)

    await press(page, 'fly to D3')
    await settle(page)
    expect(await actionCount(page)).toBe(1)
    await expect(page.getByRole('button', { name: 'yellow bird on D3', exact: true })).toHaveCount(
        1
    )

    await undoButton(page).click()
    await settle(page)
    expect(await actionCount(page)).toBe(0)
    await expect(flights(page)).toHaveCount(5)
})

test('cutting blue off asks which region to keep, and history says which was kept and what was cleared', async ({
    page
}) => {
    await openScenario(page, 'Cutting off')
    await press(page, 'hold D10')
    await press(page, 'fly to E11')
    await settle(page)
    await expect(page.getByRole('button', { name: /^keep the region with / })).toHaveCount(4)

    await press(page, 'keep the region with J2')
    await settle(page)
    expect(await actionCount(page)).toBe(2)
    await page.getByRole('tab', { name: 'History' }).click()
    await expect(page.getByRole('tabpanel', { name: 'History' })).toContainText(
        'kept the region with J2, clearing 1'
    )
})

test('the last move is marked on the board, and goes back with Undo', async ({ page }) => {
    await openScenario(page, 'Cutting off')
    const board = page.getByRole('group', { name: 'Volo board' })
    await expect(board.locator('.ring-over')).toHaveCount(0)

    await cutOff(page)
    // A filled loop round E11, and dashed where D10 and the cleared G11 stood.
    await expect(board.locator('.ring-over')).toHaveCount(1)
    await expect(board.locator('.landed-fill')).toHaveCount(1)
    await expect(board.locator('.was-here')).toHaveCount(2)

    // Undo of the region choice leaves the flight to D10's old point marked, nothing cleared.
    await undoButton(page).click()
    await settle(page)
    await expect(board.locator('.was-here')).toHaveCount(1)
    await expect(board.locator('.ring-over')).toHaveCount(1)
})
