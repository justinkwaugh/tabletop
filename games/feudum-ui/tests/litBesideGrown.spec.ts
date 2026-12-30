import type { Page } from '@playwright/test'
import { expect, test } from './errorWatch.js'
import { boxOf, shot } from './helpers.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

declare global {
    interface Window {
        feudumCardPlaces?: string[]
    }
}

const Phones = [
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const

const Fixtures = [
    'guild-pick',
    'guild-noble-trade',
    'guild-pick-no-seals',
    'guild-knight-push',
    'guild-feast'
] as const

const LitBoards = '[data-board-surface] [data-pick^="guild:"][data-pick-role="lit"]'

/** In px: what a phone's browser takes of the page's height for its address, held sideways. */
const BrowserBar = 50

const Probes = 7

const pointsTaken = (page: Page, probes: number, tabsMay = true) =>
    page.locator(LitBoards).evaluateAll(
        (boards, { side, tabs }) =>
            boards.flatMap((board) => {
                const name = board.getAttribute('data-pick') ?? ''
                const guild = name.replace('guild:', '')
                const lens = document.querySelector(
                    `[data-board-surface] [data-guild-lens="${guild}"]`
                )
                const takers = new Map<string, number>()
                const steps = Array.from({ length: side }, (_, step) => (step + 0.5) / side)
                for (const part of [board.querySelector('[role="button"]') ?? board, lens]) {
                    const box = part?.getBoundingClientRect()
                    for (const [across, down] of steps.flatMap((x) => steps.map((y) => [x, y]))) {
                        const top =
                            box &&
                            document.elementFromPoint(
                                box.x + across * box.width,
                                box.y + down * box.height
                            )
                        if (!top || board.contains(top) || lens?.contains(top)) {
                            continue
                        }
                        const taker = top.closest('[data-pick-card]')
                            ? 'the card'
                            : top.closest('[data-guild-grown]')
                              ? 'a grown board'
                              : 'another'
                        if (!(tabs && taker === 'a grown board')) {
                            takers.set(taker, (takers.get(taker) ?? 0) + 1)
                        }
                    }
                }
                return [...takers].map(([taker, count]) => `${name}: ${taker} ${count}`)
            }),
        { side: probes, tabs: tabsMay }
    )

const litBoards = (page: Page): Promise<string[]> =>
    page
        .locator(LitBoards)
        .evaluateAll((boards) => boards.map((board) => board.getAttribute('data-pick') ?? ''))

async function boardsMet(page: Page): Promise<string[]> {
    const card = await boxOf(cardOf(page))
    const met: string[] = []
    for (const guild of await litBoards(page)) {
        const lens = `[data-board-surface] [data-guild-lens="${guild.replace('guild:', '')}"]`
        const board = page.locator(`[data-pick="${guild}"]`)
        for (const part of [board.locator('[role="button"]').first(), page.locator(lens)]) {
            const box = await boxOf(part)
            if (
                box.x < card.x + card.width &&
                box.x + box.width > card.x &&
                box.y < card.y + card.height &&
                box.y + box.height > card.y
            ) {
                met.push(guild)
            }
        }
    }
    return met
}

const cardOf = (page: Page) => page.locator('[data-pick-card]')

async function watchTheCard(page: Page): Promise<void> {
    await page.evaluate(() => {
        const places: string[] = []
        window.feudumCardPlaces = places
        const watch = () => {
            const card = document.querySelector('[data-pick-card].placed')?.getBoundingClientRect()
            if (card) {
                places.push(`${Math.round(card.x)} ${Math.round(card.y)}`)
            }
            requestAnimationFrame(watch)
        }
        requestAnimationFrame(watch)
    })
}

async function openPick(page: Page, fixture: string, full: boolean): Promise<ScenarioTable> {
    await openFixture(page, fixture)
    const table = new ScenarioTable(page, true)
    if (full) {
        await table.press(page.getByRole('button', { name: 'Enter full screen' }))
        await expect(page.locator('dialog:modal')).toHaveCount(1)
        await table.boardAtRest()
    }
    await table.playCard('Guild')
    await table.boardAtRest()
    return table
}

async function growBoard(table: ScenarioTable, guild: string): Promise<void> {
    await table.pick(guild).locator('[role="button"]').first().tap()
    await expect(cardOf(table.page)).toBeVisible()
    await table.boardAtRest(table.grownGuild().first())
}

async function expectOwnPresses(page: Page): Promise<void> {
    const own = await cardOf(page).getByRole('button').all()
    expect(own.length).toBeGreaterThan(1)
    for (const button of own) {
        await button.click({ trial: true, timeout: 5000 })
    }
}

for (const phone of Phones) {
    const where = `${phone.width} x ${phone.height}`
    test.describe(`Contract, Guild and Feast: held sideways at ${where}`, () => {
        test.use({ viewport: phone, hasTouch: true, isMobile: true })

        for (const fixture of Fixtures) {
            test(`R-3.16 the played card meets no lit board nor its magnifier, and stands in one place for each board pressed (${fixture})`, async ({
                page
            }) => {
                test.slow()
                const table = await openPick(page, fixture, false)
                const lit = await litBoards(page)
                expect(lit.length).toBeGreaterThan(1)
                const [first] = lit
                await growBoard(table, first)
                const stood = await boxOf(cardOf(page))
                const view = await boxOf(page.locator('[data-board-view]'))
                expect(stood.y + stood.height).toBeLessThanOrEqual(view.y + view.height)
                for (const guild of lit) {
                    if (guild !== first) {
                        await growBoard(table, guild)
                    }
                    expect(await boxOf(cardOf(page)), guild).toEqual(stood)
                    expect(await boardsMet(page), guild).toEqual([])
                    expect(await pointsTaken(page, Probes), guild).toEqual([])
                    expect(await pointsTaken(page, 1, false), guild).toEqual([])
                    await expectOwnPresses(page)
                    await shot(page, `beside-${fixture}-${guild.replace(':', '-')}-${phone.width}`)
                }
            })
        }

        test('R-3.16 a second tap where the middle right board was pressed meets no Forfeit', async ({
            page
        }) => {
            const table = await openPick(page, 'guild-pick', false)
            const tapped = await boxOf(table.pick('guild:noble').locator('[role="button"]').first())
            await growBoard(table, 'guild:merchant')
            const stood = await boxOf(cardOf(page))
            await growBoard(table, 'guild:noble')
            expect(await boxOf(cardOf(page))).toEqual(stood)
            const underTheTap = await page.evaluate(
                ({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-pick-card]') !== null,
                { x: tapped.x + tapped.width / 2, y: tapped.y + tapped.height / 2 }
            )
            expect(underTheTap).toBe(false)
        })

        test('R-4.6.3 a good staged, its Undo and another board pressed keep the card in one place, on every frame', async ({
            page
        }) => {
            const table = await openPick(page, 'guild-farmer-push', false)
            await growBoard(table, 'guild:farmer')
            await watchTheCard(page)
            await table.openOnGrown('push')
            await table.pressPair('good:iron')
            await table.press(table.undo())
            await table.pressPair('good:iron')
            await table.press(table.undo())
            await table.press(table.undo())
            const others = (await litBoards(page)).filter((guild) => guild !== 'guild:farmer')
            for (const guild of others) {
                await growBoard(table, guild)
            }
            const places = await page.evaluate(() => window.feudumCardPlaces ?? [])
            expect(places.length).toBeGreaterThan(5)
            expect([...new Set(places)]).toHaveLength(1)
        })
    })

    test.describe(`Contract, Guild and Feast: held sideways at ${where}, less a browser's bar`, () => {
        test.use({
            viewport: { ...phone, height: phone.height - BrowserBar },
            hasTouch: true,
            isMobile: true
        })

        test('R-3.16 the played card still stands whole in view under the small boards', async ({
            page
        }) => {
            const table = await openPick(page, 'guild-pick', false)
            await growBoard(table, 'guild:merchant')
            const card = await boxOf(cardOf(page))
            const view = await boxOf(page.locator('[data-board-view]'))
            const lowest = await boxOf(table.pick('guild:monk').locator('[role="button"]').first())
            expect(card.y).toBeGreaterThan(lowest.y + lowest.height)
            expect(card.y + card.height).toBeLessThanOrEqual(view.y + view.height)
            expect(await boardsMet(page)).toEqual([])
            await expectOwnPresses(page)
        })
    })

    test.describe(`Contract, Guild and Feast: held sideways at ${where}, in full screen`, () => {
        test.use({ viewport: phone, hasTouch: true, isMobile: true })

        for (const fixture of Fixtures) {
            test(`R-3.16 the played card stands clear of the middle of each board and of its magnifier, in one place, whole in view (${fixture})`, async ({
                page
            }) => {
                test.slow()
                const table = await openPick(page, fixture, true)
                const lit = await litBoards(page)
                expect(lit.length).toBeGreaterThan(1)
                await growBoard(table, lit[0])
                const stood = await boxOf(cardOf(page))
                await expect(page.locator('.expanded-hand')).toHaveCount(0)
                const view = await boxOf(page.locator('dialog:modal .scaling-surface'))
                expect(stood.y + stood.height).toBeLessThanOrEqual(view.y + view.height)
                for (const guild of lit) {
                    if (guild !== lit[0]) {
                        await growBoard(table, guild)
                    }
                    expect(await boxOf(cardOf(page)), guild).toEqual(stood)
                    expect(await pointsTaken(page, 1, false), guild).toEqual([])
                    await expectOwnPresses(page)
                    await shot(
                        page,
                        `beside-${fixture}-${guild.replace(':', '-')}-${phone.width}-full`
                    )
                }
            })
        }
    })
}
