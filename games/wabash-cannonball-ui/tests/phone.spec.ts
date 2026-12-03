import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    actionArea,
    boardFrameFigures,
    createGame,
    decisionButton,
    expectChatReadable,
    expectShareCircles,
    expectTwoSharesOfOne,
    expectMapAtRest,
    expectMapStill,
    expectNoSidewaysScroll,
    failOnPageErrors,
    map,
    openChicagoTurn,
    openScenario,
    picksInFrame,
    playOpeningsByHand,
    press,
    restingHexWidth,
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

// The costliest pick the player can tap where it is: wholly inside the map's frame on screen.
// Building on the costliest hex reaches timber, a mine or a city, which may then be developed.
async function pickInView(page: Page): Promise<Locator> {
    const inFrame = await picksInFrame(page)
    let best: { pick: Locator; cost: number } | undefined
    for (const hexId of inFrame) {
        const pick = map(page).locator(`g.pick[data-hex="${hexId}"]`)
        const cost = Number(
            /\$(\d+)$/.exec((await pick.getAttribute('aria-label')) ?? '')?.[1] ?? 0
        )
        if (!best || cost > best.cost) best = { pick, cost }
    }
    if (!best) throw Error('No pick is in view on the map')
    return best.pick
}

// Taps the costliest pick in view once it and the panel's button are both on screen together, so
// the tap needs no scroll: a tap scrolls its target into view, which would hide a map below the
// fold.
async function tapPick(page: Page, panelButton: Locator) {
    const pick = await pickInView(page)
    await expect(pick).toBeInViewport({ ratio: 1 })
    await expectOnScreen(page, panelButton)
    await press(page, pick)
}

async function chooseDecision(page: Page, name: string) {
    const button = decisionButton(page, name)
    await expectOnScreen(page, button)
    await press(page, button)
    await expect
        .poll(() => page.evaluate(() => window.wabashSession.stagedDecision ?? 'none'))
        .toBe(name)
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

    // Expansion: a railroad chosen, then picks tapped until the Expansion ends itself.
    await chooseDecision(page, 'Expansion')
    const railroad = actionArea(page).locator('button.railroad').first()
    await expectOnScreen(page, railroad)
    await press(page, railroad)
    const built = await count(page, 'track')
    for (let track = 0; track < 3; track++) {
        if (!(await session(page, (s) => s.expanding))) break
        await tapPick(page, actionArea(page).getByRole('button', { name: 'End expansion' }))
        expect(await count(page, 'track')).toBe(built + track + 1)
    }
    if (await session(page, (s) => s.expanding)) {
        await press(page, actionArea(page).getByRole('button', { name: 'End expansion' }))
    }
    await expect(actionArea(page)).toContainText('Pick an Action')

    // Development: a pick tapped on the map, with the panel still on screen.
    await chooseDecision(page, 'Development')
    const developed = await count(page, 'developed')
    await tapPick(page, actionArea(page).getByRole('button', { name: 'Develop nothing' }))
    expect(await count(page, 'developed')).toBe(developed + 1)
    await expect(actionArea(page)).toContainText('Pick an Action')

    // Capitalization: a share offered from the panel, then its auction.
    await chooseDecision(page, 'Capitalization')
    const offer = actionArea(page).locator('button.offer').first()
    await expectOnScreen(page, offer)
    await press(page, offer)
    expect(await session(page, (s) => s.gameState.shareAuction?.kind)).toBe('Capitalization')
    await expectOnScreen(page, actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ }))
    await finishAuction(page)
    await expect(actionArea(page)).toContainText('Pick an Action')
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

test('in the Chat tab at 390 px a message, its time and the composer read at AA on the cream panel', async ({
    page
}) => {
    await openScenario(page, 'Chicago and the wabash auction')
    await expectChatReadable(page)
})

// Holds a finger on the target's centre for most of a second, then lifts it.
async function longPress(page: Page, target: Locator) {
    const box = await target.boundingBox()
    if (!box) throw Error('Nothing to press')
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    await page.waitForTimeout(800)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
}

function trackLaid(page: Page) {
    return session(page, (s) => s.gameState.railroads.flatMap((railroad) => railroad.track).length)
}

