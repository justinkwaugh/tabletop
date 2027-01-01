import { expect, test, type Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { boxOf, reach } from './helpers.js'
import { expectPressable, meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

const Sizes = [
    { name: '375x812', width: 375, height: 812, phone: true, touch: true },
    { name: '390x844', width: 390, height: 844, phone: true, touch: true },
    { name: '1024x768', width: 1024, height: 768, phone: false, touch: true },
    { name: '1440x900', width: 1440, height: 900, phone: false, touch: false }
] as const

const Tall = 500 / 354
const Margin = 8
const ChipRoom = 36

/** R-4.6.2, R-4.6.3 The Farmer's by its medallion, beside its push. */
const Trades = [
    ['merchant', 'guild-pick'],
    ['alchemist', 'guild-pick'],
    ['noble', 'guild-noble-trade'],
    ['knight', 'guild-knight-trade'],
    ['monk', 'guild-monk-trade'],
    ['farmer', 'guild-farmer-trade-push']
] as const

const pickedBoard = (table: ScenarioTable) => table.page.locator('[data-guild-grown]')
const readBoard = (table: ScenarioTable) => table.page.locator('[data-guild-read]')
const viewOf = (table: ScenarioTable) => boxOf(table.page.locator('[data-board-view]'))
const forfeit = (table: ScenarioTable) => table.page.locator('[data-played-forfeit]')
const done = (table: ScenarioTable) => table.page.locator('[data-played-done]')
const pips = (table: ScenarioTable) => table.page.locator('[data-trade-pips]')
const litPieces = (table: ScenarioTable) => pickedBoard(table).locator('[data-trade-role="lit"]')
const litBoards = (table: ScenarioTable) =>
    table.page.locator('[data-board-surface] [data-pick^="guild:"][data-pick-role="lit"]')

const sentCount = (table: ScenarioTable) =>
    table.page.evaluate(() => window.feudumFixture.host.actions.length)

async function pick(table: ScenarioTable, guild: string): Promise<BoundingBox> {
    await table.playCard('Guild')
    await table.boardAtRest()
    await table.pressPick(`guild:${guild}`)
    await table.boardAtRest(pickedBoard(table))
    return boxOf(pickedBoard(table))
}

function ownAt(board: Locator, points: readonly { x: number; y: number }[]): Promise<boolean[]> {
    return board.evaluate(
        (element, all) => all.map(({ x, y }) => element.contains(document.elementFromPoint(x, y))),
        points
    )
}

async function expectPlaced(table: ScenarioTable, board: Locator, wholeWidth: boolean) {
    const box = await boxOf(board)
    const view = await viewOf(table)
    const page = table.page.viewportSize() ?? { width: 0, height: 0 }
    const widest = view.width - 2 * Margin
    const width = wholeWidth
        ? widest
        : Math.min(widest, (view.height - 2 * Margin - ChipRoom) / Tall)
    expect(Math.abs(box.width - width)).toBeLessThanOrEqual(4)
    expect(Math.abs(box.height - width * Tall)).toBeLessThanOrEqual(4)
    expect(Math.abs(box.x + box.width / 2 - view.x - view.width / 2)).toBeLessThanOrEqual(1)
    expect(Math.abs(box.y - view.y - Margin)).toBeLessThanOrEqual(1)
    expect(box.y + box.height).toBeLessThanOrEqual(wholeWidth ? page.height : view.y + view.height)
    const [left, right] = [box.x + 4, box.x + box.width - 4]
    const [top, foot] = [box.y + 4, box.y + box.height - 4]
    const corners = [left, right].flatMap((x) => [top, foot].map((y) => ({ x, y })))
    expect(await ownAt(board, corners)).toEqual([true, true, true, true])
}

for (const { name, width, height, phone, touch } of Sizes) {
    test.describe(`a grown guild board at ${name}`, () => {
        test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

        test('S40c R-1.2.3, R-3.16 read or picked it stands alike, whole, at the size the view gives it', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, touch)
            await table.boardAtRest()
            await table.readGuild('merchant')
            await expectPlaced(table, readBoard(table), phone)
            await table.press(readBoard(table))
            await expect(readBoard(table)).toHaveCount(0)
            const picked = await pick(table, 'merchant')
            await expectPlaced(table, pickedBoard(table), phone)
            await table.press(table.undo())
            await expect(pickedBoard(table)).toHaveCount(0)
            await table.readGuild('merchant')
            const read = await boxOf(readBoard(table))
            for (const side of ['x', 'y', 'width', 'height'] as const) {
                expect(Math.abs(read[side] - picked[side]), side).toBeLessThanOrEqual(1)
            }
        })

        test('R-1.2.3 reading shows the print alone, its words kept for a screen reader, its place dark', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, touch)
            await table.boardAtRest()
            await table.readGuild('farmer')
            await expect(page.locator('[data-rules-note]')).toHaveCount(0)
            await expect(readBoard(table)).toHaveAccessibleName('Put the Farmer guild back')
            await expect(readBoard(table)).toHaveAccessibleDescription(/Trade.*Pull.*Push/s)
            const place = page.locator('[data-guild-slot="farmer"]')
            await expect(place.locator('[data-dim-veil]')).toHaveCount(1)
            await expect(place.locator('rect')).toHaveCount(1)
            await expect(readBoard(table)).not.toHaveAttribute('data-read-lit')
            await page.keyboard.press('Escape')
            await expect(readBoard(table)).toHaveCount(0)
            await expect(place).toHaveCount(0)
        })

        test('R-3.16 on a Guild turn a lit board is read in its gold, a dark one is not', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, touch)
            await table.playCard('Guild')
            await table.boardAtRest()
            await table.readGuild('merchant')
            await expect(readBoard(table)).toHaveAttribute('data-read-lit')
            await expect(page.locator('[data-guild-slot="merchant"] [data-dim-veil]')).toHaveCount(
                1
            )
            await expect(litBoards(table)).not.toHaveCount(0)
            await table.press(readBoard(table))
            await expect(readBoard(table)).toHaveCount(0)
            await table.readGuild('farmer')
            await expect(readBoard(table)).not.toHaveAttribute('data-read-lit')
        })

        test('R-X.1 Undo goes back to the six boards, the card still played, then to the hand', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, touch)
            const before = await sentCount(table)
            await table.playCard('Guild')
            await table.boardAtRest()
            const lit = await litBoards(table).count()
            await table.pressPick('guild:merchant')
            await table.boardAtRest(pickedBoard(table))
            await table.press(table.undo())
            await expect(pickedBoard(table)).toHaveCount(0)
            await expect(page.locator('[data-played-card="guild"]')).toBeVisible()
            await expect(litBoards(table)).toHaveCount(lit)
            await table.press(table.undo())
            await expect(page.locator('[data-played-card]')).toHaveCount(0)
            await expect(page.locator('[data-hand-card="guild"]')).toBeVisible()
            await expect(litBoards(table)).toHaveCount(0)
            expect(await sentCount(table)).toBe(before)
        })
    })
}

