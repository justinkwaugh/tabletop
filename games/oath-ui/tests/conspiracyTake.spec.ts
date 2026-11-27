import { expect, test, type Locator, type Page } from '@playwright/test'
import type * as TableFixture from '../src/lib/testing/tableFixture.js'

type Fixture = typeof TableFixture

async function call<K extends keyof Fixture>(
    page: Page,
    name: K,
    ...args: Parameters<Fixture[K]>
): Promise<Awaited<ReturnType<Fixture[K]>>> {
    return page.evaluate(
        async ({ name, args }) => {
            const fixture = await import(
                new URL('/src/lib/testing/tableFixture.ts', location.href).href
            )
            return fixture[name](...args)
        },
        { name, args }
    )
}

const grid = (page: Page) => page.locator('.panel')
const history = (page: Page) => page.locator('.history')
const button = (page: Page, name: string) => grid(page).getByRole('button', { name, exact: true })
const takeIt = (page: Page) => button(page, 'Take it · burn 1 secret')
const takeNothing = (page: Page) => button(page, 'Take nothing')
const takeFrom = (page: Page) => grid(page).locator('[data-take-from]')
const tiles = (page: Page) => grid(page).locator('[data-prize-tiles] button[aria-pressed]')
const tile = (page: Page, name: string) =>
    grid(page).locator('[data-prize-tiles]').getByRole('button', { name, exact: true })
// The last action is drawn in the column on a desktop and under the card on a phone; one shows.
const consequence = (page: Page) => grid(page).locator('[data-take-consequence]:visible')
const PRIZES = ['Grand Scepter', 'People’s Favor', 'Darkest Secret']

/** R-6.1 — Dana's one facedown adviser, the Conspiracy, played: its take step. */
async function openTake(page: Page, table: 'conspiracyTiles' | 'conspiracyTilesTwo') {
    await page.goto('/')
    await call(page, 'open', table)
    await button(page, 'Adviser').click()
    // The one facedown adviser opens at once, large beside its plays.
    await button(page, 'Play it: Conspiracy').click()
    await expect(takeFrom(page)).toBeVisible()
}

async function shot(page: Page, name: string, size: string) {
    await page.mouse.move(2, 2)
    await page.waitForTimeout(300)
    await grid(page).screenshot({ path: test.info().outputPath(`${name}-${size}.png`) })
}

/** The History tab opened, newest row first; its words with the chips' spacing closed up. */
async function historyText(page: Page) {
    const tab = page.getByRole('tab', { name: 'History' })
    await tab.scrollIntoViewIfNeeded()
    await tab.click()
    await expect(history(page)).toContainText('played the Conspiracy')
    return (await history(page).innerText()).replace(/\s+/g, ' ')
}

async function sizes(locator: Locator): Promise<{ width: number; height: number }[]> {
    return locator.evaluateAll((elements) =>
        elements.map((element) => {
            const box = element.getBoundingClientRect()
            return { width: Math.round(box.width), height: Math.round(box.height) }
        })
    )
}

const SIZES = [
    { name: 'desktop', viewport: { width: 1280, height: 800 } },
    { name: 'phone', viewport: { width: 375, height: 812 } }
]

