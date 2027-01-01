import { expect, test } from './errorWatch.js'
import { boxOf, shot } from './helpers.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

const Phones = [
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const

/**
 * `tooLarge`: its lit rings together are larger than the room the strip leaves, so a glow marks
 * what isn't in sight.
 */
const Picks: readonly {
    readonly fixture: string
    readonly card: string
    readonly popupAt?: string
    readonly tooLarge?: true
    readonly stays?: true
}[] = [
    {
        fixture: 'move-board-or-place',
        card: 'Move',
        popupAt: 'space:space.badlands.3',
        stays: true
    },
    {
        fixture: 'move-port-abandoned',
        card: 'Move',
        popupAt: 'space:space.desert.2',
        tooLarge: true
    },
    { fixture: 'move-reach-three', card: 'Move', tooLarge: true },
    { fixture: 'move-ferry', card: 'Move' },
    { fixture: 'move-way-popup', card: 'Move', tooLarge: true },
    {
        fixture: 'cards-tend-landscape',
        card: 'Improve',
        popupAt: 'space:space.forest.2',
        stays: true
    },
    { fixture: 'cards-migrate', card: 'Migrate', popupAt: 'space:space.desert.3', tooLarge: true },
    // These stand over the strip wherever the map rests at these sizes, so they guard the rest.
    { fixture: 'cards-improve-farm', card: 'Improve' },
    { fixture: 'cards-improve-town', card: 'Improve' },
    { fixture: 'cards-influence-two', card: 'Influence' },
    { fixture: 'cards-harvest-farmer', card: 'Harvest' },
    { fixture: 'cards-harvest-bead', card: 'Harvest', popupAt: 'space:space.desert.3' },
    { fixture: 'cards-harvest-beads', card: 'Harvest', popupAt: 'space:space.desert.3' },
    { fixture: 'cards-tax-knight', card: 'Tax' },
    { fixture: 'conquer-monster', card: 'Conquer' },
    { fixture: 'conquer-feudum', card: 'Conquer' }
]

const Pilfers = [
    { fixture: 'move-pilfers', goods: ['iron', 'wood', 'food'], tile: false },
    { fixture: 'move-pilfers-four', goods: ['saltpeter', 'iron', 'wood', 'food'], tile: false },
    {
        fixture: 'move-pilfers-six',
        goods: ['saltpeter', 'sulfur', 'iron', 'wood', 'food'],
        tile: true
    }
] as const

/** Their panel stands over the strip at these sizes, so they guard the rest. */
const Fights = [
    ['conquer-monster', 'monster:behemoth'],
    ['conquer-feudum', 'feudum:space.forest.2'],
    ['conquer-broken', 'pawn:p1:1']
] as const

async function playInFullScreen(table: ScenarioTable, card: string) {
    await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
    await expect(table.page.locator('dialog:modal')).toHaveCount(1)
    await table.boardAtRest()
    await table.playCard(card)
    await table.boardAtRest()
}

const stripOf = (table: ScenarioTable) => boxOf(table.page.locator('.expanded-hand'))

interface Reach {
    readonly tooLarge: boolean
    readonly whole: readonly string[]
    readonly apart: readonly string[]
    readonly cut: readonly string[]
    readonly covered: readonly string[]
    readonly unmarked: readonly string[]
}

async function reachOf(table: ScenarioTable, from?: string): Promise<Reach> {
    const strip = await stripOf(table)
    return table.page.evaluate(
        ({ stripTop, from }) => {
            const edge = 2
            const slack = 1
            const frame = document.querySelector('dialog:modal .scaling-surface')
            const view = frame?.firstElementChild?.getBoundingClientRect() ?? new DOMRect()
            const glows = [...document.querySelectorAll('[data-edge-glow]')]
                .filter((glow) => glow.getBoundingClientRect().bottom <= stripTop + slack)
                .map((glow) => glow.getAttribute('data-edge-glow'))
            const rings = [
                ...document.querySelectorAll('[data-board-surface] [data-pick-role="lit"]')
            ].map((pick) => {
                const ring = (pick.querySelector(':scope > rect') ?? pick).getBoundingClientRect()
                const middle = { x: ring.x + ring.width / 2, y: ring.y + ring.height / 2 }
                const past = [
                    { side: 'left', by: view.left - middle.x },
                    { side: 'right', by: middle.x - view.right },
                    { side: 'top', by: view.top - middle.y },
                    { side: 'bottom', by: middle.y - stripTop }
                ].flatMap(({ side, by }) => (by > 0 ? [side] : []))
                const top = document.elementFromPoint(middle.x, middle.y)
                return {
                    name: pick.getAttribute('data-pick') ?? 'a pick',
                    ring,
                    past,
                    under: top?.closest('[data-pick]') === pick ? undefined : top?.tagName,
                    whole:
                        ring.left >= view.left - slack &&
                        ring.right <= view.right + slack &&
                        ring.top >= view.top - slack &&
                        ring.bottom <= stripTop + slack
                }
            })
            const span = (from: number[], to: number[]) => Math.max(...to) - Math.min(...from)
            const tooFar = (together: typeof rings) =>
                span(
                    together.map(({ ring }) => ring.left),
                    together.map(({ ring }) => ring.right)
                ) >
                    view.width - 2 * edge ||
                span(
                    together.map(({ ring }) => ring.top),
                    together.map(({ ring }) => ring.bottom)
                ) >
                    stripTop - view.top - 2 * edge
            const own = rings.filter(({ name }) => name === from)
            return {
                tooLarge: tooFar(rings),
                whole: rings.flatMap(({ name, whole }) => (whole ? [name] : [])),
                apart: rings.flatMap((one) =>
                    one.whole && own.length > 0 && tooFar([...own, one]) ? [one.name] : []
                ),
                cut: rings.flatMap(({ name, whole }) => (whole ? [] : [name])),
                covered: rings.flatMap(({ name, past, under }) =>
                    past.length === 0 && under ? [`${name} under ${under}`] : []
                ),
                unmarked: rings.flatMap(({ name, past }) =>
                    past.length > 0 && !past.some((side) => glows.includes(side))
                        ? [`${name} past the ${past.join(' and ')}`]
                        : []
                )
            }
        },
        { stripTop: strip.y, from }
    )
}

async function expectInReach(table: ScenarioTable, tooLarge: boolean): Promise<void> {
    await expect
        .poll(async () => {
            const { covered, unmarked, cut, tooLarge: larger } = await reachOf(table)
            return { covered, unmarked, cut: larger ? [] : cut, tooLarge: larger }
        })
        .toEqual({ covered: [], unmarked: [], cut: [], tooLarge })
}

/** In px. */
async function watchTheSlide(table: ScenarioTable) {
    const seen = await table.page.evaluateHandle(() => {
        const places: { x: number; y: number }[] = []
        const watch = () => {
            const view = document.querySelector('dialog:modal [data-board-surface]')
            const frame = view?.closest('.scaling-surface')
            if (view && frame) {
                const map = view.getBoundingClientRect()
                const { x, y } = frame.getBoundingClientRect()
                places.push({ x: map.x - x, y: map.y - y })
            }
            requestAnimationFrame(watch)
        }
        watch()
        return places
    })
    return () =>
        seen.evaluate((places) => {
            const between = (one: (typeof places)[number], other: (typeof places)[number]) =>
                Math.hypot(one.x - other.x, one.y - other.y)
            const way = places
                .slice(1)
                .reduce((sum, place, index) => sum + between(place, places[index]), 0)
            return { way, net: between(places[0], places[places.length - 1]) }
        })
}

async function chipsUnderTheStrip(table: ScenarioTable): Promise<string[]> {
    const strip = await stripOf(table)
    return table.page.evaluate((stripTop) => {
        const footOf = (element: Element) => element.getBoundingClientRect().bottom
        return [...document.querySelectorAll('[data-board-surface] [data-chip-of]')].flatMap(
            (chip) => {
                const name = chip.getAttribute('data-chip-of') ?? ''
                const pick = document.querySelector(
                    `[data-board-surface] [data-pick="${name}"][data-pick-role="lit"]`
                )
                const ring = pick?.querySelector(':scope > rect')
                return ring && footOf(ring) <= stripTop && footOf(chip) > stripTop + 1
                    ? [`${name}: ${Math.round(footOf(chip) - stripTop)} px`]
                    : []
            }
        )
    }, strip.y)
}

async function pilfersOverTheStrip(table: ScenarioTable): Promise<Record<string, number>> {
    const strip = await stripOf(table)
    return table.page.evaluate((stripTop) => {
        const frame = document.querySelector('dialog:modal .scaling-surface')
        const head = frame?.firstElementChild?.getBoundingClientRect().top ?? 0
        const slack = 1
        return Object.fromEntries(
            [...document.querySelectorAll('[data-board-surface] [data-chip-of]')].map((chip) => {
                const drawn = [
                    ...chip.querySelectorAll('[data-chip] > rect, [data-decline] circle')
                ]
                const boxes = drawn.map((part) => part.getBoundingClientRect())
                const foot = Math.max(...boxes.map(({ bottom }) => bottom)) - stripTop
                const top = Math.min(...boxes.map(({ top }) => top)) - head
                return [
                    chip.getAttribute('data-chip-of') ?? '',
                    foot > slack ? foot : top < -slack ? top : 0
                ]
            })
        )
    }, strip.y)
}

/** One with a Repeat it replays counts once. */
async function watchThePlayedCard(table: ScenarioTable) {
    const seen = await table.page.evaluateHandle(() => {
        const most = { cards: 0 }
        const watch = () => {
            const slots = [...document.querySelectorAll('[data-played-slot]')]
            const shown = slots.filter((slot) => getComputedStyle(slot).visibility === 'visible')
            most.cards = Math.max(most.cards, shown.length)
            requestAnimationFrame(watch)
        }
        watch()
        return most
    })
    return () => seen.evaluate(({ cards }) => cards)
}

const Grows = [
    { name: 'the Guild card', fixture: 'guild-pick', boards: ['merchant', 'alchemist'] },
    { name: 'a Feast', fixture: 'guild-feast', boards: [] },
    { name: 'Repeat with Guild', fixture: 'guild-pick-repeat', boards: ['merchant', 'noble'] }
] as const

const pressOf = (table: ScenarioTable, target: string) =>
    table.pick(target).locator('[role="button"]').first()

async function bringOverTheStrip(table: ScenarioTable, target: string, tooLarge: boolean) {
    const { y, height } = await boxOf(pressOf(table, target))
    const past = y + height / 2 - (await stripOf(table)).y
    if (tooLarge && past > 0) {
        await table.touchPan(0, -past - height)
        await table.boardAtRest()
    }
}

for (const phone of Phones) {
    const where = `${phone.width} x ${phone.height}`
    test.describe(`Contract, Full screen: a board grown for its pick held sideways at ${where}`, () => {
        test.use({ viewport: phone, hasTouch: true, isMobile: true })

        for (const { name, fixture, boards } of Grows) {
            test(`R-3.16 the played card stands in one place at a time, and the strip goes until Undo, the map still (${name})`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await table.press(page.getByRole('button', { name: 'Enter full screen' }))
                await expect(page.locator('dialog:modal')).toHaveCount(1)
                await table.boardAtRest()
                if (fixture === 'guild-pick-repeat') {
                    await table.playCard('Repeat')
                    await table.replay('Guild')
                } else {
                    await table.playCard('Guild')
                }
                await table.boardAtRest()
                const strip = page.locator('.expanded-hand')
                const beside = page.locator('[data-pick-card] [data-played-slot]')
                await expect(strip.locator('[data-played-slot]')).toHaveCount(1)
                const stood = await boxOf(page.locator('[data-board-surface]'))
                const lit = await page
                    .locator('[data-board-surface] [data-pick^="guild:"][data-pick-role="lit"]')
                    .evaluateAll((all) => all.map((one) => one.getAttribute('data-pick') ?? ''))
                const mostCards = await watchThePlayedCard(table)
                const theMapsWay = await watchTheSlide(table)
                const grows = boards.length > 0 ? boards.map((one) => `guild:${one}`) : lit
                expect(grows.length).toBeGreaterThan(1)
                for (const guild of grows) {
                    await pressOf(table, guild).tap()
                    await table.boardAtRest(table.grownGuild().first())
                    await expect(beside).toHaveCount(1)
                    await expect(page.locator('[data-played-forfeit]')).toHaveCount(1)
                    await expect(strip).toHaveCount(0)
                    await expect(page.locator('[data-foot-covered]')).toHaveCount(0)
                }
                await table.press(table.undo())
                await expect(strip.locator('[data-played-slot]')).toHaveCount(1)
                await expect(beside).toHaveCount(0)
                await table.boardAtRest()
                expect(await mostCards()).toBe(1)
                expect((await theMapsWay()).way).toBeLessThan(1)
                expect(await boxOf(page.locator('[data-board-surface]'))).toEqual(stood)
            })
        }

        test('R-4.6.4 the pick sent, the strip is back with one card or the hand, and the map slides once at most', async ({
            page
        }) => {
            await openFixture(page, 'guild-merchant-pull')
            const table = new ScenarioTable(page, true)
            await playInFullScreen(table, 'Guild')
            await pressOf(table, 'guild:merchant').tap()
            await table.boardAtRest(table.grownGuild().first())
            await table.openOnGrown('pull')
            await table.pressPair('good:iron', 'good:iron', 'good:wood')
            const mostCards = await watchThePlayedCard(table)
            const theMapsWay = await watchTheSlide(table)
            await table.press(page.locator('[data-played-done]'))
            await table.settled()
            await table.boardAtRest()
            await expect(page.locator('[data-pick-card]')).toHaveCount(0)
            await expect(page.locator('.expanded-hand')).toHaveCount(1)
            expect(await mostCards()).toBeLessThanOrEqual(1)
            const { way, net } = await theMapsWay()
            expect(way - net).toBeLessThan(1)
        })
    })
}