test('a long press on a city shows its name in a tag inside the board view, its edge gold; on a pick a long press never picks, and a tap still does', async ({
    page
}) => {
    await openChicagoTurn(page)
    // A named city wholly inside the frame at the phone's cover fit.
    const frame = await table(page).locator('.board-frame').boundingBox()
    if (!frame) throw Error('No frame')
    const cities = await map(page)
        .locator('.map-layer polygon[data-hex][aria-label]')
        .evaluateAll(
            (hexes, view) =>
                hexes.flatMap((hex) => {
                    const box = hex.getBoundingClientRect()
                    const inside =
                        box.left >= view.x &&
                        box.right <= view.x + view.width &&
                        box.top >= view.y + 60 &&
                        box.bottom <= view.y + view.height
                    return inside ? [hex.getAttribute('aria-label') ?? ''] : []
                }),
            frame
        )
    const name = cities[0]
    if (!name) throw Error('No named city in view')
    const city = map(page).locator(`.map-layer polygon[aria-label="${name}"]`)
    await longPress(page, city)
    const tag = map(page).locator('.name-tag')
    await expect(tag.locator('text')).toHaveText(name)
    await expect(map(page).locator('.name-ring')).toHaveAttribute('stroke', 'var(--wc-gold)')
    const drawn = await tag.locator('path').boundingBox()
    if (!drawn) throw Error('No tag box')
    expect(drawn.x).toBeGreaterThanOrEqual(frame.x - 0.5)
    expect(drawn.x + drawn.width).toBeLessThanOrEqual(frame.x + frame.width + 0.5)
    expect(drawn.y).toBeGreaterThanOrEqual(frame.y + 43.5)
    expect(drawn.y + drawn.height).toBeLessThanOrEqual(frame.y + frame.height + 0.5)
    // The decision is still to be made: the long press chose nothing.
    await expect(actionArea(page)).toContainText('Pick an Action')

    await chooseDecision(page, 'Expansion')
    await press(page, actionArea(page).locator('button.railroad').first())
    await expect(tag).toHaveCount(0)
    const pick = await pickInView(page)
    const laid = await trackLaid(page)
    await longPress(page, pick)
    await page.waitForTimeout(400)
    expect(await trackLaid(page)).toBe(laid)
    await press(page, pick)
    await expect.poll(() => trackLaid(page)).toBe(laid + 1)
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

test('at rest no place name is cut by the map’s frame: each one the frame shows lies wholly inside it, and none touches a hex’s circumcircle', async ({
    page
}) => {
    await openScenario(page, 'Chicago and the wabash auction')
    await expectMapAtRest(page)
    const frame = await table(page).locator('.board-frame').boundingBox()
    if (!frame) throw Error('No frame box')
    const names = await map(page).evaluate((svg) => {
        const centres = [...svg.querySelectorAll('.map-layer polygon[data-hex]')].map((hex) => {
            const points = hex instanceof SVGPolygonElement ? [...hex.points] : []
            return {
                x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
                y: points.reduce((sum, point) => sum + point.y, 0) / points.length
            }
        })
        return [...svg.querySelectorAll('text.place-name')].flatMap((text) => {
            if (!(text instanceof SVGTextElement)) return []
            const box = text.getBBox()
            const screen = text.getBoundingClientRect()
            const nearest = Math.min(
                ...centres.map((centre) =>
                    Math.hypot(
                        Math.max(box.x - centre.x, 0, centre.x - (box.x + box.width)),
                        Math.max(box.y - centre.y, 0, centre.y - (box.y + box.height))
                    )
                )
            )
            return [
                {
                    text: text.textContent ?? '',
                    nearest,
                    left: screen.left,
                    right: screen.right,
                    top: screen.top,
                    bottom: screen.bottom
                }
            ]
        })
    })
    expect(names).toHaveLength(10)
    const right = frame.x + frame.width
    const bottom = frame.y + frame.height
    const shown = names.filter(
        (name) =>
            name.right > frame.x && name.left < right && name.bottom > frame.y && name.top < bottom
    )
    expect(shown.length).toBeGreaterThan(0)
    for (const name of shown) {
        expect(name.left, name.text).toBeGreaterThanOrEqual(frame.x - 0.5)
        expect(name.right, name.text).toBeLessThanOrEqual(right + 0.5)
        expect(name.top, name.text).toBeGreaterThanOrEqual(frame.y - 0.5)
        expect(name.bottom, name.text).toBeLessThanOrEqual(bottom + 0.5)
    }
    // A hex's circumcircle has the hex's radius, 30 map units.
    for (const name of names) expect(name.nearest, name.text).toBeGreaterThan(30)
})

// Six seats, one with a 16-letter name and one hyphenated, as long as names come.
const LONG_NAME = 'Danadanadanadana'
const LONG_SEATS = ['Dana', 'Annabelle-Rhys', LONG_NAME, 'Tovah', 'Imre', 'Bea']

// Every seat name in the game column stays inside its box, on one line, clipped with an ellipsis
// when it is too long. An auction chip shows no name: only its circle's initial and its bid state,
// whole, its seat's full name in its accessible name. A bid and four passes put every bid state in
// the row; the six chips keep inside it in at most two rows.
async function expectSeatChipsInside(page: Page) {
    await createGame(page, LONG_SEATS)
    const chips = actionArea(page).locator('.seat')
    await expect(chips).toHaveCount(LONG_SEATS.length)
    await press(page, actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ }))
    for (let seat = 0; seat < 4; seat++) {
        await press(page, actionArea(page).getByRole('button', { name: 'Pass', exact: true }))
    }
    await expect(actionArea(page).locator('.seat.passed')).toHaveCount(4)
    await expect(actionArea(page).locator('.seat.to-act')).toHaveCount(1)
    await expect(actionArea(page).locator('.seat .name')).toHaveCount(0)
    const seats = await session(page, (s) =>
        (s.auction?.seats ?? []).map((seat) => s.getPlayerName(seat.playerId))
    )
    const read = await chips.evaluateAll((all) =>
        all.map((chip) => ({
            label: chip.getAttribute('aria-label') ?? '',
            shown: chip.textContent?.replace(/\s+/g, ' ').trim() ?? ''
        }))
    )
    for (const [index, chip] of read.entries()) {
        expect(chip.label.startsWith(`${seats[index]}, `), chip.label).toBe(true)
        expect(chip.shown).toMatch(/^\S \S+$/)
        expect(chip.shown).not.toContain(seats[index])
    }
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
            for (const name of column.querySelectorAll('.seat-name')) {
                if (!inside(name, boxOf(name))) found.push(`${name.textContent} spills out`)
                if (
                    name.scrollWidth > name.clientWidth &&
                    getComputedStyle(name).textOverflow !== 'ellipsis'
                ) {
                    found.push(`${name.textContent} is cut off without an ellipsis`)
                }
            }
            // Sideways only: the chip to act is raised a little above the row on purpose.
            const tops = new Set<number>()
            for (const chip of column.querySelectorAll('.seat')) {
                const own = chip.getBoundingClientRect()
                const row = chip.parentElement?.getBoundingClientRect()
                tops.add(Math.round(own.top + own.height / 2))
                if (!row || own.left < row.left - 0.5 || own.right > row.right + 0.5) {
                    found.push(`${chip.getAttribute('aria-label')} chip spills out`)
                }
                for (const part of [chip, ...chip.children]) {
                    if (part.scrollWidth > part.clientWidth + 0.5) {
                        found.push(`${chip.getAttribute('aria-label')} chip is cut off`)
                    }
                }
            }
            if (tops.size > 2) found.push(`the chips take ${tops.size} rows`)
            return found
        })
    expect(spills).toEqual([])
    await expectNoSidewaysScroll(page)
}

test('six auction chips, without names, keep inside the box in at most two rows at 390 px', async ({
    page
}) => {
    await expectSeatChipsInside(page)
})

// On a phone the band shows the high bid, then the high bidder's seat circle (the initial on the
// seat's colour, as the bidder's chip draws it), and no name: the long names never wrap it. The
// six long-named seats of an opening auction bid round the table, so each seat in turn holds the
// high bid. Each time the band's high bid is one image named "High bid $n, <seat>", its circle
// round, and the band no taller than before the first bid (within 1 px).
async function expectHighBidderCircle(page: Page) {
    await createGame(page, LONG_SEATS)
    await expect(actionArea(page)).toContainText('Up next')
    const band = actionArea(page).locator('.band')
    await expect(band.locator('.high')).toHaveCount(0)
    const before = (await band.boundingBox())?.height ?? 0
    expect(before).toBeGreaterThan(0)
    for (let turn = 0; turn < LONG_SEATS.length; turn++) {
        await press(page, actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ }))
        const high = await session(page, (s) => {
            const bid = s.auction?.high
            return bid
                ? {
                      amount: bid.amount,
                      name: s.getPlayerName(bid.playerId),
                      initial: s.playerInitial(bid.playerId)
                  }
                : undefined
        })
        if (!high) throw Error('No high bid after a bid')
        const label = `High bid $${high.amount}, ${high.name}`
        await expect(band.getByRole('img', { name: label, exact: true })).toHaveCount(1)
        const shown = band.locator('.high')
        await expect(shown).toHaveAttribute('aria-label', label)
        expect((await shown.textContent())?.replace(/\s+/g, ' ').trim()).toBe(
            `high $${high.amount} ${high.initial}`
        )
        await expect(band).not.toContainText(high.name)
        const circle = shown.locator('.token')
        await expect(circle).toHaveText(high.initial)
        const chip = actionArea(page).locator(`.seat[aria-label^="${high.name}, "] .token`)
        const look = (target: Locator) =>
            target.evaluate((element) => {
                const style = getComputedStyle(element)
                const box = element.getBoundingClientRect()
                return {
                    background: style.backgroundColor,
                    color: style.color,
                    round: style.borderRadius === '50%' && Math.abs(box.width - box.height) < 0.5
                }
            })
        expect(await look(circle)).toEqual(await look(chip))
        expect((await look(circle)).round).toBe(true)
        const after = (await band.boundingBox())?.height ?? 0
        expect(Math.abs(after - before), high.name).toBeLessThanOrEqual(1)
    }
}

