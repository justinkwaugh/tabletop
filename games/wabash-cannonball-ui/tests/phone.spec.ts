import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    actionArea,
    createGame,
    expectNoSidewaysScroll,
    failOnPageErrors,
    map,
    openChicagoTurn,
    openScenario,
    playOpeningsByHand,
    press,
    session,
    table,
    tracks
} from './table.js'

failOnPageErrors()

// The part of the screen the game column shows, so a control counts as reachable only when it is
// on screen without scrolling the board away.
async function expectOnScreen(page: Page, target: Locator) {
    await expect(target).toBeInViewport({ ratio: 1 })
    await expectNoSidewaysScroll(page)
}

// The costliest ring the player can tap where it is: wholly inside the map's frame on screen.
// Building on the costliest hex reaches timber, a mine or a city, which may then be developed.
async function ringInView(page: Page): Promise<Locator> {
    const frame = await table(page).locator('.board-frame').boundingBox()
    const rings = await map(page).locator('g.ring').all()
    let best: { ring: Locator; cost: number } | undefined
    for (const ring of rings) {
        const box = await ring.boundingBox()
        const cost = Number(
            /\$(\d+)$/.exec((await ring.getAttribute('aria-label')) ?? '')?.[1] ?? 0
        )
        if (
            frame &&
            box &&
            box.x >= frame.x &&
            box.y >= frame.y &&
            box.x + box.width <= frame.x + frame.width &&
            box.y + box.height <= frame.y + frame.height &&
            (!best || cost > best.cost)
        ) {
            best = { ring, cost }
        }
    }
    if (!best) throw Error('No ring is in view on the map')
    return best.ring
}

// Taps the costliest ring in view once it and the panel's button are both on screen together, so
// the tap needs no scroll: a tap scrolls its target into view, which would hide a map below the
// fold.
async function tapRing(page: Page, panelButton: Locator) {
    const ring = await ringInView(page)
    await expect(ring).toBeInViewport({ ratio: 1 })
    await expectOnScreen(page, panelButton)
    await press(page, ring)
}

async function chooseDecision(page: Page, name: string) {
    const button = actionArea(page).locator('button.decision', { hasText: name })
    await expectOnScreen(page, button)
    await press(page, button)
}

// Bids or passes until the auction under way is settled, every press made on screen.
async function finishAuction(page: Page) {
    for (let step = 0; step < 20; step++) {
        if (!(await session(page, (s) => s.gameState.machineState === 'ShareBidding'))) return
        const pass = actionArea(page).getByRole('button', { name: 'Pass', exact: true })
        await expectOnScreen(page, pass)
        await press(page, pass)
    }
    throw Error('The auction did not finish')
}

function count(page: Page, what: 'track' | 'developed') {
    return session(
        page,
        (s) =>
            s.gameState.railroads.reduce((sum, railroad) => sum + railroad.track.length, 0) * 1000 +
            s.gameState.developed.length
    ).then((value) => (what === 'track' ? Math.floor(value / 1000) : value % 1000))
}

test('a full turn of each Decision is playable at 390 × 844, every control on screen', async ({
    page
}) => {
    test.setTimeout(120_000)
    await createGame(page)
    await expectOnScreen(page, actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ }))
    await playOpeningsByHand(page)

    // Expansion: a railroad chosen, then rings tapped until the Expansion ends itself.
    await chooseDecision(page, 'Expansion')
    const railroad = actionArea(page).locator('button.railroad').first()
    await expectOnScreen(page, railroad)
    await press(page, railroad)
    const built = await count(page, 'track')
    for (let track = 0; track < 3; track++) {
        if (!(await session(page, (s) => s.expanding))) break
        await tapRing(page, actionArea(page).getByRole('button', { name: 'End expansion' }))
        expect(await count(page, 'track')).toBe(built + track + 1)
    }
    if (await session(page, (s) => s.expanding)) {
        await press(page, actionArea(page).getByRole('button', { name: 'End expansion' }))
    }
    await expect(actionArea(page)).toContainText('Choose a Decision')

    // Development: a ring tapped on the map, with the panel still on screen.
    await chooseDecision(page, 'Development')
    const developed = await count(page, 'developed')
    await tapRing(page, actionArea(page).getByRole('button', { name: 'Develop nothing' }))
    expect(await count(page, 'developed')).toBe(developed + 1)
    await expect(actionArea(page)).toContainText('Choose a Decision')

    // Capitalization: a share offered from the panel, then its auction.
    await chooseDecision(page, 'Capitalization')
    const offer = actionArea(page).locator('button.offer').first()
    await expectOnScreen(page, offer)
    await press(page, offer)
    expect(await session(page, (s) => s.gameState.shareAuction?.kind)).toBe('Capitalization')
    await expectOnScreen(page, actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ }))
    await finishAuction(page)
    await expect(actionArea(page)).toContainText('Choose a Decision')
})

