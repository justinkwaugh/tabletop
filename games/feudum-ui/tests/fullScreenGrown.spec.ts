import type { Page } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import type { GuildId } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { expectPressable, meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

interface CardFrame {
    readonly cards: readonly BoundingBox[]
    /** In ms; both nought where it stands. */
    readonly run: number
    readonly length: number
    readonly chips: number
    readonly strip: boolean
}

interface ScrollFrame {
    readonly scroll: boolean
    readonly card: boolean
}

declare global {
    interface Window {
        feudumAside?: CardFrame[]
        feudumScroll?: ScrollFrame[]
    }
}

const Screens = [
    { viewport: { width: 768, height: 1024 }, touch: true },
    { viewport: { width: 1024, height: 768 }, touch: true },
    { viewport: { width: 1440, height: 900 }, touch: false }
] as const

const AsideMs = 400
const AwayPx = 3
const ReturnMs = 150
const BoardShape = 354 / 500

/** R-4.6.2, R-4.6.3 */
const Trades: readonly (readonly [GuildId, string])[] = [
    ['merchant', 'guild-pick'],
    ['alchemist', 'guild-pick'],
    ['noble', 'guild-noble-trade'],
    ['knight', 'guild-knight-trade'],
    ['monk', 'guild-monk-trade'],
    ['farmer', 'guild-farmer-trade-push']
]

/** R-4.6.4, R-4.6.5 */
const Pairs: readonly (readonly [GuildId, string, 'pull' | 'push'])[] = [
    ['merchant', 'guild-merchant-pull', 'pull'],
    ['alchemist', 'guild-alchemist-push', 'push'],
    ['noble', 'guild-noble-pull', 'pull'],
    ['knight', 'guild-knight-push', 'push'],
    ['monk', 'guild-monk-push', 'push'],
    ['farmer', 'guild-farmer-push', 'push']
]

const BoardParts =
    ':is([data-guild-grown], [data-guild-grown-chip], [data-trade-tab], [data-tame-chip], [data-tame-cross], [data-guild-feast], [data-guild-open])'
const BoardPresses =
    ':is([data-trade-role="lit"], [data-guild-open], [data-guild-feast], [data-tame-chip], [data-tame-cross])'
const PairParts = ':is([data-guild-grown], [data-pair-reward], [data-pair-count])'
const PairPresses = ':is([data-pair-role="lit"], [data-pair-count] button)'

const strip = (table: ScenarioTable) => table.page.locator('dialog:modal [data-hand-strip]')
const beside = (table: ScenarioTable) => table.page.locator('[data-pick-card] [data-played-place]')
const map = (table: ScenarioTable) => table.page.locator('[data-board-surface]')
const viewOf = (table: ScenarioTable) =>
    boxOf(table.page.locator('dialog:modal .scaling-surface > :first-child'))
const layer = (table: ScenarioTable) => table.page.locator('[data-guild-pick-layer]')

const tableOf = async (page: Page) =>
    new ScenarioTable(page, await page.evaluate(() => navigator.maxTouchPoints > 0))

async function openInFullScreen(page: Page, fixture: string) {
    await openFixture(page, fixture)
    const table = await tableOf(page)
    await table.press(page.getByRole('button', { name: 'Enter full screen' }))
    await expect(page.locator('dialog:modal')).toHaveCount(1)
    await table.boardAtRest()
    return table
}

async function grow(table: ScenarioTable, guild: GuildId) {
    await table.press(table.pick(`guild:${guild}`).locator('[role="button"]').first())
    await table.boardAtRest(table.grownGuild().first())
}

async function openGrown(page: Page, fixture: string, guild: GuildId) {
    const table = await openInFullScreen(page, fixture)
    await table.playCard('Guild')
    await grow(table, guild)
    return table
}

/** R-3.3 */
async function migrateThenGuild(table: ScenarioTable) {
    await table.press(table.twoCards())
    await table.playCard('Migrate')
    await table.playCard('Guild')
    await table.pressPick('space:space.forest.2')
    await table.press(table.popupRowStarting('Farmer, '))
    await table.settled()
    await table.boardAtRest()
}

/** R-3.3 A Tax waits on it. */
async function guildThenTax(table: ScenarioTable) {
    await table.press(table.twoCards())
    await table.playCard('Guild')
    await table.playCard('Tax')
    await table.boardAtRest()
}

async function cardBoxes(table: ScenarioTable, faces: number): Promise<BoundingBox[]> {
    await expect(beside(table)).toHaveCount(faces)
    const chips = table.page.locator('[data-pick-card] button.chip')
    return Promise.all([...(await beside(table).all()), ...(await chips.all())].map(boxOf))
}

async function expectClearOfTheCard(
    table: ScenarioTable,
    parts: string,
    presses: string,
    faces = 1
) {
    await table.boardAtRest(layer(table).locator(parts))
    await expect(strip(table)).toHaveCount(0)
    const view = await viewOf(table)
    const cards = await cardBoxes(table, faces)
    const wrong: string[] = []
    const cut = (box: BoundingBox) =>
        box.x < view.x - 1 ||
        box.y < view.y - 1 ||
        box.x + box.width > view.x + view.width + 1 ||
        box.y + box.height > view.y + view.height + 1
    for (const part of await layer(table).locator(parts).all()) {
        const name = await part.evaluate((element) => {
            const own = element
                .getAttributeNames()
                .filter((one) => one.startsWith('data-') && !one.startsWith('data-world'))
            return own.map((one) => `${one}=${element.getAttribute(one)}`).join(' ')
        })
        const box = await boxOf(part)
        if (cut(box)) wrong.push(`${name} is cut`)
        if (cards.some((card) => meets(card, box))) wrong.push(`${name} meets the card`)
    }
    wrong.push(...cards.filter(cut).map(() => 'the card is cut'))
    expect(wrong).toEqual([])
    await expectPressable(table, layer(table).locator(presses))
    await expectPressable(table, table.page.locator('[data-pick-card] button.chip'))
}

async function watchTheCard(table: ScenarioTable, kind = 'guild') {
    await table.page.evaluate((watched) => {
        const frames: CardFrame[] = []
        window.feudumAside = frames
        const seen = (one: Element) => one.checkVisibility({ visibilityProperty: true })
        const watch = () => {
            const cards = [
                ...document.querySelectorAll(
                    `[data-played-card="${watched}"], [data-hand-card="${watched}"] button.face`
                )
            ].filter(seen)
            const motion = cards
                .flatMap((one) => one.closest('[data-played-key]')?.getAnimations() ?? [])
                .find(({ playState }) => playState === 'running')
            frames.push({
                cards: cards.map((one) => {
                    const { x, y, width, height } = one.getBoundingClientRect()
                    return { x, y, width, height }
                }),
                run: Number(motion?.currentTime ?? 0),
                length: Number(motion?.effect?.getComputedTiming().duration ?? 0),
                chips: [...document.querySelectorAll('[data-played-slot] button.chip')].filter(seen)
                    .length,
                strip: document.querySelector('dialog:modal [data-hand-strip]') !== null
            })
            requestAnimationFrame(watch)
        }
        requestAnimationFrame(watch)
    }, kind)
    return () => table.page.evaluate(() => window.feudumAside ?? [])
}

async function watchTheScroll(table: ScenarioTable) {
    await table.page.evaluate(() => {
        const frames: ScrollFrame[] = []
        window.feudumScroll = frames
        const seen = (one: Element) => one.checkVisibility({ visibilityProperty: true })
        const watch = () => {
            const scroll = document.querySelector('[data-tax-scroll]')
            const card = document.querySelector('[data-played-place="tax"]')
            if (scroll && card) {
                frames.push({ scroll: seen(scroll), card: seen(card) })
            }
            requestAnimationFrame(watch)
        }
        requestAnimationFrame(watch)
    })
    return () => table.page.evaluate(() => window.feudumScroll ?? [])
}

const pressInPage = (table: ScenarioTable, ...selectors: readonly string[]) =>
    table.page.evaluate((all) => {
        for (const selector of all) {
            const target =
                selector === 'undo'
                    ? [...document.querySelectorAll('button')].find(
                          ({ textContent }) => textContent?.trim() === 'Undo'
                      )
                    : document.querySelector(selector)
            if (!target) {
                throw new Error(`${selector} is on the page`)
            }
            target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
        }
    }, selectors)

const guildPress = (guild: GuildId) =>
    `[data-board-surface] [data-pick="guild:${guild}"] [role="button"]`

const middle = ({ x, y, width, height }: BoundingBox) => ({ x: x + width / 2, y: y + height / 2 })
const apart = (a: BoundingBox, b: BoundingBox) =>
    Math.hypot(middle(a).x - middle(b).x, middle(a).y - middle(b).y)
const eased = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)