async function pressBoxes(table: ScenarioTable): Promise<{ id: string; box: BoundingBox }[]> {
    const all = await pickedBoard(table).locator('[data-grown-press]').all()
    return Promise.all(
        all.map(async (one) => ({
            id: (await one.getAttribute('data-grown-press')) ?? '',
            box: await boxOf(one)
        }))
    )
}

for (const { name, width, height } of Sizes.filter(({ phone }) => phone)) {
    test.describe(`the played card under a grown board at ${name}`, () => {
        test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

        for (const [guild, fixture] of Trades) {
            test(`R-4.6.2, R-4.6.3 the ${guild}’s lit things each take the press at their own centre, and none lies over another`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await pick(table, guild)
                const lit = pickedBoard(table).locator('[data-trade-role="lit"], [data-guild-open]')
                await expect(lit).not.toHaveCount(0)
                await expectPressable(table, lit)
                // 44 px one way at least; the other stops halfway to the next piece.
                for (const one of await lit.all()) {
                    const { across, down } = await reach(one)
                    const name = (await one.getAttribute('aria-label')) ?? ''
                    expect(Math.max(across, down), name).toBeGreaterThanOrEqual(43)
                    expect(Math.min(across, down), name).toBeGreaterThanOrEqual(36)
                }
                const presses = await pressBoxes(table)
                expect(presses).toHaveLength(await lit.count())
                const over = presses.flatMap((one, at) =>
                    presses
                        .slice(at + 1)
                        .filter(({ box }) => {
                            const across =
                                Math.min(box.x + box.width, one.box.x + one.box.width) -
                                Math.max(box.x, one.box.x)
                            const down =
                                Math.min(box.y + box.height, one.box.y + one.box.height) -
                                Math.max(box.y, one.box.y)
                            return Math.min(across, down) > 0.5
                        })
                        .map(({ id }) => `${one.id} over ${id}`)
                )
                expect(over).toEqual([])
            })
        }

        test('R-3.2 Forfeit, the pips and Done stand in sight, clear of the board and its stars, and take their presses', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, true)
            const board = await pick(table, 'merchant')
            const stars = await boxOf(page.locator('[data-guild-grown-chip]'))
            const card = await boxOf(page.locator('[data-played-place="guild"]'))
            const count = await boxOf(pips(table))
            expect(count.x + count.width).toBeLessThanOrEqual(card.x)
            expect(count.y + count.height).toBeLessThanOrEqual(card.y + card.height)
            for (const part of [pips(table), forfeit(table)]) {
                await expect(part).toBeInViewport({ ratio: 1 })
                const box = await boxOf(part)
                expect(meets(box, board)).toBe(false)
                expect(meets(box, stars)).toBe(false)
            }
            const chip = await boxOf(forfeit(table))
            const middle = { x: chip.x + chip.width / 2, y: chip.y + chip.height / 2 }
            const reach = [-21, 21].flatMap((by) => [
                { x: middle.x + by, y: middle.y },
                { x: middle.x, y: middle.y + by }
            ])
            expect(await ownAt(forfeit(table), reach)).toEqual([true, true, true, true])
            await table.press(litPieces(table).first())
            await expect(done(table)).toBeVisible()
            await expectPressable(table, done(table))
            expect(meets(await boxOf(done(table)), board)).toBe(false)
            await table.press(done(table))
            await table.settled()
            expect(await sentCount(table)).toBeGreaterThan(0)
            await expect(pickedBoard(table)).toHaveCount(0)
        })

        test('R-3.16 a finger’s slide on the grown board moves neither the board, the table nor the page', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, true)
            const before = await pick(table, 'merchant')
            const view = await viewOf(table)
            const map = await boxOf(page.locator('[data-board-surface] [data-map-box]'))
            const touch = await page.context().newCDPSession(page)
            for (const [x, y] of [
                [120, 0],
                [0, -120]
            ] as const) {
                // From the face on the print, where nothing is pressed.
                await touch.send('Input.synthesizeScrollGesture', {
                    x: before.x + before.width * 0.4,
                    y: before.y + before.height * 0.7,
                    xDistance: x,
                    yDistance: y,
                    gestureSourceType: 'touch'
                })
            }
            await touch.detach()
            await table.boardAtRest(pickedBoard(table))
            expect(await boxOf(pickedBoard(table))).toEqual(before)
            expect(await viewOf(table)).toEqual(view)
            expect(await boxOf(page.locator('[data-board-surface] [data-map-box]'))).toEqual(map)
        })

        test('R-X.1 a board read over a picked one gives the pick back as it stood', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, true)
            await pick(table, 'merchant')
            await table.press(litPieces(table).first())
            const staged = page.locator('[data-trade-pips]')
            await expect(staged).toHaveAttribute('data-trade-pips', '1')
            const knight = page.getByRole('button', { name: 'Read the Knight guild' })
            await knight.press('Enter')
            await table.grown(readBoard(table))
            expect(await ownAt(readBoard(table), [{ x: width / 2, y: height / 2 }])).toEqual([true])
            await page.keyboard.press('Escape')
            await expect(readBoard(table)).toHaveCount(0)
            await expect(staged).toHaveAttribute('data-trade-pips', '1')
        })
    })
}

