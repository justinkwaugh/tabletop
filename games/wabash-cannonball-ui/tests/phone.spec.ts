import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    DEVELOPMENT_CUBES,
    INDUSTRIAL_CITIES,
    INDUSTRIAL_CITY_TRACKS,
    mapHex
} from '@tabletop/wabash-cannonball'
import {
    actionArea,
    createGame,
    decisionButton,
    expectChatReadable,
    expectLastDividendTickets,
    expectShareCircles,
    expectTwoSharesOfOne,
    expectMapStill,
    expectNoSidewaysScroll,
    failOnPageErrors,
    header,
    map,
    openScenario,
    phoneActions,
    phoneDevelopment,
    picksInFrame,
    playOpeningsByHand,
    press,
    session,
    table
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

// Presses a Decision's tile in the Actions, on screen, and waits until the session has staged it.
async function chooseDecision(page: Page, name: string) {
    const button = decisionButton(page, name)
    await expectOnScreen(page, button)
    await press(page, button)
    await expect
        .poll(() => page.evaluate(() => window.wabashSession.stagedDecision ?? 'none'))
        .toBe(name)
}

// The player is choosing a Decision with none staged: the header's "Pick an Action" tag, and no
// action box, since the Decisions are chosen on their tiles.
async function expectPickAnAction(page: Page) {
    await expect(header(page)).toContainText('Pick an Action')
    await expect(table(page).locator('.action-area')).toHaveCount(0)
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

// A payout showing in the action area: its panel, named by its title, and Continue on screen,
// which puts it away and shows what it was over.
async function continuePayout(page: Page, title: string) {
    const panel = actionArea(page).getByRole('region', { name: title, exact: true })
    await expect(panel).toBeVisible()
    const go = panel.getByRole('button', { name: 'Continue', exact: true })
    await expectOnScreen(page, go)
    await press(page, go)
    await expect(panel).toHaveCount(0)
}

// The Chicago scenario opens on its Chicago Dividend; Continue shows the Wabash auction.
async function openChicagoAuction(page: Page) {
    await openScenario(page, 'Chicago and the wabash auction')
    await continuePayout(page, 'Chicago Dividend')
    expect(await session(page, (s) => s.gameState.shareAuction?.railroadId)).toBe('Wabash')
}

// The Chicago scenario with its payout continued from and its Wabash auction passed out, so Dana
// is choosing a Decision.
async function openChicagoDecision(page: Page) {
    await openChicagoAuction(page)
    await finishAuction(page)
    await expectPickAnAction(page)
}

function count(page: Page, what: 'track' | 'developed') {
    return session(
        page,
        (s) =>
            s.gameState.railroads.reduce((sum, railroad) => sum + railroad.track.length, 0) * 1000 +
            s.gameState.developed.length
    ).then((value) => (what === 'track' ? Math.floor(value / 1000) : value % 1000))
}

// The map at rest on a phone: a cover fit, the map's height filling the frame (its top at the
// frame's top), wider than the frame and centred in it, so it pans sideways.
async function expectCoverRest(page: Page) {
    await expectMapStill(page)
    const frame = await table(page).locator('.board-frame').boundingBox()
    const board = await map(page).boundingBox()
    if (!frame || !board) throw Error('No frame or map box')
    expect(Math.abs(board.height - frame.height)).toBeLessThanOrEqual(1)
    expect(Math.abs(board.y - frame.y)).toBeLessThanOrEqual(1)
    expect(board.width).toBeGreaterThan(frame.width)
    expect(Math.abs(board.x + board.width / 2 - (frame.x + frame.width / 2))).toBeLessThan(1)
}

// The map's frame on a phone: 6 px inside the game column's sides, last in the column, at least
// half the screen tall. Where the action box leaves room, the frame fills the column under it;
// where it leaves less than half the screen, the column scrolls and the frame keeps half the
// screen. At rest (not zoomed to a step's picks) the map is at a cover fit.
async function expectMapFrame(page: Page, phase: string, atRest = true) {
    const viewport = page.viewportSize()
    if (!viewport) throw Error('No viewport')
    const figures = await table(page)
        .locator('.board-frame')
        .evaluate((frame) => {
            const play = frame.closest('.play')
            if (!(play instanceof HTMLElement)) return undefined
            const box = frame.getBoundingClientRect()
            const area = play.getBoundingClientRect()
            return {
                left: box.left - area.left,
                right: area.right - box.right,
                height: box.height,
                last: frame.nextElementSibling === null,
                scrolls: play.scrollHeight - play.clientHeight > 1,
                // From the frame's bottom to the play area's bottom padding, scrolled to the end.
                room:
                    area.bottom -
                    parseFloat(getComputedStyle(play).paddingBottom) -
                    box.bottom +
                    (play.scrollHeight - play.clientHeight - play.scrollTop)
            }
        })
    if (!figures) throw Error('No play area round the map')
    expect(figures.left, phase).toBeCloseTo(6, 0)
    expect(figures.right, phase).toBeCloseTo(6, 0)
    expect(figures.last, phase).toBe(true)
    expect(figures.height, phase).toBeGreaterThanOrEqual(viewport.height / 2 - 0.5)
    if (figures.scrolls) {
        expect(Math.abs(figures.height - viewport.height / 2), phase).toBeLessThanOrEqual(1)
    }
    expect(Math.abs(figures.room), phase).toBeLessThanOrEqual(1)
    if (atRest) await expectCoverRest(page)
    await expectNoSidewaysScroll(page)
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

// The waiting view at its tallest: the last step is a Capitalization turn with its auction, every
// line of it shown, then the line naming who is being waited on.
async function openTallestWaitingView(page: Page) {
    await openScenario(page, 'Five shares to offer')
    await viewAsWaitingSeat(page)
    const view = actionArea(page).locator('.waiting-view')
    await expect(view.locator('.waiting')).toHaveText(/ is choosing an Action$/)
    const lines = await view
        .locator('.last')
        .evaluate((last) => ({ shown: last.clientHeight, all: last.scrollHeight }))
    expect(lines.shown).toBeGreaterThan(100)
    expect(lines.all).toBeLessThanOrEqual(lines.shown + 1)
}

// The game column, top to bottom: the turn header, the Actions, the action area when it has
// something to ask, and the map's frame last.
async function expectColumnOrder(page: Page) {
    const parts = ['.header', '.strip.phone-actions', '.action-area', '.board-frame']
    const boxes = await table(page)
        .locator('.game-column')
        .evaluate(
            (column, selectors) =>
                selectors.flatMap((selector) => {
                    const box = column.querySelector(selector)?.getBoundingClientRect()
                    return box ? [{ selector, top: box.top, bottom: box.bottom }] : []
                }),
            parts
        )
    expect(boxes.map((box) => box.selector)).toEqual(
        expect.arrayContaining(['.header', '.strip.phone-actions', '.board-frame'])
    )
    for (const [index, box] of boxes.entries()) {
        if (index > 0) {
            expect(box.top, box.selector).toBeGreaterThanOrEqual(boxes[index - 1].bottom - 0.5)
        }
    }
}

// Every phase a phone shows in its action area: the opening auction with its Up next row, a
// payout, a later auction, a Decision (no box), Development, Capitalization with five shares,
// Expansion with five railroads, the build band and the waiting view at its tallest.
async function expectMapFrameInEveryPhase(page: Page) {
    test.setTimeout(120_000)
    await openScenario(page, 'Opening auction')
    await expect(actionArea(page)).toContainText('Up next')
    await expectColumnOrder(page)
    await expectMapFrame(page, 'opening auction')
    await openScenario(page, 'Chicago and the wabash auction')
    await expectMapFrame(page, 'Chicago Dividend')
    await continuePayout(page, 'Chicago Dividend')
    await expectMapFrame(page, 'later auction')
    await finishAuction(page)
    await expectPickAnAction(page)
    await expectColumnOrder(page)
    await expectMapFrame(page, 'Decision')
    // A step's first picks zoom the map off its rest.
    await chooseDecision(page, 'Development')
    await expectMapFrame(page, 'Development', false)
    await openFiveOffers(page)
    await expectColumnOrder(page)
    await expectMapFrame(page, 'Capitalization with five shares')
    await openFiveRailroads(page)
    await expectMapFrame(page, 'Expansion with five railroads')
    await openScenario(page, 'Expansion')
    await expectMapFrame(page, 'building track', false)
    await openTallestWaitingView(page)
    await expectMapFrame(page, 'the waiting view at its tallest')
}

// The Actions at the top of a phone's game column: the three Decisions in one row, one width,
// inside the column, each its name whole on a line of its own over its meter, a segment a time to
// End, and its count ("0/4", or "End"), at least 34 px tall, named by the Decision and its count;
// nothing scrolls sideways.
async function expectActionsRow(page: Page) {
    const strip = phoneActions(page)
    await expect(strip).toHaveCount(1)
    const views = await session(page, (s) => s.decisions)
    expect(views.map((view) => view.decision)).toEqual([
        'Capitalization',
        'Development',
        'Expansion'
    ])
    const column = await table(page).locator('.game-column').boundingBox()
    if (!column) throw Error('No game column box')
    const tiles: { x: number; y: number; width: number; height: number }[] = []
    for (const view of views) {
        const label = view.available
            ? `${view.decision}, ${view.marker} of ${view.end}`
            : `${view.decision}, at End`
        const tile = strip.getByLabel(label, { exact: true })
        await expect(tile).toHaveCount(1)
        await expect(tile.locator('.name')).toHaveText(view.decision)
        await expect(tile.locator('.value')).toHaveText(
            view.available ? `${view.marker}/${view.end}` : 'End'
        )
        await expect(tile.locator('.seg')).toHaveCount(view.end)
        const fit = await tile.evaluate((element) => {
            const name = element.querySelector('.name')
            const meter = element.querySelector('.meter')?.getBoundingClientRect()
            return {
                whole: !!name && name.scrollWidth <= name.clientWidth,
                ownLine: !!name && !!meter && name.getBoundingClientRect().bottom <= meter.top + 0.5
            }
        })
        expect(fit, view.decision).toEqual({ whole: true, ownLine: true })
        const box = await tile.boundingBox()
        if (!box) throw Error(`No box for ${view.decision}`)
        expect(box.height, view.decision).toBeGreaterThanOrEqual(34)
        expect(box.x).toBeGreaterThanOrEqual(column.x)
        expect(box.x + box.width).toBeLessThanOrEqual(column.x + column.width)
        tiles.push(box)
    }
    for (const [index, tile] of tiles.entries()) {
        expect(Math.abs(tile.y - tiles[0].y)).toBeLessThan(1)
        expect(Math.abs(tile.width - tiles[0].width)).toBeLessThan(1)
        if (index > 0) {
            expect(tile.x).toBeGreaterThanOrEqual(tiles[index - 1].x + tiles[index - 1].width)
        }
    }
    await expectNoSidewaysScroll(page)
}

// The Actions on a phone: on a new game's opening auction every meter counts from 0, and on a
// Decision turn the three tiles are keys, under the header's "Pick an Action".
async function expectActionsRowEverywhere(page: Page) {
    await createGame(page)
    await expect(phoneActions(page).locator('.value')).toHaveText(['0/3', '0/4', '0/5'])
    await expectActionsRow(page)
    await openChicagoDecision(page)
    await expect(phoneActions(page).getByRole('button')).toHaveCount(3)
    await expectActionsRow(page)
}

// A prompt's heading on a phone: the title and the choice of nothing on one line.
async function expectNothingInHeading(page: Page, title: string, nothing: string) {
    const band = actionArea(page).locator('.band')
    await expect(band.locator('.title')).toHaveText(title)
    const button = band.getByRole('button', { name: nothing, exact: true })
    await expectOnScreen(page, button)
    const [heading, choice] = await Promise.all([
        band.locator('.title').boundingBox(),
        button.boundingBox()
    ])
    if (!heading || !choice) throw Error(`No box for ${title} or ${nothing}`)
    const middle = heading.y + heading.height / 2
    expect(middle).toBeGreaterThan(choice.y)
    expect(middle).toBeLessThan(choice.y + choice.height)
    expect(choice.x).toBeGreaterThan(heading.x + heading.width)
}

// Five choices on a phone (Capitalization's shares, Expansion's railroads): one row of five
// small chips, each two lines (the railroad over its figures), whole, inside the action area,
// at least 34 px tall; nothing scrolls sideways.
async function expectFiveChips(page: Page, chips: Locator) {
    const shown = await chips.evaluateAll((all) =>
        all.map((chip) => {
            const box = chip.getBoundingClientRect()
            const [first, second] = [...chip.children].map((part) => part.getBoundingClientRect())
            const area = chip.closest('.action-area')?.getBoundingClientRect()
            return {
                x: box.x,
                y: box.y,
                right: box.right,
                height: box.height,
                twoLines: !!first && !!second && first.bottom <= second.top + 0.5,
                inside: !!area && box.left >= area.left && box.right <= area.right,
                // Every part inside the chip's box (a text box's side bearings within 0.5 px).
                cut: [...chip.querySelectorAll('*')].flatMap((part) => {
                    const own = part.getBoundingClientRect()
                    return own.left < box.left - 0.5 ||
                        own.right > box.right + 0.5 ||
                        own.top < box.top - 0.5 ||
                        own.bottom > box.bottom + 0.5
                        ? [part.textContent ?? part.tagName]
                        : []
                }),
                text: chip.textContent?.replace(/\s+/g, ' ').trim() ?? ''
            }
        })
    )
    expect(shown).toHaveLength(5)
    for (const [index, chip] of shown.entries()) {
        expect(Math.abs(chip.y - shown[0].y), chip.text).toBeLessThan(1)
        if (index > 0) expect(chip.x, chip.text).toBeGreaterThanOrEqual(shown[index - 1].right)
        expect(chip.height, chip.text).toBeGreaterThanOrEqual(34)
        expect(chip, chip.text).toMatchObject({ twoLines: true, inside: true, cut: [] })
    }
    await expectNoSidewaysScroll(page)
    return shown
}

// Capitalization's five shares, each its railroad over its minimum, "No share" in the heading.
async function expectFiveOffers(page: Page) {
    await openFiveOffers(page)
    await expectNothingInHeading(page, 'Choose a share to offer', 'No share')
    await expect(actionArea(page).getByRole('button', { name: 'Offer no share' })).toHaveCount(0)
    const minimums = await session(page, (s) => s.shareOffers.map((offer) => offer.minimum))
    const shown = await expectFiveChips(page, actionArea(page).locator('button.offer'))
    for (const [index, minimum] of minimums.entries()) {
        expect(shown[index].text).toMatch(new RegExp(`^\\S+ min \\$${minimum}$`))
    }
}

// Expansion's five railroads, each its railroad over its treasury and the track it has left with
// the locomotive and no slash, as the state has them; "Build nothing" in the heading.
async function expectFiveRailroads(page: Page) {
    await openFiveRailroads(page)
    await expectNothingInHeading(page, 'Build a railroad', 'Build nothing')
    const choices = await session(page, (s) =>
        s.expandChoices.map((choice) => ({ treasury: choice.treasury, left: choice.cubesLeft }))
    )
    const chips = actionArea(page).locator('button.railroad')
    await expectFiveChips(page, chips)
    for (const [index, { treasury, left }] of choices.entries()) {
        const figures = chips.nth(index).getByRole('img')
        await expect(figures).toHaveAccessibleName(`Treasury $${treasury}, ${left} track left`)
        await expect(figures.locator('.slash')).toHaveCount(0)
        await expect(figures.locator('.loco')).toBeVisible()
        await expect(figures).toHaveText(`$${treasury}${left}`)
    }
}

// Six seats, one with a 16-letter name and one hyphenated, as long as names come.
const LONG_SEATS = ['Dana', 'Annabelle-Rhys', 'Danadanadanadana', 'Tovah', 'Imre', 'Bea']

// The children of an element sit on one line: each one's middle inside every other's height.
function oneLine(element: Element) {
    const parts = [...element.children].map((child) => child.getBoundingClientRect())
    return parts.every((part) =>
        parts.every(
            (other) =>
                part.top + part.height / 2 > other.top && part.top + part.height / 2 < other.bottom
        )
    )
}

// The auction on a phone: the band one line; the share certificate at the box's left, drawn at
// 60 × 40 and tilted 2° to the left; the bidders' chips, each named and showing its name (to "…"
// where it does not fit) and bid, two to a row in bidding order, to the certificate's right; the
// bid controls under both on one row, centred, each 36 px tall, the − and + inside the field 34; every part whole inside the box.
async function expectAuctionOnPhone(page: Page) {
    const area = actionArea(page)
    const band = area.locator('.band')
    expect(await band.evaluate(oneLine)).toBe(true)
    expect(await band.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)

    const holder = area.locator('.certificate-holder')
    const certificate = holder.locator('svg.certificate')
    await expect(certificate).toHaveCount(1)
    expect(
        await holder.evaluate((element) =>
            element instanceof HTMLElement ? [element.offsetWidth, element.offsetHeight] : []
        )
    ).toEqual([60, 40])
    // Drawn at its displayed size: the drawing fills the holder, with no transform of its own.
    expect(
        await certificate.evaluate((svg) => [
            svg.clientWidth,
            svg.clientHeight,
            getComputedStyle(svg).transform
        ])
    ).toEqual([60, 40, 'none'])
    // Tilted two degrees to the left where it stands in the grid: a rotation and no shift.
    const [a, b, , , e, f] = (
        (await holder.evaluate((element) => getComputedStyle(element).transform)).match(
            /-?[\d.e-]+/g
        ) ?? []
    ).map(Number)
    expect((Math.atan2(b, a) * 180) / Math.PI).toBeCloseTo(-2, 1)
    expect([e, f]).toEqual([0, 0])

    const seats = await session(page, (s) =>
        (s.auction?.seats ?? []).map((seat) => s.getPlayerName(seat.playerId))
    )
    const chips = area.locator('.bidder')
    await expect(chips).toHaveCount(seats.length)
    const read = await chips.evaluateAll((all) =>
        all.map((chip) => {
            const box = chip.getBoundingClientRect()
            const name = chip.querySelector('.who-name')
            const box2 = chip.closest('.action-area')?.getBoundingClientRect()
            return {
                label: chip.getAttribute('aria-label') ?? '',
                name: name?.textContent ?? '',
                // A name too long for its chip runs to "…".
                nameFits:
                    !!name &&
                    (name.scrollWidth <= name.clientWidth ||
                        getComputedStyle(name).textOverflow === 'ellipsis'),
                cut: chip.scrollWidth > chip.clientWidth + 0.5,
                inside: !!box2 && box.left >= box2.left && box.right <= box2.right,
                x: box.x,
                y: box.y,
                right: box.right,
                bottom: box.bottom
            }
        })
    )
    for (const [index, chip] of read.entries()) {
        expect(chip.label.startsWith(`${seats[index]}, `), chip.label).toBe(true)
        expect(chip.name).toBe(seats[index])
        expect(chip, chip.label).toMatchObject({ nameFits: true, cut: false, inside: true })
        const first = read[index - (index % 2)]
        expect(Math.abs(chip.y - first.y), chip.label).toBeLessThan(1)
        if (index % 2 === 1) expect(chip.x).toBeGreaterThanOrEqual(first.right)
        else expect(Math.abs(chip.x - read[0].x)).toBeLessThan(1)
        if (index >= 2) expect(chip.y).toBeGreaterThanOrEqual(read[index - 2].bottom)
    }
    expect(new Set(read.map((chip) => Math.round(chip.x))).size).toBe(Math.min(2, read.length))

    const drawn = await holder.boundingBox()
    if (!drawn) throw Error('No certificate box')
    expect(read[0].x).toBeGreaterThan(drawn.x + drawn.width)

    if (await session(page, (s) => s.bidding)) {
        const pass = area.getByRole('button', { name: 'Pass', exact: true })
        const controls = [
            area.locator('.field'),
            area.getByRole('button', { name: /^Bid \$\d+$/ }),
            pass
        ]
        const boxes = await Promise.all(controls.map((control) => control.boundingBox()))
        const whole = await area.boundingBox()
        const shown = boxes.flatMap((box) => (box ? [box] : []))
        if (shown.length !== controls.length || !whole) throw Error('No box for a bid control')
        const under = Math.max(drawn.y + drawn.height, ...read.map((chip) => chip.bottom))
        // 36 px each, so the − and + inside the field's 1 px edge are 34 px targets.
        for (const box of shown) {
            expect(Math.abs(box.height - 36)).toBeLessThan(0.5)
            expect(Math.abs(box.y - shown[0].y)).toBeLessThan(1)
            expect(box.y).toBeGreaterThanOrEqual(under - 0.5)
        }
        const left = shown[0].x
        const right = shown[2].x + shown[2].width
        expect(Math.abs((left + right) / 2 - (whole.x + whole.width / 2))).toBeLessThan(1.5)
        await expectOnScreen(page, pass)
    }
    await expectNoSidewaysScroll(page)
}

// A six-seat opening auction with the longest names: a bid and four passes put every bid state in
// the chips; the band, one line, keeps its height through them, with "Up next" and no kind.
async function expectSixSeatAuction(page: Page) {
    await createGame(page, LONG_SEATS)
    const band = actionArea(page).locator('.band')
    await expect(band).toContainText('Up next')
    await expect(band.locator('.terms')).toHaveCount(0)
    const before = (await band.boundingBox())?.height ?? 0
    await expectAuctionOnPhone(page)
    await press(page, actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ }))
    for (let seat = 0; seat < 4; seat++) {
        await press(page, actionArea(page).getByRole('button', { name: 'Pass', exact: true }))
    }
    await expect(actionArea(page).locator('.bidder.passed')).toHaveCount(4)
    await expect(actionArea(page).locator('.bidder.to-act')).toHaveCount(1)
    await expect(actionArea(page).locator('.bidder.leading')).toHaveCount(1)
    await expectAuctionOnPhone(page)
    expect(Math.abs(((await band.boundingBox())?.height ?? 0) - before)).toBeLessThanOrEqual(1)
}

// The Development panel at the top of a phone's pane a swipe to the end: under its "Development"
// heading and above the Railroads, its cities and cubes two to a row with the state's values,
// nothing cut; the game column holds only the Actions.
async function expectDevelopmentPane(page: Page) {
    await openChicagoDecision(page)
    const column = table(page).locator('.game-column')
    const pane = table(page).locator('.end-column')
    await expect(column.getByRole('region', { name: 'Development' })).toHaveCount(0)
    await expect(column.getByRole('group', { name: 'Development', exact: true })).toHaveCount(0)
    await expect(phoneDevelopment(page)).toHaveCount(1)
    await expect(pane.getByRole('region', { name: 'Development', exact: true })).toHaveCount(1)
    await expect(phoneDevelopment(page)).not.toBeInViewport({ ratio: 0.5 })

    // A swipe to the end of the row.
    await table(page)
        .locator('.table-scroller')
        .evaluate((element) => element.scrollTo({ left: element.scrollWidth, behavior: 'instant' }))
    const panel = phoneDevelopment(page)
    await expect(panel).toBeInViewport({ ratio: 1 })
    const heading = pane.getByRole('heading', { name: 'Development', exact: true })
    const railroads = pane.getByRole('heading', { name: 'Railroads', exact: true })
    const [top, block, next, end] = await Promise.all([
        heading.boundingBox(),
        panel.boundingBox(),
        railroads.boundingBox(),
        pane.boundingBox()
    ])
    if (!top || !block || !next || !end) throw Error('No box for the pane, a heading or the panel')
    expect(top.y - end.y).toBeLessThan(1)
    expect(block.y).toBeGreaterThanOrEqual(top.y + top.height - 0.5)
    expect(next.y).toBeGreaterThanOrEqual(block.y + block.height)
    expect(top.x).toBeCloseTo(next.x, 0)

    // Two tiles to a row: Detroit and Wheeling, Pittsburgh and the cubes.
    const rows = await panel.locator('.tile').evaluateAll((tiles) => {
        const lines: { top: number; names: string[] }[] = []
        for (const tile of tiles) {
            const top = tile.getBoundingClientRect().top
            const name = tile.querySelector('.name')?.textContent ?? ''
            const line = lines.find((other) => Math.abs(other.top - top) < 1)
            if (line) line.names.push(name)
            else lines.push({ top, names: [name] })
        }
        return lines.map((line) => line.names)
    })
    expect(rows).toEqual([
        ['Detroit', 'Wheeling'],
        ['Pittsburgh', 'Cubes']
    ])

    // The values: each city's track with its value filled, and the cubes left.
    const industry = await session(page, (s) => s.gameState.industry)
    for (const city of INDUSTRIAL_CITIES) {
        const values = INDUSTRIAL_CITY_TRACKS[city]
        const at = values[industry[city]]
        const row = panel.getByRole('group', { name: `${mapHex(city).name}, ${at}`, exact: true })
        await expect(row.locator('.tick')).toHaveText(values.map(String))
        await expect(row.locator('.tick.at')).toHaveText(String(at))
    }
    const cubes = await session(page, (s) => s.gameState.developmentCubesLeft())
    const supply = panel.getByRole('group', {
        name: `${cubes} development cubes left`,
        exact: true
    })
    await expect(supply.locator('.value')).toHaveText(`${cubes}/${DEVELOPMENT_CUBES}`)

    const cut = await panel.evaluate((element) => {
        const edges = element.getBoundingClientRect()
        return [...element.querySelectorAll('*')].flatMap((inner) => {
            const own = inner.getBoundingClientRect()
            if (own.width <= 1) return []
            const outside = own.left < edges.left - 0.5 || own.right > edges.right + 0.5
            const clipped = inner.clientWidth > 0 && inner.scrollWidth > inner.clientWidth + 0.5
            return outside || clipped ? [inner.textContent ?? ''] : []
        })
    })
    expect(cut).toEqual([])
}

// The railroads in the pane a swipe to the end, under the Development panel: the five cards
// stacked at one left edge, each with its line of share circles, the pane scrolling to the last;
// the Players tab lists none, and the game column stays 90 vw.
async function expectRailroadsPane(page: Page) {
    await openChicagoDecision(page)
    const scroller = table(page).locator('.table-scroller')
    const column = await table(page).locator('.game-column').boundingBox()
    const viewport = page.viewportSize()
    if (!column || !viewport) throw Error('No game column or viewport')
    expect(Math.abs(column.width - viewport.width * 0.9)).toBeLessThanOrEqual(2)
    expect(column.x).toBeGreaterThanOrEqual(0)
    expect(column.x + column.width).toBeLessThanOrEqual(viewport.width)

    const pane = table(page).locator('.end-column')
    const cards = pane.getByRole('region', { name: 'Railroads' }).locator('[data-railroad]')
    await expect(cards).toHaveCount(5)
    await expect(cards.first()).not.toBeInViewport({ ratio: 0.5 })
    await scroller.evaluate((element) =>
        element.scrollTo({ left: element.scrollWidth, behavior: 'instant' })
    )
    const railroads = pane.getByRole('heading', { name: 'Railroads' })
    await expect(railroads).toBeInViewport()
    const [panel, heading] = await Promise.all([
        phoneDevelopment(page).boundingBox(),
        railroads.boundingBox()
    ])
    if (!panel || !heading) throw Error('No box for the Development panel or Railroads')
    expect(heading.y).toBeGreaterThanOrEqual(panel.y + panel.height)
    const lefts = await cards.evaluateAll((all) =>
        all.map((card) => Math.round(card.getBoundingClientRect().left))
    )
    expect(new Set(lefts).size).toBe(1)
    await expectShareCircles(page, cards)

    // The pane scrolls to its last card, whole on screen.
    await cards.nth(4).scrollIntoViewIfNeeded()
    await expect(cards.nth(4)).toBeInViewport({ ratio: 1 })
    await expectNoSidewaysScroll(page)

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
        const centre = { x: frame.left + frame.width / 2, y: frame.top + frame.height / 2 }
        const picks = [...svg.querySelectorAll('g.pick')].map((pick) => {
            const box = pick.getBoundingClientRect()
            const x = box.left + box.width / 2
            const y = box.top + box.height / 2
            const whole =
                box.left >= frame.left - 0.5 &&
                box.right <= frame.right + 0.5 &&
                box.top >= frame.top - 0.5 &&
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

// A finger's swipe across the screen at height `y`, `distance` px to the right (negative: left).
async function swipe(page: Page, y: number, distance: number) {
    const cdp = await page.context().newCDPSession(page)
    const width = page.viewportSize()?.width ?? 390
    const from = distance > 0 ? 10 : width - 10
    const steps = 20
    await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: from, y }]
    })
    for (let step = 1; step <= steps; step++) {
        await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: from + (distance * step) / steps, y }]
        })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
    // The pages glide to rest after the finger lifts.
    const scroller = table(page).locator('.table-scroller')
    let last = -1
    await expect
        .poll(async () => {
            await page.waitForTimeout(150)
            const left = await scroller.evaluate((element) => element.scrollLeft)
            const still = left === last
            last = left
            return still
        })
        .toBe(true)
}