for (const phone of Phones) {
    test.describe(`Contract, Full screen: a phone held sideways at ${phone.width} x ${phone.height}`, () => {
        test.use({ viewport: phone, hasTouch: true, isMobile: true })

        for (const { fixture, card, popupAt, tooLarge = false, stays } of Picks) {
            test(`Contract, Pick framing: what is lit is in reach over the hand’s strip (${fixture})`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await playInFullScreen(table, card)
                await expect(table.lit()).not.toHaveCount(0)
                await expectInReach(table, tooLarge)
                await expect.poll(() => chipsUnderTheStrip(table)).toEqual([])
                await shot(page, `full-${fixture}-${phone.width}-lit`)
                if (!popupAt) {
                    return
                }
                await bringOverTheStrip(table, popupAt, tooLarge)
                const { whole, apart } = await reachOf(table, popupAt)
                const map = page.locator('[data-board-surface]')
                const before = await boxOf(map)
                await pressOf(table, popupAt).tap()
                await table.boardAtRest(table.popup())
                if (stays) {
                    const after = await boxOf(map)
                    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(0.5)
                }
                await expect
                    .poll(async () =>
                        (await reachOf(table)).cut.filter(
                            (one) => whole.includes(one) && !apart.includes(one)
                        )
                    )
                    .toEqual([])
                const popup = await boxOf(table.popup())
                const strip = await stripOf(table)
                expect(popup.y + popup.height).toBeLessThanOrEqual(strip.y + 1)
                const hidden = await table
                    .popup()
                    .getByRole('button')
                    .evaluateAll((buttons) =>
                        buttons.flatMap((button) => {
                            const { left, right, top, bottom } = button.getBoundingClientRect()
                            const inset = 6
                            const points = [
                                [(left + right) / 2, (top + bottom) / 2],
                                [left + inset, top + inset],
                                [right - inset, top + inset],
                                [left + inset, bottom - inset],
                                [right - inset, bottom - inset]
                            ]
                            return points.some(
                                ([x, y]) => !button.contains(document.elementFromPoint(x, y))
                            )
                                ? [button.getAttribute('aria-label') ?? 'a choice']
                                : []
                        })
                    )
                expect(hidden).toEqual([])
                await shot(page, `full-${fixture}-${phone.width}-popup`)
            })
        }

        for (const { fixture, goods, tile } of Pilfers) {
            test(`R-3.7.4 Contract, Move, Pilfer: what can be pilfered rests whole over the hand’s strip, and each chip is there or a slide away (${fixture})`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await playInFullScreen(table, 'Move')
                await bringOverTheStrip(table, 'space:space.desert.1', true)
                await pressOf(table, 'space:space.desert.1').tap()
                await table.boardAtRest(table.lit())
                await expectInReach(table, false)
                await shot(page, `full-${fixture}-${phone.width}-pilfer`)
                const pilfers = [
                    ...goods.map((good) => `pilfer:space.desert.1:space:${good}`),
                    ...(tile ? ['pilfer:space.desert.1:landscape:targets'] : [])
                ]
                const atRest = await pilfersOverTheStrip(table)
                expect(Object.keys(atRest).toSorted()).toEqual(pilfers.toSorted())
                for (const pilfer of pilfers) {
                    const { [pilfer]: past } = await pilfersOverTheStrip(table)
                    // A shorter slide than this is a tap, and would press what is under it.
                    if (past !== 0) {
                        await table.touchPan(
                            0,
                            past > 0 ? -Math.max(24, past + 8) : Math.max(24, 8 - past)
                        )
                    }
                    expect((await pilfersOverTheStrip(table))[pilfer], pilfer).toBe(0)
                }
            })
        }

        // A piece asks for its way home with the whole hand up, a taller strip.
        for (const [fixture, card] of [['move-board-or-place', 'Move'], ['starve-reclaim']]) {
            test(`Contract, Pick framing: full screen entered with a pick open slides the map once, to all that is lit over the strip (${fixture})`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                if (card) {
                    await table.playCard(card)
                }
                await table.boardAtRest()
                const slide = await watchTheSlide(table)
                await table.press(page.getByRole('button', { name: 'Enter full screen' }))
                await expect(page.locator('dialog:modal')).toHaveCount(1)
                await table.boardAtRest()
                await expectInReach(table, false)
                const { way, net } = await slide()
                expect(way - net).toBeLessThanOrEqual(2)
            })
        }

        for (const [fixture, target] of Fights) {
            test(`R-4.8.2 Contract, Pick framing: a fight’s panel, its tabs and its send stand over the hand’s strip (${fixture})`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await playInFullScreen(table, 'Conquer')
                await pressOf(table, target).tap()
                const board = page.locator('[data-board-surface]')
                const panel = board.locator('[data-tally-panel]')
                await table.boardAtRest(panel)
                const strip = await stripOf(table)
                const parts = board.locator(
                    ':is([data-tally-panel], [data-send-tab], [data-chip="tab"] > rect:first-child)'
                )
                const feet = await parts.evaluateAll((drawn) =>
                    drawn.map((part) => part.getBoundingClientRect().bottom)
                )
                expect(feet.length).toBeGreaterThan(1)
                expect(Math.max(...feet)).toBeLessThanOrEqual(strip.y + 1)
                await board.locator('[data-fight-send] [role="button"]').click({ trial: true })
                await shot(page, `full-${fixture}-${phone.width}-fight`)
            })
        }
    })
}
