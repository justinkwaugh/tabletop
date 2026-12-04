import { expect, test, type Page } from '@playwright/test'
import { expectNoErrors, openScenario, press, settle, watchErrors } from './harness.js'

// The cards follow each step of a presentation of several actions, as the published state stays
// as it was until the last has played, and show the state as it is once one is published, a
// silent history swap included.

declare global {
    interface Window {
        shown: string[]
    }
}

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

// Each card's colour, whether it plays, and its label, as one line per change.
async function record(page: Page) {
    await page.evaluate(() => {
        const snapshot = () =>
            [...document.querySelectorAll('.tray')]
                .map((tray) => {
                    const band = tray.querySelector('.band')
                    const color = band?.classList.contains('red') ? 'red' : 'white'
                    const playing = tray.querySelector('.playing') ? '*' : ''
                    const label = band?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
                    return `${color}${playing} ${label}`
                })
                .join(' | ')
        window.shown = [snapshot()]
        new MutationObserver(() => {
            const now = snapshot()
            if (window.shown.at(-1) !== now) window.shown.push(now)
        }).observe(document.body, {
            subtree: true,
            childList: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['class']
        })
    })
}

async function replayLast(page: Page, count: number) {
    await page.evaluate(async (count) => {
        const indices = window.ponteSession.actions.slice(-count).map(({ index }) => index ?? -1)
        await window.ponteSession.history.replayRange(indices[0], indices.at(-1)!)
    }, count)
    await settle(page)
}

test("a replayed swap keeps the cards' new colours through the next tile", async ({ page }) => {
    await openScenario(page, 'Swap')
    await page.evaluate(() => void window.ponteSession.swapColors())
    await settle(page)
    await press(page, 'place a tile on C3')
    await settle(page)
    await record(page)
    await replayLast(page, 2)
    const shown = await page.evaluate(() => window.shown)
    // The replay goes back to before the swap, then the colours trade and stay traded.
    const before = shown[1]
    expect(shown.slice(2), shown.join('\n')).not.toContain(before)
    expect(shown.at(-1)).toBe(shown[0])
})

// Places a tile on the first square open to the player to move.
async function placeAny(page: Page) {
    await page.evaluate(() => window.ponteSession.placeTile([...window.ponteSession.placeable][0]))
    await settle(page)
}

// Bob's turn leaves Alice no move: she passes at once, within his second tile's step, and Bob
// plays his last turn.
async function forcePass(page: Page) {
    await openScenario(page, 'Forced pass')
    await placeAny(page)
    await placeAny(page)
    await expect(page.locator('.tray').getByText('Passed')).toBeVisible()
}

test('a replayed pass keeps PASSED and LAST TURN through the next tile', async ({ page }) => {
    await forcePass(page)
    await placeAny(page)
    await record(page)
    await replayLast(page, 3)
    const shown = await page.evaluate(() => window.shown)
    // The replay goes back to before the pass, and it shows again from the tile that forces it.
    const back = shown.findIndex((line) => !line.includes('Passed'))
    const passed = shown.findIndex((line, i) => i > back && line.includes('Passed'))
    expect(back, shown.join('\n')).toBeGreaterThan(0)
    expect(passed, shown.join('\n')).toBeGreaterThan(back)
    for (const line of shown.slice(passed)) expect(line, shown.join('\n')).toContain('Passed')
})

test('replaying the pass from an earlier position goes back to that position without it', async ({
    page
}) => {
    await forcePass(page)
    // Back to Bob's first tile, before the second forced the pass, then replay the second.
    await page.evaluate(() => window.ponteSession.history.goToPreviousAction())
    await settle(page)
    await expect(page.locator('.tray').getByText('Passed')).toHaveCount(0)
    await record(page)
    await page.evaluate(() => window.ponteSession.history.replayRange(1, 1))
    await settle(page)
    const shown = await page.evaluate(() => window.shown)
    expect(
        shown.some((line) => line.includes('Passed')),
        shown.join('\n')
    ).toBe(true)
    expect(shown.at(-1), shown.join('\n')).toBe(shown[0])
})
