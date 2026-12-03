import { expect, test, type Page } from '@playwright/test'
import { BOARD_LOOKS, PRAIRIE_MAP } from '@tabletop/prairie-railroads'
import { estimatedWidth, ground } from '../src/lib/utils/ground.js'
import { mapLabels, nameBox } from '../src/lib/utils/mapLabels.js'
import {
    actionArea,
    chooseBoardLook,
    expectNoAnimation,
    expectNoRulesText,
    failOnPageErrors,
    holdNextSave,
    map,
    newGame,
    openScenario,
    press,
    releaseSave,
    session,
    SCENARIOS,
    settle,
    table,
    tap,
    viewAs
} from './table.js'

// The verification scenarios of docs/ui-interaction-visual-contract.md, each from its named
// harness scenario, at 1280 px and on a 390 px phone with touch (the Playwright projects).

failOnPageErrors()

// Scenarios 18 and 19 hold in every scenario: no rules text, no animation.
test.afterEach(async ({ page }) => {
    await expectNoRulesText(page)
    await expectNoAnimation(page)
})

function undo(page: Page) {
    return table(page).getByRole('button', { name: 'Undo', exact: true })
}

function header(page: Page) {
    return table(page).locator('.header .turn')
}

function litSegments(page: Page) {
    return map(page).locator('[data-link]:not([aria-pressed])')
}

function litBoxes(page: Page) {
    return map(page).locator('[data-box]')
}

// The railroads: the ledger table under the map, or the cards in the right pane where there is
// one (from 1600 px, and on a phone).
function railroads(page: Page) {
    return table(page).locator('.railroads, .railroad-pane')
}

function ledgerChoice(page: Page, label: string) {
    return railroads(page).getByRole('button', { name: label, exact: true })
}

async function labels(locator: ReturnType<Page['locator']>): Promise<string[]> {
    return (
        await locator.evaluateAll((elements) =>
            elements.map((element) => element.getAttribute('aria-label') ?? '')
        )
    ).toSorted()
}

// "Build A–B, +$n" for each segment, as the map should label it.
async function expectedSegmentLabels(page: Page, linkIds: readonly string[]) {
    return page.evaluate(
        (ids) =>
            ids
                .map((linkId) => {
                    const state = window.prairieSession.shownState
                    const ends = state.map.link(linkId).ends
                    const name = ends.map((cityId) => state.map.city(cityId).name).join('–')
                    return `Build ${name}, +$${state.buildIncomeGain(linkId)}`
                })
                .toSorted(),
        [...linkIds]
    )
}

// Presses at the given distance, in map units, left, right, above and below the centre of each
// target's drawn ring; lists those that land elsewhere. Points off screen are not pressed.
async function missedPresses(page: Page, selector: string, offset: { x: number; y: number }) {
    return map(page).evaluate(
        (root, { selector, offset }) => {
            const missed: string[] = []
            let checked = 0
            // Only presses on the part of the map in view: at a cover fit the rest is panned away.
            const view = (root.closest('.board-frame') ?? root).getBoundingClientRect()
            for (const target of root.querySelectorAll(selector)) {
                const ring = target.querySelector('.focus-ring, .ring')
                if (!(ring instanceof SVGGraphicsElement)) {
                    missed.push(`${target.getAttribute('aria-label')}: no ring`)
                    continue
                }
                const box = ring.getBBox()
                const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
                const screen = ring.getScreenCTM()
                if (!screen) continue
                const points = [
                    [offset.x, 0],
                    [-offset.x, 0],
                    [0, offset.y],
                    [0, -offset.y]
                ]
                for (const [dx, dy] of points) {
                    const at = new DOMPoint(centre.x + dx, centre.y + dy).matrixTransform(screen)
                    if (
                        at.x < Math.max(0, view.left) ||
                        at.y < Math.max(0, view.top) ||
                        at.x > Math.min(innerWidth, view.right) ||
                        at.y > Math.min(innerHeight, view.bottom)
                    ) {
                        continue
                    }
                    checked += 1
                    const hit = document.elementFromPoint(at.x, at.y)
                    if (!hit || !target.contains(hit)) {
                        missed.push(`${target.getAttribute('aria-label')} at ${dx},${dy}`)
                    }
                }
            }
            return { checked, missed }
        },
        { selector, offset }
    )
}

// Drags the map to its west edge, where the Western Build boxes are: at a cover fit the board
// opens centred.
async function panToWestEdge(page: Page) {
    const frame = await table(page).locator('.board-frame').boundingBox()
    if (!frame) throw Error('No map frame')
    const from = { x: frame.x + frame.width * 0.2, y: frame.y + frame.height / 2 }
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    for (let step = 1; step <= 10; step++) {
        await page.mouse.move(from.x + step * 60, from.y)
    }
    await page.mouse.up()
    await settle(page)
}

// A railroad's ledger row or card, by its short name.
function ledger(page: Page, railroadId: string) {
    return table(page)
        .locator('.railroads .ledger, .railroad-pane .railroad-card')
        .filter({ has: page.locator('.short', { hasText: new RegExp(`^${railroadId}$`) }) })
}

test('1. Initial auction', async ({ page }) => {
    await openScenario(page, 'Initial auction')
    const auction = await session(page, (s) => {
        const view = s.auctionView
        if (!view) throw Error('No auction')
        const bidderId = view.currentBidderId ?? ''
        const high = view.seats
            .filter((seat) => seat.bid !== undefined)
            .toSorted((a, b) => (b.bid ?? 0) - (a.bid ?? 0))[0]
        return {
            railroad: view.railroadId,
            seats: view.seats.map((seat) => s.getPlayerName(seat.playerId)),
            passed: view.seats.filter((seat) => seat.passed).length,
            bidderId,
            bidder: s.getPlayerName(bidderId),
            opener: s.getPlayerName(view.openerId ?? ''),
            otherId: view.seats.find((seat) => seat.playerId !== bidderId)?.playerId ?? '',
            highBid: high?.bid,
            highName: high ? s.getPlayerName(high.playerId) : '',
            smallest: view.smallestBid,
            cash: s.gameState.getPlayerState(bidderId).cash
        }
    })
    expect(auction.highName).not.toBe('')
    // The table as the bidder to act sees it, who cannot take back another player's bid.
    await viewAs(page, auction.bidderId)
    const panel = actionArea(page)
    // One band: the railroad, the terms, the high bid and the counters.
    const band = panel.locator('.auction .band')
    await expect(band.locator('.short')).toHaveText(auction.railroad)
    // Seats in the band are their circles, each named for the seat in full.
    const terms = band.locator('.terms')
    await expect(terms).toHaveText(`one share · opened by ${auction.opener[0]}`)
    await expect(terms.getByRole('img')).toHaveAccessibleName(auction.opener)
    await expect(band.locator('.high')).toHaveText(
        `high $${auction.highBid} ${auction.highName[0]}`
    )
    await expect(band.locator('.high').getByRole('img')).toHaveAccessibleName(auction.highName)
    await expect(band.locator('.counters')).toContainText(/PD \d+ of 8 · Deck \d+/)
    // Then one row: a round token per seat in bidding order, the seat's circle with its initial
    // and the seat's state, named for the seat in full.
    await expect(seatTokens(page)).toHaveCount(auction.seats.length)
    await expect(panel.locator('.seat .seat-circle')).toHaveText(
        auction.seats.map((name) => name[0])
    )
    await expect(panel.locator('.seat[aria-current="true"]')).toHaveAccessibleName(
        new RegExp(`^${auction.bidder}, `)
    )
    await expect(panel.locator('.seat.passed')).toHaveCount(auction.passed)
    await expect(panel.locator('.seat.passed .amount')).toHaveText(
        Array.from({ length: auction.passed }, () => 'passed')
    )
    // What comes up next is the railroads' to show, not the strip's.
    await expect(panel.locator('.upcoming')).toHaveCount(0)
    await expect(panel).not.toContainText('Up next')
    const amount = panel.getByLabel('Bid amount')
    await expect(amount).toHaveValue(String(auction.smallest))
    await expect(amount).toHaveAttribute('max', String(auction.cash))
    await expect(panel.getByRole('button', { name: `Bid $${auction.smallest}` })).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Pass', exact: true })).toBeVisible()
    await expect(undo(page)).toHaveCount(0)

    // Another seat sees the same auction without the stepper or Pass.
    await viewAs(page, auction.otherId)
    await expect(panel.locator('.seat .seat-circle')).toHaveText(
        auction.seats.map((name) => name[0])
    )
    await expect(panel.getByLabel('Bid amount')).toHaveCount(0)
    await expect(panel.getByRole('button', { name: 'Pass', exact: true })).toHaveCount(0)
})

test('1. Initial auction: the minimum bid is in the band until a bid is in, then the high bid', async ({
    page
}) => {
    await newGame(page, 4)
    const { opener, bidder } = await session(page, (s) => ({
        opener: s.getPlayerName(s.auctionView?.openerId ?? ''),
        bidder: s.getPlayerName(s.auctionView?.currentBidderId ?? '')
    }))
    const band = actionArea(page).locator('.auction .band')
    await expect(band.locator('.terms')).toHaveText(
        `one share · opened by ${opener[0]} · minimum bid $1`
    )
    await expect(band.locator('.terms').getByRole('img')).toHaveAccessibleName(opener)
    await expect(band.locator('.high')).toHaveCount(0)
    await press(page, actionArea(page).getByRole('button', { name: 'Bid $1' }))
    await expect(band.locator('.terms')).toHaveText(`one share · opened by ${opener[0]}`)
    await expect(band.locator('.high')).toHaveText(`high $1 ${bidder[0]}`)
    await expect(band.locator('.high').getByRole('img')).toHaveAccessibleName(bidder)
})

// The seats' names as the players see them, sidebar tabs aside: the action area's text.
async function expectNoNameIn(locator: ReturnType<Page['locator']>, names: readonly string[]) {
    const text = (await locator.allTextContents()).join(' ')
    expect(names.filter((name) => text.includes(name))).toEqual([])
}

