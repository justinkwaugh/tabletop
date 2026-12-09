import { expect, test, type Page } from '@playwright/test'
import { FINISH_BUYING, actingSeat, createGame, machineState, round, settle } from './harness.js'

// The clean board: every Development, Capacity and Production choice is made on the board's
// rows, and one slim bar carries the prompt, the plan and the confirm.

const pageErrors = new WeakMap<Page, string[]>()

test.beforeEach(({ page }) => {
    const errors: string[] = []
    pageErrors.set(page, errors)
    page.on('pageerror', (error) => errors.push(error.message))
})

test.afterEach(({ page }) => {
    expect(pageErrors.get(page)).toEqual([])
})

const SIZES = [
    { name: 'desktop', width: 1280, height: 900 },
    { name: 'tablet', width: 900, height: 1100 },
    { name: 'phone', width: 390, height: 844 }
]

function bar(page: Page) {
    return page.getByRole('region', { name: 'Turn' })
}

function board(page: Page) {
    return page.getByRole('group', { name: 'The Locomotive Werks board' })
}

// Plays round 1 on the board: the first seat develops Fast I on its row, then buys a Passenger I
// unit and moves one up into Fast I, a locomotive of another colour, with ↑ and its +$2 target; everyone
// else develops nothing and buys nothing; every seat sells what it can.
async function playRoundOnBoard(page: Page) {
    const developer = (await actingSeat(page)).name
    while ((await machineState(page)) === 'Developing') {
        if ((await actingSeat(page)).name === developer) {
            await board(page).getByRole('button', { name: 'Develop Fast I for $8' }).click()
            await bar(page).getByRole('button', { name: 'Develop Fast I · $8' }).click()
        } else {
            await bar(page).getByRole('button', { name: 'Develop nothing' }).click()
        }
        await settle(page)
    }
    while ((await machineState(page)) === 'ExpandingCapacity') {
        if ((await actingSeat(page)).name === developer) {
            await board(page).getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
            await board(page).getByRole('button', { name: 'Upgrade from Passenger I' }).click()
            await expect(
                board(page).getByRole('button', { name: 'Stop upgrading from Passenger I' })
            ).toBeVisible()
            // The target shows only the price difference, at every width.
            const target = board(page).getByRole('button', {
                name: 'Upgrade 1 Passenger I to Fast I · $2'
            })
            await expect(target).toHaveText('+$2')
            await target.click()
            const invoice = bar(page).getByRole('list', { name: 'Invoice' }).getByRole('listitem')
            await expect(invoice).toHaveCount(2)
            await expect(invoice.nth(1)).toHaveAccessibleName(
                '1 × Upgrade Passenger I → Fast I · $2'
            )
            await bar(page).getByRole('button', { name: 'Done buying · $4' }).click()
        } else {
            await bar(page).getByRole('button', { name: FINISH_BUYING }).click()
        }
        await settle(page)
    }
    while ((await machineState(page)) === 'Shipping') {
        const sell = bar(page).getByRole('button', { name: /^Sell ·/ })
        if ((await sell.count()) > 0) {
            await sell.click()
        } else {
            await bar(page).getByRole('button', { name: 'Hold everything · pass' }).click()
        }
        await settle(page)
    }
}

for (const size of SIZES) {
    test(`a full round is played on the board at ${size.width} px: develop, buy and upgrade, sell`, async ({
        page
    }) => {
        await page.setViewportSize({ width: size.width, height: size.height })
        await createGame(page)
        await playRoundOnBoard(page)
        await expect(page.getByRole('button', { name: 'On to round 2' })).toBeVisible()
        expect(await round(page)).toBe(2)
    })
}

test("the clerk's stamp on the book shows the round being played, on desktop and tablet", async ({
    page
}) => {
    await createGame(page)
    const stamp = board(page).locator('.stamp')
    await expect(stamp).toHaveText('Round 1')
    await page.setViewportSize({ width: 900, height: 1100 })
    await expect(stamp).toBeVisible()
    await playRoundOnBoard(page)
    await page.getByRole('button', { name: 'On to round 2' }).click()
    await settle(page)
    await expect(stamp).toHaveText('Round 2')
    // A phone shows the round on the turn strip's plate instead.
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(stamp).toHaveCount(0)
    await expect(board(page).getByText('Round 2', { exact: true })).toBeVisible()
})

