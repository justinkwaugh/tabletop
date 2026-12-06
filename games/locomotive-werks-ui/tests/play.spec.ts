import { expect, test, type Locator, type Page } from '@playwright/test'
import type { LwGameSession } from '../src/lib/model/session.svelte.js'
import { kindColor } from '../src/lib/utils/locomotives.js'

declare global {
    interface Window {
        lwSession: LwGameSession
    }
}

const SEATS = ['Dana', 'Rhys', 'Ann', 'Tovah', 'Imre']

// The Develop confirm names the choice: "Develop Fast I · $8".
const DEVELOP_CONFIRM = /^Develop .+ · \$\d+$/
// The capacity confirm: "Done buying · $n" or "Buy nothing", and under Buy and Ship "Done, on to
// selling · $n" or "Nothing to buy, on to selling".
const FINISH_BUYING = /^(Done|Buy nothing|Nothing to buy)/

// A #rrggbb colour as the browser computes it.
function rgb(hex: string): string {
    const [red, green, blue] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
    return `rgb(${red}, ${green}, ${blue})`
}

const pageErrors = new WeakMap<Page, string[]>()

test.beforeEach(({ page }) => {
    const errors: string[] = []
    pageErrors.set(page, errors)
    page.on('pageerror', (error) => errors.push(error.message))
})

test.afterEach(({ page }) => {
    expect(pageErrors.get(page)).toEqual([])
})

async function createGame(page: Page, options: string[] = [], seatNames: string[] = SEATS) {
    await page.route('**/model/sessionContext.svelte.ts*', async (route) => {
        const response = await route.fetch()
        const body = await response.text()
        expect(body).toContain('return getContext();')
        await route.fulfill({
            response,
            body: body.replace('return getContext();', 'return window.lwSession = getContext();')
        })
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'New game', exact: true }).click()
    await page.getByPlaceholder('choose a name for your game').fill('Locomotive Werks')
    await page
        .getByPlaceholder('optional reproduction seed')
        .fill('0123456789abcdef0123456789abcdef')
    const names = page.getByPlaceholder('player name')
    const seats = await names.count()
    // The first seat is the harness host, whose name is fixed.
    for (const [i, name] of seatNames.entries())
        if (i > 0 && i < seats) await names.nth(i).fill(name)
    for (const option of options) {
        await page.locator('label', { hasText: option }).click()
    }
    await page.getByRole('button', { name: 'Create Game', exact: true }).click()
    await expect.poll(() => page.evaluate(() => !!window.lwSession), { timeout: 20_000 }).toBe(true)
}

// Waits until the last press has been applied and drawn, however slow the machine.
async function settle(page: Page) {
    await page.waitForTimeout(150)
    await expect
        .poll(() => page.evaluate(() => window.lwSession.busy), { timeout: 20_000 })
        .toBe(false)
}

// Holds the next save open until released, as a slow connection would: the harness's local store
// keeps that save's transaction busy, so the save does not land.
async function holdNextSave(page: Page) {
    await page.evaluate(() => {
        const put = IDBObjectStore.prototype.put
        let held = true
        window.addEventListener('release-save', () => (held = false), { once: true })
        const keepOpen = (store: IDBObjectStore) => {
            if (held) store.count().onsuccess = () => keepOpen(store)
        }
        IDBObjectStore.prototype.put = function (
            this: IDBObjectStore,
            ...args: Parameters<IDBObjectStore['put']>
        ) {
            IDBObjectStore.prototype.put = put
            const request = put.apply(this, args)
            keepOpen(this)
            return request
        }
    })
}

function releaseSave(page: Page) {
    return page.evaluate(() => window.dispatchEvent(new Event('release-save')))
}

function machineState(page: Page) {
    return page.evaluate(() => window.lwSession.gameState.machineState)
}

function round(page: Page) {
    return page.evaluate(() => window.lwSession.gameState.roundManager.series.length)
}

// Hotseat play: every seat is local, so whoever is active acts through the table. With
// holdLastSave, the press that ends the round is left saving, its save held open.
async function playRound(page: Page, { holdLastSave = false } = {}) {
    const start = await round(page)
    for (let step = 0; step < 60 && (await round(page)) === start; step++) {
        const onward = page.getByRole('button', { name: /^On to round \d+$/ })
        if (await onward.isVisible()) {
            await onward.click()
        }
        switch (await machineState(page)) {
            case 'Developing': {
                const develop = page.getByRole('button', { name: /^Develop .+ for \$\d+$/ })
                if ((await develop.count()) > 0) {
                    await develop.last().click()
                    await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
                } else {
                    await page.getByRole('button', { name: 'Develop nothing' }).click()
                }
                break
            }
            case 'ExpandingCapacity': {
                const add = page.getByRole('button', { name: /^Buy 1 / }).first()
                if (await add.isEnabled()) {
                    await add.click()
                } else {
                    await page.getByRole('button', { name: FINISH_BUYING }).click()
                }
                break
            }
            case 'Shipping':
                if (holdLastSave) await holdNextSave(page)
                await page.getByRole('button', { name: /^Sell ·/ }).click()
                if (holdLastSave) {
                    const ended = await expect
                        .poll(() => round(page), { timeout: 4_000 })
                        .not.toBe(start)
                        .then(
                            () => true,
                            () => false
                        )
                    if (ended) return
                    await releaseSave(page)
                }
                break
        }
        await settle(page)
    }
    expect(await round(page)).toBe(start + 1)
}

test('plays two rounds of the Queen rules through the table', async ({ page }) => {
    await createGame(page)
    await expect(page.getByText('Round 1', { exact: true })).toBeVisible()
    await playRound(page)
    await playRound(page)
    await expect(page.getByText('Round 2', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'On to round 3' }).click()
    await expect(page.getByText('Round 3', { exact: true })).toBeVisible()
    await page.getByText('History', { exact: true }).click()
    const history = page.locator('.history')
    await expect(history.getByText('Market Demands').first()).toBeVisible()
    await expect(history.getByText('Taxes · Player Order').first()).toBeVisible()
})

test('Buy and Ship sells straight after buying capacity', async ({ page }) => {
    await createGame(page, ['Buy and Ship'])
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    await expect(page.locator('li[aria-current="step"]')).toHaveText('Capacity & First Sale')
    const first = await page.evaluate(() => window.lwSession.myPlayerId)
    await page.getByRole('button', { name: 'Nothing to buy, on to selling' }).click()
    await expect.poll(() => machineState(page)).toBe('Shipping')
    expect(await page.evaluate(() => window.lwSession.myPlayerId)).toBe(first)
    const ship = page.getByRole('button', { name: /^Sell ·/ })
    await page.getByRole('button', { name: /^Hold back Passenger I, now selling/ }).click()
    await expect(ship).toHaveCount(0)
    await expect(
        page.getByRole('button', { name: 'Sell Passenger I, now held back' })
    ).toBeVisible()
    await page.getByRole('button', { name: 'UNDO' }).click()
    await ship.click()
    await expect.poll(() => machineState(page)).toBe('ExpandingCapacity')
    expect(await page.evaluate(() => window.lwSession.myPlayerId)).not.toBe(first)
})

test('a player who ticks automatic selling sells without being asked', async ({ page }) => {
    await createGame(page, ['Buy and Ship'])
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    const first = await page.evaluate(() => window.lwSession.myPlayerId)
    const autoShip = page.getByRole('checkbox', {
        name: 'Sell everything automatically this round'
    })
    await expect(autoShip).not.toBeChecked()
    await autoShip.check()
    await page.getByRole('button', { name: 'Nothing to buy, on to selling' }).click()
    await expect.poll(() => page.evaluate(() => window.lwSession.myPlayerId)).not.toBe(first)
    expect(await machineState(page)).toBe('ExpandingCapacity')
    await expect(page.getByText('Selling everything automatically')).toHaveCount(1)
    await expect(autoShip).not.toBeChecked()
    await page.getByText('History', { exact: true }).click()
    const entry = page.locator('.history section.entry').filter({ hasText: 'Sold automatically' })
    await expect(entry).toHaveCount(1)
    await expect(entry).toContainText('Capacity & First Sale')
    await expect(entry).toContainText('Sells automatically from now on')
})

test('a player can ask to sell automatically in a selling turn', async ({ page }) => {
    await createGame(page)
    while ((await machineState(page)) !== 'Shipping') {
        const state = await machineState(page)
        await page
            .getByRole('button', {
                name: state === 'Developing' ? 'Develop nothing' : FINISH_BUYING
            })
            .click()
        await settle(page)
    }
    const first = await page.evaluate(() => window.lwSession.myPlayerId)
    const autoSell = page.getByRole('checkbox', {
        name: 'Sell everything automatically for the rest of this Production'
    })
    await autoSell.check()
    await page.getByRole('button', { name: 'UNDO' }).click()
    await expect(autoSell).not.toBeChecked()
    await autoSell.check()
    await page.getByRole('button', { name: /^Sell ·/ }).click()
    await expect.poll(() => page.evaluate(() => window.lwSession.myPlayerId)).not.toBe(first)
    await expect(page.getByText('Selling everything automatically')).toHaveCount(1)
})

test('a locomotive is developed from the action panel, after confirming', async ({ page }) => {
    await createGame(page)
    const box = page.getByRole('region', { name: 'Development' })
    const fast = box.getByRole('button', { name: /^Develop Fast I for \$\d+$/ })
    const confirm = box.getByRole('button', { name: /^Develop Fast I · \$8$/ })
    const choose = box.getByRole('button', { name: 'Develop · choose one' })
    await expect(box.getByText('Develop a locomotive')).toBeVisible()
    await expect(box.getByRole('list', { name: 'Player Order' })).toContainText('you · now')
    await expect(choose).toBeDisabled()
    await fast.click()
    await expect(fast).toHaveAttribute('aria-pressed', 'true')
    await expect(confirm).toBeVisible()
    await expect(choose).toHaveCount(0)
    await expect(page.locator('[id^="lw-develop-"]')).toHaveCount(1)
    await expect(page.locator('#lw-develop-fast-1')).toHaveAttribute('fill', 'none')
    await page.getByRole('button', { name: 'UNDO' }).click()
    await expect(confirm).toHaveCount(0)
    await expect(choose).toBeDisabled()
    await expect(page.locator('[id^="lw-develop-"]')).toHaveCount(0)
    expect(await machineState(page)).toBe('Developing')
    const me = await page.evaluate(() => window.lwSession.myPlayerId)
    await fast.click()
    await confirm.click()
    await expect
        .poll(() =>
            page.evaluate(
                (playerId) =>
                    window.lwSession.gameState
                        .getPlayerState(playerId ?? '')
                        .plants.map((plant) => plant.locomotiveId),
                me
            )
        )
        .toContain('fast-1')
})

// Where the greyed cost and the cash of an unaffordable line sit: each part's box and baseline.
function shortLine(note: Locator) {
    return note.locator('.short').evaluate((short) =>
        [...short.children].map((part) => {
            const probe = document.createElement('span')
            probe.style.display = 'inline-block'
            probe.style.height = '0'
            part.append(probe)
            const baseline = probe.getBoundingClientRect().bottom
            probe.remove()
            const { left, right, top, bottom } = part.getBoundingClientRect()
            return { left, right, top, bottom, baseline, color: getComputedStyle(part).color }
        })
    )
}

test('Development lists what the player cannot afford greyed, its cost beside their cash (over it on a phone), and stacks the confirm above Develop nothing', async ({
    page
}) => {
    await createGame(page)
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
    await settle(page)
    // The next seat, at $10, may develop Fast I ($8) but not Freight I ($12).
    await page.evaluate(async () => {
        const session = window.lwSession
        const state = session.gameState.dehydrate()
        const player = state.players.find((seat) => seat.playerId === session.myPlayerId)
        if (!player) throw new Error('No seat on the clock')
        player.cash = 10
        await session.setGameState(state)
    })
    await settle(page)
    const box = page.getByRole('region', { name: 'Development' })
    const lines = box.getByRole('group', { name: 'Locomotives you can develop' })
    await expect(lines.getByRole('button')).toHaveCount(1)
    // The grey cost and the cash read as one line, a middle dot between them.
    const short = lines.getByRole('note', { name: 'Freight I: $12, you have $10' })
    await expect(short.locator('.short')).toHaveText('$12 · you have $10')
    await expect(lines).not.toContainText('Passenger I')
    await lines.getByRole('button', { name: 'Develop Fast I for $8' }).click()
    const confirm = await box.getByRole('button', { name: 'Develop Fast I · $8' }).boundingBox()
    const nothing = await box.getByRole('button', { name: 'Develop nothing' }).boundingBox()
    expect(confirm?.width).toBe(300)
    expect(nothing?.width).toBe(300)
    expect(confirm?.height).toBe(42)
    expect(confirm?.x).toBe(nothing?.x)
    expect((nothing?.y ?? 0) - (confirm?.y ?? 0)).toBe(50)

    // On desktop the grey cost and the cash share one baseline, 8 px apart.
    const [cost, cash] = await shortLine(short)
    expect(cost.color).toBe('rgb(127, 143, 155)')
    expect(Math.round(cash.left - cost.right)).toBe(8)
    expect(Math.abs(cash.baseline - cost.baseline)).toBeLessThanOrEqual(1)

    // On a phone the cash sits under the cost, the two right-aligned.
    await page.setViewportSize({ width: 390, height: 844 })
    await page
        .locator('.game-column')
        .evaluate((column) => column.scrollIntoView({ inline: 'end', block: 'start' }))
    await expect
        .poll(async () => {
            const [phoneCost, phoneCash] = await shortLine(short)
            return {
                under: phoneCash.top >= phoneCost.bottom - 1,
                right: Math.abs(phoneCash.right - phoneCost.right) <= 1
            }
        })
        .toEqual({ under: true, right: true })
    // Stacked, the pair drops the dot.
    await expect(short.locator('.short')).toHaveText('$12 you have $10', { useInnerText: true })
})