test('No name spelled out: the auction band and row show seat circles; the Players panel and History keep the names', async ({
    page
}) => {
    for (const scenario of ['Initial auction', 'Offer stock auction', 'Own share auction']) {
        await openScenario(page, scenario)
        const names = await session(page, (s) =>
            s.gameState.players.map((player) => s.getPlayerName(player.playerId))
        )
        await expectNoNameIn(actionArea(page).locator('.auction'), names)
        // Every seat circle in the band is named for its seat: the opener of an initial offering,
        // the seller of an own share, then the high bidder.
        const { named, acted } = await session(page, (s) => {
            const view = s.auctionView
            const high = view?.seats
                .filter((seat) => seat.bid !== undefined)
                .toSorted((a, b) => (b.bid ?? 0) - (a.bid ?? 0))[0]
            const terms = view?.kind === 'InitialOffering' ? view.openerId : view?.sellerId
            return {
                named: [terms, high?.playerId]
                    .filter((playerId) => playerId !== undefined)
                    .map((playerId) => s.getPlayerName(playerId)),
                // History calls the viewer "You".
                acted: (view?.seats ?? [])
                    .filter((seat) => seat.passed || seat.bid !== undefined)
                    .filter((seat) => seat.playerId !== s.myPlayerId)
                    .map((seat) => s.getPlayerName(seat.playerId))
            }
        })
        const circles = actionArea(page).locator('.auction .band').getByRole('img')
        await expect(circles).toHaveCount(named.length)
        for (const [index, name] of named.entries()) {
            await expect(circles.nth(index)).toHaveAccessibleName(name)
        }
        // The Players panel and History are where a circle is matched to a player.
        await table(page).getByRole('tab', { name: 'Players' }).click({ force: true })
        for (const name of names) {
            await expect(table(page).locator('.ticket').filter({ hasText: name })).toHaveCount(1)
        }
        await table(page).getByRole('tab', { name: 'History' }).click({ force: true })
        for (const name of acted) await expect(table(page).locator('.history')).toContainText(name)
    }
})

test('1. Initial auction: a gold ring marks the seat to bid, a grey outline and “passed” a passed seat', async ({
    page
}) => {
    await openScenario(page, 'Initial auction')
    const tokens = await actionArea(page).evaluate((area) => {
        const resolve = (colour: string) => {
            const swatch = document.createElement('div')
            swatch.style.color = colour
            area.append(swatch)
            const value = getComputedStyle(swatch).color
            swatch.remove()
            return value
        }
        return {
            gold: resolve('var(--pr-grown-ring)'),
            grey: resolve('var(--pr-muted)'),
            seats: [...area.querySelectorAll('.seat')].map((seat) => {
                const style = getComputedStyle(seat)
                const initial = seat.querySelector('.seat-circle')
                return {
                    current: seat.getAttribute('aria-current') === 'true',
                    passed: seat.classList.contains('passed'),
                    border: style.borderTopColor,
                    ring: style.boxShadow,
                    round: Number.parseFloat(style.borderTopLeftRadius) >= seat.clientHeight / 2,
                    initialRound:
                        initial !== null &&
                        Number.parseFloat(getComputedStyle(initial).borderTopLeftRadius) >=
                            initial.clientWidth / 2,
                    amount: seat.querySelector('.amount')?.textContent ?? ''
                }
            })
        }
    })
    const current = tokens.seats.filter((seat) => seat.current)
    const passed = tokens.seats.filter((seat) => seat.passed)
    expect(current).toHaveLength(1)
    expect(passed.length).toBeGreaterThan(0)
    expect(current[0].border).toBe(tokens.gold)
    expect(current[0].ring).toContain(tokens.gold)
    for (const seat of passed) {
        expect(seat.border).toBe(tokens.grey)
        expect(seat.amount).toBe('passed')
    }
    for (const seat of tokens.seats) {
        expect(seat.round).toBe(true)
        expect(seat.initialRound).toBe(true)
        if (!seat.current && !seat.passed) expect(seat.border).toBe('rgba(0, 0, 0, 0)')
    }
})

// The auction's round tokens, as the accessibility tree lists them.
function seatTokens(page: Page) {
    return actionArea(page).locator('.auction .seats').getByRole('listitem')
}

test('1. Initial auction: each token is a list item named for its seat and state, in bidding order', async ({
    page
}) => {
    for (const scenario of ['Initial auction', 'Offer stock auction', 'Own share auction']) {
        await openScenario(page, scenario)
        const seats = await session(page, (s) => {
            const view = s.auctionView
            if (!view) throw Error('No auction')
            return view.seats.map((seat) => {
                const current = seat.playerId === view.currentBidderId
                return {
                    name: s.getPlayerName(seat.playerId),
                    said: seat.passed
                        ? 'passed'
                        : seat.bid !== undefined
                          ? `bid $${seat.bid}`
                          : current
                            ? 'to bid'
                            : 'no bid yet',
                    shown: seat.passed
                        ? 'passed'
                        : seat.bid !== undefined
                          ? `$${seat.bid}`
                          : current
                            ? '?'
                            : '—'
                }
            })
        })
        const tokens = seatTokens(page)
        await expect(tokens).toHaveCount(seats.length)
        for (const [index, seat] of seats.entries()) {
            const token = tokens.nth(index)
            await expect(token).toHaveAccessibleName(`${seat.name}, ${seat.said}`)
            // The circle's initial and the state are drawn; the tree reads only the name.
            await expect(token).toHaveText(`${seat.name[0]} ${seat.shown}`)
            await expect(token.locator('[aria-hidden="true"]')).toHaveCount(2)
        }
        // No name is spelled out in the row: the circle and its initial stand for the seat.
        const row = actionArea(page).locator('.auction .row')
        for (const seat of seats) await expect(row).not.toContainText(seat.name)
    }
})

// Each start chip on the map, as "railroad at city".
async function startChips(page: Page): Promise<string[]> {
    return map(page)
        .locator('.start-chips [data-railroad]')
        .evaluateAll((elements) =>
            elements
                .map(
                    (element) =>
                        `${element.getAttribute('data-railroad')} at ${element.getAttribute('data-city')}`
                )
                .toSorted()
        )
}

test('1. Initial auction: a chip stands for each railroad at each of its start cities', async ({
    page
}) => {
    await openScenario(page, 'Initial auction')
    const listed = await session(page, (s) =>
        s.gameState.railroads
            .flatMap((railroad) =>
                s.gameState.map
                    .freeFirstBuild(railroad.id)
                    .originIds.map((cityId) => `${railroad.id} at ${cityId}`)
            )
            .toSorted()
    )
    expect(await startChips(page)).toEqual(listed)
})

// The map's drawing and its ground, on screen: the ground fills the drawing out to the frame.
async function groundCover(page: Page) {
    return map(page).evaluate((svg) => {
        const ground = svg.querySelector('.ground > rect')
        const frame = svg.querySelector('.frame > rect')
        if (!ground || !frame) return null
        const edges = (box: DOMRect) => [box.x, box.y, box.width, box.height]
        return {
            drawing: edges(svg.getBoundingClientRect()),
            ground: edges(ground.getBoundingClientRect()),
            viewBox: svg.getAttribute('viewBox'),
            frame: [
                frame.getAttribute('x'),
                frame.getAttribute('y'),
                frame.getAttribute('width'),
                frame.getAttribute('height')
            ].map(Number)
        }
    })
}

for (const look of BOARD_LOOKS) {
    test(`Map: the ${look} ground runs into the frame’s margin at fit, zoomed and in full screen`, async ({
        page
    }) => {
        await openScenario(page, 'Build targets')
        await chooseBoardLook(page, look)
        const { extent } = ground(PRAIRIE_MAP)
        const views: string[] = []
        const check = async (view: string) => {
            const cover = await groundCover(page)
            expect(cover?.viewBox, view).toBe(`-44 -28 ${extent.width} ${extent.height}`)
            // The frame's slate edge stands at the margin's outer edge, 44 units out at the sides and
            // 28 above and below.
            expect(cover?.frame, view).toEqual([-41, -25, extent.width - 6, extent.height - 6])
            const drawing = cover?.drawing ?? []
            expect(
                cover?.ground.every((edge, index) => Math.abs(edge - drawing[index]) <= 1),
                view
            ).toBe(true)
            views.push(view)
        }
        await check('fit')
        await table(page).getByRole('button', { name: 'Zoom in' }).click()
        await table(page).getByRole('button', { name: 'Zoom in' }).click()
        await settle(page)
        await check('zoomed')
        await table(page).getByRole('button', { name: 'Enter full screen' }).click()
        await expect(page.getByRole('dialog')).toHaveCount(1)
        await settle(page)
        await check('full screen')
        expect(views).toEqual(['fit', 'zoomed', 'full screen'])
    })
}

test('2. Free first segment', async ({ page }) => {
    await openScenario(page, 'Free first segment')
    const due = await session(page, (s) => {
        const free = s.gameState.freeBuild
        if (!free) throw Error('No free build')
        return {
            railroadId: free.railroadId,
            links: s.gameState.freeFirstLinks(free.railroadId),
            track: s.gameState.track.length
        }
    })
    expect(due.links.length).toBeGreaterThan(1)
    expect(await labels(litSegments(page))).toEqual(await expectedSegmentLabels(page, due.links))

    await press(page, litSegments(page).first())
    await expect.poll(() => session(page, (s) => s.gameState.track.length)).toBe(due.track + 1)
    const income = await page.evaluate(
        (railroadId) => window.prairieSession.gameState.income(railroadId),
        due.railroadId
    )
    await expect(ledger(page, due.railroadId)).toContainText(`Income$${income}`)

    await press(page, undo(page))
    await expect
        .poll(() =>
            session(page, (s) => [s.gameState.machineState, s.gameState.track.length].join())
        )
        .toBe(`FreeBuild,${due.track}`)
    await expect(litSegments(page)).toHaveCount(due.links.length)
})