test('desktop and tablet show every row at once with no scrolling, at 41 and 44 px', async ({
    page
}) => {
    for (const { width, height, row } of [
        { width: 1280, height: 900, row: 41 },
        { width: 900, height: 1100, row: 44 }
    ]) {
        await page.setViewportSize({ width, height })
        if (width === 1280) await createGame(page)
        const rows = board(page).locator('[id^="lw-row-"]')
        await expect(rows).toHaveCount(14)
        const heights = await rows.evaluateAll((all) =>
            all.map((element) => element.getBoundingClientRect().height)
        )
        expect(new Set(heights)).toEqual(new Set([row]))
        const scroll = await page.locator('.board-scroll').evaluate((element) => ({
            overflow: element.scrollHeight - element.clientHeight,
            sideways: element.scrollWidth - element.clientWidth
        }))
        expect(scroll).toEqual({ overflow: 0, sideways: 0 })
        // The action column keeps its width in every row, empty or not.
        const actions = await rows.evaluateAll((all) =>
            all.map((element) => element.children[3]?.getBoundingClientRect().width)
        )
        expect(new Set(actions).size).toBe(1)
    }
})

// The phone's price head: the step's price, the unit price outside the three steps.
function priceHead(page: Page) {
    return board(page).locator('.price-head')
}

// Each row's height and its buttons' heights, by locomotive.
function rowSizes(page: Page) {
    return board(page)
        .locator('[id^="lw-row-"]')
        .evaluateAll((rows) =>
            rows.map((row) => ({
                id: row.id.slice('lw-row-'.length),
                height: row.getBoundingClientRect().height,
                buttons: [...row.querySelectorAll('button')].map(
                    (button) => button.getBoundingClientRect().height
                )
            }))
        )
}

test('on a phone the board is one narrow grid: the whole width, a turn strip with the round, 44 px rows in play and 30 px rows not developed, one price for the step, a werk column per seat, and the bar on top with a 44 px confirm', async ({
    page
}) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    // The game column takes the screen; the side column waits a swipe away, not peeking over it.
    await expect
        .poll(() =>
            page.evaluate(() => ({
                game: document.querySelector('.game-column')?.getBoundingClientRect().width,
                side: document.querySelector('.side-column')?.getBoundingClientRect().right
            }))
        )
        .toEqual({ game: 390, side: expect.any(Number) })
    const side = await page.evaluate(
        () => document.querySelector('.side-column')?.getBoundingClientRect().right ?? 0
    )
    expect(side).toBeLessThanOrEqual(0)
    const edges = await board(page).evaluate((element) => {
        const { left, right } = element.getBoundingClientRect()
        return { left, right }
    })
    expect(edges.left).toBe(0)
    expect(edges.right).toBeLessThanOrEqual(390)
    expect(
        await page
            .locator('.board-scroll')
            .evaluate((element) => element.scrollWidth - element.clientWidth)
    ).toBe(0)

    const strip = board(page).getByRole('list', { name: 'Player Order' })
    await expect(strip).toBeVisible()
    await expect(strip.getByRole('listitem')).toHaveCount(4)
    await expect(strip.getByRole('listitem').first()).toHaveAccessibleName(/, now · you$/)
    await expect(board(page).getByText('Round 1', { exact: true })).toBeVisible()
    await expect(priceHead(page)).toHaveText('Dev')

    // Passenger I is on the board; Passenger V is not developed, its price the develop cost.
    const sizes = await rowSizes(page)
    expect(new Set(sizes.map((row) => row.height))).toEqual(new Set([44, 30]))
    expect(sizes.find((row) => row.id === 'passenger-1')?.height).toBe(44)
    const future = board(page).locator('#lw-row-passenger-5')
    expect((await future.boundingBox())?.height).toBe(30)
    await expect(future).toContainText('not developed')
    await expect(future.getByLabel(/^(Develop|Unit|Income) \$\d+$/)).toHaveCount(1)
    await expect(future.getByLabel('Develop $56')).toHaveCount(1)
    const first = board(page).locator('#lw-row-passenger-1')
    await expect(first.getByLabel(/^(Develop|Unit|Income) \$\d+$/)).toHaveCount(1)
    await expect(first.getByLabel('Develop $4')).toHaveCount(1)

    // A werk column per seat, all as wide, 124 px in all.
    const columns = await first
        .locator('[data-seat-columns] > *')
        .evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().width))
    expect(columns).toHaveLength(4)
    expect(new Set(columns).size).toBe(1)
    expect(columns.reduce((sum, width) => sum + width, 0)).toBeCloseTo(124, 0)

    // Fast I waits on its Initial Orders die: a short row that lights up with Develop.
    const fast = board(page).locator('#lw-row-fast-1')
    expect((await fast.boundingBox())?.height).toBe(30)
    await expect(fast.getByRole('img', { name: /^Fast I orders: initial \d/ })).toBeVisible()
    const develop = fast.getByRole('button', { name: 'Develop Fast I for $8' })
    await expect(develop).toHaveText('Develop')
    await expect(bar(page)).toContainText(/you have \$\d+/)
    await develop.click()
    await expect(develop).toHaveAttribute('aria-pressed', 'true')
    const confirm = bar(page).getByRole('button', { name: 'Develop Fast I · $8' })
    expect((await confirm.boundingBox())?.height).toBe(44)
    // The bar sits on top of the desk, above the turn strip and the book.
    const barBox = await bar(page).boundingBox()
    const stripBox = await strip.boundingBox()
    const columnTop = await page
        .locator('.table-column')
        .evaluate((column) => column.getBoundingClientRect().top)
    expect((barBox?.y ?? 844) - columnTop).toBeLessThanOrEqual(12)
    expect((barBox?.y ?? 0) + (barBox?.height ?? 0)).toBeLessThanOrEqual(stripBox?.y ?? 0)
})

