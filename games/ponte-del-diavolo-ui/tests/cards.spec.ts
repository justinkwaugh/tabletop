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

// The cards are built afresh as the Players tab opens; a swap trading the colours then sweeps on
// across the new cards from where it is. Its playing water lines cross over, so between them they
// stand at one line's strength in every frame, and the old colour on top is always being wiped.
test('the Players tab reopened mid-swap sweeps on across the new cards', async ({ page }) => {
    await openScenario(page, 'Swap')
    const seen = await page.evaluate(async () => {
        const session = window.ponteSession
        const tab = (name: string) =>
            [...document.querySelectorAll<HTMLElement>('[role=tab]')]
                .find((node) => node.textContent?.includes(name))
                ?.click()
        let ended = false
        const hear = async ({
            animationContext
        }: {
            animationContext: { afterAnimations(f: () => void): void }
        }) => {
            animationContext.afterAnimations(() => (ended = true))
        }
        session.addGameStateChangeListener(hear)
        const start = performance.now()
        void session.swapColors()
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
        while (performance.now() - start < 80) await frame()
        tab('History')
        while (performance.now() - start < 145) await frame()
        tab('Players')
        const samples: { lines: number; unwiped: number }[] = []
        while (!ended && performance.now() - start < 3000) {
            await frame()
            const lines = [...document.querySelectorAll<HTMLElement>('.tray .playing')]
            const old = [...document.querySelectorAll<HTMLElement>('.tray .band[aria-hidden=true]')]
            if (old.length === 0) continue
            samples.push({
                lines: lines.reduce((sum, line) => sum + Number(getComputedStyle(line).opacity), 0),
                unwiped: old.filter((band) => getComputedStyle(band).clipPath === 'none').length
            })
        }
        session.removeGameStateChangeListener(hear)
        return { ended, samples }
    })
    expect(seen.ended).toBe(true)
    expect(seen.samples.length).toBeGreaterThan(0)
    for (const { lines, unwiped } of seen.samples) {
        expect(unwiped).toBe(0)
        expect(lines).toBeGreaterThan(0.9)
        expect(lines).toBeLessThan(1.1)
    }
})

// What the trade left written on the cards' bands, islands and water lines once it is over.
function leftOnCards(page: Page) {
    return page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.tray .stack > *')]
            .map((node) => node.style.opacity + node.style.clipPath)
            .filter((written) => written !== '')
    )
}

// A switch of view publishes the state as it is part way through a swap: the trade stops, and the
// playing water line stands at full strength, not where the trade had left it.
test('a switch of view mid-swap leaves the playing water line whole', async ({ page }) => {
    await openScenario(page, 'Swap')
    await page.evaluate(async () => {
        const swap = window.ponteSession.swapColors()
        await new Promise((resolve) => setTimeout(resolve, 200))
        Reflect.get(window.ponteSession, 'presenter').publishNow('view-switch', () => {})
        await swap
    })
    await settle(page)
    expect(await leftOnCards(page)).toEqual([])
    await expect(page.locator('.tray .playing')).toHaveCSS('opacity', '1')
})

// A history jump back over the swap and a turn trades the colours in 0.18 s as the tiles sink.
// Begun from the History tab, no card is there as it starts; the Players tab opened while it plays
// builds the cards, which sweep on from where the trade stands to the old colours.
test('the Players tab opened during a history jump over the swap sweeps the new cards', async ({
    page
}) => {
    await openScenario(page, 'Swap')
    await page.evaluate(() => window.ponteSession.swapColors())
    await settle(page)
    await press(page, 'place a tile on C3')
    await settle(page)
    await page.evaluate(() => window.ponteSession.placeTile([...window.ponteSession.placeable][0]))
    await settle(page)
    await page.getByRole('tab', { name: 'History' }).click()
    const seen = await page.evaluate(async (): Promise<{ ended: boolean; wiped: number[] }> => {
        const session = window.ponteSession
        const swap = session.actions.find((action) => action.type === 'swapColors')
        if (swap?.index === undefined) return { ended: false, wiped: [] }
        let started = false
        let ended = false
        const hear = async ({
            animationContext
        }: {
            animationContext: { afterAnimations(f: () => void): void }
        }) => {
            started = true
            animationContext.afterAnimations(() => (ended = true))
        }
        session.addGameStateChangeListener(hear)
        const jump = session.history.goToBeforeAction(swap.index, swap.id)
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
        while (!started) await frame()
        const start = performance.now()
        while (performance.now() - start < 60) await frame()
        ;[...document.querySelectorAll<HTMLElement>('[role=tab]')]
            .find((node) => node.textContent?.includes('Players'))
            ?.click()
        // How far each frame has wiped the old colours off, at the least wiped card.
        const wiped: number[] = []
        while (!ended && performance.now() - start < 3000) {
            await frame()
            const old = [...document.querySelectorAll<HTMLElement>('.tray .band[aria-hidden=true]')]
            if (old.length === 0) continue
            wiped.push(
                Math.min(
                    ...old.map((band) =>
                        Math.max(
                            ...(getComputedStyle(band).clipPath.match(/[\d.]+/g) ?? ['0']).map(
                                Number
                            )
                        )
                    )
                )
            )
        }
        await jump
        session.removeGameStateChangeListener(hear)
        return { ended, wiped }
    })
    expect(seen.ended).toBe(true)
    expect(seen.wiped.length, seen.wiped.join(' ')).toBeGreaterThan(1)
    expect(seen.wiped.at(-1) ?? 0, seen.wiped.join(' ')).toBeGreaterThan(seen.wiped[0] ?? 0)
    expect(seen.wiped.at(-1) ?? 0, seen.wiped.join(' ')).toBeGreaterThan(50)
    await settle(page)
    expect(await leftOnCards(page)).toEqual([])
})