for (const { name, viewport } of SIZES) {
    test.describe(`the Conspiracy's take as one step with picture tiles, on a ${name}`, () => {
        test.use({ viewport })

        test('"Play it" moves straight to the take: "Take from Rhys", his three prizes as equal tiles, nothing chosen, "Take nothing" alone, no "Play"', async ({
            page
        }) => {
            await openTake(page, 'conspiracyTiles')
            await expect(takeFrom(page)).toHaveText(/^\s*Take from\s*Rhys\s*$/)
            // One player is named, not a toggle.
            await expect(takeFrom(page).getByRole('button')).toHaveCount(0)
            await expect(tiles(page)).toHaveCount(3)
            for (const prize of PRIZES) {
                await expect(tile(page, prize)).toHaveAttribute('aria-pressed', 'false')
                await expect(tile(page, prize)).toContainText(prize)
                await expect(tile(page, prize).locator('img')).toBeVisible()
            }
            await expect(
                grid(page).getByRole('button', { name: 'Enlarge Grand Scepter', exact: true })
            ).toBeVisible()
            const tileSizes = await sizes(tiles(page))
            expect(new Set(tileSizes.map((size) => size.width)).size).toBe(1)
            for (const size of tileSizes) expect(size.height).toBeGreaterThanOrEqual(44)

            await expect(takeIt(page)).toHaveCount(0)
            await expect(takeNothing(page)).toBeVisible()
            await expect(consequence(page)).toHaveCount(0)
            await expect(grid(page).locator('[data-chosen-play]')).toHaveCount(0)
            await expect(button(page, 'Play')).toHaveCount(0)
            await expect(button(page, 'Play Conspiracy')).toHaveCount(0)
            await expect(grid(page).locator('.text-oath-danger')).toHaveCount(0)
            await shot(page, 'take-one-player', name)

            // Undo returns to before the play was chosen, as other steps do.
            await page.getByRole('button', { name: 'Undo', exact: true }).click()
            await expect(button(page, 'Play it: Conspiracy')).toBeVisible()
            await expect(takeFrom(page)).toHaveCount(0)
        })

        test('the People’s Favor tapped shows its rose line; "Take it" takes it: Dana holds it, it lost 2 favor and turned, and one secret burned', async ({
            page
        }) => {
            await openTake(page, 'conspiracyTiles')
            await tile(page, 'People’s Favor').click()
            await expect(tile(page, 'People’s Favor')).toHaveAttribute('aria-pressed', 'true')
            await expect(consequence(page)).toHaveText(
                /^\s*It loses 2\s*and turns to the Mob\.\s*$/
            )
            await expect(consequence(page).locator('img[alt="favor"]')).toHaveCount(1)
            await expect(takeIt(page)).toBeVisible()
            await expect(takeIt(page).locator('img[alt="secret"]')).toHaveCount(1)
            await expect(takeNothing(page)).toBeVisible()
            // The two answers are one width, the wider's, and fit their labels.
            const take = await takeIt(page).boundingBox()
            const nothing = await takeNothing(page).boundingBox()
            expect(Math.round(take?.width ?? 0)).toBe(Math.round(nothing?.width ?? 0))
            expect(take?.width ?? 0).toBeLessThan(260)
            if (name === 'phone') {
                expect(Math.round(take?.height ?? 0)).toBeGreaterThanOrEqual(44)
                expect(Math.round(nothing?.height ?? 0)).toBeGreaterThanOrEqual(44)
            }
            await shot(page, 'take-banner-chosen', name)

            await takeIt(page).click()
            await expect(takeIt(page)).toHaveCount(0)
            await expect
                .poll(async () => (await call(page, 'bannerFacts')).peoplesFavor)
                .toEqual({ holder: 'dana', value: 1, mobSide: true })
            expect((await call(page, 'tableFacts')).secretsOf.dana).toBe(0)
            expect(await historyText(page)).toMatch(
                /played the Conspiracy; seized the People’s Favor from Rhys/i
            )
        })

        test('a second tap on another tile moves the ring; the Darkest Secret says it loses 2 secrets, a relic says nothing', async ({
            page
        }) => {
            await openTake(page, 'conspiracyTiles')
            await tile(page, 'Grand Scepter').click()
            await expect(tile(page, 'Grand Scepter')).toHaveAttribute('aria-pressed', 'true')
            await expect(consequence(page)).toHaveCount(0)
            await expect(takeIt(page)).toBeVisible()

            await tile(page, 'Darkest Secret').click()
            await expect(tile(page, 'Grand Scepter')).toHaveAttribute('aria-pressed', 'false')
            await expect(tile(page, 'Darkest Secret')).toHaveAttribute('aria-pressed', 'true')
            await expect(consequence(page)).toHaveText(/^\s*It loses 2\s*\.\s*$/)
            await expect(consequence(page).locator('img[alt="secrets"]')).toHaveCount(1)
        })

        test('"Take nothing" plays it with no take: Rhys keeps all three and Dana keeps her secret', async ({
            page
        }) => {
            await openTake(page, 'conspiracyTiles')
            await tile(page, 'People’s Favor').click()
            await takeNothing(page).click()
            await expect(takeNothing(page)).toHaveCount(0)
            await expect.poll(async () => (await call(page, 'myAdvisers')).length).toBe(2)
            const banners = await call(page, 'bannerFacts')
            expect(banners.peoplesFavor).toEqual({ holder: 'rhys', value: 3, mobSide: false })
            const facts = await call(page, 'tableFacts')
            expect(facts.relicsOf.rhys).toEqual(['relic.grand-scepter'])
            expect(facts.secretsOf.dana).toBe(1)
            const text = await historyText(page)
            expect(text).toMatch(/played the Conspiracy/)
            expect(text).not.toMatch(/took|seized/)
        })

        test('with Ann there too, the chips sit on the line, Rhys ringed; a tap on Ann shows her tiles with none chosen', async ({
            page
        }) => {
            await openTake(page, 'conspiracyTilesTwo')
            const rhys = takeFrom(page).getByRole('button', { name: 'Rhys', exact: true })
            const ann = takeFrom(page).getByRole('button', { name: 'Ann', exact: true })
            await expect(rhys).toHaveAttribute('aria-pressed', 'true')
            await expect(ann).toHaveAttribute('aria-pressed', 'false')
            await expect(tiles(page)).toHaveCount(3)
            await tile(page, 'Grand Scepter').click()
            await shot(page, 'take-two-players', name)

            await ann.click()
            await expect(ann).toHaveAttribute('aria-pressed', 'true')
            await expect(rhys).toHaveAttribute('aria-pressed', 'false')
            await expect(tiles(page)).toHaveCount(1)
            await expect(tile(page, 'Brass Horse')).toHaveAttribute('aria-pressed', 'false')
            await expect(takeIt(page)).toHaveCount(0)
            await shot(page, 'take-two-players-ann', name)

            await tile(page, 'Brass Horse').click()
            await takeIt(page).click()
            await expect(takeIt(page)).toHaveCount(0)
            await expect
                .poll(async () => (await call(page, 'tableFacts')).relicsOf.dana)
                .toEqual(['relic.brass-horse'])
        })
    })
}