test('on a phone Capacity buys with +1 and ↑ in 34 px buttons, an upgrade turns its row gold with ✕ From, the upgrade target +$N shows only where the engine allows it, and planned werks show no change tags', async ({
    page
}) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    const developer = (await actingSeat(page)).name
    while ((await machineState(page)) === 'Developing') {
        if ((await actingSeat(page)).name === developer) {
            await board(page).getByRole('button', { name: 'Develop Fast I for $8' }).click()
            await bar(page).getByRole('button', { name: 'Develop Fast I · $8' }).click()
        } else {
            await bar(page).getByRole('button', { name: 'Develop nothing' }).click()
        }
        await settle(page)
    }
    while ((await actingSeat(page)).name !== developer) {
        await bar(page).getByRole('button', { name: FINISH_BUYING }).click()
        await settle(page)
    }
    await expect(priceHead(page)).toHaveText('Unit')
    const passenger = board(page).locator('#lw-row-passenger-1')
    const buy = passenger.getByRole('button', { name: 'Buy 1 Passenger I · $2' })
    const up = passenger.getByRole('button', { name: 'Upgrade from Passenger I' })
    await expect(buy).toHaveText('+1')
    await expect(up).toHaveText('↑')
    expect((await buy.boundingBox())?.height).toBe(34)
    expect((await up.boundingBox())?.height).toBe(34)
    // Only rows with the viewer's werks can buy.
    await expect(board(page).locator('#lw-row-freight-1').getByRole('button')).toHaveCount(0)

    const plain = await passenger.evaluate((row) => getComputedStyle(row).backgroundColor)
    await up.click()
    const stop = passenger.getByRole('button', { name: 'Stop upgrading from Passenger I' })
    await expect(stop).toHaveText('✕From')
    expect(await passenger.evaluate((row) => getComputedStyle(row).backgroundColor)).not.toBe(plain)
    const into = board(page).getByRole('button', { name: 'Upgrade 1 Passenger I to Fast I · $2' })
    await expect(into).toHaveText('+$2')
    await expect(
        board(page).getByRole('button', { name: /^Upgrade 1 Passenger I to / })
    ).toHaveCount(1)
    await into.click()
    await expect(stop).toHaveCount(0)
    const werk = board(page).locator('[id^="lw-works-"][id$="-fast-1"]', {
        hasText: '2'
    })
    await expect(werk).toHaveAccessibleName(/1 unit, 2 once bought at Fast I$/)
    // A planned change shows as the ring alone: no +n on the werk moved into, no −n on the one
    // moved from.
    const from = board(page).getByRole('img', { name: /, 0 once bought at Passenger I$/ })
    await expect(from).toHaveCount(1)
    await expect(werk.locator('.tag')).toBeHidden()
    await expect(from.locator('.tag')).toBeHidden()
    await expect(
        bar(page).getByRole('list', { name: 'Invoice' }).getByRole('listitem')
    ).toHaveCount(1)
})