test('the reel dice roll still plays on a Develop that rolls a die', async ({ page }) => {
    await createGame(page)
    // Records the reels the dice roll animator sets while the action plays.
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
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await expect(page.getByText('No undo once the die for Freight I is rolled.')).toBeVisible()
    await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
    await settle(page)
    const reels = await page.evaluate(() =>
        'lwReels' in window && Array.isArray(window.lwReels) ? window.lwReels.map(String) : []
    )
    expect(reels.some((reel) => /^lw-initial-freight-1:[1-9]\d*$/.test(reel))).toBe(true)
    await expect(page.locator('#lw-initial-freight-1')).toHaveCount(1)
})

test('the capacity box buys and upgrades from its columns, lists each press on the Invoice, and Undo takes one back', async ({
    page
}) => {
    await createGame(page)
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
    await settle(page)
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    const me = await page.evaluate(() => window.lwSession.myPlayerId)
    const cash = await page.evaluate(() => window.lwSession.myCash)
    expect(cash).toBe(4)
    const plants = () =>
        page.evaluate(
            (playerId) =>
                window.lwSession.gameState
                    .getPlayerState(playerId ?? '')
                    .plants.map((plant) => `${plant.locomotiveId}:${plant.units}`),
            me
        )
    const box = page.getByRole('region', { name: 'Production Capacity' })
    const invoice = box.getByRole('group', { name: 'Invoice' })
    const lines = invoice.getByRole('listitem')
    const buyPassenger = box
        .getByRole('group', { name: 'Buy' })
        .getByRole('button', { name: 'Buy 1 Passenger I · $2' })
    const buyFast = box
        .getByRole('group', { name: 'Buy' })
        .getByRole('button', { name: 'Buy 1 Fast I · $4' })
    const upgrade = box
        .getByRole('group', { name: 'Upgrade' })
        .getByRole('button', { name: 'Upgrade 1 Passenger I to Fast I · $2' })

    await expect(box.getByText('Buy and upgrade units')).toBeVisible()
    await expect(page.locator('li[aria-current="step"]')).toHaveText('Production Capacity')
    await expect(lines).toHaveText(['Nothing on the invoice yet'])
    await expect(box.getByRole('button', { name: 'Buy nothing' })).toBeVisible()
    await buyPassenger.click()
    await expect(lines).toHaveText([/^1 ×\s*Buy Passenger\sI\s*\$2$/])
    await expect(invoice.locator('.balance')).toHaveText(/Balance\s*\$2/)
    await expect(buyFast).toBeDisabled()
    await expect(buyFast).toHaveClass(/off/)
    await expect(buyFast).toContainText('$4')
    await expect(box.getByRole('button', { name: 'Done buying · $2' })).toBeVisible()
    expect(await plants()).toEqual(['passenger-1:1', 'fast-1:1'])
    await page.getByRole('button', { name: 'UNDO' }).click()
    await expect(lines).toHaveText(['Nothing on the invoice yet'])
    await expect(buyFast).toBeEnabled()

    await buyPassenger.click()
    await upgrade.click()
    await expect(lines).toHaveText([
        /^1 ×\s*Buy Passenger\sI\s*\$2$/,
        /^1 ×\s*Upgrade Passenger\sI → Fast\sI\s*\$2$/
    ])
    await expect(invoice.locator('.total')).toContainText('$4')
    await expect(invoice.locator('.balance')).toHaveText(/Balance\s*\$0/)
    for (const button of [buyPassenger, buyFast, upgrade]) await expect(button).toBeDisabled()
    await box.getByRole('button', { name: 'Done buying · $4' }).click()
    await expect.poll(plants).toEqual(['passenger-1:1', 'fast-1:2'])
    expect(
        await page.evaluate(
            (playerId) => window.lwSession.gameState.getPlayerState(playerId ?? '').cash,
            me
        )
    ).toBe(cash - 4)
})

test('the capacity box keeps the drawn column widths at 1440, and at 1280 too the upgrade badges and each Invoice line sit on one row', async ({
    page
}) => {
    await createGame(page)
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
    await settle(page)
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    const box = page.getByRole('region', { name: 'Production Capacity' })
    await box.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
    await box.getByRole('button', { name: 'Upgrade 1 Passenger I to Fast I · $2' }).click()
    const layout = () =>
        box.evaluate((element) => {
            const columns = [...element.querySelectorAll('.columns > .column')]
            const upgrade = element.querySelector('.move.up')
            const badges = [...(upgrade?.querySelectorAll('.badge') ?? [])]
            return {
                widths: columns.map((column) => Math.round(column.getBoundingClientRect().width)),
                spills: columns.some((column) => column.scrollWidth > column.clientWidth),
                upgradeHeight: upgrade?.getBoundingClientRect().height,
                badgeRows: new Set(badges.map((badge) => badge.getBoundingClientRect().top)).size,
                lineRows: [...element.querySelectorAll('.line .text')].map((text) =>
                    Math.round(
                        text.getBoundingClientRect().height /
                            parseFloat(getComputedStyle(text).lineHeight)
                    )
                )
            }
        })

    // As drawn at 1440: BUY 290 px, UPGRADE 360 px, the INVOICE the rest.
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect.poll(async () => (await layout()).widths).toEqual([290, 360, 426])
    for (const width of [1440, 1280]) {
        await page.setViewportSize({ width, height: 900 })
        await expect
            .poll(async () => {
                const { spills, upgradeHeight, badgeRows, lineRows } = await layout()
                return { spills, upgradeHeight, badgeRows, lineRows }
            })
            .toEqual({ spills: false, upgradeHeight: 58, badgeRows: 1, lineRows: [1, 1] })
    }
})

test('under Buy and Ship, a turn with nothing to sell after buying goes on to the sell stage, and Done · pass ends it', async ({
    page
}) => {
    await createGame(page, ['Buy and Ship'])
    await page.evaluate(async () => {
        const session = window.lwSession
        const state = session.gameState.dehydrate()
        const passenger = state.spaces.find((space) => space.locomotiveId === 'passenger-1')
        if (!passenger) throw new Error('No Passenger I')
        passenger.existingOrders = []
        await session.setGameState(state)
    })
    await settle(page)
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    const me = await page.evaluate(() => window.lwSession.myPlayerId)
    const cash = await page.evaluate(() => window.lwSession.myCash)
    const capacity = page.getByRole('region', { name: 'Production Capacity' })
    await expect(page.locator('li[aria-current="step"]')).toHaveText('Capacity & First Sale')
    await capacity.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
    await capacity.getByRole('button', { name: 'Done, on to selling · $2' }).click()

    const { box, sell, hold, bill } = stage(page)
    await expect(sell).toContainText('Nothing you can sell this round')
    await expect(sell).toContainText('Passenger I: no Existing Orders')
    await expect(hold).toContainText('Nothing held')
    await expect(bill).toContainText('Nothing to sell')
    await expect(box.getByText(`You have $${cash - 2}`)).toBeVisible()
    await expect(box.getByRole('checkbox')).toHaveCount(0)
    expect(await machineState(page)).toBe('ExpandingCapacity')
    expect(await page.evaluate(() => window.lwSession.myPlayerId)).toBe(me)

    await page.getByRole('button', { name: 'UNDO' }).click()
    await expect(capacity.getByRole('group', { name: 'Invoice' })).toContainText(/Buy Passenger\sI/)
    await capacity.getByRole('button', { name: 'Done, on to selling · $2' }).click()
    await bill.getByRole('button', { name: 'Done · pass' }).click()
    await expect.poll(() => page.evaluate(() => window.lwSession.myPlayerId)).not.toBe(me)
    expect(
        await page.evaluate(
            (playerId) =>
                window.lwSession.gameState
                    .getPlayerState(playerId ?? '')
                    .plants.map((plant) => `${plant.locomotiveId}:${plant.units}`),
            me
        )
    ).toEqual(['passenger-1:2'])
})

test('the capacity box keeps its height on desktop and fits a phone with 44 px controls', async ({
    page
}) => {
    await createGame(page)
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    const area = page.locator('.action-area')
    expect((await area.boundingBox())?.height).toBe(369)
    const box = page.getByRole('region', { name: 'Production Capacity' })
    for (let press = 0; press < 3; press++) {
        await box.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
        expect((await area.boundingBox())?.height).toBe(369)
    }

    await page.setViewportSize({ width: 390, height: 844 })
    await page
        .locator('.game-column')
        .evaluate((column) => column.scrollIntoView({ inline: 'end', block: 'start' }))
    await expect
        .poll(() =>
            box.evaluate((element) => ({
                spills: element.scrollWidth > element.clientWidth,
                fits: element.getBoundingClientRect().right <= window.innerWidth,
                page: document.documentElement.scrollWidth <= window.innerWidth
            }))
        )
        .toEqual({ spills: false, fits: true, page: true })
    const heights = await box
        .locator('button, label')
        .evaluateAll((controls) => controls.map((control) => control.clientHeight))
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44)
    const clipped = await box
        .locator('button')
        .evaluateAll((controls) =>
            controls
                .filter((control) =>
                    [...control.querySelectorAll('span')].some(
                        (part) =>
                            part.getBoundingClientRect().right >
                            control.getBoundingClientRect().right
                    )
                )
                .map((control) => control.getAttribute('aria-label') ?? control.textContent)
        )
    expect(clipped).toEqual([])
    const buyBottom = await box
        .getByRole('group', { name: 'Buy' })
        .evaluate((element) => element.getBoundingClientRect().bottom)
    const invoiceTop = await box
        .getByRole('group', { name: 'Invoice' })
        .evaluate((element) => element.getBoundingClientRect().top)
    expect(invoiceTop).toBeGreaterThan(buyBottom)
    expect(
        await box
            .getByRole('button', { name: 'Done buying · $6' })
            .evaluate((button) => getComputedStyle(button.parentElement ?? button).position)
    ).toBe('sticky')
})

test('the development box fits a phone with 44 px controls, the confirm above Develop nothing', async ({
    page
}) => {
    await createGame(page)
    await page.setViewportSize({ width: 390, height: 844 })
    const box = page.getByRole('region', { name: 'Development' })
    await box.getByRole('button', { name: /^Develop Fast I for/ }).click()
    // Playwright's press may scroll the row sideways to reach the line, so the column is brought
    // into view after it, as a player would swipe to it.
    await page
        .locator('.game-column')
        .evaluate((column) => column.scrollIntoView({ inline: 'end', block: 'start' }))
    await expect
        .poll(() =>
            box.evaluate((element) => ({
                spills: element.scrollWidth > element.clientWidth,
                fits: element.getBoundingClientRect().right <= window.innerWidth,
                page: document.documentElement.scrollWidth <= window.innerWidth
            }))
        )
        .toEqual({ spills: false, fits: true, page: true })
    // Each button's outer box, its touch target.
    const heights = await box
        .locator('button')
        .evaluateAll((controls) =>
            controls.map((control) => control.getBoundingClientRect().height)
        )
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44)
    const confirm = await box.getByRole('button', { name: DEVELOP_CONFIRM }).boundingBox()
    const nothing = await box.getByRole('button', { name: 'Develop nothing' }).boundingBox()
    expect(confirm?.width).toBe(nothing?.width)
    expect(nothing?.y ?? 0).toBeGreaterThan(confirm?.y ?? 0)
})

function summaryOf(page: Page, ended: number) {
    return page.getByRole('region', { name: `Round ${ended} ended` })
}

// Opens the game again after a reload, as a player coming back to it would.
async function reopen(page: Page) {
    await page.reload()
    await page.getByRole('button', { name: 'Games' }).click()
    await page.getByText('Locomotive Werks', { exact: true }).click()
    await expect.poll(() => page.evaluate(() => !!window.lwSession), { timeout: 20_000 }).toBe(true)
    await settle(page)
}