// The controls the title draws outside the map that are under 34 px tall: the turn header's
// Undo, the Actions' keys, and the action area's buttons and bid field. The zoom controls, the
// sidebar's tabs and the history strip are the platform's, at its sizes.
async function shortTargets(page: Page, phase: string): Promise<string[]> {
    return table(page)
        .locator(
            [
                '.header button',
                '.strip button',
                '.action-area button:not(.step)',
                '.action-area .field'
            ].join(', ')
        )
        .evaluateAll(
            (controls, phase) =>
                controls.flatMap((control) => {
                    const box = control.getBoundingClientRect()
                    if (box.width === 0 || box.height >= 34 - 0.5) return []
                    const name =
                        control.getAttribute('aria-label') ??
                        control.textContent?.replace(/\s+/g, ' ').trim()
                    return [`${phase}: ${name} ${Math.round(box.height * 10) / 10} px`]
                }),
            phase
        )
}

test('a full turn of each Decision is playable at 390 × 844, every control on screen', async ({
    page
}) => {
    test.setTimeout(120_000)
    await createGame(page)
    await expectOnScreen(page, actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ }))
    await playOpeningsByHand(page)
    await expectPickAnAction(page)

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
    await expectPickAnAction(page)

    // Development: a pick tapped on the map, with the panel still on screen.
    await chooseDecision(page, 'Development')
    const developed = await count(page, 'developed')
    await tapPick(page, actionArea(page).getByRole('button', { name: 'Develop nothing' }))
    expect(await count(page, 'developed')).toBe(developed + 1)
    await expectPickAnAction(page)

    // Capitalization: a share offered from the panel, then its auction.
    await chooseDecision(page, 'Capitalization')
    const offer = actionArea(page).locator('button.offer').first()
    await expectOnScreen(page, offer)
    await press(page, offer)
    expect(await session(page, (s) => s.gameState.shareAuction?.kind)).toBe('Capitalization')
    await expectOnScreen(page, actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ }))
    await finishAuction(page)
    await expectPickAnAction(page)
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