test('3. Choose a card', async ({ page }) => {
    await openScenario(page, 'Choose a card')
    const choice = await session(page, (s) => ({
        hand: s.gameState.getPlayerState(s.gameState.turnPlayerId()).hand,
        deck: s.gameState.drawDeck.count(),
        dividends: s.gameState.dividendsPlayed
    }))
    const panel = actionArea(page)
    const shorts: Record<string, string> = {
        ConstructTrack: 'CT',
        OfferStock: 'OS',
        PayDividends: 'PD'
    }
    const held = Object.entries(choice.hand).filter(([, count]) => count > 0)
    await expect(panel.locator('.card-button:not(.draw)')).toHaveCount(held.length)
    for (const [kind, count] of held) {
        await expect(
            panel.locator('.card-button').filter({ hasText: shorts[kind] }).locator('i')
        ).toHaveText(String(count))
    }
    await expect(panel.locator('.card-button.draw')).toContainText(`${choice.deck} left`)
    await expect(panel).toContainText(`PD ${choice.dividends} of 8`)
    await expect(panel).toContainText(`Deck ${choice.deck}`)

    await openScenario(page, 'Choose a card without pay dividends')
    await expect(panel.locator('.card-button').filter({ hasText: 'PD' })).toHaveCount(0)
    await expect(panel.locator('.card-button.draw')).toHaveCount(1)

    await openScenario(page, 'Choose a card with the deck empty')
    await expect(panel.locator('.card-button.draw')).toHaveCount(0)
    await expect(panel.locator('.card-button').first()).toBeVisible()
})

test('4. Growth result', async ({ page }) => {
    await openScenario(page, 'Growth result')
    const growth = await session(page, (s) => {
        const growth = s.gameState.growth
        if (!growth) throw Error('No growth')
        const row = s.gameState.map.growthRow(growth.dice[0] * 10 + growth.dice[1])
        const cityId = s.gameState.grown.includes(row.primaryId) ? row.primaryId : row.secondaryId
        const other = s.gameState.players.find(
            (player) => player.playerId !== s.gameState.turnPlayerId()
        )
        return {
            dice: growth.dice.map(String),
            city: s.gameState.map.city(cityId).name,
            otherId: other?.playerId ?? ''
        }
    })
    const panel = actionArea(page)
    await expect(panel.locator('.growth [role="img"]').nth(0)).toHaveAttribute(
        'aria-label',
        growth.dice[0]
    )
    await expect(panel.locator('.growth [role="img"]').nth(1)).toHaveAttribute(
        'aria-label',
        growth.dice[1]
    )
    await expect(panel.locator('.growth')).toContainText(`${growth.city} grew`)
    await expect(panel.locator('.growth .gain').first()).toContainText('+$')
    await expect(undo(page)).toHaveCount(0)

    // A waiting player sees the same dice and city.
    await viewAs(page, growth.otherId)
    await expect(panel.locator('.growth')).toContainText(`${growth.city} grew`)
    await expect(panel.locator('.growth [role="img"]')).toHaveCount(2)
})

test('4. Growth result: every grown town and city fills wheat, and no other', async ({ page }) => {
    await openScenario(page, 'Growth result')
    const grown = await session(page, (s) => [...s.shownState.grown].toSorted())
    expect(grown.length).toBeGreaterThan(0)
    const filled = await map(page)
        .locator('[data-city]')
        .evaluateAll((elements) =>
            elements
                .filter(
                    (element) =>
                        element.querySelector('.place')?.getAttribute('fill') === 'var(--pr-grown)'
                )
                .map((element) => element.getAttribute('data-city') ?? '')
                .toSorted()
        )
    expect(filled).toEqual(grown)
})

test('5. Growth fallback', async ({ page }) => {
    await openScenario(page, 'Growth fallback')
    const fallback = await session(page, (s) => {
        const growth = s.gameState.growth
        if (!growth) throw Error('No growth')
        const row = s.gameState.map.growthRow(growth.dice[0] * 10 + growth.dice[1])
        return {
            both: `${s.gameState.map.city(row.primaryId).name} and ${s.gameState.map.city(row.secondaryId).name} have grown`,
            targets: s.growthTargets.map((cityId) => s.gameState.map.city(cityId).name).toSorted()
        }
    })
    const panel = actionArea(page)
    await expect(panel).toContainText(fallback.both)
    expect(await labels(map(page).locator('[aria-label^="Grow "]'))).toEqual(
        fallback.targets.map((name) => `Grow ${name}`)
    )
    // The buttons offer the same cities as the rings, in whatever order the panel lists them.
    const buttons = await panel.locator('.city-button b').allInnerTexts()
    expect(buttons.map((name) => name.trim()).toSorted()).toEqual(fallback.targets)
    await expect(undo(page)).toHaveCount(0)

    // Pressing a ring is the same choice as its button.
    const ring = map(page).locator('[aria-label^="Grow "]').first()
    const city = ((await ring.getAttribute('aria-label')) ?? '').replace('Grow ', '')
    await press(page, ring)
    await expect
        .poll(() =>
            session(page, (s) =>
                s.gameState.grown.map((cityId) => s.gameState.map.city(cityId).name)
            )
        )
        .toContain(city)
    await expect
        .poll(() => session(page, (s) => s.gameState.machineState))
        .not.toBe('ChoosingGrowth')
})

test('5. Growth fallback: a press lands on a ring beyond what it draws', async ({ page }) => {
    await openScenario(page, 'Growth fallback')
    // 20 map units from the city, past the 17.5 its ring reaches.
    const rings = await missedPresses(page, '[aria-label^="Grow "]', { x: 20, y: 20 })
    expect(rings.checked).toBeGreaterThan(0)
    expect(rings.missed).toEqual([])
})

test('6. Railroad choice', async ({ page }) => {
    await openScenario(page, 'Railroad choice')
    const choices = await session(page, (s) =>
        s.railroadChoices.map((railroadId) => ({
            railroadId,
            treasury: s.gameState.railroad(railroadId).treasury
        }))
    )
    expect(choices.length).toBeGreaterThan(1)
    const panel = actionArea(page)
    await expect(panel.locator('.railroad-button')).toHaveCount(choices.length)
    for (const choice of choices) {
        await expect(ledgerChoice(page, `Choose ${choice.railroadId}`)).toHaveCount(1)
        await expect(
            panel.locator('.railroad-button').filter({ hasText: choice.railroadId })
        ).toContainText(`$${choice.treasury}`)
    }
    await expect(undo(page)).toHaveCount(0)

    await press(page, panel.locator('.railroad-button').first())
    await expect(undo(page)).toBeVisible()
    await expect(panel.locator('.railroad-button')).toHaveCount(0)
    await expect(litSegments(page).first()).toBeAttached()

    await press(page, undo(page))
    await expect(panel.locator('.railroad-button')).toHaveCount(choices.length)
    await expect(litSegments(page)).toHaveCount(0)
})

test('7. Build targets', async ({ page }) => {
    await openScenario(page, 'Build targets')
    await page.evaluate(() => {
        const s = window.prairieSession
        const railroadId = s.buildRailroadOptions.find(
            (option) => s.gameState.westernBuildOptions(option).length > 0
        )
        if (railroadId && s.selectedRailroad !== railroadId) s.selectRailroad(railroadId)
    })
    await settle(page)
    const build = await session(page, (s) => {
        const railroadId = s.selectedRailroad
        if (!railroadId) throw Error('No railroad is picked')
        return {
            singles: s.gameState.singleBuilds(railroadId),
            boxes: s.gameState.westernBuildOptions(railroadId).length,
            built: s.gameState.westernBuilds.length,
            oneWay: s.gameState.map.links
                .filter((trackLink) => trackLink.oneWayFrom !== undefined)
                .map((trackLink) => trackLink.id)
        }
    })
    expect(await labels(litSegments(page))).toEqual(
        await expectedSegmentLabels(page, build.singles)
    )
    // A one-way segment the railroad cannot enter from its tail is not lit.
    for (const linkId of build.oneWay.filter((id) => !build.singles.includes(id))) {
        await expect(map(page).locator(`[data-link="${linkId}"]`)).toHaveCount(0)
    }
    // $15 while no Western Build is on the board, $5 more for each one.
    const cost = 15 + 5 * build.built
    await expect(litBoxes(page)).toHaveCount(build.boxes)
    await expect(litBoxes(page).first()).toHaveAttribute('aria-label', new RegExp(`\\$${cost}$`))
    await expect(map(page).locator('.western')).toContainText(`$${cost}`)
    await expect(actionArea(page)).toContainText(`Western Build $${cost}`)
})

test('7. Build targets: a started railroad keeps only its chip where it started', async ({
    page
}) => {
    await openScenario(page, 'Build targets')
    const expected = await session(page, (s) =>
        s.gameState.railroads
            .flatMap((railroad) => {
                const origins = s.gameState.map.freeFirstBuild(railroad.id).originIds
                const first = s.gameState.track.find((built) => built.railroadId === railroad.id)
                if (!first) return origins.map((cityId) => `${railroad.id} at ${cityId}`)
                const start = s.gameState.map
                    .link(first.linkId)
                    .ends.find((end) => origins.includes(end))
                return [`${railroad.id} at ${start}`]
            })
            .toSorted()
    )
    expect(expected.length).toBeLessThan(
        await session(page, (s) =>
            s.gameState.railroads.reduce(
                (sum, railroad) =>
                    sum + s.gameState.map.freeFirstBuild(railroad.id).originIds.length,
                0
            )
        )
    )
    expect(await startChips(page)).toEqual(expected)
    // The chips take no press, so none covers anything that does.
    await expect(map(page).locator('.start-chips')).toHaveCSS('pointer-events', 'none')
})

test('7. Build targets: every name drawn fits the room its placement keeps clear', async ({
    page
}) => {
    await openScenario(page, 'Build targets')
    await page.evaluate(() => document.fonts.ready)
    const placed = Object.fromEntries(
        PRAIRIE_MAP.cities.map((city) => [
            city.name,
            nameBox(city.name, mapLabels(PRAIRIE_MAP).cityLabels[city.id]).width
        ])
    )
    const drawn = await map(page)
        .locator('text.name')
        .evaluateAll((texts) =>
            texts.map((text) => ({
                name: text.textContent ?? '',
                width: text instanceof SVGTextElement ? text.getComputedTextLength() : Infinity
            }))
        )
    expect(drawn).toHaveLength(PRAIRIE_MAP.cities.length)
    expect(drawn.filter(({ name, width }) => width > placed[name]).map(({ name }) => name)).toEqual(
        []
    )
})