test.describe('a phone too short for the whole width', () => {
    test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true })

    test('R-3.16 the board gives way to the card’s foot, and Forfeit still takes its press', async ({
        page
    }) => {
        await openFixture(page, 'guild-pick')
        const table = new ScenarioTable(page, true)
        const board = await pick(table, 'merchant')
        expect(Math.abs(board.height / board.width - Tall)).toBeLessThan(0.02)
        await expect(forfeit(table)).toBeInViewport({ ratio: 1 })
        await expectPressable(table, forfeit(table))
        expect(meets(await boxOf(forfeit(table)), board)).toBe(false)
        await expectPressable(table, litPieces(table))
    })
})

/** The first is as short as a phone's page with a bar above the table. */
for (const { name, width, height } of [
    { name: '375x712', width: 375, height: 712 },
    { name: '375x812', width: 375, height: 812 },
    { name: '390x844', width: 390, height: 844 }
]) {
    test.describe(`a guild read over the hand at ${name}`, () => {
        test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

        for (const fixture of ['guild-pick', 'standings-five-seats']) {
            test(`R-1.2.3 its stars stand on the board’s foot, clear of the hand’s dots, in ${fixture}`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await table.boardAtRest()
                await table.readGuild('merchant')
                const board = await boxOf(readBoard(table))
                const stars = await boxOf(page.locator('[data-guild-read-chip]'))
                const foot = board.y + board.height
                expect(stars.y).toBeLessThan(foot - 8)
                expect(stars.y + stars.height).toBeGreaterThan(foot)
                const dots = await boxOf(page.locator('[data-hand-dots]'))
                expect(stars.y + stars.height + 8).toBeLessThanOrEqual(dots.y)
            })
        }
    })
}

