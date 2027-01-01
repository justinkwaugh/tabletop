import { assertExists, type Point } from '@tabletop/common'
import type { Page } from '@playwright/test'
import { expect, test } from './errorWatch.js'
import { boxOf, settled, Target } from './helpers.js'
import { openFixture } from './scenarioTable.js'
import { panel, ZoomRow } from './locators.js'

const problems = new WeakMap<Page, string[]>()

test.beforeEach(({ page }) => {
    const seen: string[] = []
    problems.set(page, seen)
    page.on('pageerror', (error) => seen.push(error.message))
    page.on('console', (message) => {
        if (/Error (applying|handling)/.test(message.text())) {
            seen.push(message.text())
        }
    })
})

test.afterEach(({ page }) => {
    expect(problems.get(page)).toEqual([])
})

test.describe('a 1440 px desk', () => {
    test.use({ viewport: { width: 1440, height: 900 } })

    test('S10a R-3.2 a card on the board: the special not lit when it can’t be paid, no tray and no Forfeit row; Forfeit is on the card', async ({
        page
    }) => {
        await openFixture(page, 'cards-improve-town')
        await page
            .locator(
                '[data-hand-mode="playing"] [data-hand-card] button.face[aria-label="Improve"]'
            )
            .click()
        await expect(page.locator('[data-played-forfeit]')).toBeVisible()
        await expect(page.locator('[data-card-tray]')).toHaveCount(0)
        await expect(panel(page).getByRole('button', { name: 'Forfeit', exact: true })).toHaveCount(
            0
        )
        // R-3.9.3 No wood, so Tend Landscape's serf space stays unlit.
        await expect(page.locator('[data-board-surface] [data-pick-role="lit"]')).toHaveCount(1)
    })

    test('Contract, Desk layout: no strip under the board, and no Key or Supply button', async ({
        page
    }) => {
        await openFixture(page, 'cards-tile-gone-epoch-1')
        await expect(page.locator('[data-margin-layer], [data-layer="margin"]')).toHaveCount(0)

        const surface = await boxOf(page.locator('[data-board-surface]'))
        const frame = await boxOf(page.locator('[data-board-surface] > svg').first())
        const row = await boxOf(page.locator('[data-board-row]'))
        const view = await boxOf(page.locator('[data-board-view]'))
        expect(frame.y + frame.height).toBeGreaterThanOrEqual(surface.y + surface.height - 1)
        expect(Math.abs(row.height - surface.height)).toBeLessThan(1)
        expect(Math.max(row.width / view.width, row.height / view.height)).toBeGreaterThan(0.97)

        await expect(
            page.locator('[data-symbol-key-toggle], [data-supply-toggle], [data-tracks-toggle]')
        ).toHaveCount(0)
    })

    test('S84 Contract, Seat panel: the scores stand in the seat panels alone, the leader marked, a score flying to its panel', async ({
        page
    }) => {
        await openFixture(page, 'cards-defend')
        await settled(page)
        await expect(page.locator('[data-score-line]')).toHaveCount(0)
        await expect(page.getByRole('list', { name: 'Scores' })).toHaveCount(0)
        const seats = await page
            .locator('[data-seat-panel]')
            .evaluateAll((all) => all.map((one) => one.getAttribute('data-seat-panel')))
        for (const seat of seats) {
            await expect(page.locator(`[data-seat-panel="${seat}"] [data-seat-score]`)).toHaveText(
                /^\s*\d+\s*$/
            )
        }
        await expect(page.locator('[data-score-leader]')).toHaveCount(0)

        const [seat] = seats
        assertExists(seat, 'The fixture seats a first player')
        const score = page.locator(`[data-seat-panel="${seat}"] [data-seat-score]`)
        await page.evaluate(() => {
            const seen: Point[] = []
            Object.assign(window, { scoreFlight: seen })
            const sample = () => {
                const copy = document.querySelector('[data-flight-row="score"] [data-flight-side]')
                if (copy) {
                    const { x, y, width, height } = copy.getBoundingClientRect()
                    seen.push({ x: x + width / 2, y: y + height / 2 })
                }
                requestAnimationFrame(sample)
            }
            requestAnimationFrame(sample)
        })
        // R-3.14.1 Defend in turn plays at its card's press.
        await page
            .locator('[data-hand-mode="playing"] [data-hand-card] button.face[aria-label="Defend"]')
            .click()
        await settled(page)
        await expect(score).toHaveAttribute('data-seat-score', '1')
        const path = await page.evaluate(() => Reflect.get(window, 'scoreFlight') as Point[])
        expect(path.length).toBeGreaterThan(2)
        const landing = path.at(-1)
        assertExists(landing, 'The score flies')
        const target = await boxOf(score)
        expect(Math.abs(landing.x - (target.x + target.width / 2))).toBeLessThan(24)
        expect(Math.abs(landing.y - (target.y + target.height / 2))).toBeLessThan(24)

        await expect(page.locator('[data-score-leader]')).toHaveCount(1)
        await expect(page.locator(`[data-seat-panel="${seat}"] [data-score-leader]`)).toHaveCount(1)
        // The lead is a laurel round the score, so the start player leading shows one crown.
        await expect(
            page.locator(`[data-seat-panel="${seat}"] [data-start-player-crown]`)
        ).toHaveCount(1)
        const name = await page.locator(`[data-seat-panel="${seat}"] .name`).textContent()
        await expect(
            page.locator(`[data-seat-panel="${seat}"] [data-open-seat-of]`)
        ).toHaveAccessibleName(`Open ${name}'s seat · 1 vp, leading`)
    })

    test('R-1.4.8 the starting-goods card shows all five goods, in sight', async ({ page }) => {
        await openFixture(page, 'setup-goods')
        const card = page.locator('[data-goods-card]')
        const rows = card.locator('[data-goods-choice]')
        await expect(rows).toHaveCount(5)
        const view = page.viewportSize()!
        const area = await boxOf(card)
        for (const row of await rows.all()) {
            await expect(row).toBeVisible()
            const box = await boxOf(row)
            expect(box.x).toBeGreaterThanOrEqual(Math.max(0, area.x) - 0.5)
            expect(box.x + box.width).toBeLessThanOrEqual(
                Math.min(view.width, area.x + area.width) + 0.5
            )
            expect(box.y).toBeGreaterThanOrEqual(Math.max(0, area.y) - 0.5)
            expect(box.y + box.height).toBeLessThanOrEqual(view.height)
        }
    })

    test('R-6.2 a sealed charter’s points are in its seat’s row, under the seal', async ({
        page
    }) => {
        await openFixture(page, 'game-end')
        const charters = page.locator('[data-end-row="Ana"] [data-end-charters]')
        await expect(charters.locator('[data-end-shown]')).toHaveText('+5')
        const seal = await boxOf(
            page.getByRole('columnheader', { name: 'Charters' }).locator('svg')
        )
        const cell = await boxOf(charters)
        expect(cell.y).toBeGreaterThanOrEqual(seal.y + seal.height - 1)
        expect(Math.abs(seal.x + seal.width / 2 - cell.x - cell.width / 2)).toBeLessThan(1)
    })
})