test('on a phone the band shows the high bid and the bidder’s seat circle, not the name, named for both, and a bid never makes the band taller', async ({
    page
}) => {
    await expectHighBidderCircle(page)
})

// The map's frame on a phone before the tracks block left the column: 40% of the screen's height
// plus 25 px, with the block (66 px) and its 8 px gap under it. The frame now takes both.
function frameHeightBefore(screen: number) {
    return 0.4 * screen + 25
}
const TRACKS_BLOCK_AND_GAP = 74

// The game column's width at the base, with the sidebar alone beside it: 90 vw.
const BASE_GAME_COLUMN_VW = 0.9

// The frame's cap over 40% of the screen: 25 px, the 74 px the tracks block and its gap took
// before they moved to the pane, and the 29 px the smaller certificate saves in the auction box.
const FRAME_CAP_OVER_40VH = 25 + TRACKS_BLOCK_AND_GAP + 29

// The map's frame at rest on a phone: 6 px inside the play area and under the action box, as wide
// as before (the game column, 90 vw, less 6 px each side), no taller than its cap; the map's
// cover fit no smaller than that of the frame before the tracks block left the column; nothing
// under the frame but the play area's bottom padding, and the frame's bottom on screen.
async function expectFrameFigures(page: Page) {
    await openScenario(page, 'Chicago and the wabash auction')
    const frame = await boardFrameFigures(page)
    expect(frame.left).toBeCloseTo(6, 0)
    expect(frame.right).toBeCloseTo(6, 0)
    expect(frame.top).toBeCloseTo(6, 0)
    const viewport = page.viewportSize()
    if (!viewport) throw Error('No viewport')
    const width = viewport.width * BASE_GAME_COLUMN_VW - 12
    expect(Math.abs(frame.width - width)).toBeLessThanOrEqual(1)
    expect(frame.height).toBeLessThanOrEqual(0.4 * viewport.height + FRAME_CAP_OVER_40VH + 0.5)
    const before = frameHeightBefore(viewport.height)
    expect(frame.hex).toBeGreaterThanOrEqual(await restingHexWidth(page, before))
    await expectNothingUnderFrame(page)
    await expectNoSidewaysScroll(page)
}

// The action box over the map in each phase a phone shows: the opening auction with its Up next
// row, a six-seat opening auction (its chips in two rows), a later auction, a Decision,
// Capitalization with five shares, the most it offers, Expansion with five railroads, the most it
// shows, and the waiting view of a seat not on the clock with more lines than it shows at once
// (its tallest: the lines scroll inside it). On each the frame keeps one height, its
// bottom on screen with nothing under it, and the play area does not scroll (within 1 px). On the
// tallest box the frame runs to the play area's bottom padding, unless it stands at its cap: the
// frame takes all the room the tallest box leaves. The game end panel is exempt.
async function expectFrameFitsEveryBox(page: Page) {
    const viewport = page.viewportSize()
    if (!viewport) throw Error('No viewport')
    const phases: { phase: string; box: number; frame: number; room: number }[] = []
    const measure = async (phase: string) => {
        const frame = (await boardFrameFigures(page)).height
        await expectNothingUnderFrame(page)
        const play = await table(page)
            .locator('.play')
            .evaluate((area) => ({
                scroll: area.scrollHeight - area.clientHeight,
                // From the frame's bottom to the play area's bottom padding.
                room:
                    area.getBoundingClientRect().bottom -
                    parseFloat(getComputedStyle(area).paddingBottom) -
                    (area.querySelector('.board-frame')?.getBoundingClientRect().bottom ?? 0),
                box: area.querySelector('.action-area')?.getBoundingClientRect().height ?? 0
            }))
        expect(play.scroll, phase).toBeLessThanOrEqual(1)
        phases.push({ phase, box: play.box, frame, room: play.room })
    }
    await openScenario(page, 'Opening auction')
    await expect(actionArea(page)).toContainText('Up next')
    await measure('opening auction')
    await createGame(page, LONG_SEATS)
    await expect(actionArea(page)).toContainText('Up next')
    await expect(actionArea(page).locator('.seat')).toHaveCount(LONG_SEATS.length)
    await press(page, actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ }))
    await expect(actionArea(page).locator('.high')).toBeVisible()
    await measure('six-seat opening auction with a bid')
    await openScenario(page, 'Chicago and the wabash auction')
    await expect(actionArea(page)).not.toContainText('Up next')
    await measure('later auction')
    await finishAuction(page)
    await expect(actionArea(page)).toContainText('Pick an Action')
    await measure('Decision')
    await openFiveOffers(page)
    await measure('Capitalization with five shares')
    await openFiveRailroads(page)
    await measure('Expansion with five railroads')
    await openTallestWaitingView(page)
    await measure('the waiting view at its tallest')
    for (const { phase, frame } of phases) {
        expect(Math.abs(frame - phases[0].frame), phase).toBeLessThanOrEqual(0.5)
    }
    const tallest = phases.toSorted((first, second) => second.box - first.box)[0]
    const cap = 0.4 * viewport.height + FRAME_CAP_OVER_40VH
    if (Math.abs(tallest.frame - cap) > 0.5) expect(tallest.room, tallest.phase).toBeLessThan(1)
}

// The frame is the play area's last child, so only the play area's padding is under it, and its
// bottom is on screen.
async function expectNothingUnderFrame(page: Page) {
    const under = await table(page)
        .locator('.board-frame')
        .evaluate((frame) => ({
            next: frame.nextElementSibling?.className ?? 'nothing',
            bottom: frame.getBoundingClientRect().bottom
        }))
    expect(under.next).toBe('nothing')
    expect(under.bottom).toBeLessThanOrEqual(page.viewportSize()?.height ?? 0)
}

// Capitalization with a share of every railroad to offer: five, the most the game offers.
async function openFiveOffers(page: Page) {
    await openScenario(page, 'Five shares to offer')
    await chooseDecision(page, 'Capitalization')
    expect(await session(page, (s) => s.shareOffers.length)).toBe(5)
    await expect(actionArea(page).locator('button.offer')).toHaveCount(5)
}