test('7. Build targets: every geography name drawn fits the outline its placement keeps clear', async ({
    page
}) => {
    await openScenario(page, 'Build targets')
    // The geography is named on the atlas only.
    await chooseBoardLook(page, 'atlas')
    await page.evaluate(() => document.fonts.ready)
    const names = ground(PRAIRIE_MAP).names
    const placed = Object.fromEntries(
        names.map((name) => [name.text, estimatedWidth(name.text, name.kind)])
    )
    const drawn = await map(page)
        .locator('.ground text')
        .evaluateAll((texts) =>
            texts.map((text) => ({
                name: text.textContent ?? '',
                width: text instanceof SVGTextElement ? text.getComputedTextLength() : Infinity,
                halo: text.getAttribute('stroke') ?? ''
            }))
        )
    expect(drawn.map(({ name }) => name).toSorted()).toEqual(Object.keys(placed).toSorted())
    expect(drawn.filter(({ name, width }) => width > placed[name]).map(({ name }) => name)).toEqual(
        []
    )
    // The names in Kansas, and every place's name, stand on a flat halo of the land's colour where
    // they stand, mixed from the wash's two ends, which covers a river passing beneath them.
    const landMix = /^color-mix\(in srgb, var\(--pr-ground-east\) \d+%, var\(--pr-ground-west\)\)$/
    const inside = new Set(names.filter((name) => name.inside).map((name) => name.text))
    expect(drawn.filter(({ name, halo }) => inside.has(name) !== landMix.test(halo))).toEqual([])
    const placeHalos = await map(page)
        .locator('text.name')
        .evaluateAll((texts) =>
            texts.map((text) => (text instanceof SVGElement ? text.style.stroke : ''))
        )
    expect(placeHalos).toHaveLength(PRAIRIE_MAP.cities.length)
    expect(placeHalos.filter((halo) => !landMix.test(halo))).toEqual([])
})

test('7. Build targets: a press lands on a target beyond what it draws', async ({ page }) => {
    await openScenario(page, 'Build targets')
    // 20 map units from a segment's cube circle, past the 13.5 its ring reaches.
    const segments = await missedPresses(page, '[data-link]', { x: 20, y: 20 })
    expect(segments.checked).toBeGreaterThan(0)
    expect(segments.missed).toEqual([])
    // 8 map units past a Western Build box on every side, with the west edge in view.
    await panToWestEdge(page)
    const boxes = await missedPresses(page, '[data-box]', { x: 26, y: 22 })
    expect(boxes.checked).toBeGreaterThan(0)
    expect(boxes.missed).toEqual([])
})

test('8. Drawn Construct Track', async ({ page }) => {
    await openScenario(page, 'Drawn construct track')
    const build = await session(page, (s) => {
        const railroadId = s.selectedRailroad
        if (!railroadId) throw Error('No railroad is picked')
        return {
            singles: s.gameState.singleBuilds(railroadId),
            doubleStart: s.gameState.doubleBuilds(railroadId)[0]?.[0] ?? '',
            track: s.gameState.track.length
        }
    })
    expect(await labels(litSegments(page))).toEqual(
        await expectedSegmentLabels(page, build.singles)
    )
    await expect(litBoxes(page)).toHaveCount(0)
    await expect(actionArea(page).locator('.price')).toHaveText(['1 segment $5'])

    // A segment that could start a double build is built at once.
    await press(page, map(page).locator(`[data-link="${build.doubleStart}"]`))
    await expect.poll(() => session(page, (s) => s.gameState.track.length)).toBe(build.track + 1)
    await expect(map(page).locator('[aria-pressed="true"]')).toHaveCount(0)
})

test('9. Double build in progress', async ({ page }) => {
    await openScenario(page, 'Double build')
    const start = await session(page, (s) => {
        const railroadId = s.selectedRailroad
        if (!railroadId) throw Error('No railroad is picked')
        const [first] = s.gameState.doubleBuilds(railroadId)[0]
        const continuations = s.gameState
            .doubleBuilds(railroadId)
            .filter(([a]) => a === first)
            .map(([, b]) => b)
        return {
            railroadId,
            first,
            continuations,
            singles: s.gameState.singleBuilds(railroadId),
            income: s.gameState.income(railroadId) + s.gameState.buildIncomeGain(first)
        }
    })
    await press(page, map(page).locator(`[data-link="${start.first}"]`))
    await expect(map(page).locator(`[data-link="${start.first}"]`)).toHaveAttribute(
        'aria-pressed',
        'true'
    )
    expect(await labels(litSegments(page))).toEqual(
        await expectedSegmentLabels(page, start.continuations)
    )
    await expect(litBoxes(page)).toHaveCount(0)
    await expect(
        actionArea(page).getByRole('button', { name: 'Build one segment · $5' })
    ).toBeVisible()
    // The ledger shows the railroad's income as if the first segment were built.
    await expect(ledger(page, start.railroadId)).toContainText(`Income$${start.income}`)

    await press(page, undo(page))
    await expect(map(page).locator('[aria-pressed="true"]')).toHaveCount(0)
    expect(await labels(litSegments(page))).toEqual(
        await expectedSegmentLabels(page, start.singles)
    )

    // Pressing the staged segment again also deselects it.
    await press(page, map(page).locator(`[data-link="${start.first}"]`))
    await expect(map(page).locator('[aria-pressed="true"]')).toHaveCount(1)
    await press(page, map(page).locator(`[data-link="${start.first}"]`))
    await expect(map(page).locator('[aria-pressed="true"]')).toHaveCount(0)
})

test('10. Delegation', async ({ page }) => {
    await openScenario(page, 'Delegation')
    const delegation = await session(page, (s) => {
        const choices = s.railroadChoices
        const tied = choices.find((railroadId) => s.gameState.controllers(railroadId).length > 1)
        return {
            choices,
            unable: s.gameState.railroads
                .map((railroad) => railroad.id)
                .filter((railroadId) => !choices.includes(railroadId)),
            tied: tied ?? '',
            builders: tied
                ? s.gameState.controllers(tied).map((playerId) => s.getPlayerName(playerId))
                : [],
            builderId: tied ? s.gameState.controllers(tied)[0] : ''
        }
    })
    const panel = actionArea(page)
    await expect(panel.locator('.railroad-button')).toHaveCount(delegation.choices.length)
    for (const railroadId of delegation.choices) {
        await expect(ledgerChoice(page, `Choose ${railroadId}`)).toHaveCount(1)
    }
    for (const railroadId of delegation.unable) {
        await expect(ledgerChoice(page, `Choose ${railroadId}`)).toHaveCount(0)
    }

    await press(page, panel.locator('.railroad-button').filter({ hasText: delegation.tied }))
    await expect(panel).toContainText(`Who builds for ${delegation.tied}?`)
    // A seat button is the seat's circle, named for the seat in full; no name is spelled out.
    const seatButtons = panel.locator('.seat-button')
    await expect(seatButtons).toHaveCount(delegation.builders.length)
    for (const [index, name] of delegation.builders.entries()) {
        await expect(seatButtons.nth(index)).toHaveAccessibleName(name)
        await expect(seatButtons.nth(index)).toHaveText(name[0])
    }
    await expect(
        panel.getByRole('button', { name: delegation.builders[0], exact: true })
    ).toHaveCount(1)
    await expectNoNameIn(seatButtons, delegation.builders)
    await press(page, undo(page))
    await expect(panel.locator('.railroad-button')).toHaveCount(delegation.choices.length)

    await press(page, panel.locator('.railroad-button').filter({ hasText: delegation.tied }))
    await press(page, panel.locator('.seat-button').first())
    await expect
        .poll(() =>
            session(page, (s) =>
                [s.gameState.machineState, s.gameState.activePlayerIds.join()].join()
            )
        )
        .toBe(`DelegatedBuild,${delegation.builderId}`)
    // The builder sees the build targets.
    await expect(panel.locator('.band .short')).toHaveText(delegation.tied)
    await expect(panel.locator('.band .prompt')).toHaveText('Build')
})

test('11. Offer Stock, own card', async ({ page }) => {
    await openScenario(page, 'Offer stock own card')
    const offers = await session(page, (s) =>
        s.shareOffers.map((offer) => ({
            ...offer,
            minimum: s.gameState.minimumBid(offer.railroadId)
        }))
    )
    const panel = actionArea(page)
    const treasury = offers.filter((offer) => !offer.ownShare)
    const yours = offers.filter((offer) => offer.ownShare)
    expect(yours.length).toBeGreaterThan(0)
    for (const offer of treasury) {
        await expect(
            panel.getByRole('button', { name: `Offer a ${offer.railroadId} share` })
        ).toContainText(`min $${offer.minimum}`)
    }
    await expect(panel).toContainText('Yours')
    for (const offer of yours) {
        await expect(
            panel.getByRole('button', { name: `Offer one of your ${offer.railroadId} shares` })
        ).toContainText(`min $${offer.minimum}`)
    }
    await press(page, undo(page))
    await expect.poll(() => session(page, (s) => s.gameState.machineState)).toBe('ChoosingCard')
})

test('12. Offer Stock, drawn card', async ({ page }) => {
    await openScenario(page, 'Offer stock drawn card')
    const most = await session(page, (s) => s.gameState.mostUnsoldOffers())
    const panel = actionArea(page)
    expect((await labels(panel.getByRole('button', { name: /^Offer a .* share$/ }))).length).toBe(
        most.length
    )
    for (const railroadId of most) {
        await expect(
            panel.getByRole('button', { name: `Offer a ${railroadId} share` })
        ).toBeVisible()
    }
    await expect(panel).not.toContainText('Yours')
})

