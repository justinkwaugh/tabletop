import { expect, test, type Page } from '@playwright/test'
import { Phase } from '@tabletop/roads-and-boats'
import { playedTogether } from '../src/testing/playedTogether.js'
import {
    DESK,
    PHONE,
    actionCount,
    expectNoErrors,
    openScenario,
    settle,
    watchErrors
} from './harness.js'

declare global {
    interface Window {
        stops: string[]
    }
}

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const done = (page: Page) => page.getByRole('button', { name: /^Done(?!, without)/ })
const notice = (page: Page) => page.getByRole('status').filter({ hasText: /^\s*Turn \d/ })
const phaseIn = (page: Page) => notice(page).locator('.now')
// Each stop shows for a moment only, so the page itself writes down what the notice says.
const keepStops = (page: Page) =>
    page.evaluate(() => {
        const stops: string[] = (window.stops = [])
        new MutationObserver(() => {
            const [title, phase] = ['.notice b', '.notice .now'].map((part) =>
                document.querySelector(part)?.textContent?.trim()
            )
            const stop = `${title} ${phase}`
            if (title && phase && stops.at(-1) !== stop) stops.push(stop)
        }).observe(document.body, { subtree: true, childList: true, attributes: true })
    })
const stops = (page: Page) => page.evaluate(() => window.stops)
const isShown = (page: Page) => page.evaluate(() => window.roadsSession.herald.notice !== undefined)
const turn = (page: Page) => page.evaluate(() => window.roadsSession.gameState.turn)
const playerAtTable = (page: Page) =>
    page.evaluate(() => {
        const { me } = window.roadsSession
        return me ? window.roadsSession.getPlayerName(me.playerId) : ''
    })

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`what the table tells of a new turn, on a ${screen}`, () => {
        test.use(use)

        test('it goes through the phases that end by themselves, and Undo goes back', async ({
            page
        }) => {
            await openScenario(page, 'Alone')
            const before = await turn(page)
            await expect(notice(page)).toHaveCount(0)

            await keepStops(page)
            await done(page).click()
            await settle(page)
            expect(await stops(page)).toEqual([
                `Turn ${before} Movement`,
                `Turn ${before} Building`,
                `Turn ${before} Wonder`,
                `Turn ${before + 1} Production`,
                `Turn ${before + 1} Movement`
            ])
            expect(await turn(page)).toBe(before + 1)

            await keepStops(page)
            await page.getByRole('button', { name: 'Undo', exact: true }).click()
            await settle(page)
            expect(await turn(page)).toBe(before)
            expect(await isShown(page)).toBe(false)
            expect(await stops(page)).not.toContain(`Turn ${before} Movement`)
        })

        test('it goes on from where it is when the next turn ends at once', async ({ page }) => {
            await openScenario(page, 'Alone')
            const before = await turn(page)
            await keepStops(page)
            for (const ended of [1, 2]) {
                await done(page).click()
                await settle(page)
                expect(await turn(page)).toBe(before + ended)
            }
            const told = await stops(page)
            expect(told.at(-1)).toBe(`Turn ${before + 2} Movement`)
            expect(new Set(told).size).toBe(told.length)
            await expect(notice(page)).toHaveCount(0)
        })

        test('it shows nothing on a step through the history', async ({ page }) => {
            await openScenario(page, 'Alone')
            await done(page).click()
            await settle(page)
            await expect(notice(page)).toHaveCount(0)
            await keepStops(page)
            await page.evaluate(() => window.roadsSession.history.goToPreviousAction())
            await settle(page)
            expect(await page.evaluate(() => window.roadsSession.isViewingHistory)).toBe(true)
            expect(await stops(page)).toEqual([])
        })

        test('it names the next player on a shared screen, and goes away', async ({ page }) => {
            await openScenario(page, 'Movement')
            await done(page).click()
            await settle(page)
            await expect(notice(page)).toContainText(await playerAtTable(page))
            await expect(phaseIn(page)).toHaveText('Movement')
            await expect(notice(page)).toHaveCount(0)
        })
    })
}

test('it makes way for what the player does next', async ({ page }) => {
    await openScenario(page, 'Alone')
    await done(page).click()
    await settle(page)
    expect(await isShown(page)).toBe(true)
    const before = await actionCount(page)
    await page.evaluate(() => {
        const { cargo, gameState } = window.roadsSession
        const loaded = gameState.transporters.find((one) => one.cargo.length > 0)
        if (!loaded) throw Error('A donkey carries something')
        cargo.take(loaded)
        return cargo.putDownOne(loaded.cargo[0].good)
    })
    await expect.poll(() => actionCount(page), { intervals: [20] }).toBe(before + 1)
    expect(await isShown(page)).toBe(false)
})

test('it names whoever lays bricks next', async ({ page }) => {
    await openScenario(page, 'Lay bricks')
    const before = await playerAtTable(page)
    await page.evaluate(() => window.roadsSession.wonder.layNone())
    await settle(page)
    const next = await playerAtTable(page)
    expect(next).not.toBe(before)
    await expect(notice(page)).toContainText(next)
    await expect(phaseIn(page)).toHaveText('Wonder')
})

test('it stays away while the phase that the plants are fired for has yet to be played', async ({
    page
}) => {
    await openScenario(page, 'Fire power plant')
    await keepStops(page)
    const isAsking = () => page.evaluate(() => window.roadsSession.plant.open)
    while (await isAsking()) {
        await page.evaluate(() => {
            const { plant } = window.roadsSession
            return plant.leaveCold(plant.plants[0].plant.id)
        })
        await settle(page)
    }
    expect(await stops(page)).toEqual([])
})

test('a new order that somebody asks for leaves the player where they are', async ({ page }) => {
    await openScenario(page, 'Building', (state) => {
        playedTogether(state)
        for (const player of state.players) {
            player.acceptsOrder = false
            if (player.playerId !== 'ann') player.phase = Phase.Movement
        }
    })
    await keepStops(page)
    await page.evaluate(() => window.roadsSession.order.call())
    await settle(page)
    expect(await page.evaluate(() => window.roadsSession.gameState.calls.length)).toBe(1)
    expect(await stops(page)).toEqual([])
})

test('it comes without the walk where motion is not wanted', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openScenario(page, 'Alone')
    const before = await turn(page)
    await done(page).click()
    await expect(notice(page)).toContainText(`Turn ${before + 1}`)
    await expect(phaseIn(page)).toHaveText('Movement')
    await expect(notice(page)).toHaveCount(0)
})