// Expansion with a share of every railroad held: five railroads to build, the most it shows.
async function openFiveRailroads(page: Page) {
    await openScenario(page, 'Five railroads to build')
    await chooseDecision(page, 'Expansion')
    expect(await session(page, (s) => s.expandChoices.length)).toBe(5)
    await expect(actionArea(page).locator('button.railroad')).toHaveCount(5)
}

// The harness's Non-active view: the table as a seat not on the clock sees it.
async function viewAsWaitingSeat(page: Page) {
    await page.locator('#harness-options').click()
    await page.getByText('Non-active view', { exact: true }).click()
    await page.keyboard.press('Escape')
    await expect(actionArea(page).locator('.waiting-view')).toBeVisible()
    expect(await session(page, (s) => s.canAct)).toBe(false)
}

// The waiting view at its tallest: the last step has more lines than the view shows at once (a
// Capitalization turn with its auction), so they scroll inside it, with the waiting line under
// them.
async function openTallestWaitingView(page: Page) {
    await openScenario(page, 'Five shares to offer')
    await viewAsWaitingSeat(page)
    const view = actionArea(page).locator('.waiting-view')
    await expect(view.locator('.waiting')).toHaveText(/ is choosing a Decision$/)
    const lines = await view
        .locator('.last')
        .evaluate((last) => ({ shown: last.clientHeight, all: last.scrollHeight }))
    expect(lines.all).toBeGreaterThan(lines.shown + 1)
}

// A row of five choices on a phone (Capitalization's shares, Expansion's railroads) sits three to
// a row, in two rows, each button one width, at least 37 px tall, its railroad and its figures
// whole; the plain choice full width under them. With the five, the frame's bottom is on screen
// with nothing under it, and the play area does not scroll (within 1 px).
async function expectFiveThreeToARow(page: Page, buttons: Locator, texts: RegExp[], plain: string) {
    const shown = await buttons.evaluateAll((all) =>
        all.map((button) => {
            const box = button.getBoundingClientRect()
            return {
                x: box.x,
                y: box.y,
                width: box.width,
                height: box.height,
                cut: [button, ...button.children].some(
                    (part) => part.scrollWidth > part.clientWidth + 0.5
                ),
                text: button.textContent?.replace(/\s+/g, ' ').trim() ?? ''
            }
        })
    )
    expect(shown).toHaveLength(5)
    const rows = [shown.slice(0, 3), shown.slice(3)]
    for (const row of rows) {
        for (const button of row) expect(Math.abs(button.y - row[0].y)).toBeLessThan(1)
    }
    expect(rows[1][0].y).toBeGreaterThan(rows[0][0].y + rows[0][0].height - 1)
    expect(Math.abs(rows[1][0].x - rows[0][0].x)).toBeLessThan(1)
    for (const [index, button] of shown.entries()) {
        expect(Math.abs(button.width - shown[0].width)).toBeLessThan(1)
        expect(button.height).toBeGreaterThanOrEqual(37)
        expect(button.cut, button.text).toBe(false)
        expect(button.text).toMatch(texts[index])
    }
    const none = await actionArea(page).getByRole('button', { name: plain }).boundingBox()
    const area = await actionArea(page).boundingBox()
    if (!none || !area) throw Error(`${plain} has no box`)
    expect(none.width).toBeGreaterThan(area.width - 30)
    expect(none.height).toBeGreaterThanOrEqual(37)
    expect(none.y).toBeGreaterThan(rows[1][0].y + rows[1][0].height - 1)
    await expectNothingUnderFrame(page)
    const scroll = await table(page)
        .locator('.play')
        .evaluate((area) => area.scrollHeight - area.clientHeight)
    expect(scroll).toBeLessThanOrEqual(1)
    await expectNoSidewaysScroll(page)
}

// Capitalization's five shares, each its railroad over its minimum, Offer no share under them.
async function expectOffersThreeToARow(page: Page) {
    await openFiveOffers(page)
    const offered = await session(page, (s) => s.shareOffers.map((offer) => offer.minimum))
    await expectFiveThreeToARow(
        page,
        actionArea(page).locator('button.offer'),
        offered.map((minimum) => new RegExp(`^\\S+ min \\$${minimum}$`)),
        'Offer no share'
    )
}

// Expansion's five railroads, each its railroad over its treasury and the track it has left, as
// the state has them; Build nothing under them.
async function expectRailroadsThreeToARow(page: Page) {
    await openFiveRailroads(page)
    const choices = await session(page, (s) =>
        s.expandChoices.map((choice) => ({ treasury: choice.treasury, left: choice.cubesLeft }))
    )
    await expectFiveThreeToARow(
        page,
        actionArea(page).locator('button.railroad'),
        choices.map(({ treasury, left }) => new RegExp(`^\\S+ \\$${treasury} · ${left} track$`)),
        'Build nothing'
    )
}

test('Capitalization’s five shares sit three to a row over a full-width Offer no share, each whole and 37 px tall or more, and the map’s frame keeps its bottom on screen with nothing under it, the play area not scrolling', async ({
    page
}) => {
    await expectOffersThreeToARow(page)
})

test('Expansion’s five railroads sit three to a row over a full-width Build nothing, each whole and 37 px tall or more, and the map’s frame keeps its bottom on screen with nothing under it, the play area not scrolling', async ({
    page
}) => {
    await expectRailroadsThreeToARow(page)
})

test('the map’s frame sits 6 px inside the play area, as wide as before and no taller than its cap, nothing under it, the map’s hex no smaller', async ({
    page
}) => {
    await expectFrameFigures(page)
})

test('on an opening auction with its Up next row, a six-seat opening auction, a later auction, a Decision, Capitalization with five shares, Expansion with five railroads and the waiting view at its tallest the map’s frame keeps one height, its bottom on screen with nothing under it, the play area not scrolling, and on the tallest box it takes all the room', async ({
    page
}) => {
    await expectFrameFitsEveryBox(page)
})