test('13. Offer Stock auction', async ({ page }) => {
    for (const scenario of ['Offer stock auction', 'Own share auction']) {
        await openScenario(page, scenario)
        const auction = await session(page, (s) => {
            const view = s.auctionView
            if (!view) throw Error('No auction')
            const bidderId = view.currentBidderId ?? ''
            const order = s.gameState.players.map((player) => player.playerId)
            const seller = view.sellerId
            return {
                minimum: view.minimum,
                bidder: s.getPlayerName(bidderId),
                smallest: view.smallestBid,
                cash: s.gameState.getPlayerState(bidderId).cash,
                seller: seller ? s.getPlayerName(seller) : undefined,
                firstSeat: view.seats[0]?.playerId ?? '',
                nextAfterSeller: seller
                    ? order[(order.indexOf(seller) + 1) % order.length]
                    : undefined,
                sellerBids: view.seats.some((seat) => seat.playerId === seller),
                bids: view.seats.some((seat) => seat.bid !== undefined)
            }
        })
        const panel = actionArea(page)
        const terms = panel.locator('.auction .band .terms')
        if (auction.bids) {
            await expect(panel.locator('.auction .band .high')).toBeVisible()
        } else {
            await expect(terms).toContainText(`minimum bid $${auction.minimum}`)
        }
        await expect(panel.locator('.seat[aria-current="true"]')).toHaveAccessibleName(
            new RegExp(`^${auction.bidder}, `)
        )
        await expect(panel.getByLabel('Bid amount')).toHaveValue(String(auction.smallest))
        await expect(panel.getByLabel('Bid amount')).toHaveAttribute('max', String(auction.cash))
        if (auction.seller) {
            await expect(terms).toContainText(`offered by ${auction.seller[0]}`)
            await expect(terms.getByRole('img')).toHaveAccessibleName(auction.seller)
            expect(auction.firstSeat).toBe(auction.nextAfterSeller)
            expect(auction.sellerBids).toBe(false)
        } else {
            await expect(terms).not.toContainText('offered by')
        }
    }
})

test('14. Waiting view', async ({ page }) => {
    await openScenario(page, 'Growth fallback')
    const waiting = await session(page, (s) => {
        const actor = s.gameState.turnPlayerId()
        const card = s.gameState.cardInPlay
        return {
            actor: s.getPlayerName(actor),
            verb: card?.drawn ? 'drew' : 'played',
            otherId: s.gameState.players.find((player) => player.playerId !== actor)?.playerId ?? ''
        }
    })
    await viewAs(page, waiting.otherId)
    const panel = actionArea(page)
    await expect(panel.locator('.last')).toContainText(`${waiting.actor} ${waiting.verb}`)
    await expect(panel.locator('.growth [role="img"]')).toHaveCount(2)
    await expect(panel.locator('.next')).toHaveText(`${waiting.actor} is choosing a city to grow`)
    await expect(map(page).locator('[role="button"]')).toHaveCount(0)
    await expect(panel.locator('button')).toHaveCount(0)
})

test('15. History', async ({ page }) => {
    // A game far enough on to have many turns behind it.
    await openScenario(page, 'Choose a card with the deck empty')
    const live = await session(page, (s) => s.gameState.actionCount)
    await table(page).getByRole('tab', { name: 'History' }).click({ force: true })
    const turn = table(page).locator('.history .head[aria-label$="turn"]').nth(1)
    await turn.dispatchEvent('click')
    await expect(header(page)).toHaveText('History')
    await expect.poll(() => session(page, (s) => s.isViewingHistory)).toBe(true)
    await expect(table(page).locator('.history .entry.shown .head')).toHaveAttribute(
        'aria-label',
        (await turn.getAttribute('aria-label')) ?? ''
    )
    const shown = await session(page, (s) => ({
        count: s.gameState.actionCount,
        incomes: s.gameState
            .openRailroads()
            .map((railroadId) => ({ railroadId, income: s.gameState.income(railroadId) }))
    }))
    expect(shown.count).toBeLessThan(live)
    await expect(actionArea(page).getByLabel('This step').locator('p').first()).not.toBeEmpty()
    // The ledgers show the figures as they stood then.
    await table(page).getByRole('tab', { name: 'Players' }).click({ force: true })
    for (const { railroadId, income } of shown.incomes) {
        await expect(ledger(page, railroadId)).toContainText(`Income$${income}`)
    }

    await table(page).getByRole('button', { name: 'go to current' }).first().dispatchEvent('click')
    await expect.poll(() => session(page, (s) => s.isViewingHistory)).toBe(false)
    await expect.poll(() => session(page, (s) => s.gameState.actionCount)).toBe(live)
    await expect(header(page)).not.toHaveText('History')
})

test('15. History: every line names who acted, the turn player as well as the other bidders', async ({
    page
}) => {
    await openScenario(page, 'Choose a card with the deck empty')
    const viewer = await session(page, (s) => (s.myPlayerId ? s.getPlayerName(s.myPlayerId) : ''))
    await table(page).getByRole('tab', { name: 'History' }).click({ force: true })
    const entries = await table(page)
        .locator('.history .entry')
        .evaluateAll((sections) =>
            sections.map((section) => ({
                heading: section.querySelector('.head .name')?.textContent ?? '',
                lines: [...section.querySelectorAll('li:not(.result) > .description')].map(
                    (line) => ({
                        actor: line.firstElementChild?.matches('.seat')
                            ? (line.firstElementChild.textContent ?? '')
                            : undefined,
                        text: line.textContent ?? ''
                    })
                )
            }))
        )
    const name = (label: string) => (label === 'You' ? viewer : label)
    // Dividends and the final payoff are the table's, so only their lines name no one.
    const unnamed = entries
        .flatMap((entry) => entry.lines)
        .filter((line) => line.actor === undefined)
        .filter((line) => !/^(Dividend \d|Final payoff)/.test(line.text))
    expect(unnamed).toEqual([])

    // A turn whose player bid or passed in an auction among other bidders.
    const mixed = entries.filter((entry) => {
        const bids = entry.lines.filter((line) => / (bid \$\d+|passed)$/.test(line.text))
        const actors = new Set(bids.map((line) => name(line.actor ?? '')))
        return actors.has(entry.heading) && actors.size > 1
    })
    expect(mixed.length).toBeGreaterThan(0)
})

// The finished game's winners, and its players by final cash with their places: equal cash
// shares a place.
function finalStanding(page: Page) {
    return session(page, (s) => {
        const ranked = s.gameState.players
            .map((player) => ({ name: s.getPlayerName(player.playerId), cash: player.cash }))
            .toSorted((a, b) => b.cash - a.cash)
        return {
            winners: s.gameState.winningPlayerIds.map((playerId) => s.getPlayerName(playerId)),
            ranked: ranked.map((row) => ({
                ...row,
                place: ranked.findIndex((other) => other.cash === row.cash) + 1
            }))
        }
    })
}

async function expectGameEndPanel(page: Page, endLabel: string) {
    const end = await finalStanding(page)
    await expect(header(page)).toHaveText('End of game')
    const panel = actionArea(page)
    await expect(panel.locator('h2')).toHaveText(
        end.winners.length > 1
            ? `${end.winners.join(' and ')} share the win`
            : `${end.winners[0]} wins`,
        { useInnerText: true }
    )
    await expect(panel.locator('.reason')).toHaveText(endLabel)
    await expect(panel.locator('.ranking li .place')).toHaveText(
        end.ranked.map((row) => `${row.place}.`)
    )
    await expect(panel.locator('.ranking li .seat')).toHaveText(end.ranked.map((row) => row.name))
    await expect(panel.locator('.ranking li b')).toHaveText(end.ranked.map((row) => `$${row.cash}`))
    await expect(railroads(page).first()).toContainText('Final payoff')
    await expect(table(page).getByText('Final score').first()).toBeAttached()
    return end
}

test('16. Game end: the winner, the cash ranking and the eighth Pay Dividends as the end', async ({
    page
}) => {
    await openScenario(page, 'Game end')
    const end = await expectGameEndPanel(page, 'Eighth Pay Dividends')
    expect(end.winners).toHaveLength(1)
})

test('16. Game end: out of cards is named as the end', async ({ page }) => {
    await openScenario(page, 'Game end out of cards')
    await expectGameEndPanel(page, 'Out of cards')
})

test('16. Game end: players tied on the most money share the win and are ranked equal first', async ({
    page
}) => {
    await openScenario(page, 'Game end tied')
    const end = await expectGameEndPanel(page, 'Eighth Pay Dividends')
    expect(end.winners.length).toBeGreaterThan(1)
    await expect(actionArea(page).locator('h2')).toContainText('share the win')
    const leaders = end.ranked.slice(0, end.winners.length)
    expect(leaders.map((row) => row.name).toSorted()).toEqual(end.winners.toSorted())
    expect(leaders.map((row) => row.place)).toEqual(end.winners.map(() => 1))
})

// A game the players called ends with the platform's own words for the call, in the panel and
// as the history's last entry, and no cash ranking.
test('16. Game end: a called game shows the call in the panel and in the history', async ({
    page
}) => {
    await openScenario(page, 'Game called')
    await expect(header(page)).toHaveText('End of game')
    const called = await session(page, (s) => ({
        call: s.gameCall?.kind,
        winner: s.getPlayerName(s.gameState.winningPlayerIds[0])
    }))
    expect(called.call).toBe('called')
    const panel = actionArea(page)
    await expect(panel).toContainText('The game was called.')
    await expect(panel).toContainText(called.winner)
    await expect(panel.locator('.ranking')).toHaveCount(0)
    await expect(panel.locator('.reason')).toHaveCount(0)
    // No payoff was paid, so the tickets and ledgers project nothing: cash, holdings and hands.
    const figures = await table(page)
        .locator('.ticket, .railroads .ledger, .railroad-pane .railroad-card')
        .evaluateAll((nodes) => nodes.map((node) => node.textContent ?? ''))
    expect(figures.filter((text) => text.includes('Cash')).length).toBeGreaterThan(0)
    expect(
        figures.filter((text) =>
            /Final payoff|Final score|If it ended now|Next dividend|Dividend/.test(text)
        )
    ).toEqual([])

    await table(page).getByRole('tab', { name: 'History' }).click({ force: true })
    const last = table(page).locator('.history .entry').last()
    await expect(last).toHaveClass(/\bcall\b/)
    await expect(last).toHaveText(`The game was called; ${called.winner} wins.`)
})

// The platform lets an Undo reopen a finished game that is not a tournament's, as South African
// Railroads does: Undo stays on the end screen while the last action may be undone. One game
// ended on a Pay Dividends played from a hand; the other on a drawn one, and a draw is never
// undone.
test('16. Game end: Undo stays while the ending card may be taken back, and reopens the game', async ({
    page
}) => {
    await openScenario(page, 'Game end')
    await expect(header(page)).toHaveText('End of game')
    await expect(undo(page)).toHaveCount(0)

    await openScenario(page, 'Game end on a played card')
    await expect(undo(page)).toBeVisible()
    await press(page, undo(page))
    await expect.poll(() => session(page, (s) => s.gameState.result)).toBeUndefined()
    await expect(header(page)).not.toHaveText('End of game')
})