// The board's werks columns (WORKS in boardLayout.ts: x 734, a column every 64): each player's
// column on a locomotive row, read from where its plaque is drawn.
function werkColumns(page: Page, locomotiveId: string) {
    return page.evaluate((locomotiveId) => {
        const columns: Record<string, number> = {}
        for (const plaque of document.querySelectorAll('g[id^="lw-works-"]')) {
            if (!plaque.id.endsWith(`-${locomotiveId}`)) continue
            const playerId = plaque.id.slice('lw-works-'.length, -locomotiveId.length - 1)
            const x = Number(
                /translate\(([\d.]+)/.exec(plaque.getAttribute('transform') ?? '')?.[1]
            )
            columns[playerId] = Math.round((x - 734) / 64)
        }
        return columns
    }, locomotiveId)
}

// What the columns should be: each player with a werk on the row in the column of their place.
function placesOf(order: string[], columns: Record<string, number>) {
    return Object.fromEntries(
        order.flatMap((playerId, place) => (playerId in columns ? [[playerId, place]] : []))
    )
}

function sidebarNames(page: Page) {
    return page.locator('.order-card .band .name').allTextContents()
}

test('the round-end summary shows Taxes, Player Order and Market Demands at once, and one press moves on', async ({
    page
}) => {
    await createGame(page)
    await playRound(page)
    const summary = summaryOf(page, 1)
    const end = await page.evaluate(() => {
        const session = window.lwSession
        const taxes = session.roundEnd?.taxes
        return {
            lines: (taxes?.lines ?? []).map((line) => ({
                ...line,
                name: session.getPlayerName(line.playerId)
            })),
            order: (taxes?.order ?? []).map((place) => session.getPlayerName(place.playerId)),
            toBank: taxes?.toBank,
            market: session.roundEnd?.market.length
        }
    })
    await expect(summary).toBeVisible()
    await expect(page.locator('li[aria-current="step"]')).toHaveText(['Taxes', 'Market Demands'])
    await expect(summary.getByText('Round 1', { exact: true })).toBeVisible()

    const taxes = summary.getByRole('group', { name: 'Taxes' })
    const rows = taxes.getByRole('listitem')
    expect(end.lines.length).toBeGreaterThan(2)
    await expect(rows).toHaveCount(end.lines.length)
    for (const [index, line] of end.lines.entries()) {
        await expect(rows.nth(index)).toContainText(line.name)
        await expect(rows.nth(index)).toContainText(
            new RegExp(`\\$${line.cash}\\s*−\\$${line.tax}\\s*\\$${line.after}\\s*$`)
        )
    }
    await expect(taxes).toContainText(new RegExp(`To the Bank\\s*\\$${end.toBank}\\s*$`))

    const order = summary.getByRole('group', { name: 'Player Order' })
    await expect(order).toContainText('least cash first')
    await expect(order.getByRole('listitem')).toHaveCount(end.order.length)
    for (const [index, name] of end.order.entries()) {
        await expect(order.getByRole('listitem').nth(index)).toContainText(
            new RegExp(`^${index + 1}\\s*\\S\\s*${name}`)
        )
    }
    const strip = summary.getByRole('list', { name: 'Player Order' })
    await expect(strip.getByRole('listitem').first()).toHaveAccessibleName(
        new RegExp(`^1\\. ${end.order[0]}, (you · )?first$`)
    )

    const market = summary.getByRole('group', { name: 'Market Demands' })
    await expect(market.getByRole('listitem')).toHaveCount(end.market ?? -1)
    await expect(summary.getByRole('button')).toHaveText(['On to round 2'])

    await summary.getByRole('button', { name: 'On to round 2' }).click()
    await expect(summary).toHaveCount(0)
    await expect(page.getByText('Round 2', { exact: true })).toBeVisible()
    await expect(
        page.getByRole('button', { name: /^(Develop nothing|Done buying|Buy nothing)/ })
    ).toBeVisible()
})

test('the round-end summary stays gone after a reload once pressed, and comes back if not pressed', async ({
    page
}) => {
    await createGame(page)
    await playRound(page)
    await expect(summaryOf(page, 1)).toBeVisible()

    await reopen(page)
    await expect(summaryOf(page, 1)).toBeVisible()
    await summaryOf(page, 1).getByRole('button', { name: 'On to round 2' }).click()
    await expect(summaryOf(page, 1)).toHaveCount(0)

    await reopen(page)
    await expect(page.getByText('Round 2', { exact: true })).toBeVisible()
    await expect(
        page.getByRole('button', { name: /^(Develop nothing|Done buying|Buy nothing)/ })
    ).toBeVisible()
    await expect(summaryOf(page, 1)).toHaveCount(0)
})

test('the game does not wait for the round-end summary', async ({ page }) => {
    await createGame(page)
    await playRound(page)
    await expect(summaryOf(page, 1)).toBeVisible()
    expect(await page.evaluate(() => window.lwSession.gameState.round())).toBe(2)
    expect(await page.evaluate(() => window.lwSession.gameState.activePlayerIds.length)).toBe(1)
})

test('the werks columns and sidebar cards keep the ended round’s Player Order under the summary and take the new one after the press', async ({
    page
}) => {
    await createGame(page)
    await playRound(page)
    const { previous, current, names } = await page.evaluate(() => ({
        previous: window.lwSession.roundEnd?.taxes.previousOrder ?? [],
        current: [...window.lwSession.gameState.turnManager.turnOrder],
        names: Object.fromEntries(
            window.lwSession.game.players.map((player) => [player.id, player.name])
        )
    }))
    expect(previous).not.toEqual(current)

    const before = await werkColumns(page, 'passenger-1')
    expect(Object.keys(before).length).toBeGreaterThan(1)
    expect(before).toEqual(placesOf(previous, before))
    expect(await sidebarNames(page)).toEqual(previous.map((playerId) => names[playerId]))

    await summaryOf(page, 1).getByRole('button', { name: 'On to round 2' }).click()
    await expect(summaryOf(page, 1)).toHaveCount(0)
    const after = await werkColumns(page, 'passenger-1')
    expect(after).toEqual(placesOf(current, after))
    expect(after).not.toEqual(before)
    expect(await sidebarNames(page)).toEqual(current.map((playerId) => names[playerId]))
})

test('History View shows no summary and draws the werks in the Player Order of the state shown', async ({
    page
}) => {
    await createGame(page)
    await playRound(page)
    const before = await page.evaluate(() => window.lwSession.roundEnd?.taxes.previousOrder ?? [])
    expect(before.length).toBeGreaterThan(2)
    await summaryOf(page, 1).getByRole('button', { name: 'On to round 2' }).click()
    for (let step = 0; step < 6; step++) {
        if ((await page.evaluate(() => window.lwSession.gameState.machineState)) === 'Shipping') {
            break
        }
        await page.evaluate(() => window.lwSession.history.goToPreviousAction())
        await settle(page)
    }
    expect(await page.evaluate(() => window.lwSession.isViewingHistory)).toBe(true)
    expect(await page.evaluate(() => window.lwSession.gameState.machineState)).toBe('Shipping')
    await expect(summaryOf(page, 1)).toHaveCount(0)
    const columns = await werkColumns(page, 'passenger-1')
    expect(columns).toEqual(placesOf(before, columns))
})

test('the werks slide to their new columns on the press, and jump with reduced motion', async ({
    page
}) => {
    const slides = () =>
        page.evaluate(() =>
            [...document.querySelectorAll('.werk-slide')].flatMap((werk) =>
                werk.getAnimations().map((animation) => ({
                    player: werk.getAttribute('data-player') ?? '',
                    duration: animation.effect?.getTiming().duration
                }))
            )
        )
    await createGame(page)
    await playRound(page)
    const moved = await page.evaluate(() =>
        (window.lwSession.roundEnd?.taxes.order ?? [])
            .filter((place) => place.moved !== 0)
            .map((place) => place.playerId)
    )
    expect(moved.length).toBeGreaterThan(0)
    await summaryOf(page, 1).getByRole('button', { name: 'On to round 2' }).click()
    const sliding = await slides()
    expect(sliding.length).toBeGreaterThan(0)
    expect(sliding.every((slide) => slide.duration === 500)).toBe(true)
    expect(sliding.every((slide) => moved.includes(slide.player))).toBe(true)

    // Another seat sees the same summary; with reduced motion its press jumps.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.evaluate(() => window.lwSession.setViewingAsNonActivePlayer(true))
    await expect(summaryOf(page, 1)).toBeVisible()
    await summaryOf(page, 1).getByRole('button', { name: 'On to round 2' }).click()
    await expect(summaryOf(page, 1)).toHaveCount(0)
    expect(await slides()).toEqual([])
})

test('on a phone the round-end summary stacks its panels in the game column, with a sticky 48 px button and no foot lines', async ({
    page
}) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    await playRound(page)
    await page
        .locator('.game-column')
        .evaluate((column) => column.scrollIntoView({ inline: 'end', block: 'start' }))
    const summary = summaryOf(page, 1)
    await expect(summary).toBeVisible()
    await expect
        .poll(() =>
            summary.evaluate((element) => {
                const box = element.getBoundingClientRect()
                const spilled = [...element.querySelectorAll('*')].some((child) => {
                    const rect = child.getBoundingClientRect()
                    return (
                        rect.width > 0 &&
                        (rect.right > box.right + 0.5 || rect.left < box.left - 0.5)
                    )
                })
                return {
                    spilled,
                    fits: box.right <= window.innerWidth,
                    page: document.documentElement.scrollWidth <= window.innerWidth
                }
            })
        )
        .toEqual({ spilled: false, fits: true, page: true })
    const tops = await summary
        .getByRole('group')
        .evaluateAll((panels) => panels.map((panel) => panel.getBoundingClientRect().top))
    expect(tops).toEqual([...tops].sort((a, b) => a - b))
    expect(new Set(tops).size).toBe(3)
    await expect(summary.getByText('To the Bank')).toBeHidden()
    await expect(summary.getByText(/^was /)).toBeHidden()
    const button = summary.getByRole('button', { name: 'On to round 2' })
    expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(48)
    expect(
        await button.evaluate(
            (element) => getComputedStyle(element.parentElement ?? element).position
        )
    ).toBe('sticky')
})

test('the round-end summary takes no press under the veil while a turn saves, and is live again when the save lands', async ({
    page
}) => {
    await createGame(page)
    await playRound(page, { holdLastSave: true })
    const summary = summaryOf(page, 1)
    const onward = summary.getByRole('button', { name: 'On to round 2' })
    const veiled = () =>
        onward.evaluate((element) => getComputedStyle(element, '::after').content !== 'none')
    await expect(summary).toBeVisible()
    expect(await page.evaluate(() => window.lwSession.busy)).toBe(true)
    await expect(onward).toBeDisabled()
    expect(await veiled()).toBe(true)

    await onward.click({ force: true })
    await page.evaluate(() => window.lwSession.acknowledgeRoundEnd())
    await expect(summary).toBeVisible()

    await releaseSave(page)
    await settle(page)
    await expect(onward).toBeEnabled()
    expect(await veiled()).toBe(false)
    await onward.click()
    await expect(summary).toHaveCount(0)
})

test('the phase track marks the phase in progress', async ({ page }) => {
    await createGame(page)
    await expect(page.locator('li[aria-current="step"]')).toHaveText('Development')
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    await expect(page.locator('li[aria-current="step"]')).toHaveText('Production Capacity')
})

test('the site’s colour-blind palette adds a shape to each kind, with no checkbox in the game', async ({
    page
}) => {
    await createGame(page)
    const rows = page.locator('[id^="lw-row-"]')
    const shapes = rows.locator('.kind-shape')
    const sitePalette = page.getByRole('checkbox', { name: 'Colorblind palette' })
    await expect(shapes).toHaveCount(0)
    await expect(page.getByText('Colour-blind colours and shapes')).toHaveCount(0)
    await expect(page.getByRole('checkbox', { name: /colour-blind/i })).toHaveCount(0)
    // The harness stands in for the site's Preferences panel.
    await page.locator('#harness-options').click()
    await page.getByText('Colorblind palette').click()
    await expect(sitePalette).toBeChecked()
    // Every row of every kind carries shapes, all of its kind's form, and no two kinds share one.
    await expect(shapes.first()).toBeVisible()
    const drawn = await rows.evaluateAll((elements) =>
        elements.map((row) => ({
            kind: row.id.replace(/^lw-row-/, '').replace(/-\d+$/, ''),
            forms: [...row.querySelectorAll('.kind-shape')].map((shape) => {
                const corners = shape.getAttribute('points')?.trim().split(/\s+/).length
                return corners ? `${shape.tagName} ${corners}` : shape.tagName
            })
        }))
    )
    const forms: Record<string, string> = {
        passenger: 'circle',
        fast: 'polygon 3',
        freight: 'rect',
        special: 'polygon 4'
    }
    expect(new Set(drawn.map((row) => row.kind))).toEqual(new Set(Object.keys(forms)))
    for (const row of drawn) {
        expect(row.forms.length).toBeGreaterThan(0)
        expect(new Set(row.forms)).toEqual(new Set([forms[row.kind]]))
    }
    await expect(page.getByText(/^Tax Liability \$\d+$/).first()).toBeVisible()
    await page.getByText('Colorblind palette').click()
    await expect(sitePalette).not.toBeChecked()
    await expect(shapes).toHaveCount(0)
})

