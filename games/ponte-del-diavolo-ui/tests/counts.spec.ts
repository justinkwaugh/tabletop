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

// A switch of view (an admin's privileged view, say) publishes at once mid-presentation; the
// presenter still sends the rest of the presentation it left, which no animator may play. The
// spec switches to the same view, so the state published is the live one.
test('a switch of view mid-replay leaves the counts at the totals it publishes', async ({
    page
}) => {
    await openScenario(page, 'Scoring chances')
    await press(page, 'place a tile on E2')
    await settle(page)
    await page.evaluate(() => window.ponteSession.placeTile([...window.ponteSession.placeable][0]))
    await settle(page)
    const live = await page.evaluate(() =>
        [...document.querySelectorAll('.points')].map((node) => node.textContent)
    )
    await page.evaluate(async () => {
        const session = window.ponteSession
        const [first, last] = session.actions.slice(-2).map(({ index }) => index ?? -1)
        const replay = session.history.replayRange(first, last)
        const start = performance.now()
        while (session.presentingState === undefined && performance.now() - start < 3000) {
            await new Promise((resolve) => setTimeout(resolve, 5))
        }
        await new Promise((resolve) => setTimeout(resolve, 100))
        const counts = [...document.querySelectorAll('.points')]
        window.written = counts.map(() => [])
        counts.forEach((node, i) =>
            new MutationObserver(() => window.written[i].push(node.textContent ?? '')).observe(
                node,
                { characterData: true, childList: true, subtree: true }
            )
        )
        // The presenter is the session's own; the spec reaches in to switch the view.
        Reflect.get(session, 'presenter').publishNow('view-switch', () => {})
        await replay
    })
    await settle(page)
    // The replay goes on after the switch, through states whose totals are the live ones.
    const written = await page.evaluate(() => window.written)
    written.forEach((values, i) => {
        for (const value of values) expect(value, values.join(' ')).toBe(live[i])
    })
})

// The cards are built afresh as the Players tab opens; a replay playing then still shows the
// counts it has reached, not the totals of the state it froze. The tab opens during the replay's
// scoring step (its first tile) or its last; the counts are read through the last.
for (const during of ['first', 'last'] as const) {
    test(`the Players tab opened during a replay's ${during} step shows the counts it has reached`, async ({
        page
    }) => {
        await openScenario(page, 'Scoring chances')
        await press(page, 'place a tile on E2')
        await settle(page)
        await page.evaluate(() =>
            window.ponteSession.placeTile([...window.ponteSession.placeable][0])
        )
        await settle(page)
        const live = await page.evaluate(() =>
            [...document.querySelectorAll('.points')].map((node) => node.textContent)
        )
        await page.getByRole('tab', { name: 'History' }).click()
        const seen = await page.evaluate(async (during) => {
            const session = window.ponteSession
            const [first, last] = session.actions.slice(-2).map(({ index }) => index ?? -1)
            const opening = during === 'first' ? first : last
            const heard = new Set<number | undefined>()
            const hear = async ({ action }: { action?: { index?: number } }) => {
                heard.add(action?.index)
            }
            session.addGameStateChangeListener(hear)
            const replay = session.history.replayRange(first, last)
            let done = false
            void replay.then(() => (done = true))
            while (!heard.has(opening) && !done) {
                await new Promise((resolve) => setTimeout(resolve, 5))
            }
            // Into the step, before it ends.
            if (during === 'first') await new Promise((resolve) => setTimeout(resolve, 120))
            const players = [...document.querySelectorAll<HTMLElement>('[role=tab]')].find((tab) =>
                tab.textContent?.includes('Players')
            )
            players?.click()
            const samples: string[][] = []
            while (!done) {
                await new Promise((resolve) => setTimeout(resolve, 20))
                const counts = [...document.querySelectorAll('.points')]
                if (heard.has(last) && counts.length > 0) {
                    samples.push(counts.map((node) => node.textContent ?? ''))
                }
            }
            session.removeGameStateChangeListener(hear)
            return { reachedLast: heard.has(last), samples }
        }, during)
        expect(seen.reachedLast).toBe(true)
        expect(seen.samples.length).toBeGreaterThan(0)
        for (const sample of seen.samples) expect(sample).toEqual(live)
    })
}
