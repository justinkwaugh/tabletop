import type { Locator } from '@playwright/test'
import { expect } from './errorWatch.js'
import { boxOf, Target } from './helpers.js'
import { expectPressable, expectTargetSize, meets } from './pressable.js'
import { openFixture, scenario, type ScenarioTable } from './scenarioTable.js'

/**
 * In px, measured while the hand's cards stood at full size: with a hand of five to play from, and
 * drafting.
 */
const Before = [
    { size: { width: 375, height: 812 }, card: 190, share: 0.55, view: 358, drafting: 298 },
    { size: { width: 390, height: 844 }, card: 197.6, share: 0.55, view: 382, drafting: 322 },
    // Held sideways the cards were small already: a card keeps a finger's width.
    { size: { width: 812, height: 375 }, card: 127.7, share: 0.575, view: 117, drafting: 117 },
    { size: { width: 667, height: 375 }, card: 127.7, share: 0.575, view: 77, drafting: 77 }
] as const

const UprightView = [
    { size: { width: 375, height: 812 }, view: 488 },
    { size: { width: 390, height: 844 }, view: 517 }
] as const

const view = (table: ScenarioTable) => table.page.locator('[data-board-view]')
const middle = (table: ScenarioTable) => table.page.locator('[data-hand-card][data-focus]')
const heightOf = async (part: Locator) => (await boxOf(part)).height

scenario(
    "S88 Contract, The hand: a phone's cards stand at a little over half their height, and the board's view takes at least what they gave up",
    'plate-five',
    async (table) => {
        for (const { size, card, share, view: before } of Before) {
            await table.page.setViewportSize(size)
            await table.boardAtRest()
            const now = await heightOf(middle(table))
            expect(now).toBeLessThanOrEqual(card * share)
            expect((await heightOf(view(table))) - before).toBeGreaterThanOrEqual(card - now)
        }
    },
    ['phone']
)

scenario(
    "Contract, The hand: while hands are chosen the board's view has what the smaller cards gave up too",
    'hands-both',
    async (table) => {
        for (const { size, card, share, drafting } of Before) {
            await table.page.setViewportSize(size)
            await table.boardAtRest()
            const now = await heightOf(middle(table))
            expect(now).toBeLessThanOrEqual(card * share)
            expect((await heightOf(view(table))) - drafting).toBeGreaterThanOrEqual(card - now)
        }
    },
    ['phone']
)

scenario(
    "Contract, The hand: on a phone the board's view keeps its height from the hand to the card played, and back",
    'plate-five',
    async (table) => {
        const wider = { width: 430, height: 932 }
        for (const size of [...Before.map(({ size }) => size), wider]) {
            await table.page.setViewportSize(size)
            await openFixture(table.page, 'plate-five')
            await table.boardAtRest()
            const before = await heightOf(view(table))
            await table.playCard('Move')
            await expect(table.playedSlot()).toBeVisible()
            await table.boardAtRest()
            expect(Math.abs((await heightOf(view(table))) - before)).toBeLessThanOrEqual(1)
            await table.press(table.undo())
            await table.boardAtRest()
            expect(Math.abs((await heightOf(view(table))) - before)).toBeLessThanOrEqual(1)
        }
    },
    ['phone']
)

scenario(
    "Contract, Phone layout: upright the board's view is 488 px tall at 375 × 812, with the hand up and with a card played in its place",
    'plate-five',
    async (table) => {
        for (const { size, view: tall } of UprightView) {
            await table.page.setViewportSize(size)
            await openFixture(table.page, 'plate-five')
            await table.boardAtRest()
            expect(await heightOf(view(table))).toBeCloseTo(tall, 0)
            await table.playCard('Move')
            await table.boardAtRest()
            expect(await heightOf(view(table))).toBeCloseTo(tall, 0)
        }
    },
    ['phone']
)