test('on a phone a sale reads Sell n · +$x on its row, Hold takes it back, and the price head reads Inc', async ({
    page
}) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    while ((await machineState(page)) !== 'Shipping') {
        const finish = bar(page).getByRole('button', { name: FINISH_BUYING })
        if ((await finish.count()) > 0) await finish.click()
        else await bar(page).getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    await expect(priceHead(page)).toHaveText('Inc')
    const sell = board(page).getByRole('button', { name: /^Hold back / })
    await expect(sell).toHaveCount(1)
    await expect(sell).toHaveText(/^Sell \d\s·\s\+\$\d+$/)
    expect((await sell.boundingBox())?.height).toBe(34)
    await sell.click()
    await expect(board(page).getByRole('button', { name: /now held back$/ })).toHaveText('Hold')
})

test('on a phone five orders keep standard 18 px places, three on a line and two under them, beside a 20 px Customer Base pile with its ×4', async ({
    page
}) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    await page.evaluate(async () => {
        const session = window.lwSession
        const state = session.gameState.dehydrate()
        const space = state.spaces.find((candidate) => candidate.locomotiveId === 'passenger-4')
        if (space) {
            space.existingOrders = [6, 5, 4, 2, 1]
            space.customerBase = [6, 5, 4, 2]
        }
        await session.setGameState(state)
    })
    await settle(page)
    const row = board(page).locator('#lw-row-passenger-4')
    expect((await row.boundingBox())?.height).toBe(44)
    const face = (die: Element) => {
        const { left, top, width, height } = die.getBoundingClientRect()
        return { left, top, width, height }
    }
    const orders = await row
        .locator('[id^="lw-order-passenger-4-"] > g > rect.die-body')
        .evaluateAll((dice) =>
            dice.map((die) => {
                const { left, top, width, height } = die.getBoundingClientRect()
                return { left, top, width, height }
            })
        )
    expect(orders).toHaveLength(5)
    for (const die of orders) {
        expect(die.width).toBeCloseTo(18, 0)
        expect(die.height).toBeCloseTo(18, 0)
    }
    // Three places on the first line, left to right; the fourth and fifth under the first two.
    const [a, b, c, d, e] = orders
    expect(new Set([a, b, c].map((die) => Math.round(die.top))).size).toBe(1)
    expect(Math.round(d.top)).toBe(Math.round(e.top))
    expect(d.top).toBeGreaterThanOrEqual(a.top + a.height)
    expect(a.left).toBeLessThan(b.left)
    expect(b.left).toBeLessThan(c.left)
    expect(d.left).toBeCloseTo(a.left, 0)
    expect(e.left).toBeCloseTo(b.left, 0)
    // Inside the row, clear of the price column.
    const rowBox = await row.boundingBox()
    const price = await row.locator('.prices').boundingBox()
    for (const die of orders) {
        expect(die.top).toBeGreaterThanOrEqual(rowBox?.y ?? 0)
        expect(die.top + die.height).toBeLessThanOrEqual((rowBox?.y ?? 0) + (rowBox?.height ?? 0))
        expect(die.left + die.width).toBeLessThanOrEqual(price?.x ?? 0)
    }
    const pile = row.locator('#lw-customer-base-passenger-4')
    const top = await pile.locator('g > rect.die-body').first().evaluate(face)
    expect(top.width).toBeCloseTo(20, 0)
    expect(top.left).toBeGreaterThan(c.left + c.width)
    const count = pile.locator('g[aria-label="4 dice in the Customer Base"]')
    await expect(count).toBeVisible()
    await expect(count).toHaveText('×4')
})