test('under the site’s colour-blind palette the Pink seat is drawn white with a dark edge, not the Special kind’s sky blue', async ({
    page
}) => {
    await createGame(page)
    // Every seat develops what it can, so each has a werk plaque on the board.
    while ((await machineState(page)) === 'Developing') {
        const develop = page.getByRole('button', { name: /^Develop .+ for \$\d+$/ })
        if ((await develop.count()) > 0) {
            await develop.first().click()
            await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
        } else {
            await page.getByRole('button', { name: 'Develop nothing' }).click()
        }
        await settle(page)
    }
    const pink = await page.evaluate(() => {
        const session = window.lwSession
        const seat = session.gameState.players.find(
            (player) => session.colors.getPlayerColor(player.playerId) === 'pink'
        )
        return seat ? { id: seat.playerId, name: session.getPlayerName(seat.playerId) } : undefined
    })
    if (!pink) throw Error('No seat is Pink')
    const band = page.locator('.order-card .band', {
        has: page.locator('.name', { hasText: new RegExp(`^${pink.name}$`) })
    })
    const plates = page.locator(`[id^="lw-works-${pink.id}-"] rect.plate`)
    const skyBlueSeats = () =>
        page.evaluate(
            () =>
                [...document.querySelectorAll('.order-card .band')].filter(
                    (element) => getComputedStyle(element).backgroundColor === 'rgb(86, 180, 233)'
                ).length +
                [...document.querySelectorAll('rect.plate')].filter(
                    (element) => element.getAttribute('fill')?.toLowerCase() === '#56b4e9'
                ).length
        )
    await expect(band).toHaveCSS('background-color', 'rgb(215, 112, 159)')
    await expect(plates.first()).toHaveAttribute('fill', '#d7709f')

    await page.locator('#harness-options').click()
    await page.getByText('Colorblind palette').click()
    await expect(page.getByRole('checkbox', { name: 'Colorblind palette' })).toBeChecked()
    await expect(band).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await expect(band).toHaveCSS('color', 'rgb(35, 45, 54)')
    await expect(band).toHaveCSS('box-shadow', /rgb\(35, 45, 54\)/)
    await expect(plates.first()).toHaveAttribute('fill', '#ffffff')
    await expect(plates.first()).toHaveAttribute('stroke', '#232d36')
    expect(await skyBlueSeats()).toBe(0)

    await page.getByText('Colorblind palette').click()
    await expect(band).toHaveCSS('background-color', 'rgb(215, 112, 159)')
    await expect(plates.first()).toHaveAttribute('fill', '#d7709f')
})

test('takes no press while a turn saves, and the confirm reads Saving… without moving', async ({
    page
}) => {
    await createGame(page, ['Buy and Ship'])
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    const panel = page.locator('.action-area')
    const confirm = panel.locator('button.confirm')
    const undo = page.getByRole('button', { name: 'UNDO' })
    const autoSell = page.getByRole('checkbox', {
        name: 'Sell everything automatically for the rest of this Production'
    })
    const choice = () =>
        page.evaluate(() => ({
            machineState: window.lwSession.gameState.machineState,
            actionCount: window.lwSession.gameState.actionCount,
            held: window.lwSession.held,
            autoShip: window.lwSession.saleAutoShip
        }))

    await holdNextSave(page)
    await page.getByRole('button', { name: 'Nothing to buy, on to selling' }).click()
    await expect.poll(() => machineState(page)).toBe('Shipping')
    expect(await page.evaluate(() => window.lwSession.busy)).toBe(true)
    await expect(panel.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    await expect(undo).toBeDisabled()
    await expect(panel.getByRole('button', { name: /^Hold back / }).first()).toBeDisabled()
    await expect(autoSell).toBeDisabled()
    const saving = await confirm.boundingBox()
    const before = await choice()

    await panel
        .getByRole('button', { name: /^Hold back / })
        .first()
        .click({ force: true })
    await autoSell.click({ force: true })
    await undo.click({ force: true })
    await page.evaluate(async () => {
        const session = window.lwSession
        const [sale] = session.shipments
        if (sale) session.toggleHold(sale.locomotiveId)
        session.setSaleAutoShip(true)
        await session.undo()
    })
    expect(await choice()).toEqual(before)
    await expect(autoSell).not.toBeChecked()

    await releaseSave(page)
    await settle(page)
    await expect(panel.getByRole('button', { name: /^Sell · \+\$\d+$/ })).toBeEnabled()
    await expect(undo).toBeEnabled()
    await expect(autoSell).toBeEnabled()
    expect(await confirm.boundingBox()).toEqual(saving)
})

test('says a development cannot be undone only when it rolls a die, naming the locomotive that gets it', async ({
    page
}) => {
    await createGame(page)
    const note = page.getByText(/^No undo once/)
    const confirm = page.getByRole('button', { name: DEVELOP_CONFIRM })
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await expect(note).toHaveText('No undo once the die for Freight I is rolled.')
    await confirm.click()
    await settle(page)
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await expect(confirm).toBeVisible()
    await expect(note).toHaveCount(0)
    await page.getByRole('button', { name: /^Develop Freight I for/ }).click()
    await expect(note).toHaveText('No undo once the die for Special I is rolled.')
})

function actingSeat(page: Page) {
    return page.evaluate(() => {
        const session = window.lwSession
        const playerId = session.gameState.activePlayerIds[0] ?? ''
        return {
            name: session.getPlayerName(playerId),
            first: playerId === session.game.players[0]?.id
        }
    })
}

function firstSeatName(page: Page) {
    return page.evaluate(() => window.lwSession.getPlayerName(window.lwSession.game.players[0]?.id))
}

// Round 1, played so that Production shows each kind of sale. Player Order is Rhys, the first
// seat, Tovah, Ann; Passenger I's orders are 5 3 1 and Fast I's Initial Orders die a 4. Rhys and
// Tovah develop Fast I (its die moves to Existing Orders) and buy a Fast I unit; the first seat
// buys five Passenger I units. Selling then starts with Rhys: Passenger I 1 against 5 3 1, the 1
// fills; Fast I 2 against 4, the 4 drops to 2.
async function startSelling(page: Page) {
    await createGame(page)
    while ((await machineState(page)) === 'Developing') {
        const seat = await actingSeat(page)
        if (seat.name === 'Rhys' || seat.name === 'Tovah') {
            await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
            await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
        } else {
            await page.getByRole('button', { name: 'Develop nothing' }).click()
        }
        await settle(page)
    }
    while ((await machineState(page)) === 'ExpandingCapacity') {
        const seat = await actingSeat(page)
        if (seat.name === 'Rhys' || seat.name === 'Tovah') {
            await page.getByRole('button', { name: 'Buy 1 Fast I · $4' }).click()
        } else if (seat.first) {
            const add = page.getByRole('button', { name: 'Buy 1 Passenger I · $2' })
            for (let unit = 0; unit < 5; unit++) await add.click()
        }
        await page.getByRole('button', { name: FINISH_BUYING }).click()
        await settle(page)
    }
    expect(await machineState(page)).toBe('Shipping')
    expect((await actingSeat(page)).name).toBe('Rhys')
}

async function sell(page: Page) {
    await page.getByRole('button', { name: /^Sell · / }).click()
    await settle(page)
}

async function expectSeats(seats: Locator, names: string[]) {
    await expect(seats).toHaveCount(names.length)
    for (const [index, name] of names.entries()) {
        await expect(seats.nth(index)).toHaveAccessibleName(name)
    }
}

function stage(page: Page) {
    const box = page.getByRole('region', { name: 'Selling' })
    return {
        box,
        sell: box.getByRole('group', { name: 'Sell' }),
        hold: box.getByRole('group', { name: 'Hold' }),
        bill: box.getByRole('group', { name: 'Bill of Sale' }),
        seats: box.getByRole('list', { name: 'Player Order' }).getByRole('listitem')
    }
}

// In hotseat play the table can be viewed as the first seat that is not on the clock.
async function viewAsWaitingSeat(page: Page) {
    await page.evaluate(() => window.lwSession.setViewingAsNonActivePlayer(true))
    await expect.poll(() => page.evaluate(() => window.lwSession.myLiveTurn)).toBe(false)
}

test('a selling turn starts every sale in SELL; a press moves it to HOLD and back, and the Bill of Sale follows', async ({
    page
}) => {
    await startSelling(page)
    const { sell, hold, bill } = stage(page)
    const passenger = sell.getByRole('button', {
        name: 'Hold back Passenger I, now selling 1: fills the 1, for $1'
    })
    const fast = sell.getByRole('button', {
        name: 'Hold back Fast I, now selling 2: 4 → 2, for $4'
    })
    // The matching 1 takes Passenger I's sale, not the highest die, as the engine plans it.
    await expect(passenger).toContainText('fills')
    await expect(passenger).toContainText('1 unit')
    await expect(passenger.getByRole('img', { name: 'die showing 1, which fills' })).toBeVisible()
    await expect(fast.getByRole('img', { name: 'die showing 4' })).toBeVisible()
    await expect(fast.getByRole('img', { name: 'die showing 2' })).toBeVisible()
    await expect(fast).not.toContainText('fills')
    await expect(hold).toContainText('Nothing held')
    await expect(bill.getByRole('listitem')).toHaveText([
        /Passenger I · 1 sold\s*\+\$1/,
        /Fast I · 2 sold\s*\+\$4/
    ])
    await expect(bill).toContainText(/Total\s*\+\$5/)
    await expect(bill).toContainText(/Balance\s*\$5/)
    await expect(page.getByRole('button', { name: 'Sell · +$5' })).toBeVisible()

    await passenger.click()
    const held = hold.getByRole('button', { name: 'Sell Passenger I, now held back' })
    await expect(held).toContainText('1 unit kept')
    await expect(held).toContainText('Hold')
    await expect(sell.getByRole('button')).toHaveCount(1)
    await expect(bill.getByRole('listitem').first()).toHaveText(/Passenger I · 1 kept\s*Hold/)
    await expect(page.getByRole('button', { name: 'Sell · +$4' })).toBeVisible()

    await held.click()
    await expect(passenger).toBeVisible()
    await expect(sell.getByRole('button')).toHaveCount(2)
    await expect(hold).toContainText('Nothing held')
    await expect(page.getByRole('button', { name: 'Sell · +$5' })).toBeVisible()

    await passenger.click()
    await expect(held).toContainText('1 unit kept')
    await expect(page.getByRole('button', { name: 'Sell · +$4' })).toBeVisible()

    await page.getByRole('button', { name: 'UNDO' }).click()
    await expect(passenger).toBeVisible()
    await expect(hold).toContainText('Nothing held')
    await expect(page.getByRole('button', { name: 'Sell · +$5' })).toBeVisible()
})

test('a sale of more units than the die fills it and keeps the rest, and holding everything passes', async ({
    page
}) => {
    await startSelling(page)
    await sell(page)
    expect((await actingSeat(page)).first).toBe(true)
    const { sell: column, bill } = stage(page)
    const passenger = column.getByRole('button', { name: /^Hold back Passenger I/ })
    await expect(passenger).toContainText('fills')
    await expect(passenger).toContainText('5 units')
    await expect(passenger).toContainText('1 unit kept')
    await expect(bill.getByRole('listitem')).toHaveText([/Passenger I · 5 sold, 1 kept\s*\+\$5/])

    await passenger.click()
    await expect(column).toContainText('Nothing to sell: all held')
    await expect(page.getByRole('button', { name: /^Sell · / })).toHaveCount(0)
    await expect(bill).toContainText(/Total\s*\+\$0/)
    await page.getByRole('button', { name: 'Hold everything · pass' }).click()
    await settle(page)
    expect((await actingSeat(page)).name).toBe('Tovah')
    const lastShip = await page.evaluate(() => {
        const ship = window.lwSession.actions.findLast((action) => action.type === 'Ship')
        return ship && 'locomotiveIds' in ship ? ship.locomotiveIds : undefined
    })
    expect(lastShip).toEqual([])
})

test('with nothing left to sell, the box says the turn is passed and why, while another seat sells', async ({
    page
}) => {
    await startSelling(page)
    await sell(page)
    const seller = await firstSeatName(page)
    await viewAsWaitingSeat(page)
    expect(await page.evaluate(() => window.lwSession.myPlayer?.name)).toBe('Rhys')
    const { box, sell: column, hold, bill, seats } = stage(page)
    await expect(page.getByText(`${seller.toUpperCase()}'S TURN`)).toBeVisible()
    await expect(box).toContainText(`${seller} is selling now`)
    await expect(box).toContainText('You have $5')
    await expect(column).toContainText('Nothing you can sell: your turn is passed')
    await expect(column).toContainText('Passenger I: all sold')
    await expect(column).toContainText('Fast I: all sold')
    await expect(hold).toContainText('Nothing held')
    await expect(bill).toContainText('Nothing to sell')
    await expect(bill).toContainText(/Total\s*\+\$0/)
    await expect(bill).toContainText(/Balance\s*\$5/)
    await expect(box.getByRole('button')).toHaveCount(0)
    await expect(box.getByRole('checkbox')).toHaveCount(0)
    await expect(seats.first()).toHaveAccessibleName('1. Rhys, you · sold')
})

test('with automatic selling on, another seat’s turn shows what sells on yours and locks the checkbox', async ({
    page
}) => {
    await startSelling(page)
    await sell(page)
    await page.getByRole('checkbox', { name: /^Sell everything automatically/ }).check()
    await sell(page)
    expect((await actingSeat(page)).name).toBe('Tovah')
    await viewAsWaitingSeat(page)
    expect(await page.evaluate(() => window.lwSession.myPlayer?.id)).toBe(
        await page.evaluate(() => window.lwSession.game.players[0]?.id)
    )
    const { box, sell: column, hold, bill } = stage(page)
    await expect(page.getByText("TOVAH'S TURN")).toBeVisible()
    await expect(box).toContainText('Tovah is selling now')
    await expect(box).toContainText('You have $7')
    await expect(column).toContainText('Your Passenger I sells automatically on your turn · +$1')
    await expect(column.getByRole('img', { name: 'die showing 3' })).toBeVisible()
    await expect(hold).toContainText('Nothing held')
    await expect(bill.getByRole('listitem')).toHaveText([/Passenger I · 1 sold\s*\+\$1/])
    await expect(bill).toContainText(/Balance\s*\$8/)
    await expect(bill).toContainText('Sells on your turn')
    await expect(box.getByRole('button')).toHaveCount(0)
    const locked = box.getByRole('checkbox', {
        name: 'Sell everything automatically for the rest of this Production · change on your turn'
    })
    await expect(locked).toBeChecked()
    await expect(locked).toBeDisabled()
    await locked.click({ force: true })
    await expect(locked).toBeChecked()
    expect(await page.evaluate(() => window.lwSession.myAutoShip)).toBe(true)
})

test('the Player Order strip marks sold, now, next, passed and passes, with no selling-round number', async ({
    page
}) => {
    await startSelling(page)
    const first = await firstSeatName(page)
    await sell(page)
    await page.getByRole('checkbox', { name: /^Sell everything automatically/ }).check()
    await sell(page)
    const { box, seats } = stage(page)
    await expectSeats(seats, [
        '1. Rhys, sold',
        `2. ${first}, sold`,
        '3. Tovah, you · now',
        '4. Ann, next'
    ])
    // Tovah holds Fast I for the second selling round and Ann sells; the first seat's last unit
    // is then sold for it automatically.
    await page.getByRole('button', { name: /^Hold back Fast I/ }).click()
    await sell(page)
    await sell(page)
    expect(await page.evaluate(() => window.lwSession.gameState.sellingRound?.number)).toBe(2)
    expect((await actingSeat(page)).name).toBe('Tovah')
    await expectSeats(seats, [
        '1. Rhys, passed',
        `2. ${first}, sold`,
        '3. Tovah, you · now',
        '4. Ann, passes'
    ])
    await expect(box.locator('li[aria-current="step"]')).toHaveText('Production')
    await expect(page.locator('.action-area')).not.toContainText(/selling round/i)
    await expect(
        stage(page).sell.getByRole('button', { name: /^Hold back Fast I, now selling 2: fills/ })
    ).toBeVisible()
})

test('the sale dice still animate on the board after a sale', async ({ page }) => {
    await startSelling(page)
    // Records every transform the board's order dice take while the sale plays.
    await page.evaluate(() => {
        const moves: string[] = []
        Object.assign(window, { lwDiceMoves: moves })
        new MutationObserver((records) => {
            for (const record of records) {
                const target = record.target
                if (target instanceof SVGElement && target.id.startsWith('lw-order-')) {
                    moves.push(
                        `${target.id} ${target.getAttribute('transform') ?? ''} ${target.style.transform}`
                    )
                }
            }
        }).observe(document.body, {
            subtree: true,
            attributes: true,
            attributeFilter: ['transform', 'style']
        })
    })
    await sell(page)
    const moves = await page.evaluate(() =>
        'lwDiceMoves' in window && Array.isArray(window.lwDiceMoves)
            ? window.lwDiceMoves.map(String)
            : []
    )
    // The Passenger I 1 slides to the Customer Base; the Fast I 4 flips onto its new face.
    expect(moves.some((move) => /^lw-order-passenger-1-2 .*(translate|matrix)/.test(move))).toBe(
        true
    )
    expect(moves.some((move) => /^lw-order-fast-1-0 .*(scale|matrix)/.test(move))).toBe(true)
})

test('the selling box keeps its height on desktop and fits a phone with 44 px controls', async ({
    page
}) => {
    await startSelling(page)
    const area = page.locator('.action-area')
    expect((await area.boundingBox())?.height).toBe(369)
    await page.getByRole('button', { name: /^Hold back Passenger I/ }).click()
    expect((await area.boundingBox())?.height).toBe(369)
    await page.getByRole('button', { name: 'UNDO' }).click()

    // A phone opens on the game column, as the table's sideways pages do when they mount.
    await page.setViewportSize({ width: 390, height: 844 })
    await page
        .locator('.game-column')
        .evaluate((column) => column.scrollIntoView({ inline: 'end', block: 'start' }))
    const { box, sell: column, hold, bill } = stage(page)
    await expect
        .poll(() =>
            box.evaluate((element) => ({
                spills: element.scrollWidth > element.clientWidth,
                fits: element.getBoundingClientRect().right <= window.innerWidth,
                page: document.documentElement.scrollWidth <= window.innerWidth
            }))
        )
        .toEqual({ spills: false, fits: true, page: true })
    const heights = await box
        .locator('button, label')
        .evaluateAll((controls) => controls.map((control) => control.clientHeight))
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44)
    const sellBottom = await column.evaluate((element) => element.getBoundingClientRect().bottom)
    const holdTop = await hold.evaluate((element) => element.getBoundingClientRect().top)
    const billTop = await bill.evaluate((element) => element.getBoundingClientRect().top)
    expect(holdTop).toBeGreaterThanOrEqual(sellBottom)
    expect(billTop).toBeGreaterThan(holdTop)
    expect(
        await page
            .getByRole('button', { name: 'Sell · +$5' })
            .evaluate((button) => getComputedStyle(button.parentElement ?? button).position)
    ).toBe('sticky')
})

