import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    createGame,
    expectNoErrors,
    marks,
    openScenario,
    power,
    press,
    settle,
    undoButton,
    watchErrors,
    view
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const prompt = (page: Page) => page.locator('.panel')

// A tap at the centre of a ship's hit area, as a finger lands, rather than through the keyboard.
async function tapShip(page: Page, name: string) {
    const box = await page.getByRole('button', { name, exact: true }).first().boundingBox()
    expect(box).not.toBeNull()
    if (box === null) return
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

// A tap on the table away from every choice.
function tapOff(page: Page) {
    return page.locator('svg.hw-board .ring').first().dispatchEvent('click')
}

test('both players build a homeworld from the Bank, with Undo taking back a choice', async ({
    page
}) => {
    await createGame(page)
    await expect(prompt(page)).toHaveText("Choose your homeworld's first star from the Bank")
    expect((await marks(page)).targets).toBe(12)

    await press(page, 'Bank Large red')
    await press(page, 'Bank Small blue')
    await expect(prompt(page)).toHaveText('Now a Large ship from the Bank')
    expect((await marks(page)).targets).toBe(4)
    await press(page, 'Bank Large green')
    expect((await marks(page)).targets).toBe(0)

    await undoButton(page).click()
    expect((await marks(page)).targets).toBe(4)
    expect(await actionCount(page)).toBe(0)
    await press(page, 'Bank Large yellow')
    await page.getByRole('button', { name: 'Build homeworld', exact: true }).click()
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    await expect(prompt(page)).toHaveText("Choose your homeworld's first star from the Bank")

    await press(page, 'Bank Medium yellow')
    await press(page, 'Bank Small green')
    await press(page, 'Bank Large blue')
    await page.getByRole('button', { name: 'Build homeworld', exact: true }).click()
    await expect.poll(() => actionCount(page)).toBe(2)
    await settle(page)
    expect(
        await page.evaluate(
            () => window.hwSession.gameState.starMap.systems.filter((s) => s.homeworldOf).length
        )
    ).toBe(2)
    await expect(prompt(page)).toContainText('Choose a ship')
})

test('choosing a ship marks it and fades the others; a re-tap or a tap off lets go', async ({
    page
}) => {
    await openScenario(page, 'Every power')
    expect(await marks(page)).toMatchObject({ ships: 3, chosen: 0, faded: 0 })

    await tapShip(page, 'Ship Large green')
    expect(await marks(page)).toMatchObject({ chosen: 1, faded: 2 })
    await expect(page.getByRole('menuitem')).toHaveText([
        'Move',
        'Build',
        'Trade',
        'Capture',
        'Sacrifice'
    ])

    await tapShip(page, 'Ship Large green')
    expect(await marks(page)).toMatchObject({ chosen: 0, faded: 0 })
    await expect(page.getByRole('menuitem')).toHaveCount(0)

    await tapShip(page, 'Ship Large green')
    await tapOff(page)
    expect(await marks(page)).toMatchObject({ chosen: 0, faded: 0 })
    expect(await page.evaluate(() => window.hwSession.selectedShip)).toBeUndefined()
})

test('Move marks the systems along open lanes and the Bank stars to discover', async ({ page }) => {
    await openScenario(page, 'Middle game')
    await press(page, 'Ship Large blue')
    await power(page, 'Move')
    expect(await marks(page)).toMatchObject({ targets: 7, lanes: 3, rings: 3 })
    expect(await page.getByRole('button', { name: /^Move to system / }).count()).toBe(3)
    await expect(prompt(page)).toContainText('along a lane, or discover a star in the Bank')

    // Undo takes back the power, keeping the ship.
    await undoButton(page).click()
    expect(await marks(page)).toMatchObject({ targets: 0, lanes: 0, rings: 0, chosen: 1 })
    await expect(page.getByRole('menuitem', { name: 'Move' })).toBeVisible()

    await power(page, 'Move')
    await press(page, /^Move to system /)
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    expect(await marks(page)).toMatchObject({ targets: 0, lanes: 0, rings: 0 })
})

test('a re-tap goes back to the powers, and another ship brings its own', async ({ page }) => {
    await openScenario(page, 'Middle game')
    await press(page, 'Ship Large blue')
    const blue = await page.evaluate(() => window.hwSession.selectedShip)
    await power(page, 'Move')
    await press(page, 'Ship Large blue')
    expect(await marks(page)).toMatchObject({ targets: 0, chosen: 1 })
    await expect(page.getByRole('menuitem', { name: 'Move' })).toBeVisible()

    await power(page, 'Move')
    const other = page.getByRole('button', { name: /^Ship (?!Large blue$)/ }).first()
    await other.press('Enter')
    expect(await marks(page)).toMatchObject({ targets: 0, chosen: 1 })
    const chosen = await page.evaluate(() => window.hwSession.selectedShip)
    expect(chosen).toBeDefined()
    expect(chosen).not.toBe(blue)
    expect(await page.evaluate(() => window.hwSession.selectedPower)).toBeUndefined()
})

test('an overpopulated system can be blown up, and Undo brings it back', async ({ page }) => {
    await openScenario(page, 'Catastrophe')
    expect((await marks(page)).badges).toBe(1)
    await expect(prompt(page)).toContainText('blow up a system')

    await press(page, /^Blow up green in system /)
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    expect((await marks(page)).badges).toBe(0)
    await expect(prompt(page)).not.toContainText('blow up')

    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    await settle(page)
    expect((await marks(page)).badges).toBe(1)
})

test('with no ship left at home, every choice stays and Pass says it loses', async ({ page }) => {
    await openScenario(page, 'Home catastrophe')
    await press(page, /^Blow up green in system /)
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    await expect(prompt(page)).toContainText('Choose a ship')
    await expect(page.getByRole('button', { name: 'Pass and lose', exact: true })).toBeVisible()

    await press(page, 'Ship Small yellow')
    await expect(page.getByRole('menuitem')).toHaveText(['Move', 'Sacrifice'])
    await power(page, 'Move')
    await press(page, /^Move to system /)
    await expect.poll(() => actionCount(page)).toBe(2)
    await settle(page)
    expect(await page.evaluate(() => window.hwSession.gameState.result)).toBeUndefined()
    expect(await page.evaluate(() => window.hwSession.gameState.activePlayerIds)).toEqual([
        'player-2'
    ])
})

test('Pass says it draws when the position would come round the third time', async ({ page }) => {
    await openScenario(page, 'Third repetition')
    const pass = page.getByRole('button', { name: 'Pass and draw', exact: true })
    await expect(pass).toBeVisible()
    await expect(pass).not.toHaveClass(/loses/)
    await pass.click()
    await expect.poll(() => page.evaluate(() => window.hwSession.gameState.result)).toBe('Draw')
})

test('a sacrifice gives three actions of its colour, and Undo takes it back', async ({ page }) => {
    await openScenario(page, 'Every power')
    await press(page, 'Ship Large green')
    await power(page, 'Sacrifice')
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    await expect(prompt(page)).toHaveText('3 green actions: choose a ship End turn')

    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    await settle(page)
    await expect(prompt(page)).toContainText('Choose a ship')
})

test('history shows no choices, and a tap there chooses nothing', async ({ page }) => {
    await openScenario(page, 'Every power')
    await press(page, 'Ship Large green')
    await power(page, 'Build')
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)

    await page.evaluate(() => window.hwSession.history.goToPreviousAction())
    await settle(page)
    expect(await marks(page)).toMatchObject({ ships: 0, targets: 0, badges: 0 })
    expect(await page.locator('svg.hw-board .hit').count()).toBe(0)
    await expect(prompt(page)).toHaveText('The game begins')
    await page.locator('svg.hw-board').dispatchEvent('click')
    expect(await page.evaluate(() => window.hwSession.selectedShip)).toBeUndefined()

    await page.evaluate(() => window.hwSession.history.goToEnd())
    await settle(page)
    expect((await marks(page)).ships).toBeGreaterThan(0)
})