scenario(
    "Contract, Phone layout: upright the board's view keeps its height as the guild boards come in, and the played card stands at the column's foot, clear of a picked board's chips",
    'guild-feast',
    async (table) => {
        const played = table.page.locator('[data-played-card]')
        const column = table.page.locator('[data-game-stack]')
        const footOf = async (part: Locator) => {
            const { y, height } = await boxOf(part)
            return y + height
        }
        for (const { size, view: tall } of UprightView) {
            await table.page.setViewportSize(size)
            await openFixture(table.page, 'guild-feast')
            await table.boardAtRest()
            await table.playCard('Guild')
            await table.boardAtRest()
            expect(await heightOf(view(table))).toBeCloseTo(tall, 0)
            const place = table.page.locator('.hand-place')
            expect(await footOf(place)).toBeCloseTo(await footOf(column), 0)
            const stood = await boxOf(played)
            await table.pressPick('guild:merchant')
            await table.boardAtRest()
            expect((await boxOf(played)).y).toBeCloseTo(stood.y, 0)
            const grown = await footOf(table.page.locator('[data-guild-grown-chip]'))
            expect(grown).toBeLessThanOrEqual(stood.y)
        }
    },
    ['phone']
)

scenario(
    "S88 Contract, The hand: every press of a phone's small carousel is a finger's 44 px, its side cards showing as much past the one before",
    'plate-five',
    async (table) => {
        // Held sideways under a site's own bars the column is short, and the cards at their
        // smallest.
        const short = { width: 812, height: 275 }
        for (const size of [...Before.map(({ size }) => size), short]) {
            await table.page.setViewportSize(size)
            await table.boardAtRest()
            await table.handAtRest()
            const card = middle(table)
            await expectPressable(table, card.locator('button.face'))
            const dots = table.page.locator('[data-hand-dots]')
            await expectPressable(table, dots.locator('[data-dot]'))
            // The ring of the dot in focus stands 4 px out.
            const { y, height } = await boxOf(dots)
            await expect(dots).toBeInViewport({ ratio: 1 })
            const foot = await boxOf(table.page.locator('.hand-place'))
            expect(y + height + 4).toBeLessThanOrEqual(foot.y + foot.height + 0.5)
            await expectTargetSize(table, card.locator('[data-enlarge]'))
            await expectTargetSize(
                table,
                table.page.locator('[data-hand-pouch]').locator('xpath=..')
            )
            const places = await table.page.locator('[data-hand-card]').evaluateAll((all) =>
                all
                    .map((one) => {
                        const { left, right, top, bottom } = one.getBoundingClientRect()
                        return { left, right, top, bottom, focus: one.hasAttribute('data-focus') }
                    })
                    .sort((a, b) => a.left - b.left)
            )
            const at = places.findIndex(({ focus }) => focus)
            for (const side of [at - 1, at + 1]) {
                const [one, mid] = [places[side], places[at]]
                const past = side < at ? mid.left - one.left : one.right - mid.right
                expect(past).toBeGreaterThanOrEqual(Target)
            }
        }
    },
    ['phone']
)

scenario(
    'Contract, The hand: held sideways the king stands whole beside the carousel, a full press, meeting no card, dot or pouch',
    'hands-both',
    async (table) => {
        for (const size of [Before[2].size, Before[3].size]) {
            await table.page.setViewportSize(size)
            await openFixture(table.page, 'hands-both')
            await table.pickHand('migrate', 'influence', 'tax', 'guild')
            await expect(table.king()).toBeVisible()
            await table.boardAtRest(table.king())
            const king = await boxOf(table.king())
            expect(Math.min(king.width, king.height)).toBeGreaterThanOrEqual(Target)
            await expect(table.king()).toBeInViewport({ ratio: 1 })
            const parts = table.page.locator(
                '[data-hand-dots], [data-hand-side], [data-hand-card][data-focus]'
            )
            for (const part of await parts.all()) {
                expect(meets(king, await boxOf(part))).toBe(false)
            }
        }
    },
    ['phone']
)