function expectOneWay(frames: readonly CardFrame[], from: BoundingBox, to: BoundingBox) {
    expect(frames.filter(({ cards }) => cards.length !== 1)).toEqual([])
    const way = frames.map(({ cards: [card], run, length }) => ({
        left: card ? apart(card, to) : 0,
        due: length > 0 ? apart(from, to) * (1 - eased(run / length)) : undefined
    }))
    expect(
        way.filter(
            ({ left, due }) =>
                Math.min(
                    Math.abs(left - (due ?? 0)),
                    due === undefined ? Math.abs(left - apart(from, to)) : Infinity
                ) > AwayPx
        )
    ).toEqual([])
    const back = way.filter(({ left }, at) => at > 0 && left > (way[at - 1]?.left ?? left) + 1)
    expect(back).toEqual([])
    const moving = frames.filter(({ length }) => length > 0)
    expect(moving.length).toBeGreaterThan(4)
    // The motion starts a frame or two after the press, so it is that much short of the whole.
    const [first] = moving
    expect(first?.length ?? 0).toBeLessThanOrEqual(AsideMs)
    expect(first?.length ?? 0).toBeGreaterThan(AsideMs * 0.6)
    expect(moving.filter(({ chips }) => chips > 0)).toEqual([])
    expect(way.at(-1)?.left).toBeLessThan(1)
    expect(frames.at(-1)?.chips).toBeGreaterThan(0)
}

