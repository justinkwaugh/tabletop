import { expect, test, type Locator, type Page } from '@playwright/test'
import { kindColor } from '../src/lib/utils/locomotives.js'
import {
    SEATS,
    DEVELOP_CONFIRM,
    FINISH_BUYING,
    createGame,
    settle,
    machineState,
    round,
    actingSeat
} from './harness.js'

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
    // The round shows in the bar's track (and on the book's stamp), the ended one in its summary.
    const track = page.getByRole('region', { name: 'Turn' })
    await createGame(page)
    await expect(track.getByText('Round 1', { exact: true })).toBeVisible()
    await playRound(page)
    await playRound(page)
    await expect(summaryOf(page, 2).getByText('Round 2', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'On to round 3' }).click()
    await expect(track.getByText('Round 3', { exact: true })).toBeVisible()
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
    await page.getByRole('button', { name: 'Undo' }).click()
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
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(autoSell).not.toBeChecked()
    await autoSell.check()
    await page.getByRole('button', { name: /^Sell ·/ }).click()
    await expect.poll(() => page.evaluate(() => window.lwSession.myPlayerId)).not.toBe(first)
    await expect(page.getByText('Selling everything automatically')).toHaveCount(1)
})

test('a locomotive is developed from its row on the board, after confirming in the bar', async ({
    page
}) => {
    await createGame(page)
    const bar = page.getByRole('region', { name: 'Turn' })
    const fast = page.getByRole('button', { name: /^Develop Fast I for \$\d+$/ })
    const confirm = bar.getByRole('button', { name: 'Develop Fast I · $8' })
    const choose = bar.getByRole('button', { name: 'Develop · choose one' })
    const preview = page.getByRole('img', { name: /the werk this development builds at Fast I$/ })
    await expect(bar.getByText('Develop a locomotive')).toBeVisible()
    await expect(page.getByRole('list', { name: 'Player Order' })).toContainText('now · you')
    await expect(choose).toBeDisabled()
    await expect(preview).toHaveCount(0)
    await fast.click()
    await expect(fast).toHaveAttribute('aria-pressed', 'true')
    await expect(confirm).toBeVisible()
    await expect(choose).toHaveCount(0)
    // The striped werk the development would build, in the viewer's own column.
    await expect(preview).toHaveCount(1)
    await expect(page.locator('#lw-row-fast-1 .seat.me .werk.striped')).toHaveCount(1)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(confirm).toHaveCount(0)
    await expect(choose).toBeDisabled()
    await expect(preview).toHaveCount(0)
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

test('Development names the cheapest locomotive out of reach with its shortfall, and puts Develop nothing beside the confirm', async ({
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
    const bar = page.getByRole('region', { name: 'Turn' })
    const lines = page.getByRole('button', { name: /^Develop .+ for \$\d+$/ })
    await expect(lines).toHaveCount(1)
    await expect(lines).toHaveAccessibleName('Develop Fast I for $8')
    // Only the cheapest locomotive out of reach says so, with what the player is short.
    const short = page.getByRole('note', { name: 'Freight I: $12, you have $10' })
    await expect(page.getByRole('note')).toHaveCount(1)
    await expect(short).toHaveText('$12 · $2 short')
    // The locomotive the player owns offers nothing.
    await expect(page.locator('#lw-row-passenger-1 .action')).toBeEmpty()
    await lines.click()
    const confirm = await bar.getByRole('button', { name: 'Develop Fast I · $8' }).boundingBox()
    const nothing = await bar.getByRole('button', { name: 'Develop nothing' }).boundingBox()
    expect(confirm?.height).toBe(nothing?.height)
    expect(confirm?.y).toBe(nothing?.y)
    expect((nothing?.x ?? 0) + (nothing?.width ?? 0)).toBeLessThan(confirm?.x ?? 0)

    // On a phone the note stays in its row, whole and on screen.
    await page.setViewportSize({ width: 390, height: 844 })
    await swipeToGame(page)
    await expect
        .poll(() =>
            short.evaluate((note) => {
                const { right } = note.getBoundingClientRect()
                return right <= window.innerWidth && note.scrollWidth <= note.clientWidth + 1
            })
        )
        .toBe(true)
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

// Every seat develops nothing, so the first seat buys with its starting cash.
async function toCapacity(page: Page) {
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
}

// The first seat develops Fast I and the rest nothing: it buys at $4 with Passenger I and Fast I.
async function toCapacityWithFast(page: Page) {
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
    await settle(page)
    await toCapacity(page)
}

test('Production Capacity buys with +1 and upgrades with ↑ then its target on the board, lists each press on the Invoice, and Undo takes one back, the werk picked to move from included', async ({
    page
}) => {
    await createGame(page)
    await toCapacityWithFast(page)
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
    const bar = page.getByRole('region', { name: 'Turn' })
    const lines = bar.getByRole('list', { name: 'Invoice' }).getByRole('listitem')
    const balance = bar.locator('.balance')
    const buyPassenger = page.getByRole('button', { name: 'Buy 1 Passenger I · $2' })
    const buyFast = page.getByRole('button', { name: 'Buy 1 Fast I · $4' })
    const up = page.getByRole('button', { name: 'Upgrade from Passenger I' })
    const stop = page.getByRole('button', { name: 'Stop upgrading from Passenger I' })
    const into = page.getByRole('button', { name: 'Upgrade 1 Passenger I to Fast I · $2' })

    await expect(bar.locator('.prompt')).toHaveText(/^Buy and upgrade units/)
    await expect(page.locator('li[aria-current="step"]')).toHaveText('Capacity')
    await expect(lines).toHaveCount(0)
    await expect(bar.getByRole('button', { name: 'Buy nothing' })).toBeVisible()
    await buyPassenger.click()
    await expect(lines).toHaveCount(1)
    await expect(lines.first()).toHaveAccessibleName('1 × Buy Passenger I · $2')
    await expect(balance).toHaveText(/Balance\s*\$2/)
    // The viewer's werk shows the planned units and the change; nothing is bought yet.
    await expect(
        page.getByRole('img', { name: /: 1 unit, 2 once bought at Passenger I$/ })
    ).toHaveText(/^2\s*\+1$/)
    await expect(buyFast).toBeDisabled()
    await expect(buyFast).toContainText('$4')
    await expect(bar.getByRole('button', { name: 'Done buying · $2' })).toBeVisible()
    expect(await plants()).toEqual(['passenger-1:1', 'fast-1:1'])
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(lines).toHaveCount(0)
    await expect(buyFast).toBeEnabled()

    // ↑ picks the werk a unit moves from; the rows it may move into offer their price, the rest give way.
    await buyPassenger.click()
    await up.click()
    await expect(bar.locator('.prompt')).toContainText('unit into')
    await expect(stop).toBeVisible()
    await expect(buyPassenger).toHaveCount(0)
    await stop.click()
    await expect(buyPassenger).toBeVisible()
    // Undo takes the pick back, and only the pick: the planned buy stays.
    await up.click()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(stop).toHaveCount(0)
    await expect(buyPassenger).toBeVisible()
    await expect(lines).toHaveCount(1)
    await up.click()
    await into.click()
    await expect(lines).toHaveCount(2)
    await expect(lines.nth(1)).toHaveAccessibleName('1 × Upgrade Passenger I → Fast I · $2')
    await expect(balance).toHaveText(/Balance\s*\$0/)
    for (const button of [buyPassenger, buyFast, up]) await expect(button).toBeDisabled()
    // The Invoice's tickets take no press; Undo takes a line back.
    await expect(bar.getByRole('list', { name: 'Invoice' }).getByRole('button')).toHaveCount(0)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(lines).toHaveCount(1)
    await expect(balance).toHaveText(/Balance\s*\$2/)
    await up.click()
    await into.click()
    await expect(lines).toHaveCount(2)

    await bar.getByRole('button', { name: 'Done buying · $4' }).click()
    await expect.poll(plants).toEqual(['passenger-1:1', 'fast-1:2'])
    expect(
        await page.evaluate(
            (playerId) => window.lwSession.gameState.getPlayerState(playerId ?? '').cash,
            me
        )
    ).toBe(cash - 4)
})

test('the bar stays one 62 px band at 1440 and 1280 with a buy and an upgrade planned, each Invoice chip on one line', async ({
    page
}) => {
    await createGame(page)
    await toCapacityWithFast(page)
    await page.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
    await page.getByRole('button', { name: 'Upgrade from Passenger I' }).click()
    await page.getByRole('button', { name: 'Upgrade 1 Passenger I to Fast I · $2' }).click()
    const bar = page.getByRole('region', { name: 'Turn' })
    const layout = () =>
        bar.evaluate((element) => {
            const chips = [...element.querySelectorAll<HTMLElement>('.chip')]
            // Laid-out lines, not drawn boxes: the tickets sit slightly askew.
            const middle = (part: Element) =>
                part instanceof HTMLElement ? part.offsetTop + part.offsetHeight / 2 : -9
            const row = (part: HTMLElement) => Math.round(middle(part))
            return {
                height: Math.round(element.getBoundingClientRect().height),
                spills: element.scrollWidth > element.clientWidth,
                chips: chips.length,
                chipRows: new Set(chips.map(row)).size,
                // Within a pixel: offsets are whole pixels.
                oneLine: chips.every((chip) => {
                    const middles = [...chip.children].map(middle)
                    return Math.max(...middles) - Math.min(...middles) <= 1
                })
            }
        })
    for (const width of [1440, 1280]) {
        await page.setViewportSize({ width, height: 900 })
        await expect
            .poll(layout)
            .toEqual({ height: 62, spills: false, chips: 2, chipRows: 1, oneLine: true })
    }
})

test('under Buy and Ship, a turn with nothing to sell after buying goes on to selling, and Done · pass ends it', async ({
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
    await toCapacity(page)
    const me = await page.evaluate(() => window.lwSession.myPlayerId)
    const cash = await page.evaluate(() => window.lwSession.myCash)
    const bar = page.getByRole('region', { name: 'Turn' })
    await expect(page.locator('li[aria-current="step"]')).toHaveText('Capacity & First Sale')
    await page.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
    await bar.getByRole('button', { name: 'Done, on to selling · $2' }).click()

    await expect(bar.locator('.prompt')).toContainText('Nothing you can sell this round')
    await expect(bar.locator('.prompt')).toContainText(`Balance $${cash - 2}`)
    await expect(page.locator('#lw-row-passenger-1 .action')).toHaveText('No open orders')
    await expect(bar.getByRole('checkbox')).toHaveCount(0)
    expect(await machineState(page)).toBe('ExpandingCapacity')
    expect(await page.evaluate(() => window.lwSession.myPlayerId)).toBe(me)

    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(
        bar.getByRole('list', { name: 'Invoice' }).getByRole('listitem')
    ).toHaveAccessibleName('1 × Buy Passenger I · $2')
    await bar.getByRole('button', { name: 'Done, on to selling · $2' }).click()
    await bar.getByRole('button', { name: 'Done · pass' }).click()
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

test('under Buy and Ship, a turn gone on to selling with nothing to sell keeps the planned units on the board, without the buy buttons', async ({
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
    await toCapacity(page)
    const bar = page.getByRole('region', { name: 'Turn' })
    const me = await page.evaluate(() => window.lwSession.myPlayerId ?? '')
    const werk = page.locator(`#lw-works-${me}-passenger-1`)
    await page.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
    await expect(werk).toHaveAccessibleName(/: 1 unit, 2 once bought at Passenger I$/)
    await bar.getByRole('button', { name: 'Done, on to selling · $2' }).click()

    await expect(bar.getByRole('button', { name: 'Done · pass' })).toBeVisible()
    await expect(werk).toHaveAccessibleName(/: 1 unit, 2 once bought at Passenger I$/)
    await expect(werk).toHaveClass(/\bring\b/)
    await expect(werk).toContainText('2')
    await expect(page.getByRole('button', { name: 'Buy 1 Passenger I · $2' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Upgrade from Passenger I' })).toHaveCount(0)
    await expect(page.locator('#lw-row-passenger-1 .action')).toHaveText('No open orders')
})

// The phone's game column brought into view, as a player would swipe to it.
function swipeToGame(page: Page) {
    return page
        .locator('.game-column')
        .evaluate((column) => column.scrollIntoView({ inline: 'end', block: 'start' }))
}

// Whether the bar sits whole on screen on top of the game column, above the board, with no
// sideways scroll.
function barOnTop(bar: Locator) {
    return bar.evaluate((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect()
        const column = element.closest('.table-column')?.getBoundingClientRect()
        const board = document.querySelector('.board')?.getBoundingClientRect()
        return {
            fits: left >= -0.5 && right <= window.innerWidth + 0.5,
            page: document.documentElement.scrollWidth <= window.innerWidth,
            top:
                column !== undefined &&
                board !== undefined &&
                top - column.top <= 12 &&
                bottom <= board.top + 0.5
        }
    })
}

// The buttons whose text runs out of them.
function clipped(buttons: Locator) {
    return buttons.evaluateAll((controls) =>
        controls
            .filter((control) =>
                [...control.querySelectorAll('span')].some(
                    (part) =>
                        part.getBoundingClientRect().right > control.getBoundingClientRect().right
                )
            )
            .map((control) => control.getAttribute('aria-label') ?? control.textContent)
    )
}

test('the bar keeps its height on desktop as the plan grows, and on a phone sits on top with 44 px controls over 34 px row buttons', async ({
    page
}) => {
    await createGame(page)
    await toCapacity(page)
    const bar = page.getByRole('region', { name: 'Turn' })
    const buy = page.getByRole('button', { name: 'Buy 1 Passenger I · $2' })
    expect((await bar.boundingBox())?.height).toBe(62)
    for (let press = 0; press < 3; press++) {
        await buy.click()
        expect((await bar.boundingBox())?.height).toBe(62)
    }

    await page.setViewportSize({ width: 390, height: 844 })
    await swipeToGame(page)
    await expect.poll(() => barOnTop(bar)).toEqual({ fits: true, page: true, top: true })
    const heights = await bar
        .locator('.buttons button')
        .evaluateAll((controls) =>
            controls.map((control) => control.getBoundingClientRect().height)
        )
    expect(heights).toHaveLength(2)
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44)
    await expect(bar.getByRole('button', { name: 'Done buying · $6' })).toBeVisible()
    const rowButtons = page.locator('#lw-row-passenger-1 button')
    const rowHeights = await rowButtons.evaluateAll((controls) =>
        controls.map((control) => control.getBoundingClientRect().height)
    )
    // `+1` only: the viewer has no newer werk to move a unit into.
    expect(rowHeights).toEqual([34])
    expect(await clipped(page.locator('.board button'))).toEqual([])
    expect(await clipped(bar.getByRole('button'))).toEqual([])
})

test('Development on a phone keeps the bar on top, Develop nothing beside a wider 44 px confirm', async ({
    page
}) => {
    await createGame(page)
    await page.setViewportSize({ width: 390, height: 844 })
    const bar = page.getByRole('region', { name: 'Turn' })
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    // Playwright's press may scroll the column sideways to reach the row, so it is brought back.
    await swipeToGame(page)
    await expect.poll(() => barOnTop(bar)).toEqual({ fits: true, page: true, top: true })
    const heights = await bar
        .locator('.buttons button')
        .evaluateAll((controls) =>
            controls.map((control) => control.getBoundingClientRect().height)
        )
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44)
    const confirm = await bar.getByRole('button', { name: DEVELOP_CONFIRM }).boundingBox()
    const nothing = await bar.getByRole('button', { name: 'Develop nothing' }).boundingBox()
    expect(confirm?.y).toBe(nothing?.y)
    expect(confirm?.width ?? 0).toBeGreaterThan(nothing?.width ?? 0)
    expect(await clipped(bar.getByRole('button'))).toEqual([])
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

// The board's werks columns: each player's column on a locomotive row, read from the seat cell
// its werk sits in.
function werkColumns(page: Page, locomotiveId: string) {
    return page.evaluate((locomotiveId) => {
        const columns: Record<string, number> = {}
        for (const werk of document.querySelectorAll(`[id^="lw-works-"][id$="-${locomotiveId}"]`)) {
            const playerId = werk.id.slice('lw-works-'.length, -locomotiveId.length - 1)
            const seat = werk.closest('.seat')
            if (!seat?.parentElement) continue
            columns[playerId] = [...seat.parentElement.children].indexOf(seat)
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
    await expect(
        page.getByRole('region', { name: 'Turn' }).getByText('Round 2', { exact: true })
    ).toBeVisible()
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
    await expect(
        page.getByRole('region', { name: 'Turn' }).getByText('Round 2', { exact: true })
    ).toBeVisible()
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
    expect(Object.keys(columns).length).toBeGreaterThan(1)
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
    await expect(page.locator('li[aria-current="step"]')).toHaveText('Develop')
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    await expect(page.locator('li[aria-current="step"]')).toHaveText('Capacity')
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
    // Every seat develops what it can, so each has a werk on the board.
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
    const werks = page.locator(`[id^="lw-works-${pink.id}-"]`)
    const skyBlueSeats = () =>
        page.evaluate(
            () =>
                [...document.querySelectorAll('.order-card .band')].filter(
                    (element) => getComputedStyle(element).backgroundColor === 'rgb(86, 180, 233)'
                ).length +
                [...document.querySelectorAll('[id^="lw-works-"]')].filter(
                    (element) => getComputedStyle(element).backgroundColor === 'rgb(86, 180, 233)'
                ).length
        )
    await expect(band).toHaveCSS('background-color', 'rgb(215, 112, 159)')
    await expect(werks.first()).toHaveCSS('background-color', 'rgb(215, 112, 159)')

    await page.locator('#harness-options').click()
    await page.getByText('Colorblind palette').click()
    await expect(page.getByRole('checkbox', { name: 'Colorblind palette' })).toBeChecked()
    await expect(band).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await expect(band).toHaveCSS('color', 'rgb(35, 45, 54)')
    await expect(band).toHaveCSS('box-shadow', /rgb\(35, 45, 54\)/)
    await expect(werks.first()).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await expect(werks.first()).toHaveCSS(
        'box-shadow',
        /^rgb\(35, 45, 54\) 0px 0px 0px 1\.5px inset/
    )
    expect(await skyBlueSeats()).toBe(0)

    await page.getByText('Colorblind palette').click()
    await expect(band).toHaveCSS('background-color', 'rgb(215, 112, 159)')
    await expect(werks.first()).toHaveCSS('background-color', 'rgb(215, 112, 159)')
})

test('takes no press while a turn saves, and the confirm reads Saving… without moving', async ({
    page
}) => {
    await createGame(page, ['Buy and Ship'])
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    const bar = page.getByRole('region', { name: 'Turn' })
    const confirm = bar.locator('button.confirm')
    const sale = page.getByRole('button', { name: /^Hold back / }).first()
    const undo = page.getByRole('button', { name: 'Undo' })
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
    await expect(bar.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    await expect(undo).toBeDisabled()
    await expect(sale).toBeDisabled()
    await expect(autoSell).toBeDisabled()
    const saving = await confirm.boundingBox()
    const before = await choice()

    await sale.click({ force: true })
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
    await expect(bar.getByRole('button', { name: /^Sell · \+\$\d+$/ })).toBeEnabled()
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

// The bar, the Bill of Sale's lines in it, and the Player Order on the board.
function selling(page: Page) {
    const bar = page.getByRole('region', { name: 'Turn' })
    return {
        bar,
        bill: bar.getByRole('list', { name: 'Bill of Sale' }).getByRole('listitem'),
        seats: page.getByRole('list', { name: 'Player Order' }).getByRole('listitem')
    }
}

// A row's orders strip, named with the die a planned sale goes to.
function ordersOf(page: Page, locomotiveId: string) {
    return page.locator(`#lw-row-${locomotiveId}`).getByRole('img', { name: / orders: / })
}

// In hotseat play the table can be viewed as the first seat that is not on the clock.
async function viewAsWaitingSeat(page: Page) {
    await page.evaluate(() => window.lwSession.setViewingAsNonActivePlayer(true))
    await expect.poll(() => page.evaluate(() => window.lwSession.myLiveTurn)).toBe(false)
}

test('a selling turn plans every sale on its row; Hold takes one back, and the Bill of Sale follows', async ({
    page
}) => {
    await startSelling(page)
    const { bar, bill } = selling(page)
    const passenger = page.getByRole('button', {
        name: 'Hold back Passenger I, now selling 1: fills the 1, for $1'
    })
    const fast = page.getByRole('button', {
        name: 'Hold back Fast I, now selling 2: 4 → 2, for $4'
    })
    const held = page.getByRole('button', { name: 'Sell Passenger I, now held back' })
    // The matching 1 takes Passenger I's sale, not the highest die, as the engine plans it.
    await expect(passenger).toHaveText(/^Sell 1\s*\+\$1$/)
    await expect(fast).toHaveText(/^Sell 2\s*\+\$4$/)
    await expect(ordersOf(page, 'passenger-1')).toHaveAccessibleName(
        /, sells to the 1, which fills$/
    )
    await expect(ordersOf(page, 'fast-1')).toHaveAccessibleName(
        /, sells to the 4, which drops to 2$/
    )
    await expect(bill).toHaveCount(2)
    await expect(bill.nth(0)).toHaveAccessibleName('Passenger I · 1 sold · +$1')
    await expect(bill.nth(1)).toHaveAccessibleName('Fast I · 2 sold · +$4')
    await expect(bar.getByRole('button', { name: 'Sell · +$5' })).toBeVisible()

    await passenger.click()
    await expect(held).toHaveText(/^Hold\s*\+\$1$/)
    await expect(held).toHaveAttribute('aria-pressed', 'false')
    await expect(bill.nth(0)).toHaveAccessibleName('Passenger I · held')
    await expect(ordersOf(page, 'passenger-1')).not.toHaveAccessibleName(/sells to/)
    await expect(bar.getByRole('button', { name: 'Sell · +$4' })).toBeVisible()

    await held.click()
    await expect(passenger).toBeVisible()
    await expect(bill.nth(0)).toHaveAccessibleName('Passenger I · 1 sold · +$1')
    await expect(bar.getByRole('button', { name: 'Sell · +$5' })).toBeVisible()

    // The Bill of Sale's tickets take no press: a sale is held from its row.
    await expect(bar.getByRole('list', { name: 'Bill of Sale' }).getByRole('button')).toHaveCount(0)
    await passenger.click()
    await expect(held).toBeVisible()
    await expect(bar.getByRole('button', { name: 'Sell · +$4' })).toBeVisible()

    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(passenger).toBeVisible()
    await expect(bill.nth(0)).toHaveAccessibleName('Passenger I · 1 sold · +$1')
    await expect(bar.getByRole('button', { name: 'Sell · +$5' })).toBeVisible()
})

test('a sale of more units than the die fills it and keeps the rest, and holding everything passes', async ({
    page
}) => {
    await startSelling(page)
    await sell(page)
    expect((await actingSeat(page)).first).toBe(true)
    const { bar, bill } = selling(page)
    const passenger = page.getByRole('button', { name: /^Hold back Passenger I/ })
    await expect(passenger).toHaveAccessibleName(/^Hold back Passenger I, now selling 5: fills/)
    await expect(ordersOf(page, 'passenger-1')).toHaveAccessibleName(
        /, sells to the 5, which fills$/
    )
    // Six units, five of them sold: one is kept.
    await expect(
        page.getByRole('img', { name: /: 6 units, selling 5 at Passenger I$/ })
    ).toHaveText(/^6\s*5 sold$/)
    await expect(bill).toHaveCount(1)
    await expect(bill.first()).toHaveAccessibleName('Passenger I · 5 sold · +$5')

    await passenger.click()
    await expect(bill.first()).toHaveAccessibleName('Passenger I · held')
    await expect(bar.getByRole('button', { name: /^Sell · / })).toHaveCount(0)
    await bar.getByRole('button', { name: 'Hold everything · pass' }).click()
    await settle(page)
    expect((await actingSeat(page)).name).toBe('Tovah')
    const lastShip = await page.evaluate(() => {
        const ship = window.lwSession.actions.findLast((action) => action.type === 'Ship')
        return ship && 'locomotiveIds' in ship ? ship.locomotiveIds : undefined
    })
    expect(lastShip).toEqual([])
})

test('with nothing left to sell, the bar says the turn is passed and the rows say why, while another seat sells', async ({
    page
}) => {
    await startSelling(page)
    await sell(page)
    const seller = await firstSeatName(page)
    await viewAsWaitingSeat(page)
    expect(await page.evaluate(() => window.lwSession.myPlayer?.name)).toBe('Rhys')
    const { bar, seats } = selling(page)
    await expect(bar.locator('.prompt')).toHaveText(`${seller} is selling`)
    await expect(bar).toContainText('Nothing you can sell: your turn is passed')
    await expect(page.locator('#lw-row-passenger-1 .action')).toHaveText('All sold')
    await expect(page.locator('#lw-row-fast-1 .action')).toHaveText('All sold')
    await expect(page.locator('.board button')).toHaveCount(0)
    await expect(bar.getByRole('checkbox')).toHaveCount(0)
    await expect(seats.first()).toHaveAccessibleName('Rhys, sold · you')
})

test('with automatic selling on, another seat’s turn shows on the board what sells on yours', async ({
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
    const { bar } = selling(page)
    await expect(bar.locator('.prompt')).toHaveText('Tovah is selling')
    await expect(bar).toContainText('Yours sells automatically on your turn · +$1')
    await expect(ordersOf(page, 'passenger-1')).toHaveAccessibleName(
        /, sells to the 3, which drops to 2$/
    )
    await expect(page.getByRole('img', { name: /, selling 1 at Passenger I$/ })).toHaveCount(1)
    // Nothing to press: the choice is changed on the viewer's own turn.
    await expect(page.locator('.board button')).toHaveCount(0)
    await expect(bar.getByRole('checkbox')).toHaveCount(0)
    expect(await page.evaluate(() => window.lwSession.myAutoShip)).toBe(true)
})

test('the Player Order on the board marks sold, now, next, passed and passes, with no selling-round number', async ({
    page
}) => {
    await startSelling(page)
    const first = await firstSeatName(page)
    await sell(page)
    await page.getByRole('checkbox', { name: /^Sell everything automatically/ }).check()
    await sell(page)
    const { bar, seats } = selling(page)
    await expectSeats(seats, ['Rhys, sold', `${first}, sold`, 'Tovah, now · you', 'Ann, next'])
    // Tovah holds Fast I for the second selling round and Ann sells; the first seat's last unit
    // is then sold for it automatically.
    await page.getByRole('button', { name: /^Hold back Fast I/ }).click()
    await sell(page)
    await sell(page)
    expect(await page.evaluate(() => window.lwSession.gameState.sellingRound?.number)).toBe(2)
    expect((await actingSeat(page)).name).toBe('Tovah')
    await expectSeats(seats, ['Rhys, passed', `${first}, sold`, 'Tovah, now · you', 'Ann, passes'])
    await expect(bar.locator('li[aria-current="step"]')).toHaveText('Production')
    await expect(bar).not.toContainText(/selling round/i)
    await expect(
        page.getByRole('button', { name: /^Hold back Fast I, now selling 2: fills/ })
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

test('the bar keeps its height while selling on desktop, and on a phone sits on top with 44 px controls over 34 px sale buttons', async ({
    page
}) => {
    await startSelling(page)
    const { bar } = selling(page)
    expect((await bar.boundingBox())?.height).toBe(62)
    await page.getByRole('button', { name: /^Hold back Passenger I/ }).click()
    expect((await bar.boundingBox())?.height).toBe(62)
    await page.getByRole('button', { name: 'Undo' }).click()

    // A phone opens on the game column, as the table's sideways pages do when they mount.
    await page.setViewportSize({ width: 390, height: 844 })
    await swipeToGame(page)
    await expect.poll(() => barOnTop(bar)).toEqual({ fits: true, page: true, top: true })
    await expect(bar.getByRole('button', { name: 'Sell · +$5' })).toBeVisible()
    const heights = await bar
        .locator('.buttons button')
        .evaluateAll((controls) =>
            controls.map((control) => control.getBoundingClientRect().height)
        )
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44)
    const sales = await page
        .getByRole('button', { name: /^Hold back / })
        .evaluateAll((controls) =>
            controls.map((control) => control.getBoundingClientRect().height)
        )
    expect(sales).toHaveLength(2)
    expect(new Set(sales)).toEqual(new Set([34]))
    expect(await clipped(page.locator('.board button'))).toEqual([])
    expect(await clipped(bar.getByRole('button'))).toEqual([])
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

// Between turns: the bar's line naming who acts, its standing note for the viewer, and the Player
// Order on the board.
function between(page: Page) {
    const bar = page.getByRole('region', { name: 'Turn' })
    return {
        bar,
        prompt: bar.locator('.prompt'),
        standing: bar.locator('.standing'),
        seats: page.getByRole('list', { name: 'Player Order' }).getByRole('listitem')
    }
}

test('while others develop and buy, the bar names who acts and where the viewer stands, and the Player Order marks what each seat did', async ({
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
    const { bar, prompt, standing, seats } = between(page)
    await expect(prompt).toHaveText('Ann is developing')
    await expect(standing).toHaveText('Your turn is next')
    await expect(page.locator('.board button')).toHaveCount(0)
    await expect(bar.getByRole('button', { name: /^Develop/ })).toHaveCount(0)
    await expectSeats(seats, [
        'Rhys, developed',
        'Tovah, skipped',
        'Ann, now',
        `${host}, next · you`
    ])
    expect((await bar.boundingBox())?.height).toBe(62)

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
    await expect(prompt).toHaveText('Ann is buying and upgrading')
    await expect(standing).toHaveText('Your turn is next')
    await expect(page.locator('.board button')).toHaveCount(0)
    await expectSeats(seats, ['Rhys, bought', 'Tovah, passed', 'Ann, now', `${host}, next · you`])
    expect((await bar.boundingBox())?.height).toBe(62)
})

test('under Buy and Ship the bar names the seller and the Player Order marks who has sold', async ({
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
    const { prompt, standing, seats } = between(page)
    await expect(prompt).toHaveText('Ann is selling')
    await expect(standing).toHaveText('Your turn is next')
    await expect(page.locator('.board button')).toHaveCount(0)
    await expectSeats(seats, ['Rhys, sold', 'Ann, now', `${host}, next · you`, 'Tovah, 4'])
})

test('between turns on a phone the bar sits on top naming who acts, over the turn-order strip', async ({
    page
}) => {
    await createGame(page)
    await setSeats(page, ['Rhys', 'Tovah', 'Ann', ''], { Rhys: 12, Tovah: 1, Ann: 9, '': 12 })
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
    await settle(page)
    await viewAsWaitingSeat(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await swipeToGame(page)
    const { bar, prompt, standing, seats } = between(page)
    await expect.poll(() => barOnTop(bar)).toEqual({ fits: true, page: true, top: true })
    await expect(prompt).toHaveText('Ann is developing')
    await expect(standing).toBeVisible()
    await expect(seats).toHaveCount(4)
    await expect(seats.nth(2)).toHaveAccessibleName('Ann, now')
    const strip = await page
        .getByRole('list', { name: 'Player Order' })
        .evaluate((element) => element.getBoundingClientRect())
    expect(strip.right).toBeLessThanOrEqual(390)
    const barBox = await bar.boundingBox()
    expect(strip.top).toBeGreaterThanOrEqual((barBox?.y ?? 0) + (barBox?.height ?? 0))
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

// How the bar and the board sit in the game column: the parts of the bar that cut their content
// off (a part narrower than its content, not drawn with an ellipsis), whether the bar and the
// board stay inside the column, and whether the page scrolls sideways.
function tableFit(page: Page) {
    return page.locator('.table-column').evaluate((column) => {
        const frame = column.getBoundingClientRect()
        const within = (element: Element | null) => {
            const rect = element?.getBoundingClientRect()
            return (
                rect !== undefined &&
                rect.left >= frame.left - 0.5 &&
                rect.right <= frame.right + 0.5
            )
        }
        const bar = column.querySelector('.bar')
        return {
            cramped: [...(bar?.querySelectorAll('*') ?? [])]
                .filter((part) => {
                    const style = getComputedStyle(part)
                    return (
                        part.scrollWidth > part.clientWidth + 1 &&
                        style.overflowX !== 'visible' &&
                        style.textOverflow !== 'ellipsis'
                    )
                })
                .map(
                    (part) =>
                        `${part.className.toString().split(' ')[0]} “${part.textContent?.trim()}” ${part.scrollWidth} > ${part.clientWidth}`
                ),
            bar: within(bar),
            board: within(column.querySelector('.board')),
            page: document.documentElement.scrollWidth <= window.innerWidth
        }
    })
}

// Lays the page out at each width and checks the bar and the board fit there. A phone opens on
// the game column, as the table's sideways pages do when they mount.
async function expectTableFits(page: Page) {
    for (const size of [{ width: 1280, height: 900 }, { width: 390, height: 844 }, TABLET]) {
        await page.setViewportSize(size)
        if (size.width < 640) await swipeToGame(page)
        await expect
            .poll(() => tableFit(page))
            .toEqual({ cramped: [], bar: true, board: true, page: true })
    }
}

test.describe('the bar and the board fit the game column at 1280, 390 and a tablet’s 768, the confirm whole and pressable', () => {
    test('Development', async ({ page }) => {
        await createGame(page)
        const bar = page.getByRole('region', { name: 'Turn' })
        await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
        const confirm = bar.getByRole('button', { name: DEVELOP_CONFIRM })
        await expectTableFits(page)
        await expectPressable(confirm)
        const seat = await activeSeat(page)
        await confirm.click()
        await settle(page)
        expect(await activeSeat(page)).not.toBe(seat)
    })

    test('Production Capacity, its Invoice whole, and the press finishes buying', async ({
        page
    }) => {
        await createGame(page)
        await toCapacityWithFast(page)
        const bar = page.getByRole('region', { name: 'Turn' })
        await page.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
        await page.getByRole('button', { name: 'Upgrade from Passenger I' }).click()
        await page.getByRole('button', { name: 'Upgrade 1 Passenger I to Fast I · $2' }).click()
        const confirm = bar.getByRole('button', { name: 'Done buying · $4' })
        await expectTableFits(page)
        const lines = bar.getByRole('list', { name: 'Invoice' }).getByRole('listitem')
        await expect(lines).toHaveCount(2)
        for (const line of await lines.all()) await expect(line).toBeInViewport({ ratio: 1 })
        await expectPressable(confirm)
        const seat = await activeSeat(page)
        await confirm.click()
        await settle(page)
        expect(await activeSeat(page)).not.toBe(seat)
    })

    test('the first sale under Buy and Ship', async ({ page }) => {
        await createGame(page, ['Buy and Ship'])
        await toCapacity(page)
        const bar = page.getByRole('region', { name: 'Turn' })
        await page.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
        await bar.getByRole('button', { name: 'Done, on to selling · $2' }).click()
        const confirm = bar.getByRole('button', { name: /^Sell · / })
        await expect(confirm).toBeVisible()
        await expectTableFits(page)
        await expectPressable(confirm)
        const seat = await activeSeat(page)
        await confirm.click()
        await settle(page)
        expect(await activeSeat(page)).not.toBe(seat)
    })

    test('a selling turn', async ({ page }) => {
        await startSelling(page)
        const confirm = page.getByRole('region', { name: 'Turn' }).getByRole('button', {
            name: /^Sell · /
        })
        await expectTableFits(page)
        await expectPressable(confirm)
        const seat = await activeSeat(page)
        await confirm.click()
        await settle(page)
        expect(await activeSeat(page)).not.toBe(seat)
    })

    test('another seat’s turn', async ({ page }) => {
        await createGame(page)
        await setSeats(page, ['Rhys', 'Tovah', 'Ann', ''], { Rhys: 12, Tovah: 1, Ann: 9, '': 12 })
        await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
        await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
        await settle(page)
        await viewAsWaitingSeat(page)
        await expect(between(page).prompt).toHaveText('Ann is developing')
        await expectTableFits(page)
    })
})

test.describe('the round-end summary stacks by the action panel’s width, so a tablet sees it whole', () => {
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
})

function undoReason(page: Page) {
    return page.locator('.undo .why')
}

test('Undo greys with · die rolled once a Develop has rolled, and is live again after a press', async ({
    page
}) => {
    await createGame(page)
    // Rhys develops Fast I, rolling Freight I's die; nobody else can afford a development.
    await setSeats(page, ['Rhys', '', 'Tovah', 'Ann'], { Rhys: 12, '': 1, Tovah: 1, Ann: 1 })
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
    await settle(page)
    expect(await machineState(page)).toBe('ExpandingCapacity')
    const undo = page.getByRole('button', { name: 'Undo' })
    await expect(undo).toBeDisabled()
    await expect(undoReason(page)).toHaveText('· die rolled')

    await page.getByRole('button', { name: 'Buy 1 Passenger I · $2' }).click()
    await expect(undo).toBeEnabled()
    await expect(undoReason(page)).toHaveCount(0)
    await undo.click()
    await expect(undo).toBeDisabled()
    await expect(undoReason(page)).toHaveText('· die rolled')
})

test('on a phone the prompt stays whole while Undo reads · die rolled, on the line under it', async ({
    page
}) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await page.getByRole('button', { name: DEVELOP_CONFIRM }).click()
    await settle(page)
    expect(await machineState(page)).toBe('Developing')
    await expect(undoReason(page)).toHaveText('· die rolled')
    const bar = page.getByRole('region', { name: 'Turn' })
    const prompt = bar.locator('.prompt')
    await expect(prompt).toHaveText(/^Develop a locomotive/)
    expect(await prompt.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
        true
    )
    const undo = bar.getByRole('button', { name: 'Undo' })
    await expect(undo).toBeVisible()
    const promptBox = await prompt.boundingBox()
    const undoBox = await undo.boundingBox()
    expect(undoBox?.y ?? 0).toBeGreaterThanOrEqual((promptBox?.y ?? 0) + (promptBox?.height ?? 0))
})

test('on a phone the Capacity prompt reads Buy and upgrade, whole, beside the cash', async ({
    page
}) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await createGame(page)
    await toCapacity(page)
    const bar = page.getByRole('region', { name: 'Turn' })
    const prompt = bar.locator('.prompt')
    expect(await prompt.innerText()).toBe('Buy and upgrade')
    expect(await prompt.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
        true
    )
    await expect(bar.locator('.cash')).toBeVisible()
    await expect(bar.locator('.cash')).toHaveText(/^you have \$\d+$/)
})

test('Undo greys with · new round once Market Demands have rolled, the summary in its place until the press', async ({
    page
}) => {
    await createGame(page)
    await playRound(page)
    expect(
        await page.evaluate(
            () => window.lwSession.actions.findLast((action) => action.revealsInfo)?.type ?? 'none'
        )
    ).toBe('AdjustMarket')
    const undo = page.getByRole('button', { name: 'Undo' })
    await expect(summaryOf(page, 1)).toBeVisible()
    await expect(undo).toHaveCount(0)
    await page.getByRole('button', { name: /^On to round \d+$/ }).click()
    await expect(undo).toBeDisabled()
    await expect(undoReason(page)).toHaveText('· new round')
})

test('Undo greys with · others played for a seat whose move another seat has played after', async ({
    page
}) => {
    await createGame(page)
    const undo = page.getByRole('button', { name: 'Undo' })
    await expect(undo).toHaveCount(0)
    // Rhys, the first seat and Tovah develop nothing; Ann is developing.
    while ((await actingSeat(page)).name !== 'Ann') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    expect((await actingSeat(page)).name).toBe('Ann')
    await expect(undo).toBeEnabled()
    await viewAsWaitingSeat(page)
    await expect(between(page).prompt).toHaveText('Ann is developing')
    await expect(undo).toBeDisabled()
    await expect(undoReason(page)).toHaveText('· others played')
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