// The Development turn of the Chicago scenario: nothing named Tracks in the game column; the
// tracks block sits in the pane at the end of the row, a swipe away, at the top under a Tracks
// heading set like the Railroads heading, and above that heading; at most 80 px tall in three
// rows (Cap, Dev, Exp; Detroit and Wheeling; Pittsburgh and the cube count), each marker where
// the state has it, inside the pane with nothing cut; no railroad card in the game column.
async function expectTracksInPane(page: Page) {
    await openChicagoTurn(page)
    await chooseDecision(page, 'Development')
    await expect(actionArea(page)).toContainText('Develop a hex')
    const column = table(page).locator('.game-column')
    const pane = table(page).locator('.end-column')
    await expect(column.getByRole('region', { name: 'Tracks' })).toHaveCount(0)
    await expect(column.getByRole('heading', { name: 'Tracks' })).toHaveCount(0)
    await expect(tracks(page)).toHaveCount(1)
    await expect(pane.getByRole('region', { name: 'Tracks', exact: true })).toHaveCount(1)
    await expect(tracks(page)).not.toBeInViewport({ ratio: 0.5 })

    // A swipe to the end of the row.
    await table(page)
        .locator('.table-scroller')
        .evaluate((element) => element.scrollTo({ left: element.scrollWidth, behavior: 'instant' }))
    await expect(tracks(page)).toBeInViewport({ ratio: 1 })
    const heading = pane.getByRole('heading', { name: 'Tracks', exact: true })
    const railroads = pane.getByRole('heading', { name: 'Railroads', exact: true })
    await expect(heading).toBeInViewport({ ratio: 1 })
    const top = await heading.boundingBox()
    const block = await tracks(page).boundingBox()
    const next = await railroads.boundingBox()
    const end = await pane.boundingBox()
    if (!top || !block || !next || !end) throw Error('No box for the pane, a heading or the block')
    expect(top.y - end.y).toBeLessThan(1)
    expect(block.y).toBeGreaterThanOrEqual(top.y + top.height)
    expect(next.y).toBeGreaterThanOrEqual(block.y + block.height)
    expect(top.x).toBeCloseTo(next.x, 0)
    expect(block.height).toBeLessThanOrEqual(80)
    const looks = (element: Element) => {
        const style = getComputedStyle(element)
        const box = element.getBoundingClientRect()
        return [
            style.fontFamily,
            style.fontSize,
            style.fontWeight,
            style.color,
            style.letterSpacing,
            style.textTransform,
            style.paddingLeft,
            box.height
        ]
    }
    expect(await heading.evaluate(looks)).toEqual(await railroads.evaluate(looks))

    const rows = await tracks(page)
        .locator('[role="group"]')
        .evaluateAll((groups) => {
            // Groups whose tops are within a few pixels of a line's first share that line.
            const lines: { top: number; names: string[] }[] = []
            for (const group of groups) {
                const top = group.getBoundingClientRect().top
                const name = group.getAttribute('aria-label') ?? ''
                const line = lines.find((other) => Math.abs(other.top - top) < 6)
                if (line) line.names.push(name)
                else lines.push({ top, names: [name] })
            }
            return lines.map((line) => line.names)
        })
    expect(rows).toEqual([
        ['Capitalization', 'Development', 'Expansion'],
        ['Detroit', 'Wheeling'],
        ['Pittsburgh']
    ])

    // The values: each decision's marker on its box, each city's marker on its value, the cubes.
    for (const view of await session(page, (s) => s.decisions)) {
        const row = tracks(page).getByRole('group', { name: view.decision, exact: true })
        await expect(row.locator('.box')).toHaveCount(view.end + 1)
        const marked = await row.evaluate((element) =>
            [...element.querySelectorAll('.box')].findIndex((box) => box.querySelector('.marker'))
        )
        expect(marked).toBe(view.marker)
    }
    const industry = await session(page, (s) => s.gameState.industry)
    const cities: { city: string; at: number; values: number[] }[] = [
        { city: 'Detroit', at: industry.detroit, values: [1, 2, 3, 4, 5, 6, 7, 8] },
        { city: 'Wheeling', at: industry.wheeling, values: [3, 4, 5, 6] },
        { city: 'Pittsburgh', at: industry.pittsburgh, values: [4, 6, 8] }
    ]
    for (const { city, at, values } of cities) {
        const row = tracks(page).getByRole('group', { name: city, exact: true })
        await expect(row.locator('.box')).toHaveText(values.map(String))
        await expect(row.locator('.box.at')).toHaveText(String(values[at]))
    }
    const cubes = await session(page, (s) => s.gameState.developmentCubesLeft())
    await expect(tracks(page)).toContainText(new RegExp(`${cubes}\\s*Development Cubes`))
    await expectInsidePane(page)

    await expect(column).not.toContainText(/Dividends\s*\d/)
    await expect(column.locator('[data-railroad]')).toHaveCount(0)
    await expectNoSidewaysScroll(page)
}

// The tracks block and every railroad card lie inside the pane's 320 px, with room for their
// certificate frames, none wider than its content, and no text inside them cut.
async function expectInsidePane(page: Page) {
    const problems = await table(page)
        .locator('.end-column')
        .evaluate((pane) => {
            const style = getComputedStyle(pane)
            const box = pane.getBoundingClientRect()
            const left = box.left + parseFloat(style.paddingLeft)
            const right = box.right - parseFloat(style.paddingRight)
            const found: string[] = []
            const blocks = pane.querySelectorAll('section[aria-label="Tracks"], [data-railroad]')
            for (const block of blocks) {
                const name = block.getAttribute('aria-label') ?? block.getAttribute('data-railroad')
                const edges = block.getBoundingClientRect()
                if (edges.left < left + 2 || edges.right > right - 2) found.push(`${name} outside`)
                if (block.scrollWidth > block.clientWidth) found.push(`${name} overflows`)
                for (const inner of block.querySelectorAll('*')) {
                    const own = inner.getBoundingClientRect()
                    // Text for assistive technology only sits in a 1 px box, clipped on purpose.
                    if (own.width <= 1) continue
                    if (own.left < edges.left - 0.5 || own.right > edges.right + 0.5) {
                        found.push(`${name}: ${inner.textContent ?? ''} outside`)
                    }
                    if (inner.clientWidth > 0 && inner.scrollWidth > inner.clientWidth + 0.5) {
                        found.push(`${name}: ${inner.textContent ?? ''} cut`)
                    }
                }
            }
            return found
        })
    expect(problems).toEqual([])
}

// A railroad card in the pane at the base: the band, two rows and the Held by row.
const BASE_PANE_CARD = 100