// Five werk columns need their 18 px each: at 320 px the dice there ease to about 16 px.
for (const players of [3, 4, 5]) {
    test(`on a narrower phone the order dice keep their 18 px places with ${players} seats, down to ${players < 5 ? 320 : 340} px: the werk and action columns give way, every column stays in the row, and nothing scrolls sideways`, async ({
        page
    }) => {
        await page.setViewportSize({ width: 390, height: 844 })
        await createGame(page, [], undefined, players)
        await page.evaluate(async () => {
            const session = window.lwSession
            const state = session.gameState.dehydrate()
            const space = state.spaces.find((candidate) => candidate.locomotiveId === 'passenger-4')
            if (space) {
                space.existingOrders = [6, 5, 4, 2, 1]
                space.customerBase = [6, 5, 4, 2]
            }
            await session.setGameState(state)
        })
        await settle(page)
        const row = board(page).locator('#lw-row-passenger-4')
        for (const width of [375, 360, 340, 320]) {
            await page.setViewportSize({ width, height: 700 })
            const sizes = await row
                .locator('[id^="lw-order-passenger-4-"] > g > rect.die-body')
                .evaluateAll((dice) => dice.map((die) => die.getBoundingClientRect().width))
            expect(sizes, `${width} px`).toHaveLength(5)
            for (const size of sizes) {
                if (players < 5 || width >= 340) expect(size, `${width} px`).toBeCloseTo(18, 0)
                else expect(size, `${width} px`).toBeGreaterThanOrEqual(15.5)
            }
            const layout = await row.evaluate((element) => {
                const box = (part: Element | null) => {
                    const { left, right } = part?.getBoundingClientRect() ?? { left: 0, right: 0 }
                    return { left, right }
                }
                const seats = [...element.querySelectorAll('[data-seat-columns] > *')]
                const action = element.querySelector('.action')
                // The Develop button's width, the widest choice the column holds on a phone.
                const develop = document.createElement('button')
                develop.className = 'act'
                develop.textContent = 'Develop'
                develop.style.cssText = 'position:absolute;flex:none;width:max-content'
                action?.append(develop)
                const developWidth = develop.getBoundingClientRect().width
                develop.remove()
                return {
                    row: box(element),
                    cells: [...element.children].map(box),
                    seatWidths: seats.map((seat) => seat.getBoundingClientRect().width),
                    // Every werk on the board, the viewer's larger one included.
                    werks: [...document.querySelectorAll('.board .werk')].map((werk) => ({
                        werk: box(werk),
                        seat: box(werk.closest('.seat'))
                    })),
                    action: action?.getBoundingClientRect().width ?? 0,
                    developWidth,
                    scroll:
                        (document.querySelector('.board-scroll')?.scrollWidth ?? 0) -
                        (document.querySelector('.board-scroll')?.clientWidth ?? 0)
                }
            })
            for (const cell of layout.cells) {
                expect(cell.left, `${width} px`).toBeGreaterThanOrEqual(layout.row.left)
                expect(cell.right, `${width} px`).toBeLessThanOrEqual(layout.row.right + 0.5)
            }
            expect(layout.seatWidths, `${width} px`).toHaveLength(players)
            for (const seat of layout.seatWidths) {
                expect(seat, `${width} px`).toBeGreaterThanOrEqual(width < 360 ? 17.5 : 19.5)
            }
            for (const { werk, seat } of layout.werks) {
                expect(werk.left, `${width} px`).toBeGreaterThanOrEqual(seat.left - 0.5)
                expect(werk.right, `${width} px`).toBeLessThanOrEqual(seat.right + 0.5)
            }
            expect(layout.action, `${width} px`).toBeGreaterThanOrEqual(layout.developWidth)
            expect(layout.scroll, `${width} px`).toBe(0)
        }
    })
}