test('the pages snap one per swipe: right to the sidebar, then left to the game column and on to the pane', async ({
    page
}) => {
    await openChicagoDecision(page)
    const scroller = table(page).locator('.table-scroller')
    expect(
        await scroller.evaluate((element) => {
            const columns = ['.side-column', '.game-column', '.end-column'].map(
                (selector) => element.querySelector(selector) ?? element
            )
            return [
                getComputedStyle(element).scrollSnapType,
                ...columns.map((column) => getComputedStyle(column).scrollSnapStop)
            ]
        })
    ).toEqual(['x mandatory', 'always', 'always', 'always'])
    const players = table(page).getByRole('tab', { name: 'Players' })
    const development = phoneDevelopment(page)
    const column = table(page).locator('.game-column')
    const y = ((await header(page).boundingBox())?.y ?? 0) + 10
    const scrolled = () => scroller.evaluate((element) => element.scrollLeft)
    // A finger's swipe: most of a page, quickly.
    const distance = (page.viewportSize()?.width ?? 390) - 90

    await swipe(page, y, distance)
    await expect(players).toBeInViewport()
    await expect(column).not.toBeInViewport({ ratio: 0.5 })
    const sidebar = await scrolled()
    await swipe(page, y, -distance)
    await expect(column).toBeInViewport({ ratio: 1 })
    await expect(players).not.toBeInViewport()
    await expect(development).not.toBeInViewport({ ratio: 0.5 })
    const game = await scrolled()
    expect(game).toBeGreaterThan(sidebar)
    await swipe(page, y, -distance)
    await expect(development).toBeInViewport({ ratio: 1 })
    await expect(column).not.toBeInViewport({ ratio: 0.5 })
})

