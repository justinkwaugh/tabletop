import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    openScenario,
    power,
    press,
    seenEffects,
    settle,
    undoButton,
    watchEffects,
    watchErrors,
    view
} from './harness.js'

// Each action's colour effects play live and in a replay, never for Undo or a history step;
// a move's choices go the moment it is committed; anything that changes the view lands the move.

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const updating = (page: Page) => page.locator('svg.hw-board.updating')

// Plays the action `commit` taps, checking the choices went at once, and returns the effects
// drawn while it played.
async function play(page: Page, commit: () => Promise<unknown>) {
    const before = await actionCount(page)
    await watchEffects(page)
    await commit()
    await expect(updating(page)).toHaveCount(1, { timeout: 100 })
    await expect.poll(() => actionCount(page)).toBe(before + 1)
    await settle(page)
    await expect(updating(page)).toHaveCount(0)
    return seenEffects(page)
}

async function undoQuietly(page: Page) {
    await watchEffects(page)
    await undoButton(page).click()
    await settle(page)
    return seenEffects(page)
}

const ACTIONS: {
    name: string
    scenario: string
    commit: (page: Page) => Promise<unknown>
    effects: string[]
}[] = [
    {
        name: 'a discovery',
        scenario: 'Every power',
        commit: async (page) => {
            await press(page, 'Ship Large green')
            await power(page, 'Move')
            await press(page, /^Bank Large /)
        },
        effects: ['ripple', 'sparks', 'trail']
    },
    {
        name: 'a move along a lane',
        scenario: 'Middle game',
        commit: async (page) => {
            await press(page, 'Ship Large blue')
            await power(page, 'Move')
            await press(page, /^Move to system /)
        },
        effects: ['ripple', 'sparks', 'trail']
    },
    {
        name: 'a capture',
        scenario: 'Every power',
        commit: async (page) => {
            await press(page, 'Ship Large green')
            await power(page, 'Capture')
            await expect(page.locator('svg.hw-board .mark.capture')).toHaveCount(1)
            await press(page, /^Capture /)
        },
        effects: ['beam', 'net', 'ripple']
    },
    {
        name: 'a build',
        scenario: 'Every power',
        commit: async (page) => {
            await press(page, 'Ship Large green')
            await power(page, 'Build')
        },
        effects: ['build', 'ripple']
    },
    {
        name: 'a trade',
        scenario: 'Every power',
        commit: async (page) => {
            await press(page, 'Ship Large green')
            await power(page, 'Trade')
            await expect(page.locator('svg.hw-board .mark.target')).toHaveCount(3)
            await press(page, 'Bank Large red')
        },
        effects: ['ripple', 'swirl', 'tether']
    },
    {
        name: 'a sacrifice',
        scenario: 'Every power',
        commit: async (page) => {
            await press(page, 'Ship Large green')
            await power(page, 'Sacrifice')
        },
        effects: ['sacrifice']
    },
    {
        name: 'a catastrophe',
        scenario: 'Catastrophe',
        commit: (page) => press(page, /^Blow up green in system /),
        effects: ['boom', 'ripple']
    }
]

for (const { name, scenario, commit, effects } of ACTIONS) {
    test(`${name} plays its effects, and its Undo glides back without them`, async ({ page }) => {
        await openScenario(page, scenario)
        expect(await play(page, () => commit(page))).toEqual(effects)
        expect(await undoQuietly(page)).toEqual([])
    })
}

test('history steps show the state without effects', async ({ page }) => {
    await openScenario(page, 'Every power')
    await play(page, () => ACTIONS[3]!.commit(page))
    for (const step of ['goToPreviousAction', 'goToNextAction', 'goToBeginning', 'goToEnd']) {
        await watchEffects(page)
        await page.evaluate(
            (step) =>
                void window.hwSession.history[
                    step as 'goToPreviousAction' | 'goToNextAction' | 'goToBeginning' | 'goToEnd'
                ](),
            step
        )
        await settle(page)
        expect(await seenEffects(page), step).toEqual([])
    }
})

test('a replay from History marks its entry and plays the effects again', async ({ page }) => {
    await openScenario(page, 'Every power')
    await play(page, () => ACTIONS[3]!.commit(page))
    await page.getByText('History', { exact: true }).first().click()
    const entry = page.locator('button.entry.replayable').first()
    await expect(entry).toBeVisible()
    await watchEffects(page)
    await entry.click()
    await expect(page.locator('button.entry.replaying')).toHaveCount(1)
    await expect(page.locator('button.entry.replaying')).toHaveCount(0, { timeout: 5000 })
    await settle(page)
    expect(await seenEffects(page)).toEqual(['build', 'ripple'])
})

for (const toggle of ['Top-down view', 'Map turned 45°', 'Far side']) {
    test(`${toggle} mid-move lands the move at once`, async ({ page }) => {
        await openScenario(page, 'Every power')
        await press(page, 'Ship Large green')
        await power(page, 'Build')
        await expect(page.locator('svg.hw-board g.build')).toHaveCount(1)
        await view(page, toggle)
        await expect(page.locator('svg.hw-board g.build')).toHaveCount(0, { timeout: 100 })
        await settle(page)
        await expect(updating(page)).toHaveCount(0)
    })
}