test('the board views turn and tilt mid-game without losing a piece', async ({ page }) => {
    await openScenario(page, 'Middle game')
    const pieces = await page.locator('svg.hw-board .pyramid').count()
    expect(pieces).toBeGreaterThan(0)
    for (const toggle of ['Top-down view', 'Map turned 45°', 'Far side']) {
        await view(page, toggle)
        await settle(page)
        expect(await page.locator('svg.hw-board .pyramid').count()).toBe(pieces)
        await view(page, toggle)
        await settle(page)
    }
    expect(await page.locator('svg.hw-board .pyramid').count()).toBe(pieces)
})

test('on a phone the board stays put through every prompt', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openScenario(page, 'Every power')
    const top = () =>
        page.evaluate(() => document.querySelector('svg.hw-board')?.getBoundingClientRect().top)
    const start = await top()
    await press(page, 'Ship Large green')
    expect(await top()).toBe(start)
    for (const choice of ['Move', 'Trade', 'Capture']) {
        await power(page, choice)
        expect(await top(), choice).toBe(start)
        await press(page, 'Ship Large green')
        expect(await top(), `${choice} let go`).toBe(start)
    }
    await power(page, 'Sacrifice')
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    expect(await top()).toBe(start)
})

test('on a phone held sideways the side column folds to a rail, and opens at a tab', async ({
    page
}) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await openScenario(page, 'Middle game')
    const fold = page.getByRole('button', { name: 'Show side panel' })
    await expect(fold).toBeVisible()
    // The game column starts past the rail, not past a 320 px column.
    const column = await page.locator('.game-column').boundingBox()
    expect(column?.x).toBeLessThan(100)
    await page.getByRole('button', { name: 'History', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Hide side panel' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'History' })).toHaveAttribute(
        'aria-selected',
        'true'
    )
    // Held upright again, the column is back as on any phone.
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByRole('button', { name: /side panel/ })).toHaveCount(0)
})