// The History tab: one entry per player turn, newest first, each round under its heading.
const historyPanel = (page: Page) => page.locator('.history')
const historyEntries = (page: Page) => historyPanel(page).locator('section.entry')

// The name of the player at a place in the Player Order (negative places count from the end).
function nameAt(page: Page, place: number) {
    return page.evaluate((at) => {
        const session = window.lwSession
        return session.getPlayerName(session.gameState.turnManager.turnOrder.at(at) ?? '')
    }, place)
}

// Leaves the player at a place in the Player Order with no cash and, unless they keep their
// werks, only a werk nothing can be sold to, so the engine passes over their turns.
async function leaveWithNothing(page: Page, place: number, { keepWerks = false } = {}) {
    await page.evaluate(
        async ({ at, keep }) => {
            const session = window.lwSession
            const state = session.gameState.dehydrate()
            const playerId = state.turnManager.turnOrder.at(at)
            const player = state.players.find((candidate) => candidate.playerId === playerId)
            if (!player) throw new Error(`Nobody at place ${at}`)
            player.cash = 0
            const unsold = state.spaces.find(
                (space) => space.existingOrders.length === 0 && space.initialOrder === undefined
            )
            if (!unsold) throw new Error('Every locomotive has orders')
            if (!keep) player.plants = [{ locomotiveId: unsold.locomotiveId, units: 1, shipped: 0 }]
            await session.setGameState(state)
        },
        { at: place, keep: keepWerks }
    )
    await settle(page)
}

function tags(entries: Locator) {
    return entries.locator('.tag').allInnerTexts()
}

function sellerName(page: Page) {
    return page.evaluate(() => window.lwSession.getPlayerName(window.lwSession.myPlayerId ?? ''))
}

test('History gives every turn an entry, newest first, tagged with its phase, the turns the engine passed over included', async ({
    page
}) => {
    await createGame(page)
    await leaveWithNothing(page, -1)
    const passed = await nameAt(page, -1)
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    await page.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
    while ((await machineState(page)) === 'ExpandingCapacity') {
        await page.getByRole('button', { name: FINISH_BUYING }).click()
        await settle(page)
    }
    // The second in Player Order holds in the first selling round; every other sale goes through.
    const holder = await nameAt(page, 1)
    for (let step = 0; step < 12 && (await round(page)) === 1; step++) {
        const selling = await page.evaluate(() => window.lwSession.gameState.sellingRound?.number)
        if ((await sellerName(page)) === holder && selling === 1) {
            await page.getByRole('button', { name: /^Hold back Passenger I, now selling/ }).click()
            await page.getByRole('button', { name: 'Hold everything · pass' }).click()
        } else {
            await page.getByRole('button', { name: /^Sell ·/ }).click()
        }
        await settle(page)
    }
    expect(await round(page)).toBe(2)
    await page.getByText('History', { exact: true }).click()

    const passedOver = historyEntries(page).filter({ hasText: passed })
    expect(await tags(passedOver.filter({ hasText: "Skipped: can't afford" }))).toEqual(
        expect.arrayContaining(['Development', 'Capacity'])
    )
    expect(await tags(passedOver.filter({ hasText: 'Nothing to sell: passed' }))).toContain(
        'Selling'
    )
    expect(await tags(historyEntries(page).filter({ hasText: 'Developed nothing' }))).toContain(
        'Development'
    )
    const bought = historyEntries(page).filter({ hasText: /Bought 1\s*1\s*Passenger I/ })
    await expect(bought).toHaveCount(1)
    await expect(bought).toContainText('$2')
    expect(await tags(bought)).toEqual(['Capacity'])
    expect(await tags(historyEntries(page).filter({ hasText: 'Bought nothing' }))).toContain(
        'Capacity'
    )
    const held = historyEntries(page).filter({ hasText: holder }).filter({ hasText: 'Held' })
    await expect(held).toHaveCount(1)
    await expect(held).toContainText(/Held\s*1\s*Passenger I\s*·\s*1 unit/)
    const sold = historyEntries(page).filter({ hasText: /Sold 1\s*1\s*Passenger I/ })
    const sales = await sold.count()
    expect(sales).toBeGreaterThan(0)
    await expect(sold.first()).toContainText(/\+\$\d+/)
    expect(await tags(sold)).toEqual(Array.from({ length: sales }, () => 'Selling'))
    await expect(historyPanel(page).getByText(/^Selling ends/)).toHaveCount(1)
    await expect(historyPanel(page)).not.toContainText(/selling round/i)

    const end = historyPanel(page).locator('.history-end')
    await expect(end).toHaveCount(1)
    await expect(end).toContainText('Round 1 ended')
    await expect(end).toContainText('Taxes · Player Order')
    await expect(end).toContainText('To the Bank')
    await expect(end).toContainText('Market Demands')

    // Newest first, each round under its heading: round 2, then round 1's end, its selling,
    // capacity and development.
    const order = await historyPanel(page)
        .locator(':scope > *')
        .evaluateAll((items) => items.map((item) => item.textContent ?? ''))
    const at = (text: string) => order.findIndex((item) => item.includes(text))
    expect(at('Round 2')).toBeLessThan(at('Round 1 ended'))
    expect(at('Round 1 ended')).toBeLessThan(at('Selling ends'))
    expect(at('Selling ends')).toBeLessThan(at('Nothing to sell: passed'))
    expect(at('Nothing to sell: passed')).toBeLessThan(at('Bought nothing'))
    expect(at('Bought nothing')).toBeLessThan(at('Developed nothing'))
    expect(order.findIndex((item) => item.trim() === 'Round 1')).toBeLessThan(
        at('Developed nothing')
    )
})

test('History puts a Buy and Ship turn’s buying and first sale in one entry, automatic sales included', async ({
    page
}) => {
    await createGame(page, ['Buy and Ship'])
    await leaveWithNothing(page, 1, { keepWerks: true })
    const skippedBuying = await nameAt(page, 1)
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    await page.getByRole('checkbox', { name: 'Sell everything automatically this round' }).check()
    await page.getByRole('button', { name: 'Nothing to buy, on to selling' }).click()
    await settle(page)
    await expect.poll(() => sellerName(page)).toBe(skippedBuying)
    expect(await machineState(page)).toBe('Shipping')
    await page.getByRole('button', { name: /^Sell ·/ }).click()
    await settle(page)
    await page.getByText('History', { exact: true }).click()

    const automatic = historyEntries(page).filter({ hasText: 'Sold automatically' })
    await expect(automatic).toHaveCount(1)
    expect(await tags(automatic)).toEqual(['Capacity & First Sale'])
    await expect(automatic.locator('.line')).toHaveText([
        'Bought nothing',
        'Sells automatically from now on',
        'Sold automatically',
        /^Sold 1\s*1\s*Passenger I\s*·.*\+\$\d+$/
    ])
    const skipped = historyEntries(page).filter({ hasText: "Skipped buying: can't afford" })
    await expect(skipped).toHaveCount(1)
    await expect(skipped).toContainText(skippedBuying)
    expect(await tags(skipped)).toEqual(['Capacity & First Sale'])
    await expect(skipped.locator('.line')).toHaveText([
        "Skipped buying: can't afford",
        /^Sold 1\s*1\s*Passenger I/
    ])
})

test('on a phone the History panel fits its column with no sideways scroll, names on one line', async ({
    page
}) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    await leaveWithNothing(page, -1)
    await playRound(page)
    await page.getByText('History', { exact: true }).click()
    const panel = historyPanel(page)
    await expect(panel.locator('.history-end')).toBeVisible()
    await expect
        .poll(() =>
            panel.evaluate((element) => {
                const box = element.getBoundingClientRect()
                const spilled = [...element.querySelectorAll('*')].filter((child) => {
                    const rect = child.getBoundingClientRect()
                    return (
                        rect.width > 0 &&
                        (rect.right > box.right + 0.5 || rect.left < box.left - 0.5)
                    )
                }).length
                const wrapped = [...element.querySelectorAll('.name, .tag')].filter(
                    (label) => label.getClientRects().length > 1 || label.clientHeight > 24
                ).length
                return {
                    spilled,
                    wrapped,
                    fits: box.left >= 0 && box.right <= window.innerWidth,
                    page: document.documentElement.scrollWidth <= window.innerWidth
                }
            })
        )
        .toEqual({ spilled: 0, wrapped: 0, fits: true, page: true })
})