test.describe('a phone turned while a guild is read', () => {
    test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

    test('R-1.2.3 the read board is placed again by the room the phone now gives it, and goes back to its place', async ({
        page
    }) => {
        await openFixture(page, 'guild-pick')
        const table = new ScenarioTable(page, true)
        await table.boardAtRest()
        await table.readGuild('merchant')
        const turned = { width: 812, height: 375 }
        // By the view, as a phone turned back may stand at another pane of the page.
        const placed = async () => {
            await table.boardAtRest(readBoard(table))
            const box = await boxOf(readBoard(table))
            const view = await viewOf(table)
            return { ...box, x: box.x - view.x, y: box.y - view.y }
        }
        const heightBecomes = (inside: (height: number) => boolean) =>
            expect.poll(async () => inside((await boxOf(readBoard(table))).height)).toBe(true)
        const upright = await placed()
        await page.setViewportSize(turned)
        await heightBecomes((height) => height < turned.height)
        await table.boardAtRest(readBoard(table))
        const box = await boxOf(readBoard(table))
        const stars = await boxOf(page.locator('[data-guild-read-chip]'))
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(turned.width)
        expect(stars.y + stars.height).toBeLessThanOrEqual(turned.height)
        await page.setViewportSize({ width: 375, height: 812 })
        await heightBecomes((height) => height > turned.height)
        const again = await placed()
        for (const side of ['x', 'y', 'width', 'height'] as const) {
            expect(Math.abs(again[side] - upright[side]), side).toBeLessThanOrEqual(1)
        }
        await page.setViewportSize(turned)
        await heightBecomes((height) => height < turned.height)
        await table.boardAtRest(readBoard(table))
        const slot = await boxOf(page.locator('[data-guild-slot="merchant"]'))
        const last = await readBoard(table).evaluate(async (board) => {
            const ended = new Promise<DOMRect>((resolve) => {
                const look = () => {
                    const [back] = board.getAnimations()
                    if (!back?.effect) {
                        requestAnimationFrame(look)
                        return
                    }
                    back.pause()
                    back.currentTime = Number(back.effect.getTiming().duration) - 0.001
                    resolve(board.getBoundingClientRect())
                    back.finish()
                }
                requestAnimationFrame(look)
            })
            board.dispatchEvent(new MouseEvent('click', { bubbles: true }))
            const { x, y, width, height } = await ended
            return { x, y, width, height }
        })
        expect(Math.abs(last.x + last.width / 2 - slot.x - slot.width / 2)).toBeLessThan(4)
        expect(Math.abs(last.y + last.height / 2 - slot.y - slot.height / 2)).toBeLessThan(4)
        await expect(readBoard(table)).toHaveCount(0)
    })
})