test('18. No rules text in any scenario', async ({ page }) => {
    test.setTimeout(240_000)
    for (const scenario of SCENARIOS) {
        await openScenario(page, scenario)
        await expectNoRulesText(page)
    }
})

test('19. No animation in any scenario', async ({ page }) => {
    test.setTimeout(240_000)
    for (const scenario of SCENARIOS) {
        await openScenario(page, scenario)
        await expectNoAnimation(page)
    }
})

// Every control in the action area and the railroads, and every target on the map.
function controls(page: Page) {
    return table(page).locator(
        '.action-area :is(button, input), .railroads button, .railroad-pane button'
    )
}

function targets(page: Page) {
    return map(page).locator('[role="button"]')
}

// Presses the control with the next save held, and waits until the state the press leads to is
// on show while the save is still in flight.
async function pressHoldingTheSave(page: Page, control: ReturnType<Page['locator']>) {
    const before = await session(page, (s) => s.gameState.actionCount)
    await holdNextSave(page)
    if (test.info().project.use.hasTouch) {
        await tap(page, control)
    } else {
        await control.click()
    }
    await expect.poll(() => session(page, (s) => s.gameState.actionCount)).toBeGreaterThan(before)
}

// While the save is in flight the panel keeps the seat's view, every control is disabled and
// no target is on the map.
async function expectInertWhileSaving(page: Page) {
    expect(await session(page, (s) => [s.busy, s.myStep, s.canAct])).toEqual([true, true, false])
    await expect(actionArea(page).locator('.waiting')).toHaveCount(0)
    const shown = await controls(page).all()
    expect(shown.length).toBeGreaterThan(0)
    for (const control of shown) await expect(control).toBeDisabled()
    await expect(targets(page)).toHaveCount(0)
    if ((await undo(page).count()) > 0) await expect(undo(page)).toBeDisabled()
}

// Once the save lands, the next state's controls and targets work.
async function expectLiveOnceSaved(page: Page) {
    await releaseSave(page)
    expect(await session(page, (s) => [s.busy, s.canAct])).toEqual([false, true])
    const live = [...(await controls(page).all()), ...(await targets(page).all())]
    let enabled = 0
    for (const control of live) if (await control.isEnabled()) enabled++
    expect(enabled).toBeGreaterThan(0)
}

test('20. Save in flight: no bid, step or pass until a bid’s save lands', async ({ page }) => {
    await openScenario(page, 'Initial auction')
    const panel = actionArea(page)
    const smallest = await session(page, (s) => s.auctionView?.smallestBid ?? 0)
    await pressHoldingTheSave(page, panel.getByRole('button', { name: `Bid $${smallest}` }))
    await expect(panel.locator('.auction')).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Pass', exact: true })).toBeDisabled()
    await expect(panel.getByLabel('Bid amount')).toBeDisabled()
    await expectInertWhileSaving(page)
    await page.screenshot({ path: test.info().outputPath('held-save-auction.png') })

    await expectLiveOnceSaved(page)
    await expect(panel.getByRole('button', { name: 'Pass', exact: true })).toBeEnabled()
})

test('20. Save in flight: no target or control until a single segment’s save lands', async ({
    page
}) => {
    await openScenario(page, 'Drawn construct track')
    const [linkId] = await session(page, (s) => s.linkTargets)
    await pressHoldingTheSave(page, map(page).locator(`[data-link="${linkId}"]`))
    await expectInertWhileSaving(page)
    await expectLiveOnceSaved(page)
    expect(await session(page, (s) => s.gameState.track.map((built) => built.linkId))).toContain(
        linkId
    )
})

test('20. Save in flight: no target or control until a double build’s save lands', async ({
    page
}) => {
    await openScenario(page, 'Double build')
    const build = await session(page, (s) => {
        const railroadId = s.selectedRailroad
        if (!railroadId) throw Error('No railroad is picked')
        const [first, second] = s.gameState.doubleBuilds(railroadId)[0]
        return { first, second }
    })
    await press(page, map(page).locator(`[data-link="${build.first}"]`))
    await pressHoldingTheSave(page, map(page).locator(`[data-link="${build.second}"]`))
    await expectInertWhileSaving(page)
    await expectLiveOnceSaved(page)
    expect(await session(page, (s) => s.gameState.track.map((built) => built.linkId))).toEqual(
        expect.arrayContaining([build.first, build.second])
    )
})

test('20. Save in flight: no certificate, ledger row or Undo until a card’s save lands', async ({
    page
}) => {
    await openScenario(page, 'Choose a card')
    await pressHoldingTheSave(
        page,
        actionArea(page).locator('.card-button').filter({ hasText: 'OS' })
    )
    await expect(undo(page)).toBeDisabled()
    await expect(railroads(page).locator('button').first()).toBeDisabled()
    await expectInertWhileSaving(page)

    await expectLiveOnceSaved(page)
    await expect(undo(page)).toBeEnabled()
    await expect(railroads(page).locator('button').first()).toBeEnabled()
})

