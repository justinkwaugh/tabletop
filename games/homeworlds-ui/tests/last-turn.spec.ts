import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    openScenario,
    power,
    press,
    settle,
    undoButton,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

function lastTurnMarks(page: Page) {
    return page.evaluate(() => {
        const marked = (selector: string) =>
            [...document.querySelectorAll<SVGElement>(`svg.hw-board ${selector}`)].map((node) =>
                node.style.getPropertyValue('--last')
            )
        return {
            ships: marked('.last-ship'),
            routes: document.querySelectorAll('svg.hw-board .last-route.core').length,
            blasts: marked('.last-blast')
        }
    })
}

const GREEN = '#36d45e'
const YELLOW = '#ffd52a'
const RED = '#ff4a3d'

test('a turn is marked once it ends, the lane its ship took too', async ({ page }) => {
    await openScenario(page, 'Sacrifice')
    expect(await lastTurnMarks(page)).toEqual({ ships: [], routes: 0, blasts: [] })

    await press(page, 'Ship Large yellow')
    await power(page, 'Sacrifice')
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    // A ship with only the sacrifice's power to use has it chosen with the ship. The Small blue
    // leaves the Small red behind, so its system stays and so does the lane.
    await press(page, 'Ship Small blue')
    await press(page, /^Move to system /)
    await expect.poll(() => actionCount(page)).toBe(2)
    await settle(page)
    expect(await lastTurnMarks(page)).toEqual({ ships: [], routes: 0, blasts: [] })

    await page.getByRole('button', { name: 'End turn', exact: true }).click()
    await expect.poll(() => actionCount(page)).toBe(3)
    await settle(page)
    expect(await lastTurnMarks(page)).toEqual({ ships: [YELLOW], routes: 1, blasts: [] })

    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(2)
    await settle(page)
    expect(await lastTurnMarks(page)).toEqual({ ships: [], routes: 0, blasts: [] })
})

test("the other player's turn stays marked through yours, and follows history", async ({
    page
}) => {
    await openScenario(page, 'Every power')
    await press(page, 'Ship Large green')
    await power(page, 'Build')
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    expect((await lastTurnMarks(page)).ships).toEqual([GREEN])

    await page.evaluate(() => window.hwSession.history.goToPreviousAction())
    await settle(page)
    expect((await lastTurnMarks(page)).ships).toEqual([])
    await page.evaluate(() => window.hwSession.history.goToEnd())
    await settle(page)
    expect((await lastTurnMarks(page)).ships).toEqual([GREEN])
})

test('a catastrophe rings the system it left standing, once the turn ends', async ({ page }) => {
    await openScenario(page, 'Home catastrophe')
    await press(page, /^Blow up green in system /)
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    expect(await lastTurnMarks(page)).toEqual({ ships: [], routes: 0, blasts: [] })

    await press(page, 'Ship Small yellow')
    await power(page, 'Move')
    await press(page, /^Move to system /)
    await expect.poll(() => actionCount(page)).toBe(2)
    await settle(page)
    expect(await lastTurnMarks(page)).toEqual({ ships: [YELLOW], routes: 0, blasts: [GREEN] })
})

test('a capture marks the ship taken in red', async ({ page }) => {
    await openScenario(page, 'Every power')
    await press(page, 'Ship Large green')
    await power(page, 'Capture')
    await press(page, /^Capture /)
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    expect((await lastTurnMarks(page)).ships).toEqual([RED])
})