// The railroads sit in the pane at the end of the row, a swipe from the game column: the five
// cards stacked under a Railroads heading, each shorter than before with its line of share
// circles, all five under the tracks block without scrolling the pane; the Players tab lists
// none, and the game column keeps its
// width.
async function expectRailroadsPane(page: Page) {
    await openChicagoTurn(page)
    const scroller = table(page).locator('.table-scroller')
    const column = await table(page).locator('.game-column').boundingBox()
    const viewport = page.viewportSize()
    if (!column || !viewport) throw Error('No game column or viewport')
    expect(Math.abs(column.width - viewport.width * BASE_GAME_COLUMN_VW)).toBeLessThanOrEqual(2)
    expect(column.x).toBeGreaterThanOrEqual(0)
    expect(column.x + column.width).toBeLessThanOrEqual(viewport.width)

    const pane = table(page).locator('.end-column')
    const cards = pane.getByRole('region', { name: 'Railroads' }).locator('[data-railroad]')
    await expect(cards).toHaveCount(5)
    await expect(cards.first()).not.toBeInViewport({ ratio: 0.5 })
    // A swipe to the end of the row.
    await scroller.evaluate((element) =>
        element.scrollTo({ left: element.scrollWidth, behavior: 'instant' })
    )
    await expect(pane.getByRole('heading', { name: 'Railroads' })).toBeInViewport()
    await expect(cards.first()).toBeInViewport({ ratio: 1 })
    const lefts = await cards.evaluateAll((all) =>
        all.map((card) => Math.round(card.getBoundingClientRect().left))
    )
    expect(new Set(lefts).size).toBe(1)
    for (const height of await cards.evaluateAll((all) =>
        all.map((card) => card.getBoundingClientRect().height)
    )) {
        expect(height).toBeLessThan(BASE_PANE_CARD - 20)
    }
    await expectShareCircles(page, cards)

    // The pane does not scroll: all five cards sit under the tracks block, the fifth whole,
    // inside the pane and on screen.
    expect(
        await pane
            .locator('.phone-pane')
            .evaluate((element) => element.scrollHeight - element.clientHeight)
    ).toBeLessThanOrEqual(0.5)
    await expect(cards.nth(4)).toBeInViewport({ ratio: 1 })
    const last = await cards.nth(4).boundingBox()
    const paneBox = await pane.boundingBox()
    if (!last || !paneBox) throw Error('No box for the pane or its last card')
    expect(last.y + last.height).toBeLessThanOrEqual(paneBox.y + paneBox.height + 0.5)
    expect(last.y + last.height).toBeLessThanOrEqual(viewport.height)

    // The Players tab holds the tickets and nothing else.
    await scroller.evaluate((element) => element.scrollTo({ left: 0, behavior: 'instant' }))
    await table(page).getByRole('tab', { name: 'Players' }).click()
    await expect(table(page).locator('.side-column [data-player]').first()).toBeVisible()
    await expect(table(page).locator('.side-column [data-railroad]')).toHaveCount(0)
}

// After the zoom: hexes at least 37 px wide on screen, and the group of picks nearest the frame's
// centre whole inside the frame (the nearest one among them), each one tappable at its centre.
async function expectNearestPicksTappable(page: Page) {
    // A hex is 60 map units corner to corner, drawn at the map's scale.
    await expect
        .poll(() =>
            map(page).evaluate((svg) =>
                svg instanceof SVGSVGElement
                    ? (60 * svg.getBoundingClientRect().width) / svg.viewBox.baseVal.width
                    : 0
            )
        )
        .toBeGreaterThanOrEqual(36.5)
    const report = await map(page).evaluate((svg) => {
        const frame = svg.closest('.board-frame')?.getBoundingClientRect()
        if (!frame) return { nearestInFrame: false, inFrame: 0, untappable: ['no frame'] }
        const centre = { x: frame.left + frame.width / 2, y: frame.top + 22 + frame.height / 2 }
        const picks = [...svg.querySelectorAll('g.pick')].map((pick) => {
            const box = pick.getBoundingClientRect()
            const x = box.left + box.width / 2
            const y = box.top + box.height / 2
            const whole =
                box.left >= frame.left - 0.5 &&
                box.right <= frame.right + 0.5 &&
                box.top >= frame.top + 43.5 &&
                box.bottom <= frame.bottom + 0.5
            const hit = document.elementFromPoint(x, y)
            return {
                label: pick.getAttribute('aria-label') ?? '?',
                distance: Math.hypot(x - centre.x, y - centre.y),
                whole,
                tappable: hit !== null && pick.contains(hit)
            }
        })
        const nearest = picks.toSorted((a, b) => a.distance - b.distance)[0]
        const inFrame = picks.filter((pick) => pick.whole)
        return {
            nearestInFrame: nearest?.whole ?? false,
            inFrame: inFrame.length,
            untappable: inFrame.filter((pick) => !pick.tappable).map((pick) => pick.label)
        }
    })
    expect(report.nearestInFrame).toBe(true)
    expect(report.inFrame).toBeGreaterThan(1)
    expect(report.untappable).toEqual([])
}

test('on a phone the auction’s chips run left to right in at most two rows over one row of controls, shares sit three to a row over a full-width Offer no share, and developing reads Develop a hex', async ({
    page
}) => {
    await openScenario(page, 'Chicago and the wabash auction')
    const seats = await actionArea(page).locator('.seat').all()
    expect(seats.length).toBeGreaterThanOrEqual(4)
    const boxes = await Promise.all(seats.map((seat) => seat.boundingBox()))
    // Each chip follows the one before on its row, or starts the next row at the first's left.
    const starts: number[] = []
    for (const [index, box] of boxes.entries()) {
        const before = boxes[index - 1]
        if (!box || (index > 0 && !before)) throw Error('A chip has no box')
        if (!before || box.y > before.y + before.height - 1) {
            starts.push(box.x)
        } else {
            expect(Math.abs(box.y - before.y)).toBeLessThan(3)
            expect(box.x).toBeGreaterThan(before.x + before.width - 1)
        }
    }
    expect(starts.length).toBeLessThanOrEqual(2)
    for (const start of starts) expect(Math.abs(start - starts[0])).toBeLessThan(1)
    const controls = await Promise.all(
        [
            actionArea(page).getByRole('button', { name: 'Lower the bid' }),
            actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ }),
            actionArea(page).getByRole('button', { name: 'Pass', exact: true })
        ].map((control) => control.boundingBox())
    )
    const tops = controls.map((box) => box?.y ?? -1)
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(1)
    await expectOnScreen(page, actionArea(page).getByRole('button', { name: 'Pass', exact: true }))

    await finishAuction(page)
    await chooseDecision(page, 'Capitalization')
    const offers = actionArea(page).locator('button.offer')
    expect(await offers.count()).toBeGreaterThanOrEqual(3)
    const [first, second, third] = await Promise.all([
        offers.nth(0).boundingBox(),
        offers.nth(1).boundingBox(),
        offers.nth(2).boundingBox()
    ])
    const none = await actionArea(page)
        .getByRole('button', { name: 'Offer no share' })
        .boundingBox()
    const area = await actionArea(page).boundingBox()
    if (!first || !second || !third || !none || !area) throw Error('A share button has no box')
    expect(Math.abs(first.y - second.y)).toBeLessThan(1)
    expect(Math.abs(first.y - third.y)).toBeLessThan(1)
    expect(none.width).toBeGreaterThan(area.width - 30)
    await expectNoSidewaysScroll(page)

    await press(page, table(page).getByRole('button', { name: 'Undo', exact: true }))
    await chooseDecision(page, 'Development')
    await expect(actionArea(page).locator('.band')).toContainText('Develop a hex')
    await expectOnScreen(page, actionArea(page).getByRole('button', { name: 'Develop nothing' }))
})

// The auction box on a phone at the base, on the Chicago scenario's auction: the certificate
// 100 × 67 beside the chips.
const BASE_AUCTION_BOX = 170.5