test('a switch of view mid-move stops it and shows the switched state', async ({ page }) => {
    await openScenario(page, 'Every power')
    const ships = () =>
        page.evaluate(() =>
            window.hwSession.gameState.starMap.systems.reduce((n, s) => n + s.ships.length, 0)
        )
    const before = await ships()
    await press(page, 'Ship Large green')
    await power(page, 'Build')
    await expect(page.locator('svg.hw-board g.build')).toHaveCount(1)
    // As a change of representation publishes: the same game, shown at once.
    await page.evaluate(() => {
        const session = window.hwSession
        const context = Reflect.get(session, 'gameContext')
        Reflect.get(session, 'presenter').publishNow('view-switch', () =>
            context.restoreFrom(context.clone())
        )
    })
    await expect(page.locator('svg.hw-board g.build')).toHaveCount(0, { timeout: 100 })
    await settle(page)
    expect(await ships()).toBe(before + 1)
    await expect(updating(page)).toHaveCount(0)
})

test('opening a game shows the board at rest', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText('Middle game', { exact: true }).click()
    const board = page.locator('svg.hw-board').first()
    await board.waitFor()
    await page.waitForTimeout(300)
    const early = await board.screenshot()
    await page.waitForTimeout(900)
    const late = await board.screenshot()
    expect(early.equals(late)).toBe(true)
})

test('pieces at rest are shown as their pre-rendered looks', async ({ page }) => {
    await openScenario(page, 'Middle game')
    const pyramids = page.locator('svg.hw-board g.pyramid')
    const count = await pyramids.count()
    expect(count).toBeGreaterThan(0)
    // A star nested on another shows two: all of it, and its front over the one below.
    await expect(page.locator('svg.hw-board g.pyramid:has(> image)')).toHaveCount(count)
    await expect(page.locator('svg.hw-board g.pyramid > polygon')).toHaveCount(0)
})

// The names on the cards holding the turn token.
function tokenHolders(page: Page) {
    return page
        .locator('.card', { has: page.getByRole('img', { name: 'Turn token' }) })
        .locator('.name > span:first-child')
        .allTextContents()
}

test('the turn token passes as the move settles, and Undo passes it back', async ({ page }) => {
    await openScenario(page, 'Every power')
    expect(await tokenHolders(page)).toEqual(['Alice'])
    await press(page, 'Ship Large green')
    await power(page, 'Build')
    // Both cards hold it while the step plays, one scaling out as the other scales in.
    await expect.poll(() => tokenHolders(page), { timeout: 300 }).toEqual(['Alice', 'Bob'])
    await expect.poll(() => actionCount(page)).toBe(1)
    await settle(page)
    expect(await tokenHolders(page)).toEqual(['Bob'])
    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    await settle(page)
    expect(await tokenHolders(page)).toEqual(['Alice'])
})

// The names on the cards holding the winner token.
function winnerHolders(page: Page) {
    return page
        .locator('.card', { has: page.getByRole('img', { name: 'Winner token' }) })
        .locator('.name > span:first-child')
        .allTextContents()
}

test("a won game puts the winner token in the turn token's place", async ({ page }) => {
    await openScenario(page, 'Direct assault')
    expect(await winnerHolders(page)).toEqual([])
    await press(page, 'Ship Large yellow')
    await power(page, 'Capture')
    await press(page, /^Capture /)
    // The winner token is held hidden until the turn token has gone from the socket.
    const winner = page.getByRole('img', { name: 'Winner token' })
    await expect(winner).toHaveCount(1, { timeout: 300 })
    expect(await winner.evaluate((node) => Number(getComputedStyle(node).opacity))).toBe(0)
    await settle(page)
    expect(await winnerHolders(page)).toEqual(['Alice'])
    expect(await tokenHolders(page)).toEqual([])
    await expect(winner).toHaveCSS('opacity', '1')
    await expect(page.locator('.card .name')).toHaveText(['Alice', 'Bob'])
})

test('a drawn game puts the draw token on both cards', async ({ page }) => {
    await openScenario(page, 'Third repetition')
    await page.getByRole('button', { name: 'Pass and draw', exact: true }).click()
    const draw = page.getByRole('img', { name: 'Draw token' })
    await expect(draw).toHaveCount(2, { timeout: 300 })
    expect(await draw.first().evaluate((node) => Number(getComputedStyle(node).opacity))).toBe(0)
    await settle(page)
    expect(
        await page
            .locator('.card', { has: draw })
            .locator('.name > span:first-child')
            .allTextContents()
    ).toEqual(['Alice', 'Bob'])
    expect(await tokenHolders(page)).toEqual([])
    expect(await winnerHolders(page)).toEqual([])
    await expect(draw.first()).toHaveCSS('opacity', '1')
})

test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('an action shows its state at once, with no effects', async ({ page }) => {
        await openScenario(page, 'Every power')
        await press(page, 'Ship Large green')
        await watchEffects(page)
        const elapsed = await page.evaluate(async () => {
            const session = window.hwSession
            const start = performance.now()
            session.choosePower(session.selectedShipPowers[1]!)
            await new Promise((resolve) => requestAnimationFrame(resolve))
            while (session.updatingVisibleState || session.gameState.actionCount === 0) {
                await new Promise((resolve) => requestAnimationFrame(resolve))
            }
            return performance.now() - start
        })
        expect(elapsed).toBeLessThan(200)
        expect(await seenEffects(page)).toEqual([])
    })
})