test('the cards left show as a light ×n tag on the top-right corner of every tile at every width, muted at ×0', async ({
    page
}) => {
    await createGame(page)
    await page.evaluate(async () => {
        const session = window.lwSession
        const state = session.gameState.dehydrate()
        const space = state.spaces.find((candidate) => candidate.locomotiveId === 'freight-1')
        if (space) space.cards = 0
        await session.setGameState(state)
    })
    await settle(page)
    for (const size of SIZES) {
        await page.setViewportSize({ width: size.width, height: size.height })
        const tags = board(page).getByRole('img', { name: /^\d+ cards left$/ })
        await expect(tags).toHaveCount(14)
        const placed = await board(page)
            .locator('[id^="lw-row-"]')
            .evaluateAll((rows) =>
                rows.map((row) => {
                    const tag = row.querySelector('.cards')
                    const tile = tag?.parentElement?.firstElementChild
                    if (!tag || !tile) return undefined
                    const t = tag.getBoundingClientRect()
                    const k = tile.getBoundingClientRect()
                    return {
                        text: tag.textContent,
                        label: tag.getAttribute('aria-label'),
                        corner:
                            t.right > k.right &&
                            t.left > k.left + k.width / 2 &&
                            t.top < k.top &&
                            t.bottom > k.top,
                        colour: getComputedStyle(tag).color
                    }
                })
            )
        for (const tag of placed) {
            expect(tag?.corner).toBe(true)
            expect(tag?.text).toBe(`×${tag?.label?.split(' ')[0]}`)
        }
        const none = placed.find((tag) => tag?.label === '0 cards left')
        const some = placed.find((tag) => tag?.label !== '0 cards left')
        expect(none?.text).toBe('×0')
        expect(none?.colour).not.toBe(some?.colour)
    }
})

test('the reel dice roll still plays on a phone when a Develop rolls a die', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    await page.evaluate(() => {
        const session = window.lwSession
        const reels: string[] = []
        Object.assign(window, { lwReels: reels })
        const setReels = session.setReels.bind(session)
        session.setReels = (next) => {
            reels.push(...Object.entries(next).map(([id, faces]) => `${id}:${faces.length}`))
            setReels(next)
        }
    })
    await board(page).getByRole('button', { name: 'Develop Fast I for $8' }).click()
    await bar(page).getByRole('button', { name: 'Develop Fast I · $8' }).click()
    await settle(page)
    const reels = await page.evaluate(() =>
        'lwReels' in window && Array.isArray(window.lwReels) ? window.lwReels.map(String) : []
    )
    expect(reels.some((reel) => /^lw-initial-freight-1:[1-9]\d*$/.test(reel))).toBe(true)
    await expect(page.locator('#lw-initial-freight-1')).toHaveCount(1)
})