// The certificate at the auction box's left, about 60 × 40 (at most 62 × 42) and tilted, drawn at
// the size it shows; the tokens to its right and the controls under both; the box shorter than at
// the base.
async function expectSmallCertificate(page: Page) {
    await openScenario(page, 'Chicago and the wabash auction')
    const certificate = actionArea(page).locator('svg.certificate')
    await expect(certificate).toHaveCount(1)
    await expect(certificate).toContainText('WABASH')
    const holder = certificate.locator('xpath=..')
    const [width, height] = await holder.evaluate((element) =>
        element instanceof HTMLElement ? [element.offsetWidth, element.offsetHeight] : [0, 0]
    )
    expect(width).toBeLessThanOrEqual(62)
    expect(height).toBeLessThanOrEqual(42)
    expect(width).toBeGreaterThanOrEqual(56)
    expect(height).toBeGreaterThanOrEqual(37)
    // Drawn at its displayed size: the drawing fills the holder, with no transform of its own.
    expect(
        await certificate.evaluate((svg) => [
            svg.clientWidth,
            svg.clientHeight,
            getComputedStyle(svg).transform
        ])
    ).toEqual([width, height, 'none'])
    // Tilted two degrees to the left where it stands in the grid: a rotation and no shift.
    const [a, b, , , e, f] = (
        (await holder.evaluate((element) => getComputedStyle(element).transform)).match(
            /-?[\d.e-]+/g
        ) ?? []
    ).map(Number)
    expect((Math.atan2(b, a) * 180) / Math.PI).toBeCloseTo(-2, 1)
    expect([e, f]).toEqual([0, 0])
    expect(await holder.evaluate((element) => getComputedStyle(element).boxShadow)).not.toBe('none')
    const [drawn, area, seat, pass, box] = await Promise.all([
        holder.boundingBox(),
        actionArea(page).boundingBox(),
        actionArea(page).locator('.seat').first().boundingBox(),
        actionArea(page).getByRole('button', { name: 'Pass', exact: true }).boundingBox(),
        actionArea(page).locator('.auction').boundingBox()
    ])
    if (!drawn || !area || !seat || !pass || !box) throw Error('No certificate, token or Pass box')
    expect(drawn.x - area.x).toBeLessThan(16)
    expect(seat.x).toBeGreaterThan(drawn.x + drawn.width)
    expect(pass.y).toBeGreaterThan(drawn.y + drawn.height - 2)
    expect(box.height).toBeLessThan(BASE_AUCTION_BOX - 10)
    await expectOnScreen(page, actionArea(page).getByRole('button', { name: 'Pass', exact: true }))
    await expectSeatChipsInside(page)
}

test('on a phone the auction draws the share certificate at the box’s left, at most 62 × 42, tilted and drawn at its size, the tokens to its right and the controls under both, the box shorter than before', async ({
    page
}) => {
    await expectSmallCertificate(page)
})

test('placing track zooms to the picks at 37 px a hex or more, each in view tappable at its centre, and End expansion returns the view', async ({
    page
}) => {
    await openChicagoTurn(page)
    await expectMapStill(page)
    // The map's place on screen, to the pixel.
    const place = async () => {
        const box = await map(page).boundingBox()
        return box && [box.x, box.y, box.width, box.height].map(Math.round)
    }
    const before = await place()
    await chooseDecision(page, 'Expansion')
    await press(page, actionArea(page).locator('button.railroad').first())
    await expectNearestPicksTappable(page)
    const end = actionArea(page).getByRole('button', { name: 'End expansion' })
    await expectOnScreen(page, end)
    await press(page, end)
    await expect(actionArea(page)).toContainText('Pick an Action')
    await expect.poll(place).toEqual(before)
})

test('a table opened mid-expansion at 390 × 844 zooms to the picks, and End expansion returns the map to the cover rest', async ({
    page
}) => {
    await openScenario(page, 'Expansion')
    await expectNearestPicksTappable(page)
    await expectMapStill(page)
    const end = actionArea(page).getByRole('button', { name: 'End expansion' })
    await expectOnScreen(page, end)
    await press(page, end)
    await expect(actionArea(page)).not.toContainText('End expansion')
    await expectMapAtRest(page)
})

test('the tracks block sits at the top of the pane a swipe to the end at 390 px, under its own heading and above the Railroads, its values the state’s, nothing cut; nothing named Tracks in the game column', async ({
    page
}) => {
    await expectTracksInPane(page)
})

test('at 390 px the railroads stack in the pane a swipe to the end, each shorter than before with its line of share circles, all five on screen without scrolling the pane; the Players tab lists none, and the game column stays 90 vw', async ({
    page
}) => {
    await expectRailroadsPane(page)
})

test('at 390 px a seat holding two shares of a railroad shows two circles with its initial in the pane, then an open circle per unsold share, the line named once with the counts', async ({
    page
}) => {
    await openScenario(page, 'Shared city')
    await table(page)
        .locator('.table-scroller')
        .evaluate((element) => element.scrollTo({ left: element.scrollWidth, behavior: 'instant' }))
    const cards = table(page)
        .locator('.end-column')
        .getByRole('region', { name: 'Railroads' })
        .locator('[data-railroad]')
    await expect(cards.first()).toBeInViewport({ ratio: 1 })
    await expectTwoSharesOfOne(page, cards)
})

// The Decisions stack in three rows under the band: each button the same width at the left, its
// track after it with the cube on the box its marker stands on, nothing scrolling sideways.
async function expectDecisionRows(page: Page) {
    await openChicagoTurn(page)
    const views = await session(page, (s) => s.decisions)
    const area = await actionArea(page).boundingBox()
    if (!area) throw Error('No action area box')
    let above = area.y
    let width = 0
    for (const view of views) {
        const group = actionArea(page).locator(`[data-decision="${view.decision}"]`)
        const button = group.getByRole('button')
        await expect(button).toHaveAccessibleName(
            `${view.decision}, ${view.marker + 1} of ${view.end}`
        )
        await expect(group.locator('.box')).toHaveCount(view.end + 1)
        const cubeAt = await group.evaluate((element) => {
            const cube = element.querySelector('.cube')?.getBoundingClientRect()
            const centre = cube ? cube.x + cube.width / 2 : -1
            return [...element.querySelectorAll('.box')].findIndex((box) => {
                const edges = box.getBoundingClientRect()
                return centre >= edges.left && centre <= edges.right
            })
        })
        expect(cubeAt).toBe(view.marker)
        const row = await group.boundingBox()
        const face = await button.boundingBox()
        if (!row || !face) throw Error('No Decision box')
        expect(row.y).toBeGreaterThanOrEqual(above)
        expect(face.x - area.x).toBeLessThan(20)
        expect(row.x + row.width).toBeLessThanOrEqual(area.x + area.width)
        expect(face.height).toBeGreaterThanOrEqual(34)
        if (width) expect(Math.abs(face.width - width)).toBeLessThan(0.5)
        width = face.width
        above = row.y + row.height
    }
    await expectNoSidewaysScroll(page)
}

test('the Decisions stack in three rows at 390 px, the buttons one width, nothing scrolling sideways', async ({
    page
}) => {
    await expectDecisionRows(page)
})