async function columnOf(page: Page) {
    return page.locator('[data-board-view]').evaluate((view) => {
        let column = view.parentElement
        while (column && getComputedStyle(column).display === 'contents') {
            column = column.parentElement
        }
        if (!column) {
            throw new Error('the board view has no column')
        }
        return {
            over: column.scrollHeight - column.clientHeight,
            foot: column.getBoundingClientRect().bottom
        }
    })
}

for (const viewport of [
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
    { width: 1850, height: 880 },
    { width: 1920, height: 1080 }
] as const) {
    test.describe(`a ${viewport.width} x ${viewport.height} desk`, () => {
        test.use({ viewport })

        test('R-3.1 while a hand is chosen the board scales down, so the zoom row stays in the column', async ({
            page
        }) => {
            await openFixture(page, 'hands-five-seats')
            await expect(page.locator('[data-bottom-hand]')).toBeVisible()
            await settled(page)
            const column = await columnOf(page)
            expect(column.over).toBeLessThanOrEqual(1)
            const zoom = await boxOf(page.locator(ZoomRow))
            expect(zoom.y + zoom.height).toBeLessThanOrEqual(column.foot + 0.5)
            const surface = await boxOf(page.locator('[data-board-surface]'))
            expect(surface.width / surface.height).toBeCloseTo(2388 / 841, 1)
            const map = await boxOf(page.locator('[data-map-box]'))
            const west = await boxOf(
                page.locator('[data-board-surface] [data-guild-board="merchant"]')
            )
            const east = await boxOf(
                page.locator('[data-board-surface] [data-guild-board="noble"]')
            )
            expect(west.x + west.width).toBeLessThanOrEqual(map.x + 0.5)
            expect(east.x).toBeGreaterThanOrEqual(map.x + map.width - 0.5)
        })

        test('R-3.2 in card play the table is back at the column’s full width, or its full height, and the column holds it all', async ({
            page
        }) => {
            await openFixture(page, 'seats-four-mid-game')
            await settled(page)
            const surface = await boxOf(page.locator('[data-board-surface]'))
            const view = await boxOf(page.locator('[data-board-view]'))
            const column = await columnOf(page)
            const across = Math.abs(surface.width - view.width) < 2
            const down = Math.abs(view.y + view.height - column.foot) < 2
            expect(across || down).toBe(true)
            expect(column.over).toBeLessThanOrEqual(1)
            const zoom = await boxOf(page.locator(ZoomRow))
            expect(zoom.y + zoom.height).toBeLessThanOrEqual(column.foot + 0.5)
        })

        test('Contract, Playing a card: the hand fans at the foot in play, each card a 44 px press with its magnifier', async ({
            page
        }) => {
            await openFixture(page, 'cards-migrate')
            await settled(page)
            await expect(page.locator('[data-action-panel] [data-hand-card]')).toHaveCount(0)
            const cards = page.locator(
                '[data-bottom-hand="fan"][data-hand-mode="playing"] [data-hand-card]'
            )
            await expect(cards).toHaveCount(4)
            for (const card of await cards.all()) {
                const face = await boxOf(card.locator('button.face'))
                expect(face.width).toBeGreaterThanOrEqual(Target)
                expect(face.height).toBeGreaterThanOrEqual(Target)
                await expect(card.locator('[data-enlarge]')).toHaveCount(1)
            }
        })

        test("R-3.1 the hand fans the eleven at the column's foot, under the board, the pouch beside it", async ({
            page
        }) => {
            await openFixture(page, 'hands-first-sulfur')
            const hand = page.locator('[data-bottom-hand]')
            await expect(hand).toHaveAttribute('data-bottom-hand', 'fan')
            await settled(page)
            await expect(hand.locator('[data-hand-card]')).toHaveCount(11)
            const column = await columnOf(page)
            expect(column.over).toBeLessThanOrEqual(1)
            const view = await boxOf(page.locator('[data-board-view]'))
            const bottom = await boxOf(hand)
            const faces = await hand
                .locator('[data-hand-card] button.face')
                .evaluateAll((cards) =>
                    Math.min(...cards.map((card) => card.getBoundingClientRect().top))
                )
            expect(faces).toBeGreaterThanOrEqual(view.y + view.height + 14 - 1)
            expect(bottom.y).toBeLessThan(view.y + view.height)
            expect(bottom.y + bottom.height).toBeLessThanOrEqual(viewport.height + 0.5)
            expect(
                await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)
            ).toBe(true)
            const tops = await hand
                .locator('[data-hand-card]')
                .evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().x))
            for (const [at, x] of tops.slice(1).entries()) {
                expect(x - tops[at]).toBeGreaterThanOrEqual(60)
            }
            const side = await boxOf(hand.locator('[data-hand-side] [data-pouch-disc]'))
            const last = await boxOf(hand.locator('[data-hand-card]').last())
            expect(side.x).toBeGreaterThanOrEqual(last.x + last.width - 8)
        })
    })
}