test('in the Chat tab at 390 px a message, its time and the composer read at AA on the cream panel', async ({
    page
}) => {
    await openScenario(page, 'Chicago and the wabash auction')
    await expectChatReadable(page)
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

test('at rest the map shows its place names, none touching a hex’s circumcircle', async ({
    page
}) => {
    await openScenario(page, 'Chicago and the wabash auction')
    await expectCoverRest(page)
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
    // A hex's circumcircle has the hex's radius, 30 map units.
    for (const name of names) expect(name.nearest, name.text).toBeGreaterThan(30)
})

test('a payout shows over the Wabash auction with Continue on screen, the map still half the screen under it', async ({
    page
}) => {
    await openScenario(page, 'Chicago and the wabash auction')
    const panel = actionArea(page).getByRole('region', { name: 'Chicago Dividend', exact: true })
    await expect(panel).toContainText('reached Chicago')
    const go = panel.getByRole('button', { name: 'Continue', exact: true })
    expect((await go.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(34 - 0.5)
    await expectMapFrame(page, 'Chicago Dividend')
    await continuePayout(page, 'Chicago Dividend')
    await expect(actionArea(page).locator('.auction')).toBeVisible()
})

test('the game column holds the header with its Pick an Action tag, the Actions, the action box when it asks something, and the map last', async ({
    page
}) => {
    await openChicagoDecision(page)
    await expect(header(page).locator('.cue')).toHaveText('Pick an Action')
    await expectColumnOrder(page)
    await chooseDecision(page, 'Capitalization')
    await expect(header(page)).not.toContainText('Pick an Action')
    await expect(actionArea(page)).toBeVisible()
    await expectColumnOrder(page)
})

test('the Actions sit in one row of three at 390 px, each tile whole and counting from 0, nothing scrolling sideways', async ({
    page
}) => {
    await expectActionsRowEverywhere(page)
})

test('the map’s frame is at least half the screen at a cover fit in every phase, filling the column under the action box', async ({
    page
}) => {
    await expectMapFrameInEveryPhase(page)
})

test('Capitalization’s five shares are one row of two-line chips, No share in the heading', async ({
    page
}) => {
    await expectFiveOffers(page)
})

test('Expansion’s five railroads are one row of two-line chips without a slash, Build nothing in the heading', async ({
    page
}) => {
    await expectFiveRailroads(page)
})

test('a six-seat auction’s named chips sit two to a row beside a 60 × 40 certificate, under a one-line band, the bid controls centred under them', async ({
    page
}) => {
    await expectSixSeatAuction(page)
})

test('on the Chicago turn the Wabash auction reads its kind on one line, the shares sit in one row with No share in the heading, and developing reads Develop a hex with Develop nothing beside it', async ({
    page
}) => {
    await openChicagoAuction(page)
    const band = actionArea(page).locator('.band')
    await expect(band).toContainText(/Wabash opens/i)
    await expect(band).not.toContainText('Up next')
    await expectAuctionOnPhone(page)
    await finishAuction(page)
    await expectPickAnAction(page)

    await chooseDecision(page, 'Capitalization')
    await expectNothingInHeading(page, 'Choose a share to offer', 'No share')
    const offers = await actionArea(page).locator('button.offer').all()
    expect(offers.length).toBeGreaterThanOrEqual(2)
    const tops = await Promise.all(offers.map(async (offer) => (await offer.boundingBox())?.y))
    for (const top of tops) expect(Math.abs((top ?? -1) - (tops[0] ?? 0))).toBeLessThan(1)
    await expectNoSidewaysScroll(page)

    await press(page, table(page).getByRole('button', { name: 'Undo', exact: true }))
    await chooseDecision(page, 'Development')
    await expectNothingInHeading(page, 'Develop a hex', 'Develop nothing')
})

test('the build band is one line: the railroad, Build with the track left and the treasury, then End expansion', async ({
    page
}) => {
    await openScenario(page, 'Expansion')
    const band = actionArea(page).locator('.band')
    const expansion = await session(page, (s) => s.expansion)
    if (!expansion) throw Error('No expansion under way')
    await expect(band.locator('.kicker')).toHaveText(
        `Build · ${expansion.tracksLeft} left · $${expansion.treasury}`
    )
    expect(await band.evaluate(oneLine)).toBe(true)
    await expectOnScreen(page, band.getByRole('button', { name: 'End expansion' }))
})

test('placing track zooms to the picks at 37 px a hex or more, each in view tappable at its centre, and End expansion returns the view', async ({
    page
}) => {
    await openChicagoDecision(page)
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
    await expectPickAnAction(page)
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
    await expect(table(page).getByRole('button', { name: 'End expansion' })).toHaveCount(0)
    await expectCoverRest(page)
})

test('the Development panel tops the pane a swipe to the end at 390 px, under its own heading and above the Railroads, its values the state’s, nothing cut', async ({
    page
}) => {
    await expectDevelopmentPane(page)
})

test('at 390 px the railroads stack in the pane under the Development panel, each with its line of share circles; the Players tab lists none, and the game column stays 90 vw', async ({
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

test('every control the title draws is at least 34 px tall', async ({ page }) => {
    test.setTimeout(120_000)
    const short: string[] = []
    await openScenario(page, 'Opening auction')
    short.push(...(await shortTargets(page, 'opening auction')))
    await openScenario(page, 'Chicago and the wabash auction')
    short.push(...(await shortTargets(page, 'Chicago Dividend')))
    await continuePayout(page, 'Chicago Dividend')
    await finishAuction(page)
    short.push(...(await shortTargets(page, 'Decision')))
    await chooseDecision(page, 'Development')
    short.push(...(await shortTargets(page, 'Development')))
    await openFiveOffers(page)
    short.push(...(await shortTargets(page, 'Capitalization')))
    await openFiveRailroads(page)
    short.push(...(await shortTargets(page, 'Expansion')))
    await openScenario(page, 'Expansion')
    short.push(...(await shortTargets(page, 'building track')))
    expect(short).toEqual([])
})

test.describe('on a 375 px phone', () => {
    test.use({ viewport: { width: 375, height: 812 } })

    test('the Actions sit in one row of three, each tile whole and counting from 0, nothing scrolling sideways', async ({
        page
    }) => {
        await expectActionsRowEverywhere(page)
    })

    test('a six-seat auction’s named chips sit two to a row beside a 60 × 40 certificate, under a one-line band, the bid controls centred under them, all whole', async ({
        page
    }) => {
        await expectSixSeatAuction(page)
    })

    test('Capitalization’s five shares are one row of two-line chips, No share in the heading', async ({
        page
    }) => {
        await expectFiveOffers(page)
    })

    test('Expansion’s five railroads are one row of two-line chips without a slash, Build nothing in the heading', async ({
        page
    }) => {
        await expectFiveRailroads(page)
    })

    test('the map’s frame is at least half the screen at a cover fit in every phase, filling the column under the action box', async ({
        page
    }) => {
        await expectMapFrameInEveryPhase(page)
    })

    test('the Development panel tops the pane a swipe to the end, under its own heading and above the Railroads, its values the state’s, nothing cut', async ({
        page
    }) => {
        await expectDevelopmentPane(page)
    })

    test('the railroads stack in the pane under the Development panel, each with its line of share circles; the Players tab lists none, and the game column stays 90 vw', async ({
        page
    }) => {
        await expectRailroadsPane(page)
    })

    test('once an Expansion is over, its summary shows the total cost and the railroad card’s dividend before and after, nothing scrolling sideways', async ({
        page
    }) => {
        await openScenario(page, 'Expansion')
        const railroadId = await session(page, (s) => s.gameState.expansion?.railroadId)
        const dividend = table(page)
            .locator(`[data-railroad="${railroadId}"] .stat`)
            .filter({ hasText: 'Dividend' })
            .locator('b')
        const before = await dividend.innerText()
        const end = actionArea(page).getByRole('button', { name: 'End expansion' })
        await tapPick(page, end)
        await expect.poll(() => session(page, (s) => s.gameState.expansion?.built.length)).toBe(1)
        await press(page, end)
        await viewAsWaitingSeat(page)
        const after = await dividend.innerText()
        const view = actionArea(page).locator('.waiting-view')
        await expect(view.locator('.total')).toHaveText(/^Total cost \$\d+$/)
        await expect(view.locator('.dividend')).toHaveText(
            `Dividend ${before === after ? `${after}, no change` : `${before} → ${after}`}`
        )
        await expectNoSidewaysScroll(page)
    })

    test('a finished game’s Players tab shows what the last dividends paid each player, every card whole on screen', async ({
        page
    }) => {
        await openScenario(page, 'Game end track built')
        await table(page).getByRole('tab', { name: 'Players' }).click()
        await expectLastDividendTickets(page)
        for (const ticket of await table(page).locator('[data-player]').all()) {
            await ticket.scrollIntoViewIfNeeded()
            await expect(ticket).toBeInViewport({ ratio: 1 })
            expect(await ticket.evaluate((card) => card.scrollWidth - card.clientWidth)).toBe(0)
        }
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
        await openChicagoDecision(page)
        await chooseDecision(page, 'Development')
        await expectNothingInHeading(page, 'Develop a hex', 'Develop nothing')
        // The scenario's picks run from Chicago to the coast, wider than the frame at 37 px a hex.
        expect(await session(page, (s) => s.picks.length)).toBeGreaterThan(20)
        await expectNearestPicksTappable(page)
    })
})

test.describe('on a 375 × 667 phone', () => {
    test.use({ viewport: { width: 375, height: 667 } })

    test('the map’s frame is at least half the screen at a cover fit in every phase, the column scrolling where the action box leaves less', async ({
        page
    }) => {
        await expectMapFrameInEveryPhase(page)
    })
})