test("the views sit in one menu in the board's top right corner", async ({ page }) => {
    await openScenario(page, 'Middle game')
    const chip = page.getByRole('button', { name: 'View options', exact: true })
    const chipBox = await chip.boundingBox()
    const surface = await page.locator('.scaling-surface').first().boundingBox()
    if (chipBox === null || surface === null) throw Error('The board and its chip are drawn')
    expect(chipBox.y - surface.y).toBeLessThan(6)
    expect(surface.x + surface.width - (chipBox.x + chipBox.width)).toBeLessThan(2)
    await expect(page.getByRole('menuitemcheckbox')).toHaveCount(0)
    // Open, it stays open while a view is switched, and shows it on.
    await view(page, 'Far side')
    await expect(page.getByRole('menuitemcheckbox', { name: 'Far side' })).toHaveAttribute(
        'aria-checked',
        'true'
    )
    await expect(page.getByRole('menuitemcheckbox')).toHaveCount(3)
    // A press anywhere else shuts it, and Escape does.
    await page.mouse.click(surface.x + 20, surface.y + surface.height - 20)
    await expect(page.getByRole('menuitemcheckbox')).toHaveCount(0)
    await chip.click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menuitemcheckbox')).toHaveCount(0)
})

test('in full screen, Escape shuts the views menu first, then leaves full screen', async ({
    page
}) => {
    await openScenario(page, 'Middle game')
    await page.getByRole('button', { name: 'Enter full screen' }).click()
    const fullScreen = page.locator('dialog.full-screen')
    await expect(fullScreen).toHaveCount(1)
    await page.getByRole('button', { name: 'View options', exact: true }).click()
    await expect(page.getByRole('menuitemcheckbox')).toHaveCount(3)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menuitemcheckbox')).toHaveCount(0)
    await expect(fullScreen).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(fullScreen).toHaveCount(0)
})

for (const [width, height] of [
    [568, 320],
    [600, 540]
] as const) {
    test.describe(`a narrow screen held sideways, ${width} × ${height}`, () => {
        test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

        test('leaves the small player cards out, the board taking the height', async ({ page }) => {
            await openScenario(page, 'Middle game')
            await expect(page.locator('.strip')).toHaveCount(0)
        })
    })
}

test.describe('a phone held upright', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    test("opens on the game, a player's small card turning to the players", async ({ page }) => {
        await openScenario(page, 'Middle game')
        await page.getByRole('tab', { name: 'History' }).dispatchEvent('click')
        const panel = page.locator('.side-column')
        const left = async () => (await panel.boundingBox())?.x ?? NaN
        expect(await left()).toBeLessThan(0)
        await page.getByRole('button', { name: /^Alice: .*Show the players$/ }).click()
        await expect.poll(left).toBeGreaterThanOrEqual(0)
        const box = await panel.boundingBox()
        expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(390)
        await expect(page.getByRole('tab', { name: 'Players' })).toHaveAttribute(
            'aria-selected',
            'true'
        )
    })
})