test('opens on the game column with the sidebar a swipe away, nothing scrolling sideways', async ({
    page
}) => {
    await createGame(page)
    await expectNoSidewaysScroll(page)
    await expect(table(page).getByRole('tab', { name: 'Players' })).not.toBeInViewport()
    await expect(actionArea(page)).toBeInViewport()
    await expect(table(page).locator('.board-frame')).toBeInViewport()
})

test('the map is drawn as one surface at its displayed size', async ({ page }) => {
    await createGame(page)
    await expect(map(page)).toHaveCount(1)
    // At rest the wrapper lays the map out at the scale it shows, so no transform scales it.
    await expect
        .poll(() =>
            map(page).evaluate((svg) => {
                let scale = 1
                for (let node = svg.parentElement; node; node = node.parentElement) {
                    const transform = getComputedStyle(node).transform
                    if (transform !== 'none') scale *= new DOMMatrix(transform).a
                    if (node.matches('.board-frame')) break
                }
                return Math.abs(scale - 1) < 0.02
            })
        )
        .toBe(true)
})

// Six seats, one with a 16-letter name and one hyphenated, as long as names come.
const LONG_NAME = 'Danadanadanadana'
const LONG_SEATS = ['Dana', 'Annabelle-Rhys', LONG_NAME, 'Tovah', 'Imre', 'Bea']

// Every seat name in the game column stays inside its box: an auction chip's name inside the
// chip, on one line, clipped with an ellipsis when it is too long; each chip inside the row of
// chips; a name in a line of text inside that line's box. The whole name stays in the chip's text.
async function expectSeatNamesInside(page: Page) {
    await createGame(page, LONG_SEATS)
    const chips = actionArea(page).locator('.seat')
    await expect(chips).toHaveCount(LONG_SEATS.length)
    const spills = await table(page)
        .locator('.game-column')
        .evaluate((column) => {
            const found: string[] = []
            const boxOf = (element: Element) => {
                let box = element.parentElement
                while (box && getComputedStyle(box).display.startsWith('inline')) {
                    box = box.parentElement
                }
                return box
            }
            const inside = (element: Element, box: Element | null) => {
                const own = element.getBoundingClientRect()
                const outer = box?.getBoundingClientRect()
                return (
                    !!outer &&
                    own.left >= outer.left - 0.5 &&
                    own.right <= outer.right + 0.5 &&
                    own.top >= outer.top - 0.5 &&
                    own.bottom <= outer.bottom + 0.5
                )
            }
            for (const name of column.querySelectorAll('.seat .name, .seat-name')) {
                if (!inside(name, boxOf(name))) found.push(`${name.textContent} spills out`)
                if (
                    name.scrollWidth > name.clientWidth &&
                    getComputedStyle(name).textOverflow !== 'ellipsis'
                ) {
                    found.push(`${name.textContent} is cut off without an ellipsis`)
                }
            }
            // Sideways only: the chip to act is raised a little above the row on purpose.
            for (const chip of column.querySelectorAll('.seat')) {
                const own = chip.getBoundingClientRect()
                const row = chip.parentElement?.getBoundingClientRect()
                if (!row || own.left < row.left - 0.5 || own.right > row.right + 0.5) {
                    found.push(`${chip.textContent?.trim()} chip spills out`)
                }
            }
            return found
        })
    expect(spills).toEqual([])
    // One line each: every chip's name is as tall as the shortest name's.
    const heights = await chips
        .locator('.name')
        .evaluateAll((names) => names.map((name) => name.getBoundingClientRect().height))
    expect(new Set(heights).size).toBe(1)
    for (const name of LONG_SEATS.slice(1)) {
        await expect(chips.filter({ hasText: name })).toHaveCount(1)
    }
    await expectNoSidewaysScroll(page)
}

