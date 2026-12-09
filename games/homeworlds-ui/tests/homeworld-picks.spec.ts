import { expect, test, type Page } from '@playwright/test'
import { createGame, expectNoErrors, press, settle, undoButton, watchErrors } from './harness.js'

// Each piece picked for the homeworld being built flies from the Bank to its home, and back as
// Undo takes it back. Sampled frame by frame on a paused clock: some piece is part way, its body
// moved off its spot, while the pick plays, and every piece is on its spot once it has.

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

// The pieces whose bodies stand off their spots.
function offSpot(page: Page) {
    return page.evaluate(
        () =>
            [...document.querySelectorAll('svg.hw-board g:has(> g.pyramid)')].filter((body) => {
                const at = body.getAttribute('transform')?.match(/translate\(([^)]*)\)/)
                return at?.[1]?.split(/[ ,]+/).some((value) => Math.abs(Number(value)) > 0.5)
            }).length
    )
}

async function expectFlight(page: Page, pick: () => Promise<unknown>) {
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500))
    await page.clock.runFor(20)
    await pick()
    let flying = 0
    for (let i = 0; i < 40; i++) {
        await page.clock.runFor(40)
        flying = Math.max(flying, await offSpot(page))
    }
    await page.clock.resume()
    expect(flying).toBeGreaterThan(0)
    expect(await offSpot(page)).toBe(0)
}

test('the pieces picked for a homeworld fly from the Bank, and back on Undo', async ({ page }) => {
    await page.clock.install()
    await createGame(page)
    await expectFlight(page, () => press(page, 'Bank Large red'))
    await expectFlight(page, () => press(page, 'Bank Small blue'))
    await expectFlight(page, () => press(page, 'Bank Large yellow'))
    await expectFlight(page, () => undoButton(page).click())
    await page.clock.resume()
    await press(page, 'Bank Large green')
    await page.getByRole('button', { name: 'Build homeworld', exact: true }).click()
    await expect.poll(() => page.evaluate(() => window.hwSession.gameState.actionCount)).toBe(1)
})

// The ship picked last lands in front of the homeworld's stars, which move over for it: drawn after
// them in flight, as it comes down among the pieces standing still, and once the pick has played.
test('a homeworld ship lands in front of its stars', async ({ page }) => {
    await page.clock.install()
    await createGame(page)
    await press(page, 'Bank Large yellow')
    await press(page, 'Bank Small blue')
    await settle(page)
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500))
    await page.clock.runFor(20)
    await press(page, 'Bank Large green')
    const frames: { inFront: boolean; landing: boolean }[] = []
    for (let i = 0; i < 40; i++) {
        await page.clock.runFor(20)
        frames.push(
            await page.evaluate(() => {
                const home = window.hwSession.shownSystems.find(
                    (system) => system.homeworldOf !== undefined && system.ships.length > 0
                )
                const [ship] = home?.ships ?? []
                if (home === undefined || ship === undefined) throw Error('The ship is picked')
                const drawn = (piece: number) => {
                    const node = document.querySelector(`svg.hw-board g[data-piece="${piece}"]`)
                    if (node === null) throw Error(`Piece ${piece} is drawn`)
                    return node
                }
                const shipNode = drawn(ship.piece)
                const follows = (node: Element) =>
                    (node.compareDocumentPosition(shipNode) & Node.DOCUMENT_POSITION_FOLLOWING) !==
                    0
                // The Bank's counts are drawn between the pieces standing still and those in flight.
                const counts = document.querySelector('svg.hw-board .stack-count')?.parentElement
                if (!counts) throw Error('The Bank shows its counts')
                const at = shipNode.firstElementChild
                    ?.getAttribute('transform')
                    ?.match(/translate\(([^)]*)\)/)
                const offSpot = at?.[1]
                    ?.split(/[ ,]+/)
                    .some((value) => Math.abs(Number(value)) > 0.5)
                return {
                    inFront: home.stars.every((star) => follows(drawn(star))),
                    landing: !follows(counts) && offSpot === true
                }
            })
        )
    }
    await page.clock.resume()
    expect(frames.filter((frame) => !frame.inFront)).toEqual([])
    // Sampled while the ship, come down among the pieces standing still, was still on its way.
    expect(frames.filter((frame) => frame.landing).length).toBeGreaterThan(0)
})
