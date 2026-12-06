import { expect, test, type Locator, type Page } from '@playwright/test'
import type { LwGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        lwSession: LwGameSession
    }
}

const SEATS = ['Dana', 'Rhys', 'Ann', 'Tovah', 'Imre']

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
                    await page.getByRole('button', { name: /^Develop · / }).click()
                } else {
                    await page.getByRole('button', { name: 'Develop nothing' }).click()
                }
                break
            }
            case 'ExpandingCapacity': {
                const add = page.getByRole('button', { name: /^Add a unit/ }).first()
                if (await add.isEnabled()) {
                    await add.click()
                } else {
                    await page.getByRole('button', { name: /^Done/ }).click()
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
    await page.getByRole('button', { name: 'Done, on to selling' }).click()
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
    await page.getByRole('button', { name: 'Done, on to selling' }).click()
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
            .getByRole('button', { name: state === 'Developing' ? 'Develop nothing' : /^Done/ })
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
    const fast = page.getByRole('button', { name: /^Develop Fast I for \$\d+$/ })
    const confirm = page.getByRole('button', { name: /^Develop · / })
    await fast.click()
    await expect(confirm).toBeVisible()
    await page.getByRole('button', { name: 'UNDO' }).click()
    await expect(confirm).toHaveCount(0)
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

test('the action panel plans units until Done buying, and Undo takes back a press', async ({
    page
}) => {
    await createGame(page)
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await page.getByRole('button', { name: /^Develop · / }).click()
    await settle(page)
    while ((await machineState(page)) === 'Developing') {
        await page.getByRole('button', { name: 'Develop nothing' }).click()
        await settle(page)
    }
    const me = await page.evaluate(() => window.lwSession.myPlayerId)
    const cash = await page.evaluate(() => window.lwSession.myCash)
    const plants = () =>
        page.evaluate(
            (playerId) =>
                window.lwSession.gameState
                    .getPlayerState(playerId ?? '')
                    .plants.map((plant) => `${plant.locomotiveId}:${plant.units}`),
            me
        )
    const werks = page.getByRole('list', { name: 'Your werks' })
    const werk = (name: string) =>
        werks.getByRole('listitem').filter({
            has: page.getByRole('button', { name: new RegExp(`^Add a unit to ${name} for`) })
        })
    const passenger = werk('Passenger I')
    const fast = werk('Fast I')
    const add = page.getByRole('button', { name: 'Add a unit to Passenger I for $2' })
    const upgrade = page.getByRole('button', {
        name: 'Upgrade a unit of Passenger I to Fast I for $2'
    })

    await expect(passenger).toContainText('1 unit')
    await expect(page.getByRole('button', { name: /^Buy or upgrade units/ })).toHaveCount(0)
    await add.click()
    await expect(passenger).toContainText('2 units')
    await expect(passenger).toContainText('was 1')
    await expect(page.getByText('$2 planned')).toBeVisible()
    expect(await plants()).toEqual(['passenger-1:1', 'fast-1:1'])
    await page.getByRole('button', { name: 'UNDO' }).click()
    await expect(passenger).not.toContainText('was 1')

    await add.click()
    await upgrade.click()
    await expect(passenger).toContainText('1 unit')
    await expect(fast).toContainText('2 units')
    await page.getByRole('button', { name: 'Done buying · $4' }).click()
    await expect.poll(plants).toEqual(['passenger-1:1', 'fast-1:2'])
    expect(
        await page.evaluate(
            (playerId) => window.lwSession.gameState.getPlayerState(playerId ?? '').cash,
            me
        )
    ).toBe(cash - 4)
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
    await expect(page.getByRole('button', { name: /^(Develop nothing|Done buying)/ })).toBeVisible()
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
    await expect(page.getByRole('button', { name: /^(Develop nothing|Done buying)/ })).toBeVisible()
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

test('the colour-blind setting adds a shape to each kind', async ({ page }) => {
    await createGame(page)
    const shapes = page.locator('#lw-row-passenger-1 .kind-shape')
    await expect(shapes).toHaveCount(0)
    await page.getByRole('checkbox', { name: 'Colour-blind colours and shapes' }).check()
    await expect(shapes).toHaveCount(2)
    await expect(page.getByText('Tax at this cash').first()).toBeVisible()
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
    await page.getByRole('button', { name: 'Done, on to selling' }).click()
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
    const note = page.getByText(/cannot be undone/)
    const confirm = page.getByRole('button', { name: /^Develop · / })
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await expect(note).toHaveText(
        'Developing it opens a werk with one unit and rolls the die for Freight I, so it cannot be undone.'
    )
    await confirm.click()
    await settle(page)
    await page.getByRole('button', { name: /^Develop Fast I for/ }).click()
    await expect(confirm).toBeVisible()
    await expect(note).toHaveCount(0)
    await page.getByRole('button', { name: /^Develop Freight I for/ }).click()
    await expect(note).toHaveText(
        'Developing it opens a werk with one unit and rolls the die for Special I, so it cannot be undone.'
    )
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
            await page.getByRole('button', { name: /^Develop · / }).click()
        } else {
            await page.getByRole('button', { name: 'Develop nothing' }).click()
        }
        await settle(page)
    }
    while ((await machineState(page)) === 'ExpandingCapacity') {
        const seat = await actingSeat(page)
        if (seat.name === 'Rhys' || seat.name === 'Tovah') {
            await page.getByRole('button', { name: 'Add a unit to Fast I for $4' }).click()
        } else if (seat.first) {
            const add = page.getByRole('button', { name: 'Add a unit to Passenger I for $2' })
            for (let unit = 0; unit < 5; unit++) await add.click()
        }
        await page.getByRole('button', { name: /^Done/ }).click()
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
    await page.getByRole('button', { name: 'Add a unit to Passenger I for $2' }).click()
    while ((await machineState(page)) === 'ExpandingCapacity') {
        await page.getByRole('button', { name: /^Done/ }).click()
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
    await page.getByRole('button', { name: 'Done, on to selling' }).click()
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
        await page.getByRole('button', { name: developing ? 'Develop nothing' : /^Done/ }).click()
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