for (const { viewport, touch } of Screens) {
    test.describe(`Contract, Full screen: a guild board grown at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: touch, isMobile: touch })

        for (const [guild, fixture] of Trades) {
            test(`R-4.6.3 the ${guild}’s stands whole, clear of the played card at the right, each lit thing pressed at its middle`, async ({
                page
            }) => {
                const table = await openGrown(page, fixture, guild)
                await expectClearOfTheCard(table, BoardParts, BoardPresses)
                if (guild === 'knight') {
                    await table.press(layer(table).locator('[data-trade-role="lit"]').first())
                    await expect(layer(table).locator('[data-tame-chip]')).not.toHaveCount(0)
                    await expectClearOfTheCard(table, BoardParts, BoardPresses)
                }
            })
        }

        for (const [guild, fixture, fn] of Pairs) {
            test(`R-4.6.4, R-4.6.5 the two of a ${guild} ${fn} stand whole, clear of the card, before a pick and after one`, async ({
                page
            }) => {
                const table = await openGrown(page, fixture, guild)
                await table.openOnGrown(fn)
                await expect(layer(table).locator('[data-guild-pair]')).toHaveCount(2)
                await expectClearOfTheCard(table, PairParts, PairPresses)
                const lit = layer(table).locator('[data-pair-role="lit"]')
                await table.press(lit.first())
                if ((await layer(table).locator('[data-guild-pair]').count()) > 0) {
                    await expectClearOfTheCard(table, PairParts, PairPresses)
                }
            })
        }

        test('R-3.16.3 a feast’s two stand whole, clear of the card', async ({ page }) => {
            const table = await openGrown(page, 'guild-feast', 'merchant')
            await expectClearOfTheCard(table, BoardParts, BoardPresses)
            await table.press(layer(table).locator('[data-guild-feast]').first())
            await expect(layer(table).locator('[data-guild-pair]')).toHaveCount(2)
            await expectClearOfTheCard(table, PairParts, PairPresses)
        })

        test('R-3.15 Repeat with Guild stand both at the right, clear of the board', async ({
            page
        }) => {
            const table = await openInFullScreen(page, 'guild-pick-repeat')
            await table.playCard('Repeat')
            await table.replay('Guild')
            await expect(strip(table).locator('[data-played-place]')).toHaveCount(2)
            await grow(table, 'merchant')
            await expectClearOfTheCard(table, BoardParts, BoardPresses, 2)
        })

        for (const [order, open, chips] of [
            ['the first done', migrateThenGuild, 1],
            ['the second waiting', guildThenTax, 1]
        ] as const) {
            test(`R-3.3 two cards, ${order}, leave a board within 40 px of its size beside one`, async ({
                page
            }) => {
                const alone = await openGrown(page, 'undo-two-cards', 'alchemist')
                const { width: beside1 } = await boxOf(alone.grownGuild())
                const [one] = await cardBoxes(alone, 1)
                const table = await openInFullScreen(page, 'undo-two-cards')
                await open(table)
                await grow(table, 'alchemist')
                await expectClearOfTheCard(table, BoardParts, BoardPresses, 2)
                const { width: beside2 } = await boxOf(table.grownGuild())
                expect(beside1 - beside2).toBeLessThanOrEqual(40)
                await expect(page.locator('[data-pick-card] button.chip')).toHaveCount(chips)
                const [first, second] = await cardBoxes(table, 2)
                expect(second.x + second.width).toBeCloseTo(one.x + one.width, 0)
                expect(second.x - first.x).toBeCloseTo(
                    viewport.width === 768 ? 20 : first.width + 8,
                    0
                )
                const whole = beside(table).locator('[data-played-card="guild"]')
                expect(
                    await whole.evaluate((face) => {
                        const { x, y, width, height } = face.getBoundingClientRect()
                        return [0.1, 0.5, 0.9].every((across) => {
                            const hit = document.elementFromPoint(
                                x + width * across,
                                y + height / 2
                            )
                            return hit?.closest('[data-played-place="guild"]') !== null
                        })
                    })
                ).toBe(true)
                if (viewport.width === 768) {
                    const small = await layer(table)
                        .locator(BoardPresses)
                        .evaluateAll((all) =>
                            all
                                .map((each) => each.getBoundingClientRect())
                                .filter(({ width, height }) => Math.min(width, height) < 44)
                        )
                    expect(small).toEqual([])
                }
            })
        }

        test('R-3.16 the strip goes until Undo, the map still, and one card stands at a time', async ({
            page
        }) => {
            const table = await openInFullScreen(page, 'guild-pick')
            await table.playCard('Guild')
            const stood = await boxOf(map(table))
            await grow(table, 'merchant')
            await expect(strip(table)).toHaveCount(0)
            expect(await boxOf(map(table))).toEqual(stood)
            const [card] = await cardBoxes(table, 1)
            await pressInPage(table, guildPress('alchemist'))
            await table.boardAtRest(table.grownGuild())
            expect(await cardBoxes(table, 1)).toContainEqual(card)
            await table.press(table.undo())
            await expect(strip(table).locator('[data-played-place]')).toHaveCount(1)
            await expect(beside(table)).toHaveCount(0)
            await table.boardAtRest()
            expect(await boxOf(map(table))).toEqual(stood)
        })

        for (const [held, fixture, writs] of [
            ['', 'guild-pick', 0],
            [', writs held', 'writs-mat-guild', 3]
        ] as const) {
            test(`R-3.16 full screen entered with a board grown${held} holds the map still as Undo puts it back`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = await tableOf(page)
                await table.playCard('Guild')
                await grow(table, 'merchant')
                await table.press(page.getByRole('button', { name: 'Enter full screen' }))
                await table.boardAtRest()
                await expect(beside(table)).toHaveCount(1)
                await expect(strip(table)).toHaveCount(0)
                const stood = await boxOf(map(table))
                await table.press(table.undo())
                await expect(strip(table)).toHaveCount(1)
                await expect(strip(table).locator('[data-mat-writ]')).toHaveCount(writs)
                await table.boardAtRest()
                const after = await boxOf(map(table))
                for (const side of ['x', 'y', 'width', 'height'] as const) {
                    expect(Math.abs(after[side] - stood[side]), side).toBeLessThanOrEqual(0.1)
                }
            })
        }

        test('R-3.16 a grown board is as large as out of the card’s way, narrower only where it would lie over it', async ({
            page
        }) => {
            const table = await openGrown(page, 'guild-pick', 'merchant')
            const { x, width } = await boxOf(table.grownGuild())
            const view = await viewOf(table)
            const [card] = await cardBoxes(table, 1)
            expect(Math.abs(x + width / 2 - view.x - view.width / 2)).toBeLessThanOrEqual(1)
            const whole = Math.min(view.width - 16, (view.height - 52) * BoardShape)
            if (viewport.width > 1000) {
                expect(card.x - x - width).toBeGreaterThan(12)
                expect(width / whole).toBeGreaterThan(0.94)
            } else {
                expect(x + width).toBeLessThan(card.x)
                expect(card.x - x - width).toBeLessThanOrEqual(30)
            }
        })

        test('Contract, Full screen: plus and minus stand while the strip is away', async ({
            page
        }) => {
            const table = await openGrown(page, 'guild-pick', 'merchant')
            const row = page.locator(ZoomRow).locator('button:visible')
            await expect(row).toHaveCount(2)
            await expectPressable(table, row)
            await table.press(table.undo())
            await expect(row).toHaveCount(0)
        })

        test('R-3.16 the card goes beside the board in one glide, and back on Undo', async ({
            page
        }) => {
            const table = await openInFullScreen(page, 'guild-pick')
            await table.playCard('Guild')
            const card = page.locator('[data-played-card="guild"]')
            const from = await boxOf(card)
            const frames = await watchTheCard(table)
            await pressInPage(table, guildPress('merchant'))
            await table.boardAtRest(table.grownGuild())
            const to = await boxOf(card)
            const aside = await frames()
            expectOneWay(aside, from, to)
            expect(aside.at(-1)?.strip).toBe(false)
            const back = await watchTheCard(table)
            await pressInPage(table, 'undo')
            await table.settled()
            await table.boardAtRest()
            const ways = await back()
            expect(ways.filter(({ cards }) => cards.length !== 1)).toEqual([])
            const lefts = ways.map(({ cards: [one] }) => (one ? apart(one, from) : 0))
            expect(lefts.filter((left, at) => left > (lefts[at - 1] ?? left) + 1)).toEqual([])
            expect(lefts.at(-1)).toBeLessThan(1)
            expect(ways.at(-1)?.strip).toBe(true)
            // R-X.2 The way back is 0.15 s, begun a frame late.
            const moving = ways.filter(({ length }) => length > 0)
            expect(moving.length).toBeGreaterThan(1)
            expect(Math.max(...moving.map(({ length }) => length))).toBeLessThanOrEqual(ReturnMs)
        })

        test('R-3.12 a Tax’s scroll is seen with the card it stands on, as a guild’s trade is sent', async ({
            page
        }) => {
            for (const full of [false, true]) {
                await openFixture(page, 'cards-sulfur-pouch')
                const table = await tableOf(page)
                if (full) {
                    await table.press(page.getByRole('button', { name: 'Enter full screen' }))
                    await table.boardAtRest()
                }
                await guildThenTax(table)
                await grow(table, 'merchant')
                const frames = await watchTheScroll(table)
                const lit = layer(table).locator('[data-trade-role="lit"]')
                const done = page.locator('[data-played-done]')
                while ((await table.grownGuild().count()) > 0) {
                    await table.press((await lit.count()) > 0 ? lit.first() : done)
                }
                await expect(page.locator('[data-tax-scroll]')).toBeVisible()
                const shown = await frames()
                expect(shown.filter(({ scroll, card }) => scroll !== card)).toEqual([])
                const waits = shown.filter(({ scroll }) => !scroll)
                expect(waits.length > 4, full ? 'in full screen' : 'out of it').toBe(full)
            }
        })

        test('R-4.4.2 a new writ beside a card that keeps its place is seen at once, as a grown guild’s Action lands', async ({
            page
        }) => {
            await openFixture(page, 'writs-mat-guild')
            const table = await tableOf(page)
            await table.playCard('Guild')
            await grow(table, 'merchant')
            const stood = await boxOf(page.locator('[data-played-place="guild"]'))
            // A guild's own writs lie over the map first, so one that lands at once is staged.
            const seen = await page.evaluate(async () => {
                const session = window.feudumSession
                const shown = session.gameState
                const next: typeof shown = Reflect.construct(shown.constructor, [
                    structuredClone(shown.dehydrate())
                ])
                next.getPlayerState(session.myPlayerId ?? '')
                    .requireWrits()
                    .push('writ.mandate.7')
                session.beforeNewState({ kind: 'own-action', actions: [], intent: 'actions' })
                session.gameState = next
                const frames: boolean[] = []
                for (let frame = 0; frame < 20; frame += 1) {
                    await new Promise((resolve) => requestAnimationFrame(resolve))
                    const writ = document.querySelector('[data-mat-writ="writ.mandate.7"]')
                    if (writ) {
                        frames.push(writ.checkVisibility({ visibilityProperty: true }))
                    }
                }
                return frames
            })
            expect(seen.length).toBeGreaterThan(15)
            expect(seen.filter((one) => !one)).toEqual([])
            const { y, height } = await boxOf(page.locator('[data-played-place="guild"]'))
            expect([y, height]).toEqual([stood.y, stood.height])
        })
    })
}

for (const { viewport, touch } of [Screens[0], Screens[2]]) {
    test.describe(`Contract, Full screen: the card on its way at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: touch, isMobile: touch })

        for (const [name, again] of [
            ['the same board pressed twice', 'merchant'],
            ['another board pressed at once', 'alchemist']
        ] as const) {
            test(`R-3.16 ${name}: the card never turns back`, async ({ page }) => {
                const table = await openInFullScreen(page, 'guild-pick')
                await table.playCard('Guild')
                const frames = await watchTheCard(table)
                await pressInPage(table, guildPress('merchant'))
                await page.waitForTimeout(100)
                await page.evaluate((press) => {
                    document
                        .querySelector(press)
                        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
                }, guildPress(again))
                await table.boardAtRest(table.grownGuild())
                const to = await boxOf(page.locator('[data-played-card="guild"]'))
                const way = await frames()
                expect(way.filter(({ cards }) => cards.length !== 1)).toEqual([])
                const lefts = way.map(({ cards: [one] }) => (one ? apart(one, to) : 0))
                expect(lefts.filter((left, at) => left > (lefts[at - 1] ?? left) + 1)).toEqual([])
                expect(lefts.at(-1)).toBeLessThan(1)
                await expect(beside(table)).toHaveCount(1)
            })
        }

        test('R-3.16 Undo on the way turns the card back from where it is, and the next press grows', async ({
            page
        }) => {
            const table = await openInFullScreen(page, 'guild-pick')
            await table.playCard('Guild')
            const from = await boxOf(page.locator('[data-played-card="guild"]'))
            const frames = await watchTheCard(table)
            await pressInPage(table, guildPress('merchant'))
            await page.waitForTimeout(220)
            await pressInPage(table, 'undo')
            await table.settled()
            await table.boardAtRest()
            const way = await frames()
            expect(way.filter(({ cards }) => cards.length !== 1)).toEqual([])
            const lefts = way.map(({ cards: [one] }) => (one ? apart(one, from) : 0))
            const far = lefts.indexOf(Math.max(...lefts))
            const turns = lefts.filter(
                (left, at) =>
                    at > 0 && (at <= far ? left < lefts[at - 1] - 1 : left > lefts[at - 1] + 1)
            )
            expect(turns).toEqual([])
            expect(lefts.at(-1)).toBeLessThan(1)
            await expect(strip(table).locator('[data-played-place]')).toHaveCount(1)
            await grow(table, 'merchant')
            await expect(beside(table)).toHaveCount(1)
        })

        test('R-3.3 beside a done card it goes there in one glide too', async ({ page }) => {
            const table = await openInFullScreen(page, 'undo-two-cards')
            await migrateThenGuild(table)
            const card = page.locator('[data-played-card="guild"]')
            const from = await boxOf(card)
            const frames = await watchTheCard(table)
            await pressInPage(table, guildPress('alchemist'))
            await table.boardAtRest(table.grownGuild())
            expectOneWay(await frames(), from, await boxOf(card))
        })

        for (const [guild, fixture] of Trades) {
            const onTheMap = guild === 'knight' || guild === 'farmer'
            test(`R-4.6.3 a ${guild} trade ${onTheMap ? 'that picks on the map brings the card back to the strip once' : 'sent leaves the card at the side until it goes'}`, async ({
                page
            }) => {
                const table = await openGrown(page, fixture, guild)
                const side = await boxOf(page.locator('[data-played-card="guild"]'))
                const frames = await watchTheCard(table)
                if (guild === 'knight') {
                    await table.press(layer(table).locator('[data-trade-role="lit"]').first())
                    await table.press(layer(table).locator('[data-tame-chip]').first())
                } else if (guild === 'farmer') {
                    await table.press(layer(table).locator('[data-guild-open="trade"]'))
                } else {
                    const lit = layer(table).locator('[data-trade-role="lit"]')
                    const done = page.locator('[data-played-done]')
                    while ((await table.grownGuild().count()) > 0) {
                        await table.press((await lit.count()) > 0 ? lit.first() : done)
                    }
                }
                await table.settled()
                await table.boardAtRest()
                const way = await frames()
                expect(way.filter(({ cards }) => cards.length > 1)).toEqual([])
                const shown = way.flatMap(({ cards }) => cards)
                if (onTheMap) {
                    await expect(strip(table).locator('[data-played-place]')).toHaveCount(1)
                    const lefts = shown.map((one) => apart(one, side))
                    expect(lefts.filter((left, at) => left < (lefts[at - 1] ?? left) - 1)).toEqual(
                        []
                    )
                    expect(new Set(lefts.map(Math.round)).size).toBeGreaterThan(4)
                } else {
                    expect(shown.filter((one) => apart(one, side) > 1)).toEqual([])
                }
            })
        }
    })
}

