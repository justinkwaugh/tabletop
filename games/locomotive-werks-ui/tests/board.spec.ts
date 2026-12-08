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
// unit and moves one up into Fast I with ↑ and Into; everyone else develops nothing and buys
// nothing; every seat sells what it can.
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
            await board(page)
                .getByRole('button', { name: 'Upgrade 1 Passenger I to Fast I · $2' })
                .click()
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

test('on a phone the rows are two-line cards, the seats a turn-order strip, and the bar sits at the foot with a 44 px confirm', async ({
    page
}) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    // Nothing on the board runs off the side of the screen.
    await expect
        .poll(() => board(page).evaluate((element) => element.getBoundingClientRect().right))
        .toBeLessThanOrEqual(390)
    const strip = board(page).getByRole('list', { name: 'Player Order' })
    await expect(strip).toBeVisible()
    await expect(strip.getByRole('listitem').first()).toHaveAccessibleName(/now · you$/)
    const develop = board(page).getByRole('button', { name: 'Develop Fast I for $8' })
    await develop.click()
    const box = await develop.boundingBox()
    expect(box?.height).toBe(44)
    const confirm = bar(page).getByRole('button', { name: 'Develop Fast I · $8' })
    const confirmBox = await confirm.boundingBox()
    expect(confirmBox?.height).toBe(44)
    const barBox = await bar(page).boundingBox()
    expect((barBox?.y ?? 0) + (barBox?.height ?? 0)).toBeGreaterThan(844 - 24)
    // A row not yet in play keeps one line.
    const future = board(page).locator('#lw-row-passenger-5')
    expect((await future.boundingBox())?.height).toBeLessThan(40)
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
test.describe('screenshots', () => {
    // A board in mid-game, as the design draws it: dice on the first seven locomotives and werks
    // for every seat, with the acting seat on $30.
    async function midGame(page: Page) {
        await page.evaluate(async () => {
            const session = window.lwSession
            const state = session.gameState.dehydrate()
            // By chain order: Passenger I, Fast I, Freight I, Special I, Passenger II, Fast II and
            // Freight II.
            const dice: { io?: number; eo: number[]; cb: number[] }[] = [
                { eo: [5, 3], cb: [] },
                { eo: [4], cb: [2] },
                { eo: [], cb: [3, 1] },
                { eo: [2], cb: [] },
                { eo: [6], cb: [] },
                { io: 3, eo: [], cb: [] },
                { io: 4, eo: [], cb: [] }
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

    for (const size of SIZES) {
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