test('on a phone a long name stays on one line with an ellipsis, its you and phase tag whole', async ({
    page
}) => {
    // Sixteen letters, with spaces it could wrap at.
    const longName = 'Dana Dana Dana Dana'
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page, [], ['Dana', longName, ...SEATS.slice(2)])
    const longSeat = await page.evaluate(
        (name) =>
            window.lwSession.gameState.players.find(
                (player) => window.lwSession.getPlayerName(player.playerId) === name
            )?.playerId,
        longName
    )
    await playRound(page)
    // Hotseat: the viewer is whoever is active, so pass round 2's turns up to the long name's.
    const active = () => page.evaluate(() => window.lwSession.gameState.activePlayerIds[0])
    await page.getByRole('button', { name: 'On to round 2' }).click()
    for (let step = 0; step < 10 && (await active()) !== longSeat; step++) {
        const developing = (await machineState(page)) === 'Developing'
        await page
            .getByRole('button', { name: developing ? 'Develop nothing' : FINISH_BUYING })
            .click()
        await settle(page)
    }
    expect(await active()).toBe(longSeat)
    await page.getByText('History', { exact: true }).click()
    const panel = historyPanel(page)
    await expect(panel.locator('.history-end')).toBeVisible()
    const heads = await panel.evaluate((element, name) => {
        const measure = (label: Element | null) => {
            if (!(label instanceof HTMLElement)) return null
            const style = getComputedStyle(label)
            return {
                text: label.textContent,
                lines: label.getClientRects().length,
                tall: label.clientHeight > 24,
                clipped: label.scrollWidth > label.clientWidth,
                nowrap: style.whiteSpace === 'nowrap',
                ellipsis: style.textOverflow === 'ellipsis'
            }
        }
        return [...element.querySelectorAll('.head')]
            .filter((head) => head.querySelector('.name')?.textContent === name)
            .map((head) => ({
                name: measure(head.querySelector('.name')),
                you: measure(head.querySelector('.you')),
                tag: measure(head.querySelector('.tag'))
            }))
    }, longName)
    expect(heads.map((head) => head.tag?.text)).toEqual([
        'Development',
        'Selling',
        'Capacity',
        'Development'
    ])
    for (const head of heads) {
        expect(head.name).toMatchObject({
            text: longName,
            lines: 1,
            tall: false,
            nowrap: true,
            ellipsis: true
        })
        expect(head.you).toMatchObject({ text: 'you', lines: 1, tall: false, clipped: false })
        expect(head.tag).toMatchObject({ lines: 1, tall: false, clipped: false })
    }
    // Beside the widest tag the name no longer fits, so the ellipsis shows.
    expect(heads.at(-1)?.name?.clipped).toBe(true)
})

test('pressing a History entry only moves the board there', async ({ page }) => {
    await createGame(page)
    await playRound(page)
    await page.getByText('History', { exact: true }).click()
    const live = () =>
        page.evaluate(() => ({
            count: window.lwSession.gameState.actionCount,
            machineState: window.lwSession.gameState.machineState
        }))
    const before = await live()
    await historyPanel(page)
        .getByRole('button', { name: /^Selling ends/ })
        .click()
    await expect.poll(() => page.evaluate(() => window.lwSession.isViewingHistory)).toBe(true)
    const jumped = (await live()).count
    expect(jumped).toBeLessThan(before.count)
    await historyEntries(page).filter({ hasText: 'Development' }).last().getByRole('button').click()
    await expect.poll(async () => (await live()).count).toBeLessThan(jumped)
    await page.evaluate(() => window.lwSession.history.goToEnd())
    await expect.poll(() => page.evaluate(() => window.lwSession.isViewingHistory)).toBe(false)
    expect(await live()).toEqual(before)
})

// Sets the state on show: Player Order by seat name ('' is the first seat, the harness host) and
// each named seat's cash.
async function setSeats(page: Page, order: string[], cash: Record<string, number>) {
    await page.evaluate(
        async ({ order, cash }) => {
            const session = window.lwSession
            const idOf = (name: string) =>
                (name === ''
                    ? session.game.players[0]
                    : session.game.players.find((player) => player.name === name)
                )?.id ?? ''
            const state = session.gameState.dehydrate()
            state.turnManager.turnOrder = order.map(idOf)
            for (const [name, amount] of Object.entries(cash)) {
                const seat = state.players.find((player) => player.playerId === idOf(name))
                if (!seat) throw new Error(`No seat ${name}`)
                seat.cash = amount
            }
            await session.setGameState(state)
        },
        { order, cash }
    )
    await settle(page)
}

function waitingBox(page: Page) {
    const box = page.getByRole('region', { name: 'Waiting for your turn' })
    return {
        box,
        now: box.getByRole('group', { name: 'Now' }),
        phase: box.getByRole('group', { name: 'This phase' }),
        you: box.getByRole('group', { name: 'Your turn' }),
        seats: box.getByRole('list', { name: 'Player Order' }).getByRole('listitem')
    }
}