function relativeLuminance(colour: string): number {
    const channels = colour
        .match(/[\d.]+/g)
        ?.slice(0, 3)
        .map(Number)
    if (!channels || channels.length < 3) throw Error(`Not an rgb colour: ${colour}`)
    const [r, g, b] = channels.map((value) => {
        const c = value / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
    const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x)
    return (light + 0.05) / (dark + 0.05)
}

test('21. Chat: message, composer, time and system text meet AA on the panel and the hover tint', async ({
    page
}) => {
    await openScenario(page, 'Choose a card')
    await table(page).getByRole('tab', { name: 'Chat' }).click({ force: true })
    const composer = table(page).locator('textarea[name="message"]')
    await composer.fill('Rhys, your bid.')
    const rows = table(page).locator('div.group.relative:has(> div.flex-col)')
    await expect(rows.first()).toBeVisible()
    await rows.first().scrollIntoViewIfNeeded()

    const colours = await table(page).evaluate((root) => {
        // Any CSS colour (the platform's palette computes to oklch) as sRGB channels, by painting
        // it on a pixel.
        const pixel = document.createElement('canvas').getContext('2d', {
            willReadFrequently: true
        })
        if (!pixel) throw Error('No canvas')
        const channels = (value: string) => {
            pixel.clearRect(0, 0, 1, 1)
            pixel.fillStyle = value
            pixel.fillRect(0, 0, 1, 1)
            return [...pixel.getImageData(0, 0, 1, 1).data]
        }
        const rgb = (value: string) => `rgb(${channels(value).slice(0, 3).join(', ')})`
        const colour = (element: Element) => rgb(getComputedStyle(element).color)
        const background = (element: Element | null): string => {
            for (let at = element; at; at = at.parentElement) {
                const fill = getComputedStyle(at).backgroundColor
                if (channels(fill)[3] > 0) return rgb(fill)
            }
            return 'rgb(255, 255, 255)'
        }
        const rows = [...root.querySelectorAll('div.group.relative')].filter((row) =>
            row.querySelector(':scope > div.flex-col')
        )
        const texts = rows.flatMap((row) => {
            const [time, ...lines] = row.querySelectorAll(':scope > div.flex-col > p')
            const system = row.querySelector('[aria-label="Admin"]') !== null
            return [
                { kind: 'time', colour: colour(time) },
                ...lines.map((line) => ({
                    kind: system ? 'system' : 'message',
                    colour: colour(line)
                }))
            ]
        })
        const composer = root.querySelector('textarea[name="message"]')
        if (!composer) throw Error('No composer')
        // The hover tint as the browser resolves it, read from a swatch in the table.
        const swatch = document.createElement('div')
        swatch.style.backgroundColor = 'var(--pr-chat-hover)'
        root.append(swatch)
        const hoverFill = getComputedStyle(swatch).backgroundColor
        swatch.remove()
        return {
            texts: [...texts, { kind: 'composer', colour: colour(composer) }],
            panel: background(rows[0]),
            composerPanel: background(composer),
            hover: rgb(hoverFill),
            hoverFill,
            hoverClass: rows.every((row) =>
                row.classList.contains('hover:bg-[var(--pr-chat-hover)]')
            )
        }
    })
    expect(colours.texts.map((text) => text.kind)).toEqual(
        expect.arrayContaining(['time', 'message', 'system', 'composer'])
    )
    const below = colours.texts.flatMap((text) =>
        [text.kind === 'composer' ? colours.composerPanel : colours.panel, colours.hover].flatMap(
            (fill) => {
                const ratio = contrast(text.colour, fill)
                return ratio < 4.5
                    ? [`${text.kind} ${text.colour} on ${fill}: ${ratio.toFixed(2)}`]
                    : []
            }
        )
    )
    expect(below).toEqual([])
    expect(colours.hoverClass).toBe(true)

    // Where a pointer can hover, the row takes the tint itself.
    if (!test.info().project.use.hasTouch) {
        await rows.first().hover()
        await expect(rows.first()).toHaveCSS('background-color', colours.hoverFill)
    }
    await page.screenshot({ path: test.info().outputPath('chat.png') })
})

// The prompt as laid out: the band's fill and what it says, then each choice in the row below it,
// with its fill, size and place. Colours are resolved by the browser, so a token reads as it draws.
async function promptLayout(page: Page) {
    return actionArea(page).evaluate((area) => {
        const resolve = (colour: string) => {
            const swatch = document.createElement('div')
            swatch.style.backgroundColor = colour
            area.append(swatch)
            const value = getComputedStyle(swatch).backgroundColor
            swatch.remove()
            return value
        }
        const band = area.querySelector('.band')
        const row = area.querySelector('.choices')
        const rowBox = row?.getBoundingClientRect()
        return {
            slate: resolve('var(--pr-slate)'),
            lit: resolve('var(--pr-lit)'),
            railroads: Object.fromEntries(
                ['CRIP', 'ATSF', 'KP', 'MKT', 'SLSF', 'MP'].map((id) => [
                    id,
                    resolve(`var(--pr-railroad-${id.toLowerCase()})`)
                ])
            ),
            bands: area.querySelectorAll('.band').length,
            fill: band ? getComputedStyle(band).backgroundColor : '',
            short: band?.querySelector('.short')?.textContent?.trim() ?? '',
            prompt: band?.querySelector('.prompt')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
            bandButtons: [...(band?.querySelectorAll('button') ?? [])].map(
                (button) => button.textContent?.trim() ?? ''
            ),
            rows: area.querySelectorAll('.choices').length,
            rowBelowBand:
                !!band && !!rowBox && rowBox.top >= band.getBoundingClientRect().bottom - 1,
            rowRight: rowBox?.right ?? NaN,
            choices: [...(row?.querySelectorAll('button') ?? [])].map((button) => {
                const box = button.getBoundingClientRect()
                return {
                    text: button.textContent?.replace(/\s+/g, ' ').trim() ?? '',
                    classes: button.className,
                    fill: getComputedStyle(button).backgroundColor,
                    left: box.left,
                    right: box.right,
                    width: box.width,
                    height: box.height
                }
            })
        }
    })
}

test('Prompts: a card choice is a slate band and a row of the hand, Draw last but not pinned right', async ({
    page
}) => {
    await openScenario(page, 'Choose a card')
    const prompt = await promptLayout(page)
    expect(prompt.bands).toBe(1)
    expect(prompt.fill).toBe(prompt.slate)
    expect(prompt.prompt).toBe('Play a card or draw.')
    expect(prompt.rows).toBe(1)
    expect(prompt.rowBelowBand).toBe(true)
    const last = prompt.choices[prompt.choices.length - 1]
    expect(last.classes).toContain('draw')
    expect(prompt.choices.filter((choice) => choice.classes.includes('draw'))).toHaveLength(1)
    // Right after the cards, with room left after it.
    if (test.info().project.name === 'desktop') {
        const before = prompt.choices[prompt.choices.length - 2]
        expect(last.left - before.right).toBeLessThanOrEqual(12)
        expect(prompt.rowRight - last.right).toBeGreaterThan(40)
    }
    for (const choice of prompt.choices) expect(choice.height).toBeGreaterThanOrEqual(50)
})

for (const scenario of ['Railroad choice', 'Delegation']) {
    test(`Prompts: ${scenario} is a slate band and solid buttons in each railroad's colour`, async ({
        page
    }) => {
        await openScenario(page, scenario)
        const choices = await session(page, (s) => s.railroadChoices)
        const prompt = await promptLayout(page)
        expect(prompt.bands).toBe(1)
        expect(prompt.fill).toBe(prompt.slate)
        expect(prompt.prompt).toMatch(
            /^Choose (the railroad that builds|which of your railroads builds)\.$/
        )
        expect(prompt.choices.map((choice) => choice.text.split(' ')[0])).toEqual(choices)
        for (const [index, choice] of prompt.choices.entries()) {
            expect(choice.fill).toBe(prompt.railroads[choices[index]])
            expect(choice.text).toMatch(/Treasury \$\d+$/)
            expect(choice.height).toBeGreaterThanOrEqual(36)
        }
    })
}

test('Prompts: a build is a band in the railroad’s colour, with its prices in the row', async ({
    page
}) => {
    await openScenario(page, 'Build targets')
    const railroadId = await session(page, (s) => s.buildingRailroad ?? '')
    const prompt = await promptLayout(page)
    expect(prompt.bands).toBe(1)
    expect(prompt.fill).toBe(prompt.railroads[railroadId])
    expect(prompt.short).toBe(railroadId)
    expect(prompt.prompt).toBe('Build')
    await expect(actionArea(page).locator('.band .terms')).toHaveText(/^treasury \$\d+$/)
    await expect(actionArea(page).locator('.choices .note')).toHaveText(/^Choose a lit segment/)
    await expect(actionArea(page).locator('.choices .price').first()).toBeVisible()
})

test('Prompts: a free first segment is a band in the railroad’s colour', async ({ page }) => {
    await openScenario(page, 'Free first segment')
    const railroadId = await session(page, (s) => s.gameState.freeBuild?.railroadId ?? '')
    const prompt = await promptLayout(page)
    expect(prompt.fill).toBe(prompt.railroads[railroadId])
    expect(prompt.short).toBe(railroadId)
})

test('Prompts: a turn with a single button keeps it in the band', async ({ page }) => {
    await openScenario(page, 'Double build')
    const { railroadId, first } = await session(page, (s) => ({
        railroadId: s.buildingRailroad ?? '',
        first: s.gameState.doubleBuilds(s.buildingRailroad ?? s.buildRailroadOptions[0])[0][0]
    }))
    await press(page, map(page).locator(`[data-link="${first}"]`))
    const prompt = await promptLayout(page)
    expect(prompt.bands).toBe(1)
    expect(prompt.fill).toBe(prompt.railroads[railroadId])
    expect(prompt.bandButtons).toEqual(['Build one segment · $5'])
    expect(prompt.rows).toBe(0)
})

test('Prompts: choosing who builds is a band in the railroad’s colour and a row of seats', async ({
    page
}) => {
    await openScenario(page, 'Delegation')
    const tied = await session(
        page,
        (s) =>
            s.railroadChoices.find(
                (railroadId) => s.gameState.controllers(railroadId).length > 1
            ) ?? ''
    )
    await press(page, actionArea(page).locator('.railroad-button').filter({ hasText: tied }))
    const prompt = await promptLayout(page)
    expect(prompt.fill).toBe(prompt.railroads[tied])
    expect(prompt.prompt).toBe(`Who builds for ${tied}?`)
    expect(prompt.choices.length).toBeGreaterThan(1)
    for (const choice of prompt.choices) {
        expect(choice.classes).toContain('seat-button')
        expect(choice.fill).toBe(prompt.lit)
        // As large as the named seat buttons were (98.6 × 36 for "Dana" in this scenario).
        expect(choice.height).toBeGreaterThanOrEqual(36)
        expect(choice.width).toBeGreaterThanOrEqual(100)
    }
})

test('Prompts: a city to grow is a slate band and solid city buttons', async ({ page }) => {
    await openScenario(page, 'Growth fallback')
    const prompt = await promptLayout(page)
    expect(prompt.fill).toBe(prompt.slate)
    expect(prompt.prompt).toBe('Choose a city to grow.')
    expect(prompt.choices.length).toBeGreaterThan(0)
    for (const choice of prompt.choices) {
        expect(choice.fill).toBe(prompt.lit)
        expect(choice.height).toBeGreaterThanOrEqual(36)
    }
})

test('Prompts: a share to offer is a slate band and solid buttons in each railroad’s colour, as large as the certificates they replace', async ({
    page
}) => {
    await openScenario(page, 'Offer stock own card')
    const offers = await session(page, (s) => [
        ...s.shareOffers.filter((offer) => !offer.ownShare).map((offer) => offer.railroadId),
        ...s.shareOffers.filter((offer) => offer.ownShare).map((offer) => offer.railroadId)
    ])
    const prompt = await promptLayout(page)
    expect(prompt.fill).toBe(prompt.slate)
    expect(prompt.prompt).toBe('Choose a share to offer.')
    expect(prompt.choices.map((choice) => choice.text.split(' ')[0])).toEqual(offers)
    for (const [index, choice] of prompt.choices.entries()) {
        expect(choice.fill).toBe(prompt.railroads[offers[index]])
        // The certificate buttons were 70 by 65.
        expect(choice.width).toBeGreaterThanOrEqual(70)
        expect(choice.height).toBeGreaterThanOrEqual(65)
    }
})

for (const scenario of ['Build targets', 'Delegation', 'Growth fallback', 'Offer stock own card']) {
    test(`Prompts: in ${scenario} the card in play is small text in the band on desktop, and left to History on a phone`, async ({
        page
    }, info) => {
        await openScenario(page, scenario)
        const card = await session(page, (s) => ({
            actor: s.getPlayerName(s.gameState.turnPlayerId()),
            verb: s.gameState.cardInPlay?.drawn ? 'drew' : 'played',
            kind: s.gameState.cardInPlay?.kind ?? ''
        }))
        const short: Record<string, string> = {
            ConstructTrack: 'CT',
            OfferStock: 'OS',
            PayDividends: 'PD'
        }
        const panel = actionArea(page)
        if (info.project.name === 'phone') {
            await expect(panel.locator('.in-play')).toBeHidden()
            return
        }
        const line = panel.locator('.band .in-play')
        await expect(line).toBeVisible()
        await expect(line).toHaveText(
            new RegExp(`^${card.actor} ${card.verb}\\s+${short[card.kind]}`)
        )
        await expect(panel.locator('.in-play')).toHaveCount(1)
        // Small text in the band's own colour, the grown city's name included.
        const look = await panel.evaluate((area) => {
            const band = area.querySelector('.band')
            const line = area.querySelector('.band .in-play')
            if (!band || !line) return null
            return {
                band: getComputedStyle(band).color,
                line: getComputedStyle(line).color,
                size: Number.parseFloat(getComputedStyle(line).fontSize),
                texts: [...line.querySelectorAll('.grew, .gain')].map(
                    (element) => getComputedStyle(element).color
                )
            }
        })
        expect(look).not.toBeNull()
        expect(look?.line).toBe(look?.band)
        expect(look?.size).toBeLessThanOrEqual(13)
        for (const colour of look?.texts ?? []) expect(colour).toBe(look?.band)
    })
}

// Each band's text against its fill, as the browser draws them: the action band, the railroad
// cards' bands and the railroad buttons.
async function bandInks(page: Page, selector: string) {
    return table(page).evaluate((root, selector) => {
        const swatch = document.createElement('div')
        swatch.style.color = 'var(--pr-white)'
        root.append(swatch)
        const white = getComputedStyle(swatch).color
        swatch.remove()
        return {
            white,
            bands: [...root.querySelectorAll(selector)].map((element) => ({
                text: element.textContent?.replace(/\s+/g, ' ').trim().slice(0, 24) ?? '',
                colour: getComputedStyle(element).color,
                fill: getComputedStyle(element).backgroundColor
            }))
        }
    }, selector)
}

test('Bands: text on every railroad’s colour is the palette white at AA, and the slate band’s text is AA', async ({
    page
}, info) => {
    if (info.project.name === 'desktop') await page.setViewportSize({ width: 1880, height: 900 })
    const below: string[] = []
    const notWhite: string[] = []
    const check = (shown: Awaited<ReturnType<typeof bandInks>>, white: boolean) => {
        expect(shown.bands.length).toBeGreaterThan(0)
        for (const band of shown.bands) {
            const ratio = contrast(band.colour, band.fill)
            if (ratio < 4.5) below.push(`${band.text}: ${ratio.toFixed(2)}`)
            if (white && band.colour !== shown.white) notWhite.push(band.text)
        }
    }
    // A build band, and the six railroads' card bands in the pane.
    await openScenario(page, 'Build targets')
    check(await bandInks(page, '.action-area .band'), true)
    check(await bandInks(page, '.railroad-pane .card-band'), true)
    // Railroad buttons, under a slate band.
    await openScenario(page, 'Delegation')
    check(await bandInks(page, '.action-area .railroad-button'), true)
    check(await bandInks(page, '.action-area .band'), false)
    // Every railroad's band and button colour, with the MKT's green the lowest at 5.1 : 1.
    expect(below).toEqual([])
    expect(notWhite).toEqual([])
})

// Every seat circle under the selector, as drawn: its fill and the initial's ink.
async function circleInks(page: Page, selector: string) {
    return table(page)
        .locator(selector)
        .evaluateAll((circles) =>
            circles.map((circle) => ({
                text: circle.textContent?.trim() ?? '',
                fill: getComputedStyle(circle).backgroundColor,
                ink: getComputedStyle(circle).color
            }))
        )
}

test('Seat circles: the initial meets AA on every seat colour, in the auction, the band and the cards', async ({
    page
}) => {
    const below: string[] = []
    const check = (shown: Awaited<ReturnType<typeof circleInks>>) => {
        expect(shown.length).toBeGreaterThan(0)
        for (const circle of shown) {
            const ratio = contrast(circle.ink, circle.fill)
            if (ratio < 4.5) below.push(`${circle.text} on ${circle.fill}: ${ratio.toFixed(2)}`)
        }
    }
    // Five seats are the five seat colours; a bid puts the high bidder's circle in the band.
    await newGame(page, 5)
    await press(page, actionArea(page).getByRole('button', { name: 'Bid $1' }))
    const row = await circleInks(page, '.action-area .auction .seats .seat-circle')
    expect(new Set(row.map((circle) => circle.fill)).size).toBe(5)
    check(row)
    check(await circleInks(page, '.action-area .auction .band .seat-circle'))
    // The share circles on the cards, and the seat buttons.
    if (test.info().project.name !== 'phone') {
        await page.setViewportSize({ width: 1880, height: 900 })
    }
    await openScenario(page, 'Build targets')
    check(await circleInks(page, '.railroad-pane .seat-circle'))
    await openScenario(page, 'Delegation')
    const tied = await session(
        page,
        (s) =>
            s.railroadChoices.find(
                (railroadId) => s.gameState.controllers(railroadId).length > 1
            ) ?? ''
    )
    await press(page, actionArea(page).locator('.railroad-button').filter({ hasText: tied }))
    check(await circleInks(page, '.action-area .seat-button .seat-circle'))
    // Cream on the pink, grey and teal would be 2.99, 3.92 and 2.87 : 1.
    expect(below).toEqual([])
})

// The atlas paper of the panels: each card's edge, the fine rule just inside it, and the type
// of its subheads, as the browser resolves them.
test('22. Panels: parchment cards with a slate edge, a fine double rule and italic small-capital subheads', async ({
    page
}) => {
    await openScenario(page, 'Initial auction')
    const look = await table(page).evaluate((root) => {
        const resolve = (colour: string) => {
            const swatch = document.createElement('div')
            swatch.style.color = colour
            root.append(swatch)
            const value = getComputedStyle(swatch).color
            swatch.remove()
            return value
        }
        const card = (selector: string) => {
            const element = root.querySelector(selector)
            if (!element) return null
            const edge = getComputedStyle(element)
            const rule = getComputedStyle(element, '::after')
            return {
                edge: `${edge.borderTopWidth} ${edge.borderTopStyle} ${edge.borderTopColor}`,
                fill: edge.backgroundColor,
                rule: `${rule.borderTopWidth} ${rule.borderTopColor} ${rule.top}`
            }
        }
        const type = (selector: string) => {
            const element = root.querySelector(selector)
            if (!element) return null
            const style = getComputedStyle(element)
            return `${style.fontStyle} ${style.fontVariantCaps}`
        }
        const ticket = root.querySelector('.ticket')
        return {
            slate: resolve('var(--pr-slate)'),
            rule: resolve('var(--pr-rule)'),
            paper: getComputedStyle(root.querySelector('.action-area') ?? root).backgroundColor,
            card: resolve('var(--pr-card)'),
            strip: card('.action-area'),
            ledger: card('.railroads, .railroad-card:not(.acting, .pick)'),
            ticket: ticket ? getComputedStyle(ticket).borderTop : null,
            ledgerHead: type('.railroads .head'),
            figureLabel: type('.ticket .figures small'),
            terms: type('.auction .band .terms')
        }
    })
    expect(look.paper).toBe(look.card)
    // Chromium reports 1.5 px borders and 0.9 px rules at the device's pixel grid.
    const edge = new RegExp(`^1(\\.5)?px solid ${look.slate.replace(/[()]/g, '\\$&')}$`)
    for (const card of [look.strip, look.ledger]) {
        expect(card?.edge).toMatch(edge)
        // A fine rule, thinner than the edge, 2.5 px inside it.
        const [width, ...rest] = (card?.rule ?? '').split(' ')
        expect(Number.parseFloat(width)).toBeGreaterThan(0)
        expect(Number.parseFloat(width)).toBeLessThan(1.5)
        expect(rest.join(' ')).toBe(`${look.rule} 2.5px`)
    }
    expect(look.ticket).toMatch(edge)
    // The phone has no ledger table: its railroads are cards in the right pane.
    expect(look.ledgerHead).toBe(test.info().project.name === 'phone' ? null : 'italic small-caps')
    expect(look.figureLabel).toBe('italic small-caps')
    expect(look.terms).toBe('italic small-caps')
})

// The auction's band and its row, as laid out: each piece of the row by name, with its left,
// right, top and bottom, in the row's order.
async function stripPieces(page: Page) {
    return actionArea(page).evaluate((area) => {
        const named = [
            ['certificate', '.auction .row > .cert'],
            ['minus', '.controls .step:first-of-type'],
            ['amount', '.controls .amount'],
            ['plus', '.controls .step:last-of-type'],
            ['bid', '.controls .stepper > button:last-child'],
            ['pass', '.controls .pass'],
            ...[...area.querySelectorAll('.seats .seat')].map((_, index) => [
                `seat ${index + 1}`,
                `.seats .seat:nth-child(${index + 1})`
            ])
        ]
        const row = area.querySelector('.auction .row')?.getBoundingClientRect()
        const band = area.querySelector('.auction .band')?.getBoundingClientRect()
        return {
            pieces: named.map(([name, selector]) => {
                const element = area.querySelector(selector)
                const box = element?.getBoundingClientRect()
                return {
                    name,
                    shown: !!box && box.width > 0,
                    left: box?.left ?? NaN,
                    right: box?.right ?? NaN,
                    top: box?.top ?? NaN,
                    bottom: box?.bottom ?? NaN
                }
            }),
            rowRight: row?.right ?? NaN,
            rowTop: row?.top ?? NaN,
            bandBottom: band?.bottom ?? NaN,
            bandLines: band ? Math.round(band.height) : NaN
        }
    })
}

for (const count of [3, 4, 5]) {
    test(`1. Initial auction: with ${count} seats the auction is a band and one row: certificate, stepper, Bid, Pass, then the tokens`, async ({
        page
    }, info) => {
        await newGame(page, count)
        await expect(actionArea(page).locator('.auction .seat')).toHaveCount(count)
        await expect(actionArea(page).locator('.controls .pass')).toBeVisible()
        const strip = await stripPieces(page)
        // The band is one line, directly above the row.
        expect(strip.rowTop).toBeGreaterThanOrEqual(strip.bandBottom - 1)
        const names = strip.pieces.map((piece) => piece.name)
        expect(names).toEqual([
            'certificate',
            'minus',
            'amount',
            'plus',
            'bid',
            'pass',
            ...Array.from({ length: count }, (_, index) => `seat ${index + 1}`)
        ])
        if (info.project.name === 'phone') {
            // The phone drops the certificate and keeps the tokens on one line above the stepper.
            expect(strip.pieces[0].shown).toBe(false)
            const seats = strip.pieces.filter((piece) => piece.name.startsWith('seat'))
            const bid = strip.pieces.find((piece) => piece.name === 'bid')
            expect(seats.every((seat) => seat.bottom <= (bid?.top ?? 0))).toBe(true)
            const rows = new Set(seats.map((seat) => Math.round(seat.top)))
            expect(rows.size).toBe(1)
            await page.screenshot({ path: info.outputPath(`strip-${count}.png`) })
            return
        }
        expect(strip.bandLines).toBeLessThanOrEqual(44)
        // One row: every piece's middle within a few pixels of the certificate's.
        const middle = (piece: (typeof strip.pieces)[number]) => (piece.top + piece.bottom) / 2
        const row = middle(strip.pieces[0])
        expect(strip.pieces.filter((piece) => Math.abs(middle(piece) - row) > 4)).toEqual([])
        // Left to right in that order, packed: no gap wider than the row's own.
        const ordered = strip.pieces.map((piece) => piece.name).join()
        expect(
            strip.pieces
                .toSorted((a, b) => a.left - b.left)
                .map((piece) => piece.name)
                .join()
        ).toBe(ordered)
        const gaps = strip.pieces.slice(1).map((piece, index) => ({
            between: `${strip.pieces[index].name} and ${piece.name}`,
            gap: piece.left - strip.pieces[index].right
        }))
        expect(gaps.filter(({ gap }) => gap > 10)).toEqual([])
        // Nothing pinned to the row's right edge: room is left after the last token.
        const last = strip.pieces[strip.pieces.length - 1]
        expect(strip.rowRight - last.right).toBeGreaterThan(0)
        await page.screenshot({ path: info.outputPath(`strip-${count}.png`) })
    })
}