test.describe('Contract, Local motion: a board grown in full screen with motion reduced', () => {
    test.use({ viewport: Screens[2].viewport, contextOptions: { reducedMotion: 'reduce' } })

    test('R-3.16 the card’s first frame beside the board is in its place', async ({ page }) => {
        const table = await openInFullScreen(page, 'guild-pick')
        await table.playCard('Guild')
        const card = page.locator('[data-played-card="guild"]')
        const from = await boxOf(card)
        const frames = await watchTheCard(table)
        await pressInPage(table, guildPress('merchant'))
        await table.boardAtRest(table.grownGuild())
        const to = await boxOf(card)
        expect(apart(from, to)).toBeGreaterThan(100)
        const strays = (await frames()).filter(
            ({ cards }) =>
                cards.length !== 1 ||
                cards.some((one) => Math.min(apart(one, from), apart(one, to)) > 1)
        )
        expect(strays).toEqual([])
    })
})

for (const viewport of [
    { width: 812, height: 375 },
    { width: 667, height: 375 }
]) {
    test.describe(`Contract, Full screen: held sideways at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true })

        test('R-3.16 the card changes place beside a grown board at once, with no frame between', async ({
            page
        }) => {
            const table = await openInFullScreen(page, 'guild-pick')
            await table.playCard('Guild')
            await table.boardAtRest()
            const card = page.locator('[data-played-card="guild"]')
            const from = await boxOf(card)
            const frames = await watchTheCard(table)
            await pressInPage(table, guildPress('merchant'))
            await table.boardAtRest(table.grownGuild())
            const to = await boxOf(card)
            const strays = (await frames()).filter(
                ({ cards }) =>
                    cards.length !== 1 ||
                    cards.some((one) => Math.min(apart(one, from), apart(one, to)) > 1)
            )
            expect(strays).toEqual([])
        })
    })
}