test('while others develop and buy, the waiting box names who acts, lists the phase’s confirmed moves in History’s words or Passed and previews your options, as it stands only in Development', async ({
    page
}) => {
    await createGame(page)
    const host = await firstSeatName(page)
    // Rhys develops Fast I; Tovah, with $3, is passed over; Ann develops; the first seat is next.
    await setSeats(page, ['Rhys', 'Tovah', 'Ann', ''], { Rhys: 12, Tovah: 3, Ann: 9, '': 12 })
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
    await settle(page)
    await viewAsWaitingSeat(page)
    const { box, now, phase, you, seats } = waitingBox(page)
    await expect(page.getByText("ANN'S TURN")).toBeVisible()
    await expect(box).toContainText('Waiting for your turn')
    await expect(box).toContainText('You have $12')
    await expect(now).toContainText('Ann is developing')
    await expect(phase.getByRole('listitem')).toHaveText([
        /Rhys\s*Developed\s*1\s*Fast I\s*·\s*\$8/,
        /Tovah\s*Skipped: can't afford$/
    ])
    await expect(you).toContainText(/You're next\s*·\s*Development/)
    await expect(you).toContainText(/Fast I\s*\$8\s*·\s*1\s*Freight I\s*\$12\s*as it stands/)
    await expect(box.getByRole('button')).toHaveCount(0)
    await expectSeats(seats, [
        '1. Rhys, developed',
        '2. Tovah, skipped',
        '3. Ann, now',
        `4. ${host}, you · next`
    ])
    expect((await page.locator('.action-area').boundingBox())?.height).toBe(369)

    // Ann and the first seat develop nothing; in Capacity Rhys buys and Tovah, who could buy a
    // Passenger I unit, buys nothing.
    await page.evaluate(() => window.lwSession.setViewingAsNonActivePlayer(false))
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    await page.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
    await page.getByRole('button', { name: 'Done buying · $2' }).click()
    await settle(page)
    await page.getByRole('button', { name: 'Buy nothing' }).click()
    await settle(page)
    await viewAsWaitingSeat(page)
    await expect(now).toContainText('Ann is buying capacity')
    await expect(phase.getByRole('listitem')).toHaveText([
        /Rhys\s*Bought 1\s*1\s*Passenger I\s*·\s*\$2$/,
        /Tovah\s*Passed$/
    ])
    await expect(you).toContainText(/You're next\s*·\s*Capacity/)
    await expect(you).toContainText(/Buy\s*1\s*Passenger I\s*\$2/)
    await expect(you).not.toContainText('as it stands')
    await expectSeats(seats, [
        '1. Rhys, bought',
        '2. Tovah, passed',
        '3. Ann, now',
        `4. ${host}, you · next`
    ])
    expect((await page.locator('.action-area').boundingBox())?.height).toBe(369)
})

test('under Buy and Ship the waiting box shows the seller’s confirmed buying and sale, and your sales as they stand', async ({
    page
}) => {
    await createGame(page, ['Buy and Ship'])
    const host = await firstSeatName(page)
    await setSeats(page, ['Rhys', 'Ann', '', 'Tovah'], { Rhys: 8, Ann: 8, '': 8, Tovah: 8 })
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    for (let seat = 0; seat < 2; seat++) {
        await page.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
        await page.getByRole('button', { name: 'Done, on to selling · $2' }).click()
        await settle(page)
        if (seat === 0) await sell(page)
    }
    expect((await actingSeat(page)).name).toBe('Ann')
    expect(await machineState(page)).toBe('Shipping')
    await viewAsWaitingSeat(page)
    const { box, now, phase, you, seats } = waitingBox(page)
    await expect(now).toContainText(/Ann\s+is selling\s+\(first sale\)/)
    await expect(phase.getByRole('listitem')).toHaveText([
        /Rhys\s*Bought 1\s*1\s*Passenger I\s*·\s*\$2\s*Sold \d\s*1\s*Passenger I/,
        /Ann\s*Bought 1\s*1\s*Passenger I\s*·\s*\$2$/
    ])
    await expect(you).toContainText(/You're next\s*·\s*Capacity & First Sale/)
    await expect(you).toContainText(/Buy\s*1\s*Passenger I\s*\$2/)
    await expect(you).toContainText(/Then sell\s*1\s*Passenger I\s*\+\$\d+\s*as it stands/)
    await expect(box.getByRole('button')).toHaveCount(0)
    await expectSeats(seats, ['1. Rhys, sold', '2. Ann, now', `3. ${host}, you · next`, '4. Tovah'])
    expect((await page.locator('.action-area').boundingBox())?.height).toBe(369)
})

test('the waiting box stacks on a phone, NOW on one line, with no sideways scroll', async ({
    page
}) => {
    await createGame(page)
    await setSeats(page, ['Rhys', 'Tovah', 'Ann', ''], { Rhys: 12, Tovah: 1, Ann: 9, '': 12 })
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
    await settle(page)
    await viewAsWaitingSeat(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page
        .locator('.game-column')
        .evaluate((column) => column.scrollIntoView({ inline: 'end', block: 'start' }))
    const { box, now, phase, you } = waitingBox(page)
    await expect
        .poll(() =>
            box.evaluate((element) => ({
                spills: element.scrollWidth > element.clientWidth,
                fits: element.getBoundingClientRect().right <= window.innerWidth,
                page: document.documentElement.scrollWidth <= window.innerWidth
            }))
        )
        .toEqual({ spills: false, fits: true, page: true })
    const top = (group: Locator) =>
        group.evaluate((element) => Math.round(element.getBoundingClientRect().top))
    expect(await top(now)).toBeLessThan(await top(phase))
    expect(await top(phase)).toBeLessThan(await top(you))
    const nowRow = await now.evaluate((element) =>
        [...element.children].map((part) => Math.round(part.getBoundingClientRect().top))
    )
    expect(Math.max(...nowRow) - Math.min(...nowRow)).toBeLessThanOrEqual(12)
    await expect(you).toContainText('as it stands')
})

// A tablet held upright: the sidebar stays, so the action panel is about 400 px wide.
const TABLET = { width: 768, height: 1024 }

// How a box sits in the action panel: whether its columns stack, the columns that spill content
// wider than they are and the parts that cut it off (a column narrower than its content), whether
// the box stays inside the panel, and whether the page scrolls sideways. A name that ends in an
// ellipsis is drawn so.
function panelFit(box: Locator, columns: string) {
    return box.evaluate((element, columns) => {
        const parts = [...element.querySelectorAll(columns)]
        const rects = parts.map((column) => column.getBoundingClientRect())
        const area = element.closest('.action-area')?.getBoundingClientRect()
        const frame = element.getBoundingClientRect()
        return {
            columns: rects.length,
            stacked: rects.slice(1).every((rect, index) => rect.top >= rects[index].bottom - 1),
            cramped: [...element.querySelectorAll('*')]
                .filter((part) => {
                    const style = getComputedStyle(part)
                    return (
                        part.scrollWidth > part.clientWidth + 1 &&
                        (parts.includes(part) ||
                            (style.overflowX !== 'visible' && style.textOverflow !== 'ellipsis'))
                    )
                })
                .map(
                    (part) =>
                        `${part.className.toString().split(' ')[0]} “${part.textContent?.trim()}” ${part.scrollWidth} > ${part.clientWidth}`
                ),
            inside:
                area !== undefined &&
                frame.left >= area.left - 0.5 &&
                frame.right <= area.right + 0.5,
            page: document.documentElement.scrollWidth <= window.innerWidth
        }
    }, columns)
}

// Lays the page out at a width and checks the box there: stacked or side by side as expected,
// nothing narrower than its content, inside its panel, and no sideways scroll. A phone opens on
// the game column, as the table's sideways pages do when they mount.
async function expectFit(
    page: Page,
    box: Locator,
    columns: string,
    size: { width: number; height: number },
    stacked: boolean
) {
    await page.setViewportSize(size)
    if (size.width < 640) {
        await page
            .locator('.game-column')
            .evaluate((column) => column.scrollIntoView({ inline: 'end', block: 'start' }))
    }
    await expect
        .poll(async () => {
            const { columns: count, ...fit } = await panelFit(box, columns)
            expect(count).toBeGreaterThan(1)
            return fit
        })
        .toEqual({ stacked, cramped: [], inside: true, page: true })
}

// The confirm is whole on screen, clipped by nothing it sits in, and takes a press there.
async function expectPressable(confirm: Locator) {
    await confirm.scrollIntoViewIfNeeded()
    await expect(confirm).toBeInViewport({ ratio: 1 })
    const clippedBy = await confirm.evaluate((button) => {
        const rect = button.getBoundingClientRect()
        const clips: string[] = []
        for (let parent = button.parentElement; parent; parent = parent.parentElement) {
            const style = getComputedStyle(parent)
            if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
            const clip = parent.getBoundingClientRect()
            if (
                rect.left < clip.left - 0.5 ||
                rect.right > clip.right + 0.5 ||
                rect.top < clip.top - 0.5 ||
                rect.bottom > clip.bottom + 0.5
            ) {
                clips.push(parent.className.toString())
            }
        }
        return clips
    })
    expect(clippedBy).toEqual([])
    await confirm.click({ trial: true })
}

function stickiness(control: Locator) {
    return control.evaluate(
        (element) => getComputedStyle(element.parentElement ?? element).position
    )
}

function activeSeat(page: Page) {
    return page.evaluate(() => window.lwSession.gameState.activePlayerIds[0])
}

test.describe('the boxes stack by the action panel’s width, so a tablet sees each whole', () => {
    test('Development stacks at 768 with its confirm whole and pressable, side by side at 1280, stacked at 390', async ({
        page
    }) => {
        await createGame(page)
        const box = page.getByRole('region', { name: 'Development' })
        await box.getByRole('button', { name: /^Develop Fast I for/ }).click()
        const confirm = box.getByRole('button', { name: DEVELOP_CONFIRM })
        await expectFit(page, box, '.body > *', { width: 1280, height: 900 }, false)
        await expectFit(page, box, '.body > *', { width: 390, height: 844 }, true)
        await expectFit(page, box, '.body > *', TABLET, true)
        expect(await stickiness(confirm.locator('xpath=..'))).toBe('sticky')
        const nothing = await box.getByRole('button', { name: 'Develop nothing' }).boundingBox()
        expect(nothing?.y ?? 0).toBeGreaterThan((await confirm.boundingBox())?.y ?? 0)
        await expectPressable(confirm)
        const seat = await activeSeat(page)
        await confirm.click()
        await settle(page)
        expect(await activeSeat(page)).not.toBe(seat)
    })

    test('Production Capacity stacks at 768, its Invoice and Done buying whole, and the press finishes buying; side by side at 1280, stacked at 390', async ({
        page
    }) => {
        await createGame(page)
        await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
        await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
        await settle(page)
        while ((await machineState(page)) === 'Developing') {
            await page.getByRole('button', { name: 'Develop nothing' }).click()
            await settle(page)
        }
        const box = page.getByRole('region', { name: 'Production Capacity' })
        await box.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
        await box.getByRole('button', { name: 'Upgrade 1 Passenger I to Fast I · $2' }).click()
        const confirm = box.getByRole('button', { name: 'Done buying · $4' })
        await expectFit(page, box, '.columns > .column', { width: 1280, height: 900 }, false)
        await expectFit(page, box, '.columns > .column', { width: 390, height: 844 }, true)
        await expectFit(page, box, '.columns > .column', TABLET, true)
        expect(await stickiness(confirm)).toBe('sticky')
        await expect(box.getByRole('group', { name: 'Invoice' }).getByRole('listitem')).toHaveText([
            /^1 ×\s*Buy Passenger\sI\s*\$2$/,
            /^1 ×\s*Upgrade Passenger\sI → Fast\sI\s*\$2$/
        ])
        await expectPressable(confirm)
        const seat = await activeSeat(page)
        await confirm.click()
        await settle(page)
        expect(await activeSeat(page)).not.toBe(seat)
    })

    test('under Buy and Ship the first sale stacks at 768 with Sell whole and pressable, side by side at 1280, stacked at 390', async ({
        page
    }) => {
        await createGame(page, ['Buy and Ship'])
        while ((await machineState(page)) === 'Developing') {
            await page.getByRole('button', { name: 'Develop nothing' }).click()
            await settle(page)
        }
        const capacity = page.getByRole('region', { name: 'Production Capacity' })
        await capacity.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
        await capacity.getByRole('button', { name: 'Done, on to selling · $2' }).click()
        const { box } = stage(page)
        const confirm = box.getByRole('button', { name: /^Sell · / })
        await expect(confirm).toBeVisible()
        await expectFit(page, box, '.columns > .column', { width: 1280, height: 900 }, false)
        await expectFit(page, box, '.columns > .column', { width: 390, height: 844 }, true)
        await expectFit(page, box, '.columns > .column', TABLET, true)
        expect(await stickiness(confirm)).toBe('sticky')
        await expectPressable(confirm)
        const seat = await activeSeat(page)
        await confirm.click()
        await settle(page)
        expect(await activeSeat(page)).not.toBe(seat)
    })

    test('a selling turn stacks at 768 with Sell whole and pressable, side by side at 1280, stacked at 390', async ({
        page
    }) => {
        await startSelling(page)
        const { box } = stage(page)
        const confirm = box.getByRole('button', { name: /^Sell · / })
        await expectFit(page, box, '.columns > .column', { width: 1280, height: 900 }, false)
        await expectFit(page, box, '.columns > .column', { width: 390, height: 844 }, true)
        await expectFit(page, box, '.columns > .column', TABLET, true)
        expect(await stickiness(confirm)).toBe('sticky')
        await expectPressable(confirm)
        const seat = await activeSeat(page)
        await confirm.click()
        await settle(page)
        expect(await activeSeat(page)).not.toBe(seat)
    })

    test('the round-end summary stacks at 768 with no foot lines and its button whole and pressable, side by side at 1280, stacked at 390', async ({
        page
    }) => {
        await createGame(page)
        await playRound(page)
        const summary = summaryOf(page, 1)
        const button = summary.getByRole('button', { name: 'On to round 2' })
        await expectFit(page, summary, '.panels > .panel', { width: 1280, height: 900 }, false)
        await expect(summary.getByText('To the Bank')).toBeVisible()
        await expectFit(page, summary, '.panels > .panel', { width: 390, height: 844 }, true)
        await expectFit(page, summary, '.panels > .panel', TABLET, true)
        await expect(summary.getByText('To the Bank')).toBeHidden()
        await expect(summary.getByText(/^was /)).toBeHidden()
        expect(await stickiness(button)).toBe('sticky')
        await expectPressable(button)
        await button.click()
        await expect(summary).toBeHidden()
    })

    test('the waiting box stacks at 768, side by side at 1280, stacked at 390', async ({
        page
    }) => {
        await createGame(page)
        await setSeats(page, ['Rhys', 'Tovah', 'Ann', ''], { Rhys: 12, Tovah: 1, Ann: 9, '': 12 })
        await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
        await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
        await settle(page)
        await viewAsWaitingSeat(page)
        const { box } = waitingBox(page)
        await expectFit(page, box, '.columns > .column', { width: 1280, height: 900 }, false)
        await expectFit(page, box, '.columns > .column', { width: 390, height: 844 }, true)
        await expectFit(page, box, '.columns > .column', TABLET, true)
    })
})

function undoReason(page: Page) {
    return page.locator('.undo .why')
}

async function underlined(button: Locator) {
    return button.evaluate((element) => getComputedStyle(element).textDecorationLine)
}

test('UNDO greys with · die rolled once a Develop has rolled, and is live and underlined again after a press', async ({
    page
}) => {
    await createGame(page)
    // Rhys develops Fast I, rolling Freight I's die; nobody else can afford a development.
    await setSeats(page, ['Rhys', '', 'Tovah', 'Ann'], { Rhys: 12, '': 1, Tovah: 1, Ann: 1 })
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
    await settle(page)
    expect(await machineState(page)).toBe('ExpandingCapacity')
    const undo = page.getByRole('button', { name: 'UNDO' })
    await expect(undo).toBeDisabled()
    await expect(undoReason(page)).toHaveText('· die rolled')
    expect(await underlined(undo)).toBe('none')

    await page.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
    await expect(undo).toBeEnabled()
    await expect(undoReason(page)).toHaveCount(0)
    expect(await underlined(undo)).toBe('underline')
    await undo.click()
    await expect(undo).toBeDisabled()
    await expect(undoReason(page)).toHaveText('· die rolled')
})

test('UNDO greys with · new round once Market Demands have rolled', async ({ page }) => {
    await createGame(page)
    await playRound(page)
    expect(
        await page.evaluate(
            () => window.lwSession.actions.findLast((action) => action.revealsInfo)?.type ?? 'none'
        )
    ).toBe('AdjustMarket')
    const undo = page.getByRole('button', { name: 'UNDO' })
    await expect(undo).toBeDisabled()
    await expect(undoReason(page)).toHaveText('· new round')
    await page.getByRole('button', { name: /^On to round \d+$/ }).click()
    await expect(undo).toBeDisabled()
    await expect(undoReason(page)).toHaveText('· new round')
})

test('UNDO greys with · others played for a seat whose move another seat has played after', async ({
    page
}) => {
    await createGame(page)
    const undo = page.getByRole('button', { name: 'UNDO' })
    await expect(undo).toHaveCount(0)
    // Rhys, the first seat and Tovah develop nothing; Ann is developing.
    while ((await actingSeat(page)).name !== 'Ann') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    expect((await actingSeat(page)).name).toBe('Ann')
    await expect(undo).toBeEnabled()
    await viewAsWaitingSeat(page)
    await expect(waitingBox(page).box).toBeVisible()
    await expect(undo).toBeDisabled()
    await expect(undoReason(page)).toHaveText('· others played')
    expect(await underlined(undo)).toBe('none')
})

test.describe('the game end, the near miss and the player cards', () => {
    // Sets each seat's cash, in seat order, through the harness.
    async function setCash(page: Page, cash: number[]) {
        await page.evaluate(async (cash) => {
            const session = window.lwSession
            const state = session.gameState.dehydrate()
            state.players.forEach((player, index) => (player.cash = cash[index] ?? player.cash))
            await session.setGameState(state)
        }, cash)
        await settle(page)
    }

    // The seats in seat order, as setCash counts them.
    function seats(page: Page) {
        return page.evaluate(() =>
            window.lwSession.gameState.players.map((player) => player.playerId)
        )
    }

    // Plays the round on show with every seat developing nothing, buying nothing and holding every
    // sale, so cash moves only by taxes. Stops at the round's end or the game's.
    async function passRound(page: Page) {
        const start = await round(page)
        for (let step = 0; step < 40; step++) {
            const done = await page.evaluate(
                (start) =>
                    !!window.lwSession.gameState.result ||
                    window.lwSession.gameState.roundManager.series.length !== start,
                start
            )
            if (done) return
            // In hotseat each seat sees the last round's summary once.
            const onward = page.getByRole('button', { name: /^On to round \d+$/ })
            if (await onward.isVisible()) await onward.click()
            switch (await machineState(page)) {
                case 'Developing':
                    await page.getByRole('button', { name: 'Develop nothing' }).click()
                    break
                case 'ExpandingCapacity':
                    await page.getByRole('button', { name: FINISH_BUYING }).click()
                    break
                case 'Shipping': {
                    const sales = page.getByRole('button', { name: /^Hold back / })
                    while ((await sales.count()) > 0) await sales.first().click()
                    await page.getByRole('button', { name: /^Hold everything/ }).click()
                    break
                }
            }
            await settle(page)
        }
        throw new Error('The round did not end')
    }

    // Round 1 from $40 to $70, then round 2 from the given cash, which ends the game.
    async function endInRoundTwo(page: Page, last: number[]) {
        await setCash(page, [40, 50, 60, 70, 45])
        await passRound(page)
        await page.getByRole('button', { name: 'On to round 2' }).click()
        await setCash(page, last)
        await passRound(page)
        expect(await page.evaluate(() => !!window.lwSession.gameState.result)).toBe(true)
    }

    function gameOverBox(page: Page) {
        return page.getByRole('region', { name: /^Game over · Round \d+\s·\s/ })
    }

    function names(page: Page) {
        return page.evaluate(() =>
            Object.fromEntries(
                window.lwSession.game.players.map((player) => [player.id, player.name])
            )
        )
    }

    test('the game-over box shows the final taxes, the standings with the winner tagged, and no button', async ({
        page
    }) => {
        await createGame(page)
        await endInRoundTwo(page, [289, 352, 277, 295, 120])
        const over = await page.evaluate(() => window.lwSession.gameOver)
        const [, winner] = await seats(page)
        const name = await names(page)
        expect(over?.round).toBe(2)
        expect(over?.standings[0]).toMatchObject({ playerId: winner, cash: 317, winner: true })
        const box = gameOverBox(page)
        await expect(box).toBeVisible()
        await expect(page.getByText('GAME OVER', { exact: true })).toBeVisible()
        // The band names the winner, by name even to the winner viewing it.
        await viewAsWaitingSeat(page)
        expect(await page.evaluate(() => window.lwSession.myPlayerId)).toBe(winner)
        await expect(box.getByRole('heading', { level: 2 })).toHaveText(
            `Game over · Round 2 · winner: ${name[winner ?? '']}`
        )
        await expect(box.getByRole('button')).toHaveCount(0)

        // Taxes is the phase on show and Market Demands is struck through; no next round is
        // seated, so the strip has no "first".
        await expect(box.locator('li[aria-current="step"]')).toHaveText(['Taxes'])
        await expect(box.getByRole('list', { name: 'Sequence of play' }).locator('s')).toHaveText(
            'Market Demands'
        )
        await expect(box.getByRole('list', { name: 'Player Order' })).not.toContainText('first')

        const taxes = box.getByRole('group', { name: 'Taxes' })
        const lines = over?.taxes.lines ?? []
        expect(lines.length).toBeGreaterThan(2)
        await expect(taxes.getByRole('listitem')).toHaveCount(lines.length)
        for (const [index, line] of lines.entries()) {
            const row = taxes.getByRole('listitem').nth(index)
            await expect(row).toContainText(name[line.playerId] ?? '-')
            if (line.playerId === winner) {
                await expect(row).toContainText('$352 → $317 · $300+')
            } else {
                await expect(row).not.toContainText('→')
            }
        }

        const standings = box.getByRole('group', { name: 'Final Standings' })
        await expect(standings).toContainText('most cash')
        const rows = standings.getByRole('listitem')
        await expect(rows).toHaveCount(lines.length)
        for (const [index, standing] of (over?.standings ?? []).entries()) {
            await expect(rows.nth(index)).toContainText(
                new RegExp(
                    `^${standing.place}\\s*\\S\\s*${name[standing.playerId]}.*\\$${standing.cash}\\s*$`
                )
            )
        }
        const tag = rows.first().getByText('winner', { exact: true })
        await expect(tag).toBeVisible()
        await expect(standings.getByText('winner', { exact: true })).toHaveCount(1)
        // An ink outline, neither gold nor filled.
        expect(
            await tag.evaluate((element) => {
                const style = getComputedStyle(element)
                return [style.borderTopColor, style.backgroundColor]
            })
        ).toEqual(['rgb(35, 45, 54)', 'rgba(0, 0, 0, 0)'])
    })

    test('cash by round ends every player’s line on their final cash after taxes', async ({
        page
    }) => {
        await createGame(page)
        await endInRoundTwo(page, [289, 277, 352, 295, 120])
        const chart = gameOverBox(page).getByRole('group', { name: 'Cash by Round' })
        await expect(chart).toContainText('after taxes')
        await expect(
            chart.getByRole('img', { name: 'Cash after taxes, rounds 1 to 2' })
        ).toBeVisible()
        const drawn = await chart.evaluate((panel) => ({
            grid: [...panel.querySelectorAll('line.grid')].map((line) =>
                Number(line.getAttribute('y1'))
            ),
            lines: [...panel.querySelectorAll('polyline.line')].map((line) => ({
                playerId: line.getAttribute('data-player') ?? '',
                last: Number((line.getAttribute('points') ?? '').split(/[ ,]/).at(-1))
            }))
        }))
        const final = await page.evaluate(() =>
            Object.fromEntries(
                window.lwSession.gameState.players.map((player) => [player.playerId, player.cash])
            )
        )
        // The gridlines stand at $0, $100 and $200, which gives each cash its height.
        const [zero = 0, hundred = 0] = drawn.grid
        const heightOf = (cash: number) => zero + ((hundred - zero) * cash) / 100
        expect(drawn.lines).toHaveLength(Object.keys(final).length)
        for (const line of drawn.lines) {
            expect(Math.abs(line.last - heightOf(final[line.playerId] ?? -1))).toBeLessThan(0.2)
        }
        // The key: final cash in standings order.
        const standings = await page.evaluate(
            () => window.lwSession.gameOver?.standings.map((standing) => standing.cash) ?? []
        )
        await expect(
            chart.getByRole('list', { name: 'Final cash' }).getByRole('listitem')
        ).toHaveText(standings.map((cash) => new RegExp(`^\\S\\s*\\$${cash}$`)))
    })

    test('under the site’s colour-blind palette the game end draws the Pink seat white with a dark edge, never the Special kind’s sky blue', async ({
        page
    }) => {
        await createGame(page)
        await endInRoundTwo(page, [289, 277, 352, 295, 120])
        const pink = await page.evaluate(
            () =>
                window.lwSession.gameState.players.find(
                    (player) => window.lwSession.colors.getPlayerColor(player.playerId) === 'pink'
                )?.playerId
        )
        if (!pink) throw Error('No seat is Pink')
        const chart = gameOverBox(page).getByRole('group', { name: 'Cash by Round' })
        const line = chart.locator(`polyline.line[data-player="${pink}"]`)
        await expect(line).toHaveCSS('stroke', 'rgb(215, 112, 159)')

        await page.locator('#harness-options').click()
        await page.getByText('Colorblind palette').click()
        await expect(page.getByRole('checkbox', { name: 'Colorblind palette' })).toBeChecked()
        await expect(line).toHaveCSS('stroke', 'rgb(255, 255, 255)')
        // The white line runs on a dark casing, and its end dot is white edged in the same ink.
        await expect(chart.locator(`polyline.casing[data-player="${pink}"]`)).toHaveCSS(
            'stroke',
            'rgb(35, 45, 54)'
        )
        const end = chart.locator(`circle.end[data-player="${pink}"]`)
        await expect(end).toHaveCSS('fill', 'rgb(255, 255, 255)')
        await expect(end).toHaveCSS('stroke', 'rgb(35, 45, 54)')
        // Nothing in the box, chart or key, is the Special kind's sky blue.
        const skyBlue = await gameOverBox(page).evaluate(
            (box) =>
                [...box.querySelectorAll('*')].filter((element) => {
                    const style = getComputedStyle(element)
                    return [style.backgroundColor, style.stroke, style.fill].includes(
                        'rgb(86, 180, 233)'
                    )
                }).length
        )
        expect(skyBlue).toBe(0)

        await page.getByText('Colorblind palette').click()
        await expect(line).toHaveCSS('stroke', 'rgb(215, 112, 159)')
        await expect(chart.locator('polyline.casing')).toHaveCount(0)
    })

    test('tied winners are both tagged, share first place, and the band names them both', async ({
        page
    }) => {
        await createGame(page)
        await endInRoundTwo(page, [53, 359, 231, 360, 40])
        const [, second, , fourth] = await seats(page)
        const name = await names(page)
        const box = gameOverBox(page)
        // Tied winners are named in the same pattern, the viewer among them by name.
        await viewAsWaitingSeat(page)
        expect([second, fourth]).toContain(await page.evaluate(() => window.lwSession.myPlayerId))
        await expect(box.getByRole('heading', { level: 2 })).toHaveText(
            `Game over · Round 2 · tied winners: ${name[second ?? '']} and ${name[fourth ?? '']}`
        )
        const rows = box.getByRole('group', { name: 'Final Standings' }).getByRole('listitem')
        await expect(rows.nth(0)).toContainText(/^1\s*\S/)
        await expect(rows.nth(1)).toContainText(/^1\s*\S/)
        await expect(rows.nth(2)).toContainText(/^3\s*\S/)
        await expect(rows.nth(0)).toContainText(/\$324\s*tie\s*$/)
        await expect(rows.nth(1)).toContainText(/\$324\s*$/)
        await expect(rows.getByText('winner', { exact: true })).toHaveCount(2)
        await expect(rows.nth(0).getByText('winner', { exact: true })).toBeVisible()
        await expect(rows.nth(1).getByText('winner', { exact: true })).toBeVisible()
        await expect(rows.nth(0).getByText('tie', { exact: true })).toBeVisible()
    })

    test('a near miss tags the tax line under $300, and the game goes on', async ({ page }) => {
        await createGame(page)
        await setCash(page, [308, 40, 50, 60, 45])
        await passRound(page)
        expect(await page.evaluate(() => !!window.lwSession.gameState.result)).toBe(false)
        const [first] = await seats(page)
        const name = await names(page)
        const summary = summaryOf(page, 1)
        await expect(summary).toBeVisible()
        const taxes = summary.getByRole('group', { name: 'Taxes' })
        await expect(
            taxes.getByRole('listitem').filter({ hasText: name[first ?? ''] ?? '-' })
        ).toContainText('$308 → $278 · under $300')
        await expect(taxes.getByText(/ → /)).toHaveCount(1)
        await expect(summary.getByRole('button', { name: 'On to round 2' })).toBeVisible()
    })

    test('on a phone the game-over box stacks its panels and the chart fits its column with 12 px labels', async ({
        page
    }) => {
        await page.setViewportSize({ width: 390, height: 844 })
        await createGame(page)
        await endInRoundTwo(page, [289, 277, 352, 295, 120])
        await page
            .locator('.game-column')
            .evaluate((column) => column.scrollIntoView({ inline: 'end', block: 'start' }))
        const box = gameOverBox(page)
        await expect(box).toBeVisible()
        await expect
            .poll(() =>
                box.evaluate((element) => {
                    const frame = element.getBoundingClientRect()
                    const spilled = [...element.querySelectorAll('*')].some((child) => {
                        const rect = child.getBoundingClientRect()
                        return (
                            rect.width > 0 &&
                            (rect.right > frame.right + 0.5 || rect.left < frame.left - 0.5)
                        )
                    })
                    const sizes = [...element.querySelectorAll('svg text, .rounds span')].map(
                        (text) => parseFloat(getComputedStyle(text).fontSize)
                    )
                    return {
                        spilled,
                        page: document.documentElement.scrollWidth <= window.innerWidth,
                        labels: sizes.length,
                        smallest: Math.min(...sizes)
                    }
                })
            )
            .toEqual({ spilled: false, page: true, labels: 6, smallest: 12 })
        const tops = await box
            .getByRole('group')
            .evaluateAll((panels) => panels.map((panel) => panel.getBoundingClientRect().top))
        expect(tops).toEqual([...tops].sort((a, b) => a - b))
        expect(new Set(tops).size).toBe(3)
        await expect(box.getByRole('img', { name: /^Cash after taxes/ })).toBeVisible()
    })

    test('the game-over box stacks at 768 like a phone, side by side at 1280, stacked at 390', async ({
        page
    }) => {
        await createGame(page)
        await endInRoundTwo(page, [289, 352, 277, 295, 120])
        const box = gameOverBox(page)
        await expectFit(page, box, '.panels > .panel', { width: 1280, height: 900 }, false)
        await expectFit(page, box, '.panels > .panel', { width: 390, height: 844 }, true)
        await expectFit(page, box, '.panels > .panel', TABLET, true)
        await expect(box.getByRole('img', { name: /^Cash after taxes/ })).toBeVisible()
    })

    test('a player card shows each werk’s generation in a small square of its colour, with Tax Liability at the bottom right', async ({
        page
    }) => {
        await createGame(page)
        await playRound(page)
        const card = page
            .locator('.order-card')
            .filter({ has: page.locator('.werk') })
            .first()
        await expect(card).toBeVisible()
        // The card's werks in order, and the palette the viewer's kind colours come from.
        const { plants, palette } = await card.evaluate((element) => {
            const session = window.lwSession
            const name = element.querySelector('.band .name')?.textContent
            const seat = session.gameState.players.find(
                (player) => session.getPlayerName(player.playerId) === name
            )
            return {
                plants: seat?.plants.map((plant) => plant.locomotiveId) ?? [],
                palette: session.kindPalette
            }
        })
        const werks = await card.locator('.werk').evaluateAll((rows) =>
            rows.map((row) => {
                const square = row.querySelector('.generation')
                const box = square?.getBoundingClientRect()
                const style = square ? getComputedStyle(square) : undefined
                return {
                    strip: getComputedStyle(row).backgroundColor,
                    width: box?.width,
                    height: box?.height,
                    radius: style?.borderTopLeftRadius,
                    fill: style?.backgroundColor
                }
            })
        )
        expect(werks.length).toBeGreaterThan(0)
        expect(werks).toEqual(
            plants.map((plant) => ({
                strip: 'rgba(0, 0, 0, 0)',
                width: 28,
                height: 28,
                radius: '4px',
                fill: rgb(kindColor(plant, palette))
            }))
        )
        const cash = Number((await card.locator('.band .cash').textContent())?.slice(1))
        const footer = card.getByText(/^Tax Liability/)
        await expect(footer).toHaveText(`Tax Liability $${Math.floor(cash / 10)}`)
        const placed = await card.evaluate((element) => {
            const foot = [...element.children].at(-1)
            const range = document.createRange()
            if (foot) range.selectNodeContents(foot)
            const text = range.getBoundingClientRect()
            const frame = element.getBoundingClientRect()
            return { right: frame.right - text.right, bottom: frame.bottom - text.bottom }
        })
        expect(placed.right).toBeLessThan(16)
        expect(placed.bottom).toBeLessThan(10)
    })
})