test.describe('the Search keep and Inquisitor reach the same take step', () => {
    test('a Search keep of the Conspiracy: "Play it", then the tiles and the two answers; "Take it" takes the relic', async ({
        page
    }) => {
        await page.goto('/')
        await call(page, 'open', 'searchConspiracy')
        await button(page, 'Conspiracy').click()
        await button(page, 'Play it').click()
        await expect(takeFrom(page)).toHaveText(/^\s*Take from\s*rhys\s*$/i)
        await expect(tile(page, 'Cup of Plenty')).toHaveAttribute('aria-pressed', 'false')
        await expect(takeIt(page)).toHaveCount(0)
        await expect(takeNothing(page)).toBeVisible()
        await expect(button(page, 'Play')).toHaveCount(0)
        await tile(page, 'Cup of Plenty').click()
        await takeIt(page).click()
        await expect
            .poll(async () => (await call(page, 'tableFacts')).relicsOf.me)
            .toEqual(['relic.cup-of-plenty'])
    })

    test('Inquisitor: "Play it", then the tiles and the two answers; "Take nothing" answers it', async ({
        page
    }) => {
        await page.goto('/')
        await call(page, 'open', 'askInquisitor')
        await button(page, 'Play it').click()
        await expect(takeFrom(page)).toHaveText(/^\s*Take from\s*ann\s*$/i)
        await expect(tile(page, 'Ring of Devotion')).toHaveAttribute('aria-pressed', 'false')
        await expect(takeIt(page)).toHaveCount(0)
        await expect(button(page, 'Play')).toHaveCount(0)
        await takeNothing(page).click()
        await expect.poll(() => call(page, 'openQuestionKind')).toBeUndefined()
    })
})