test('long seat names stay on one line inside their auction chips at 390 px', async ({ page }) => {
    await expectSeatNamesInside(page)
})

// The Development turn of the Chicago scenario: the tracks block sits under the map, short, and the
// railroad cards stay in the Players tab.
async function expectTracksUnderMap(page: Page) {
    await openChicagoTurn(page)
    await chooseDecision(page, 'Development')
    await expect(actionArea(page)).toContainText('Choose a hex to develop')
    await expect(tracks(page)).toBeVisible()
    const frame = await table(page).locator('.board-frame').boundingBox()
    const block = await tracks(page).boundingBox()
    if (!frame || !block) throw Error('The map or the tracks block has no box')
    expect(block.y).toBeGreaterThanOrEqual(frame.y + frame.height)
    expect(block.height).toBeLessThanOrEqual(110)
    await expect(table(page).locator('.side-column [data-railroad]')).toHaveCount(5)
    await expect(table(page).locator('.game-column [data-railroad]')).toHaveCount(0)
    await expectNoSidewaysScroll(page)
}

test('the tracks block sits under the map at 390 px, at most 110 px tall', async ({ page }) => {
    await expectTracksUnderMap(page)
})

test.describe('on a 375 px phone', () => {
    test.use({ viewport: { width: 375, height: 812 } })

    test('long seat names stay on one line inside their auction chips', async ({ page }) => {
        await expectSeatNamesInside(page)
    })

    test('the tracks block sits under the map, at most 110 px tall', async ({ page }) => {
        await expectTracksUnderMap(page)
    })

    test('the panel and the map both show, with nothing scrolling sideways', async ({ page }) => {
        await createGame(page)
        await expectOnScreen(page, actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ }))
        await playOpeningsByHand(page)
        await chooseDecision(page, 'Expansion')
        await press(page, actionArea(page).locator('button.railroad').first())
        await tapRing(page, actionArea(page).getByRole('button', { name: 'End expansion' }))
    })

    test('a Development whose rings span the map shows every ring whole, each one tappable at its centre', async ({
        page
    }) => {
        await openScenario(page, 'Chicago and the wabash auction')
        await finishAuction(page)
        await chooseDecision(page, 'Development')
        await expect(actionArea(page)).toContainText('Choose a hex to develop')
        const rings = map(page).locator('g.ring')
        // The scenario's rings run from Chicago to the coast, wider than the frame at rest.
        expect(await rings.count()).toBeGreaterThan(20)
        await expect
            .poll(() =>
                rings.evaluateAll((all) => {
                    const frame = document.querySelector('.board-frame')?.getBoundingClientRect()
                    if (!frame) return ['no frame']
                    return all.flatMap((ring) => {
                        const box = ring.getBoundingClientRect()
                        const x = box.x + box.width / 2
                        const y = box.y + box.height / 2
                        const hit = document.elementFromPoint(x, y)
                        const whole =
                            box.left >= frame.left &&
                            box.right <= frame.right &&
                            box.top >= frame.top &&
                            box.bottom <= frame.bottom
                        const onScreen = x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight
                        return whole && onScreen && hit !== null && ring.contains(hit)
                            ? []
                            : [ring.getAttribute('aria-label') ?? '?']
                    })
                })
            )
            .toEqual([])
    })
})
