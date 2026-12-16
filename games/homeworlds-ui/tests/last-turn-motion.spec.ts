import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    openScenario,
    power,
    press,
    settle,
    watchErrors
} from './harness.js'

// With motion, the last turn's marks wait for every step to land: an action, a history step, and
// each step of a replay. They never show part way, nor between a replay's steps.

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

// Records how many last-turn marks the star map draws after each change to it, from now until
// `seenMarks`, leaving out a count the same as the one before.
function watchMarks(page: Page) {
    return page.evaluate(() => {
        const board = document.querySelector('svg.hw-board')
        if (board === null) throw Error('The star map is drawn')
        const count = () =>
            board.querySelectorAll('.last-ship, .last-route.core, .last-blast').length
        const seen = [count()]
        Reflect.set(window, 'seenMarks', seen)
        Reflect.get(window, 'markWatch')?.disconnect()
        const watch = new MutationObserver(() => {
            const now = count()
            if (now !== seen.at(-1)) seen.push(now)
        })
        watch.observe(board, { childList: true, subtree: true })
        Reflect.set(window, 'markWatch', watch)
    })
}

function seenMarks(page: Page): Promise<number[]> {
    return page.evaluate(() => {
        Reflect.get(window, 'markWatch')?.disconnect()
        return Reflect.get(window, 'seenMarks')
    })
}

// The harness seats Alice, so Bob's ships are named as hers to her.
async function build(page: Page, ship: string) {
    const before = await actionCount(page)
    await press(page, ship)
    await power(page, 'Build')
    await expect.poll(() => actionCount(page)).toBe(before + 1)
    await settle(page)
}

test('marks wait for an action, a history step and a replay to land', async ({ page }) => {
    await openScenario(page, 'Every power')
    await build(page, 'Ship Large green')

    // Alice's build is marked; Bob's build replaces it once it lands.
    await watchMarks(page)
    await build(page, 'Ship Large green enemy')
    expect(await seenMarks(page)).toEqual([1, 0, 1])

    for (const step of ['goToPreviousAction', 'goToEnd'] as const) {
        await watchMarks(page)
        await page.evaluate((step) => void window.hwSession.history[step](), step)
        await settle(page)
        expect(await seenMarks(page), step).toEqual([1, 0, 1])
    }

    // Replaying Bob's turn shows the board from before it, where Alice's build is marked, but
    // never its mark: nothing is marked until the replay lands.
    await page.getByText('History', { exact: true }).first().click()
    await watchMarks(page)
    await page.locator('button.entry.replayable').first().click()
    await expect(page.locator('button.entry.replaying')).toHaveCount(1)
    await expect(page.locator('button.entry.replaying')).toHaveCount(0, { timeout: 10_000 })
    await settle(page)
    expect(await seenMarks(page)).toEqual([1, 0, 1])
})

test('a replay of a turn of several steps never shows the turn before it', async ({ page }) => {
    await openScenario(page, 'Every power')
    await build(page, 'Ship Large green')

    // Bob sacrifices his Small red with nothing to capture, and ends his turn: nothing to mark.
    await press(page, 'Ship Small red enemy')
    await power(page, 'Sacrifice')
    await expect.poll(() => actionCount(page)).toBe(2)
    await settle(page)
    await page.getByRole('button', { name: 'End turn', exact: true }).click()
    await expect.poll(() => actionCount(page)).toBe(3)
    await settle(page)

    // Each step of the replay shows the board from before it, where Alice's build was the last
    // turn, but each step's marks wait for it to land, so hers never show.
    await page.getByText('History', { exact: true }).first().click()
    await watchMarks(page)
    await page.locator('button.entry.replayable').first().click()
    await expect(page.locator('button.entry.replaying')).toHaveCount(1)
    await expect(page.locator('button.entry.replaying')).toHaveCount(0, { timeout: 10_000 })
    await settle(page)
    expect(await seenMarks(page)).toEqual([0])
})
