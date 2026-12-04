import { expect, test, type Page } from '@playwright/test'
import { expectNoErrors, openScenario, press, settle, watchErrors } from './harness.js'

// A card's points count one way to their new total and stay there: no writer puts back the total
// a step started from, or a total ahead of the count. Every value written in the counts is kept.

declare global {
    interface Window {
        written: string[][]
    }
}

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

async function record(page: Page) {
    await page.evaluate(() => {
        const counts = [...document.querySelectorAll('.points')]
        window.written = counts.map((node) => [node.textContent ?? ''])
        counts.forEach((node, i) =>
            new MutationObserver(() => window.written[i].push(node.textContent ?? '')).observe(
                node,
                { characterData: true, childList: true, subtree: true }
            )
        )
    })
}

// `skip` leaves out the values written before the count, such as a replay's return to its start.
async function expectCounted(page: Page, direction: 1 | -1, skip = 0) {
    await settle(page)
    const written = await page.evaluate(() => window.written)
    const published = await page.evaluate(() =>
        window.ponteSession.gameState.players.map(
            ({ playerId }) => window.ponteSession.gameState.standing(playerId).points
        )
    )
    expect(written.some((values) => new Set(values).size > 1)).toBe(true)
    written.forEach((values, i) => {
        const numbers = values.slice(skip).map(Number)
        numbers.slice(1).forEach((value, k) => {
            expect(direction * (value - numbers[k]), values.join(' ')).toBeGreaterThanOrEqual(0)
        })
        expect(numbers.at(-1)).toBe(published[i])
    })
}

test("a scoring tile counts up and its Undo counts back, each to the state's totals", async ({
    page
}) => {
    await openScenario(page, 'Scoring chances')
    await record(page)
    await press(page, 'place a tile on E2')
    await expectCounted(page, 1)
    await record(page)
    await page.evaluate(() => void window.ponteSession.undo())
    await expectCounted(page, -1)
})

test("a scoring bridge counts up and its Undo counts back, each to the state's totals", async ({
    page
}) => {
    await openScenario(page, 'Scoring chances')
    await record(page)
    await press(page, 'build a bridge from B4')
    await press(page, 'bridge to D4')
    await expectCounted(page, 1)
    await record(page)
    await page.evaluate(() => void window.ponteSession.undo())
    await expectCounted(page, -1)
})

test("a replayed turn counts its first tile's points and keeps them through the second", async ({
    page
}) => {
    await openScenario(page, 'Scoring chances')
    await press(page, 'place a tile on E2')
    await settle(page)
    await page.evaluate(() => window.ponteSession.placeTile([...window.ponteSession.placeable][0]))
    await settle(page)
    await record(page)
    await page.evaluate(async () => {
        const [first, last] = window.ponteSession.actions.slice(-2).map(({ index }) => index ?? -1)
        await window.ponteSession.history.replayRange(first, last)
    })
    await expectCounted(page, 1, 1)
})