test('a planned sale rings the die it sells to with its result, ghosts a filled die into the Customer Base, and Hold takes it back', async ({
    page
}) => {
    await createGame(page)
    while ((await machineState(page)) !== 'Shipping') {
        const finish = bar(page).getByRole('button', { name: FINISH_BUYING })
        if ((await finish.count()) > 0) await finish.click()
        else await bar(page).getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    // Every seat has one Passenger I unit; its orders hold a 1 only if rolled, so read the plan.
    const plan = await page.evaluate(() => {
        const sale = window.lwSession.shipmentOf(
            window.lwSession.shipments[0]?.locomotiveId ?? 'passenger-1'
        )
        return sale ? { id: sale.locomotiveId, income: sale.income } : undefined
    })
    expect(plan).toBeDefined()
    const row = board(page).locator(`#lw-row-${plan?.id}`)
    const sell = row.getByRole('button', { name: /^Hold back / })
    await expect(sell).toHaveAttribute('aria-pressed', 'true')
    await expect(row.locator('rect.ring')).toHaveCount(1)
    const marked = row.getByRole('img', { name: /, sells to the \d, which (fills|drops to \d)$/ })
    await expect(marked).toHaveCount(1)
    await sell.click()
    await expect(row.getByRole('button', { name: /now held back$/ })).toHaveAttribute(
        'aria-pressed',
        'false'
    )
    await expect(row.locator('rect.ring')).toHaveCount(0)
    await expect(marked).toHaveCount(0)
    await expect(bar(page).getByRole('button', { name: 'Hold everything · pass' })).toBeVisible()
})

// Screenshots of each step at desktop, tablet and phone, saved in each test's output folder
// (test-results), for a look at the whole board after any change.
// A board in mid-game, as the design draws it: dice on the first seven locomotives, the next
// one's Initial Orders die, and werks for every seat, with the acting seat on $30.
async function midGame(page: Page) {
    await page.evaluate(async () => {
        const session = window.lwSession
        const state = session.gameState.dehydrate()
        // By chain order: Passenger I, Fast I, Freight I, Special I, Passenger II, Fast II,
        // Freight II and Passenger III.
        const dice: { io?: number; eo: number[]; cb: number[] }[] = [
            { eo: [5, 3], cb: [] },
            { eo: [4], cb: [2] },
            { eo: [], cb: [3, 1] },
            { eo: [2], cb: [] },
            { eo: [6], cb: [] },
            { eo: [3], cb: [] },
            { eo: [4], cb: [] },
            { io: 2, eo: [], cb: [] }
        ]
        state.spaces.forEach((space, index) => {
            const set = dice[index]
            space.initialOrder = set?.io
            space.existingOrders = set?.eo ?? []
            space.customerBase = set?.cb ?? []
        })
        const ids = state.spaces.slice(0, 6).map((space) => space.locomotiveId)
        const owned = [
            [3, 2, 1, 1, 2, 1],
            [4, 0, 2, 0, 0, 0],
            [1, 2, 0, 0, 1, 0],
            [0, 1, 0, 2, 0, 0]
        ]
        const order = state.turnManager.turnOrder
        const acting = state.activePlayerIds[0] ?? order[0]
        const seats = [acting, ...order.filter((id) => id !== acting)]
        seats.forEach((playerId, seat) => {
            const player = state.players.find((candidate) => candidate.playerId === playerId)
            if (!player) return
            player.plants = ids.flatMap((locomotiveId, index) => {
                const units = owned[seat]?.[index] ?? 0
                return units > 0 ? [{ locomotiveId, units, shipped: 0 }] : []
            })
            player.developed = player.plants.map((plant) => plant.locomotiveId)
            player.cash = seat === 0 ? 30 : 24
        })
        await session.setGameState(state)
    })
    await settle(page)
}

test('on a tablet +1 and ↑ keep their places in every row, prices of $10 and more included, and the orders head fits', async ({
    page
}) => {
    await page.setViewportSize({ width: 900, height: 1100 })
    await createGame(page)
    while ((await machineState(page)) === 'Developing') {
        await bar(page).getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    await midGame(page)
    const rows = await board(page)
        .locator('[id^="lw-row-"]')
        .evaluateAll((all) =>
            all.flatMap((row) => {
                const buy = row.querySelector('button[aria-label^="Buy 1 "]')
                const up = row.querySelector('button[aria-label^="Upgrade from "]')
                const cell = buy?.parentElement
                if (!buy || !cell) return []
                const span = (element: Element) => {
                    const { left, right } = element.getBoundingClientRect()
                    return { left, right }
                }
                return [
                    {
                        id: row.id.slice('lw-row-'.length),
                        price: buy.getAttribute('aria-label') ?? '',
                        cell: span(cell),
                        buy: span(buy),
                        up: up ? span(up) : undefined
                    }
                ]
            })
        )
    expect(rows.map((row) => row.id)).toEqual(
        expect.arrayContaining(['passenger-1', 'passenger-2', 'fast-2'])
    )
    expect(rows.some((row) => /\$\d\d$/.test(row.price) && row.up)).toBe(true)
    for (const row of rows) {
        expect(row.buy.left).toBeGreaterThanOrEqual(row.cell.left - 0.5)
        expect((row.up ?? row.buy).right).toBeLessThanOrEqual(row.cell.right + 0.5)
        if (row.up) expect(row.buy.right).toBeLessThanOrEqual(row.up.left)
    }
    const ups = rows.flatMap((row) => (row.up ? [Math.round(row.up.left)] : []))
    expect(ups.length).toBeGreaterThan(1)
    expect(new Set(ups).size).toBe(1)

    const heads = await board(page)
        .locator('.orders-head > span')
        .evaluateAll((spans) =>
            spans
                .filter((span) => getComputedStyle(span).display !== 'none')
                .map((span) => ({
                    text: span.textContent?.replace(/\s+/g, ' ').trim(),
                    cut: span.scrollWidth > span.clientWidth + 0.5
                }))
        )
    expect(heads).toEqual([
        { text: 'Initial · Existing orders', cut: false },
        { text: 'Cust.', cut: false }
    ])
})

test('on a phone a seat that has sold shows its sold count under its chip', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    while ((await machineState(page)) !== 'Shipping') {
        const finish = bar(page).getByRole('button', { name: FINISH_BUYING })
        if ((await finish.count()) > 0) await finish.click()
        else await bar(page).getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    await bar(page)
        .getByRole('button', { name: /^Sell ·/ })
        .click()
    await settle(page)
    const sold = board(page).getByRole('img', { name: /: \d+ units?, \d+ sold at Passenger I$/ })
    await expect(sold).toHaveCount(1)
    const tag = sold.locator('.tag')
    await expect(tag).toBeVisible()
    await expect(tag).toHaveText(/^\d+ sold$/)
    const fit = await tag.evaluate((element) => {
        const box = element.getBoundingClientRect()
        const seat = element.closest('.seat')?.getBoundingClientRect()
        const row = element.closest('[id^="lw-row-"]')?.getBoundingClientRect()
        return {
            column:
                seat !== undefined && box.left >= seat.left - 0.5 && box.right <= seat.right + 0.5,
            row: row !== undefined && box.bottom <= row.bottom + 0.5,
            readable: parseFloat(getComputedStyle(element).fontSize) >= 9
        }
    })
    expect(fit).toEqual({ column: true, row: true, readable: true })
})

// A tablet held upright: beside the sidebar its game column is a phone's.
const SHOT_SIZES = [...SIZES, { name: 'tablet-820', width: 820, height: 1180 }]

test.describe('screenshots', () => {
    for (const size of SHOT_SIZES) {
        test(`each step at ${size.width}×${size.height}`, async ({ page }, testInfo) => {
            // The phone's game column at its rest, as the platform scrolls it on opening.
            const shot = async (step: string) => {
                await page.evaluate(() => {
                    const scroller = document.querySelector('.table-scroller')
                    if (scroller) scroller.scrollLeft = scroller.scrollWidth
                })
                await page.screenshot({ path: testInfo.outputPath(`${size.name}-${step}.png`) })
            }
            await page.setViewportSize({ width: size.width, height: size.height })
            await createGame(page)

            await midGame(page)
            const developable = board(page).getByRole('button', { name: /^Develop .+ for \$/ })
            await developable.last().click()
            await shot('2-develop')
            await bar(page).getByRole('button', { name: 'Develop nothing' }).click()
            await settle(page)

            while ((await machineState(page)) === 'Developing') {
                await bar(page).getByRole('button', { name: 'Develop nothing' }).click()
                await settle(page)
            }
            await midGame(page)
            await page.evaluate(() => window.lwSession.setViewingAsNonActivePlayer(true))
            await settle(page)
            await shot('1-between-turns')
            await page.evaluate(() => window.lwSession.setViewingAsNonActivePlayer(false))
            await settle(page)

            const buy = board(page).getByRole('button', { name: /^Buy 1 Passenger I ·/ })
            await buy.click()
            await buy.click()
            await shot('3-buy')
            await board(page).getByRole('button', { name: 'Upgrade from Fast I' }).click()
            await shot('4-upgrade-choosing')
            await board(page)
                .getByRole('button', { name: /^Upgrade 1 Fast I to Passenger II/ })
                .click()
            await shot('5-upgrade-planned')

            await bar(page).getByRole('button', { name: FINISH_BUYING }).click()
            await settle(page)
            while ((await machineState(page)) === 'ExpandingCapacity') {
                await bar(page).getByRole('button', { name: FINISH_BUYING }).click()
                await settle(page)
            }
            await midGame(page)
            await shot('6-selling')
            const sells = board(page).getByRole('button', { name: /^Hold back / })
            if ((await sells.count()) > 1) await sells.last().click()
            await shot('7-selling-with-hold')
        })
    }
})