test.describe('on a 375 px phone', () => {
    test.use({ viewport: { width: 375, height: 812 } })

    test('the Decisions stack in three rows, the buttons one width, nothing scrolling sideways', async ({
        page
    }) => {
        await expectDecisionRows(page)
    })

    test('six auction chips, without names, keep inside the box in at most two rows', async ({
        page
    }) => {
        await expectSeatChipsInside(page)
    })

    test('the band shows the high bid and the bidder’s seat circle, not the name, named for both, and a bid never makes the band taller', async ({
        page
    }) => {
        await expectHighBidderCircle(page)
    })

    test('Capitalization’s five shares sit three to a row over a full-width Offer no share, each whole and 37 px tall or more, and the map’s frame keeps its bottom on screen with nothing under it, the play area not scrolling', async ({
        page
    }) => {
        await expectOffersThreeToARow(page)
    })

    test('Expansion’s five railroads sit three to a row over a full-width Build nothing, each whole and 37 px tall or more, and the map’s frame keeps its bottom on screen with nothing under it, the play area not scrolling', async ({
        page
    }) => {
        await expectRailroadsThreeToARow(page)
    })

    test('the auction draws the share certificate at the box’s left, at most 62 × 42, tilted and drawn at its size, the tokens to its right and the controls under both, the box shorter than before', async ({
        page
    }) => {
        await expectSmallCertificate(page)
    })

    test('the map’s frame sits 6 px inside the play area, as wide as before and no taller than its cap, nothing under it, the map’s hex no smaller', async ({
        page
    }) => {
        await expectFrameFigures(page)
    })

    test('on an opening auction with its Up next row, a six-seat opening auction, a later auction, a Decision, Capitalization with five shares, Expansion with five railroads and the waiting view at its tallest the map’s frame keeps one height, its bottom on screen with nothing under it, the play area not scrolling, and on the tallest box it takes all the room', async ({
        page
    }) => {
        await expectFrameFitsEveryBox(page)
    })

    test('the tracks block sits at the top of the pane a swipe to the end, under its own heading and above the Railroads, its values the state’s, nothing cut; nothing named Tracks in the game column', async ({
        page
    }) => {
        await expectTracksInPane(page)
    })

    test('the railroads stack in the pane a swipe to the end, each shorter than before with its line of share circles, all five on screen without scrolling the pane; the Players tab lists none, and the game column stays 90 vw', async ({
        page
    }) => {
        await expectRailroadsPane(page)
    })

    test('the panel and the map both show, with nothing scrolling sideways', async ({ page }) => {
        await createGame(page)
        await expectOnScreen(page, actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ }))
        await playOpeningsByHand(page)
        await chooseDecision(page, 'Expansion')
        await press(page, actionArea(page).locator('button.railroad').first())
        await tapPick(page, actionArea(page).getByRole('button', { name: 'End expansion' }))
    })

    test('a Development whose picks span the map shows the nearest group of them at 37 px a hex or more, each one tappable at its centre', async ({
        page
    }) => {
        await openScenario(page, 'Chicago and the wabash auction')
        await finishAuction(page)
        await chooseDecision(page, 'Development')
        await expect(actionArea(page)).toContainText('Develop a hex')
        // The scenario's picks run from Chicago to the coast, wider than the frame at 37 px a hex.
        expect(await session(page, (s) => s.picks.length)).toBeGreaterThan(20)
        await expectNearestPicksTappable(page)
    })
})

test.describe('on a 375 × 667 phone', () => {
    test.use({ viewport: { width: 375, height: 667 } })

    test('the map’s frame keeps its bottom on screen on an auction and on a Decision turn, nothing under it, and is no shorter than before', async ({
        page
    }) => {
        const before = frameHeightBefore(667)
        await openScenario(page, 'Chicago and the wabash auction')
        expect((await boardFrameFigures(page)).height).toBeGreaterThanOrEqual(before - 0.5)
        await expectNothingUnderFrame(page)
        await finishAuction(page)
        await expect(actionArea(page)).toContainText('Pick an Action')
        expect((await boardFrameFigures(page)).height).toBeGreaterThanOrEqual(before - 0.5)
        await expectNothingUnderFrame(page)
    })
})

// The height the site's navbar publishes for the table, read where the site sets it.
function navbarHeight(page: Page) {
    return page.evaluate(() =>
        parseFloat(
            getComputedStyle(document.documentElement).getPropertyValue('--app-navbar-height')
        )
    )
}

test.describe('on a 390 × 760 phone', () => {
    // A height where the frame ends at the screen's bottom, less than its full height.
    test.use({ viewport: { width: 390, height: 760 } })

    test('on an opening auction with its Up next row, a six-seat opening auction, a later auction, a Decision, Capitalization with five shares, Expansion with five railroads and the waiting view at its tallest the map’s frame keeps one height, its bottom on screen with nothing under it, the play area not scrolling, and on the tallest box it takes all the room', async ({
        page
    }) => {
        await expectFrameFitsEveryBox(page)
    })

    test('Capitalization’s five shares sit three to a row over a full-width Offer no share, each whole and 37 px tall or more, and the map’s frame keeps its bottom on screen with nothing under it, the play area not scrolling', async ({
        page
    }) => {
        await expectOffersThreeToARow(page)
    })

    test('Expansion’s five railroads sit three to a row over a full-width Build nothing, each whole and 37 px tall or more, and the map’s frame keeps its bottom on screen with nothing under it, the play area not scrolling', async ({
        page
    }) => {
        await expectRailroadsThreeToARow(page)
    })

    test('with the site’s bars 20 px taller, the map’s frame is 20 px shorter, its bottom on screen with nothing under it, on an auction and on a Decision turn', async ({
        page
    }) => {
        await openScenario(page, 'Chicago and the wabash auction')
        const bar = await navbarHeight(page)
        const frame = (await boardFrameFigures(page)).height
        expect(frame).toBeLessThan(0.4 * 760 + 25 + TRACKS_BLOCK_AND_GAP - 1)
        await expectNothingUnderFrame(page)

        // The site's navbar 20 px taller; the site publishes its height as before.
        await page.addInitScript(() => {
            document.addEventListener('DOMContentLoaded', () => {
                const style = document.createElement('style')
                style.textContent = 'nav { border-bottom: 20px solid transparent; }'
                document.head.append(style)
            })
        })
        await openScenario(page, 'Chicago and the wabash auction')
        expect(await navbarHeight(page)).toBeCloseTo(bar + 20, 1)
        expect((await boardFrameFigures(page)).height).toBeCloseTo(frame - 20, 0)
        await expectNothingUnderFrame(page)
        await finishAuction(page)
        await expect(actionArea(page)).toContainText('Pick an Action')
        expect((await boardFrameFigures(page)).height).toBeCloseTo(frame - 20, 0)
        await expectNothingUnderFrame(page)
    })
})
