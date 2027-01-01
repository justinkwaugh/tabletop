import type { Locator, Page } from '@playwright/test'
import { expect, test } from './errorWatch.js'
import { boxOf, shot } from './helpers.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

const Views = [
    { name: 'desk', use: { viewport: { width: 1440, height: 900 } } },
    {
        name: 'phone',
        use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
    }
] as const

const West = ['alchemist', 'merchant', 'farmer'] as const
const East = ['knight', 'noble', 'monk'] as const

const board = (table: ScenarioTable, guild: string) =>
    table.page.locator(`[data-board-surface] [data-guild-board="${guild}"]`)
const mapBox = (table: ScenarioTable) => boxOf(table.page.locator('[data-map-box]'))

const isInViewport = (target: Locator) =>
    target.evaluate(
        (element) =>
            new Promise<boolean>((resolve) => {
                const seen = new IntersectionObserver(([entry]) => {
                    seen.disconnect()
                    resolve(entry.intersectionRatio > 0.99)
                })
                seen.observe(element)
            })
    )

type Box = { x: number; y: number; width: number; height: number }

const boxesOf = async (targets: Locator): Promise<Box[]> =>
    Promise.all((await targets.all()).map((target) => boxOf(target)))

const overlapping = (a: Box, b: Box) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

async function expectWithin(inner: Locator, outer: Locator) {
    const box = await boxOf(inner)
    const frame = await boxOf(outer)
    expect(box.x).toBeGreaterThanOrEqual(frame.x - 1)
    expect(box.y).toBeGreaterThanOrEqual(frame.y - 1)
    expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width + 1)
    expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height + 1)
}

/** The board's surface takes no pointer, so this compares boxes rather than probing points. */
async function pressablesUnder(table: ScenarioTable, box: Box): Promise<string[]> {
    return table.page.evaluate((within) => {
        const seen = new Set<string>()
        const view = document.querySelector('[data-board-view]')?.getBoundingClientRect()
        if (!view) {
            throw new Error('the board has a view')
        }
        const pressable = document.querySelectorAll(
            '[data-board-surface] [data-pick-role="lit"], [data-board-surface] [data-pick-role="picked"]'
        )
        for (const element of pressable) {
            const box = element.getBoundingClientRect()
            const drawn = {
                left: box.left,
                right: box.right,
                top: Math.max(box.top, view.top),
                bottom: Math.min(box.bottom, view.bottom),
                width: box.width,
                height: box.height
            }
            if (
                drawn.bottom > drawn.top &&
                drawn.width > 0 &&
                drawn.height > 0 &&
                drawn.left < within.x + within.width &&
                within.x < drawn.right &&
                drawn.top < within.y + within.height &&
                within.y < drawn.bottom
            ) {
                seen.add(element.getAttribute('data-pick') ?? '')
            }
        }
        return [...seen].toSorted()
    }, box)
}

async function expectTaxKeepsTheBoard(page: Page, phone: boolean) {
    await openFixture(page, 'cards-tax-knight')
    const table = new ScenarioTable(page, phone)
    await table.boardAtRest()
    const view = table.page.locator('[data-board-view]')
    const hand = (await boxOf(table.page.locator('.hand-place'))).height
    // From the card's press on.
    await view.evaluate((element) => {
        const seen: number[] = []
        new ResizeObserver(() => {
            const { height } = element.getBoundingClientRect()
            if (seen.at(-1) !== height) {
                seen.push(height)
                element.setAttribute('data-heights-seen', seen.join(' '))
            }
        }).observe(element)
    })
    await expect(view).toHaveAttribute('data-heights-seen', /\d/)
    const heights = async () =>
        ((await view.getAttribute('data-heights-seen')) ?? '').split(' ').map(Number)
    const [before] = await heights()
    // With Reinforcements to answer, the press stages Tax.
    await table.playCard('Tax')
    await expect(table.page.locator('[data-tax-scroll]')).toBeVisible()
    await table.boardAtRest()
    expect(await heights()).toEqual([before])
    const held = table.page.locator('[data-held-place]')
    expect((await boxOf(held)).height).toBe(hand)
    await table.press(table.undo())
    await expect(table.hand()).toBeVisible()
    await table.boardAtRest()
    expect(await heights()).toEqual([before])
}

for (const view of Views) {
    test.describe(`a ${view.name}`, () => {
        test.use(view.use)
        const phone = view.name === 'phone'

        test('Contract, The table: at rest the six guild boards stand down the map’s sides as printed, each rank’s marker carrying its seat’s stars', async ({
            page
        }) => {
            await openFixture(page, 'standings-five-seats')
            const table = new ScenarioTable(page, phone)
            await table.boardAtRest()
            const map = await mapBox(table)
            const viewBox = table.page.locator('[data-board-view]')
            const down = async (guilds: readonly string[]) => {
                const boxes = await Promise.all(guilds.map((guild) => boxOf(board(table, guild))))
                for (let index = 1; index < boxes.length; index += 1) {
                    expect(boxes[index].y).toBeGreaterThan(boxes[index - 1].y)
                }
                return boxes
            }
            for (const box of await down(West)) {
                expect(box.x + box.width).toBeLessThanOrEqual(map.x + 1)
            }
            for (const box of await down(East)) {
                expect(box.x).toBeGreaterThanOrEqual(map.x + map.width - 1)
            }
            if (phone) {
                // docs/game-ui-layout.md, coverBelowScale. With the hand up the view is shorter
                // than once a card is played, so the sizes are read against the view.
                const view = await boxOf(viewBox)
                expect(map.height / view.height).toBeGreaterThan(0.83)
                expect(map.height / view.height).toBeLessThan(0.89)
                expect(map.x).toBeLessThan(view.x)
                expect(map.x + map.width).toBeGreaterThan(view.x + view.width)
                expect(map.y).toBeGreaterThanOrEqual(view.y - 1)
                expect(map.y).toBeLessThan(view.y + 8)
                for (const guild of [...West, ...East]) {
                    const box = await boxOf(board(table, guild))
                    expect(box.width / map.width).toBeGreaterThan(0.23)
                    expect(box.width / map.width).toBeLessThan(0.252)
                    expect(box.height / box.width).toBeGreaterThan(0.66)
                    expect(box.height / box.width).toBeLessThan(0.76)
                    expect(await isInViewport(board(table, guild))).toBe(false)
                }
                const discs = table.page.locator('[data-board-surface] [data-open-site]')
                expect(await discs.count()).toBeGreaterThan(0)
                for (const disc of await discs.all()) {
                    const box = await boxOf(disc)
                    expect(box.width / map.width).toBeGreaterThan(0.045)
                    expect(box.width / map.width).toBeLessThan(0.056)
                }
            } else {
                const view = await boxOf(viewBox)
                const whole = await boxOf(table.page.locator('[data-board-surface]'))
                expect(Math.abs(whole.height - view.height)).toBeLessThanOrEqual(1)
                for (const guild of [...West, ...East]) {
                    const box = await boxOf(board(table, guild))
                    expect(box.y).toBeGreaterThanOrEqual(view.y - 1)
                    expect(box.y + box.height).toBeLessThanOrEqual(view.y + view.height + 1)
                }
            }
            const markers = table.page.locator('[data-board-surface] [data-world^="rank:"]')
            expect(await markers.count()).toBeGreaterThan(0)
            for (const marker of await markers.all()) {
                await expect(marker.locator('[data-rank-stars]')).toHaveText(/^\s*\d+\s*$/)
            }
            await shot(page, `${view.name}-rest`)
        })

        test('docs/game-ui-layout.md: every guild board is reached by a pan from rest and read with a press', async ({
            page
        }) => {
            await openFixture(page, 'standings-five-seats')
            const table = new ScenarioTable(page, phone)
            await table.boardAtRest()
            for (const [side, guilds] of [
                [1, West],
                [-1, East]
            ] as const) {
                for (const guild of guilds) {
                    for (
                        let pan = 0;
                        pan < 4 && !(await isInViewport(board(table, guild)));
                        pan += 1
                    ) {
                        await table.dragView(side * 300, 0)
                    }
                    await expectWithin(board(table, guild), table.page.locator('[data-board-view]'))
                    const read = await table.readGuild(guild)
                    await expect(read).toBeVisible()
                    await table.press(read)
                    await expect(read).toHaveCount(0)
                }
            }
        })

        test('Contract, Reading a guild: a press grows the board upright over the map, its slot outlined and a chip of each seat’s stars at its foot; a press puts it back', async ({
            page
        }) => {
            await openFixture(page, 'standings-five-seats')
            const table = new ScenarioTable(page, phone)
            await table.boardAtRest()
            const slot = await boxOf(board(table, 'merchant'))
            const read = await table.readGuild('merchant')
            const box = await boxOf(read)
            expect(box.height).toBeGreaterThan(box.width)
            const seen = await boxOf(table.page.locator('[data-board-view]'))
            if (phone) {
                expect(Math.abs(box.width - (seen.width - 16))).toBeLessThan(1)
            } else {
                expect(Math.abs(box.height - (seen.height - 52))).toBeLessThan(2)
                expect(box.height).toBeGreaterThan(slot.width)
            }
            await expect(table.page.locator('[data-guild-slot="merchant"]')).toBeVisible()
            const seats = table.page.locator('[data-guild-read-chip] [data-read-seat]')
            expect(await seats.count()).toBeGreaterThan(0)
            for (const seat of await seats.all()) {
                await expect(seat.locator('[data-rank-stars]')).toHaveText(/^\s*\d+\s*$/)
            }
            const chip = await boxOf(table.page.locator('[data-guild-read-chip]'))
            const upright = seen.height > seen.width
            const onTheEdge = upright && (await table.hand().count()) > 0 ? 12 : 0
            expect(chip.y).toBeGreaterThanOrEqual(box.y + box.height - onTheEdge - 1)
            await expect(table.page.locator('[data-rules-note]')).toHaveCount(0)
            const surface = table.page.locator('[data-guild-read-surface]')
            const stars = await boxesOf(surface.locator('[data-rank-stars]'))
            expect(stars).toHaveLength(3)
            const goods = await boxesOf(surface.locator('[data-world^="good:"]'))
            expect(goods.length).toBeGreaterThan(0)
            stars.forEach((count, index) => {
                for (const other of [...stars.slice(index + 1), ...goods]) {
                    expect(overlapping(count, other), JSON.stringify({ count, other })).toBe(false)
                }
            })
            await shot(page, `${view.name}-read`)
            await table.press(read)
            await expect(read).toHaveCount(0)
            await expect(table.page.locator('[data-guild-slot]')).toHaveCount(0)
        })

        test('Contract, Reading a guild: on a Guild turn the usable boards light with a ⌕ that reads them, the others keep theirs; the board itself still picks', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, phone)
            await table.playCard('Guild')
            await table.boardAtRest()
            const lit = table.page.locator(
                '[data-board-surface] [data-pick^="guild:"][data-pick-role="lit"]'
            )
            const guilds = await lit.evaluateAll((all) =>
                all.map((one) => (one.getAttribute('data-pick') ?? '').slice('guild:'.length))
            )
            expect(guilds.length).toBeGreaterThan(1)
            await expect(table.page.locator('[data-guild-lens]')).toHaveCount(guilds.length)
            for (const guild of guilds) {
                const lens = table.page.locator(`[data-guild-lens="${guild}"]`)
                await expect(lens).toBeInViewport()
            }
            await shot(page, `${view.name}-guild-lit`)
            const [first] = guilds
            await table.press(table.page.locator(`[data-guild-lens="${first}"]`))
            await expect(table.page.locator(`[data-guild-read="${first}"]`)).toBeVisible()
            await expect(table.popup()).toHaveCount(0)
            await table.page.keyboard.press('Escape')
            await expect(table.page.locator('[data-guild-read]')).toHaveCount(0)
            await table.pressPick(`guild:${first}`)
            await expect(table.grownGuild()).toHaveAttribute('data-guild-grown', first)
            await expect(table.popup()).toHaveCount(0)
        })

        test('Contract, Playing a card: the played card takes the hand’s place under the board, a press reads it, and Undo returns it to the hand', async ({
            page
        }) => {
            await openFixture(page, 'cards-migrate')
            const table = new ScenarioTable(page, phone)
            await table.boardAtRest()
            await expect(table.playedSlot()).toHaveCount(0)
            const hand = (await boxOf(table.page.locator('.hand-place'))).height
            await table.playCard('Migrate')
            await table.boardAtRest()
            const card = table.playedSlot().locator('[data-played-card="migrate"]')
            await expect(card).toHaveCount(1)
            await expect(table.panel().locator('[data-turn-line]')).toHaveCount(0)
            await expect(table.hand()).toHaveCount(0)
            await expect(table.panel().locator('[data-played-slot]')).toHaveCount(0)
            await expect(
                table.page.locator('[data-played-in-hand] [data-played-slot]')
            ).toHaveCount(1)
            const place = (await boxOf(table.page.locator('[data-held-place]'))).height
            if (phone) {
                expect(place).toBeLessThanOrEqual(hand)
            } else {
                expect(place).toBeCloseTo(hand, 0)
            }
            const board = await boxOf(table.page.locator('[data-board-view]'))
            const slot = await boxOf(card)
            expect(slot.y).toBeGreaterThanOrEqual(board.y + board.height - 1)
            await expect(card).toBeInViewport()
            await table.press(table.page.getByRole('button', { name: 'Zoom out', exact: true }))
            await table.boardAtRest()
            await expect(card).toBeInViewport()
            await table.dragView(120, 0)
            await expect(card).toBeInViewport()
            await shot(page, `${view.name}-played-card`)
            await table.press(card)
            await expect(table.page.locator('[data-enlarged="card"]')).toBeVisible()
            await table.page.keyboard.press('Escape')
            await expect(table.page.locator('[data-enlarged]')).toHaveCount(0)
            await table.press(table.undo())
            await expect(table.playedSlot()).toHaveCount(0)
            await expect(table.card('Migrate')).toHaveCount(1)
        })

        test('Contract, Playing a card: two cards with sulfur stand side by side in the played card’s place', async ({
            page
        }) => {
            await openFixture(page, 'cards-sulfur-pouch')
            const table = new ScenarioTable(page, phone)
            await table.press(table.twoCards())
            await table.playCard('Tax')
            await table.playCard('Guild')
            await table.boardAtRest()
            const cards = table.playedSlot().locator('[data-played-card]')
            await expect(cards).toHaveCount(2)
            const kinds = await cards.evaluateAll((all) =>
                all.map((one) => one.getAttribute('data-played-card') ?? '')
            )
            expect(kinds).toEqual(['tax', 'guild'])
            await expect(table.hand()).toHaveCount(0)
            const board = await boxOf(table.page.locator('[data-board-view]'))
            for (const each of await cards.all()) {
                await expect(each).toBeInViewport()
                expect((await boxOf(each)).y).toBeGreaterThanOrEqual(board.y + board.height - 1)
            }
        })

        test('Contract, Playing a card: a Tax’s scroll takes no room from the board, so the card’s press and its Undo leave it as it is', async ({
            page
        }) => {
            await expectTaxKeepsTheBoard(page, phone)
        })

        test('Contract, Playing a card: on a phone the board’s view keeps its height as a Tax’s scroll comes and stands, and the scroll goes with its card', async ({
            page
        }) => {
            test.skip(!phone, 'a desk’s place stands no taller than the hand it replaces')
            await openFixture(page, 'cards-sulfur-pouch')
            const table = new ScenarioTable(page, phone)
            await table.boardAtRest()
            const view = table.page.locator('[data-board-view]')
            const hand = (await boxOf(table.page.locator('.hand-place'))).height
            const before = (await boxOf(view)).height
            await table.startCard('Tax')
            await expect(table.page.locator('[data-tax-scroll]')).toBeVisible()
            expect((await boxOf(view)).height).toBe(before)
            expect((await boxOf(table.page.locator('[data-held-place]'))).height).toBe(hand)
            await expect(table.page.locator('[data-tax-scroll]')).toHaveCount(0, { timeout: 6000 })
            await expect(table.page.locator('[data-held-place]')).toHaveCount(0)
        })

        test('Contract, The table: no standings strip, rail, focus or guild button, supply row or points ring', async ({
            page
        }) => {
            await openFixture(page, 'cards-migrate')
            await expect(
                page.locator(
                    [
                        '[data-guild-strip]',
                        '[data-guild-rails]',
                        '[data-guild-rail]',
                        '[data-desk-column]',
                        '[data-focus-chooser]',
                        '[data-focus-chip]',
                        '[data-guild-side]',
                        '[data-status-strip]',
                        '[data-score-ring]',
                        '[data-score-space]'
                    ].join(', ')
                )
            ).toHaveCount(0)
        })

        test('Contract, Coexistence and precedence: every panel reached before is reached still', async ({
            page
        }) => {
            await openFixture(page, 'cards-migrate')
            const table = new ScenarioTable(page, phone)
            // A phone slides left to the players list, which a desk has beside the table.
            await table.openSeat('p1')
            await expect(page.locator('[data-open-seat]')).toBeVisible()
            await page.keyboard.press('Escape')
            await expect(page.locator('[data-open-seat]')).toHaveCount(0)
            await table.readGuild('monk')
            await expect(page.locator('[data-guild-read]')).toBeVisible()
            await page.keyboard.press('Escape')
            await expect(page.locator('[data-guild-read]')).toHaveCount(0)
        })
    })
}

test.describe('a sideways phone', () => {
    test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

    test('Contract, Reading a guild: the read board stands alone, as tall as the room under the plate', async ({
        page
    }) => {
        await openFixture(page, 'standings-five-seats')
        const table = new ScenarioTable(page, true)
        await table.boardAtRest()
        const read = await table.readGuild('merchant')
        const box = await boxOf(read)
        const view = await boxOf(page.locator('[data-board-view]'))
        await expect(page.locator('[data-rules-note]')).toHaveCount(0)
        expect(Math.abs(box.x + box.width / 2 - view.x - view.width / 2)).toBeLessThanOrEqual(2)
        // From 2 px under the plate to 32 px over the table's foot, where its stars hang, 8 px up
        // the page.
        expect(Math.abs(box.y - view.y - 2)).toBeLessThanOrEqual(1)
        expect(Math.abs(box.height - (390 - view.y - 42))).toBeLessThanOrEqual(2)
        await shot(page, 'sideways-read')
        await page.keyboard.press('Escape')
        await expect(read).toHaveCount(0)
    })

    test('Contract, Reading a guild: on a Guild turn the read board stands beside the played card', async ({
        page
    }) => {
        await openFixture(page, 'guild-pick')
        const table = new ScenarioTable(page, true)
        await table.playCard('Guild')
        await table.boardAtRest()
        const inHand = await boxOf(page.locator('[data-played-place="guild"]'))
        const beside = await boxOf(await table.readGuild('merchant'))
        expect(beside.x + beside.width).toBeLessThanOrEqual(inHand.x)
        expect(beside.height).toBeGreaterThan(200)
        await page.keyboard.press('Escape')
        await expect(page.locator('[data-guild-read]')).toHaveCount(0)
        await table.pressPick('guild:merchant')
        await table.boardAtRest(page.locator('[data-guild-grown]'))
        const inMap = await boxOf(page.locator('[data-pick-card]'))
        const over = await boxOf(await table.readGuild('alchemist'))
        expect(over.x + over.width).toBeLessThanOrEqual(inMap.x)
        expect(over.height).toBeGreaterThan(200)
    })
})

test.describe('a height-held desk', () => {
    test.use({ viewport: { width: 1280, height: 620 } })

    test('Contract, Playing a card: a Tax’s scroll takes no room from the board, so the card’s press and its Undo leave it as it is', async ({
        page
    }) => {
        await expectTaxKeepsTheBoard(page, false)
    })
})

const Islands = ['space:space.island.3', 'space:space.island.4'] as const

const Desks = [
    { width: 1440, height: 900, touch: false },
    { width: 1280, height: 800, touch: false },
    { width: 1024, height: 768, touch: true }
] as const

const useDesk = (desk: (typeof Desks)[number]) =>
    test.use({
        viewport: { width: desk.width, height: desk.height },
        hasTouch: desk.touch,
        isMobile: desk.touch
    })

/** `pressAt`: each island takes a press at its centre. */
async function expectPressablesClear(table: ScenarioTable, pressAt = true) {
    for (const face of await table.playedSlot().locator('[data-played-card] > svg').all()) {
        expect(await pressablesUnder(table, await boxOf(face))).toEqual([])
    }
    for (const chip of await table.playedSlot().locator('button').all()) {
        const box = await boxOf(chip)
        const reach = { x: box.x - 7, y: box.y - 7, width: box.width + 14, height: box.height + 14 }
        expect(await pressablesUnder(table, reach)).toEqual([])
    }
    for (const island of pressAt ? Islands : []) {
        const target = await boxOf(table.pick(island).locator('[role="button"]').first())
        const pressed = await table.page.evaluate(
            ([x, y]) =>
                document.elementFromPoint(x, y)?.closest('[data-pick]')?.getAttribute('data-pick'),
            [target.x + target.width / 2, target.y + target.height / 2] as const
        )
        expect(pressed).toBe(island)
    }
}

async function expectOffTheBoard(table: ScenarioTable, full: boolean) {
    const faces = await table.playedSlot().locator('[data-played-card] > svg').all()
    if (!full) {
        const view = await boxOf(table.page.locator('[data-board-view]'))
        for (const face of faces) {
            expect((await boxOf(face)).y).toBeGreaterThanOrEqual(view.y + view.height)
        }
        return
    }
    const strip = await boxOf(table.page.locator('dialog:modal [data-played-in-hand]'))
    const surface = await boxOf(table.page.locator('dialog:modal [data-board-surface]'))
    expect(strip.y).toBeGreaterThanOrEqual(surface.y + surface.height - 0.5)
    for (const face of faces) {
        expect((await boxOf(face)).y).toBeGreaterThanOrEqual(strip.y)
    }
}

async function enterFullScreen(table: ScenarioTable) {
    await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
    await expect(table.page.locator('dialog:modal')).toHaveCount(1)
    await table.boardAtRest()
}

const Screens = [false, true] as const
const inFull = (full: boolean) => (full ? ', in full screen' : '')

for (const desk of Desks) {
    test.describe(`islands lit at ${desk.width} x ${desk.height}`, () => {
        useDesk(desk)

        for (const full of Screens) {
            test(`S85 Contract, Playing a card: the played card leaves every lit and picked island clear and pressed${inFull(full)}`, async ({
                page
            }) => {
                await openFixture(page, 'cards-migrate-islands')
                const table = new ScenarioTable(page, desk.touch)
                if (full) {
                    await enterFullScreen(table)
                }
                await table.playCard('Migrate')
                await table.boardAtRest()
                for (const island of Islands) {
                    await expect(table.pick(island)).toHaveAttribute('data-pick-role', 'lit')
                }
                await expect(table.playedSlot().locator('[data-played-forfeit]')).toHaveCount(1)
                await expectPressablesClear(table)
                // Its choice opens over the map, so only the boxes are compared.
                await table.press(table.pick(Islands[0]).locator('[role="button"]').first())
                await expect(table.pick(Islands[0])).toHaveAttribute('data-pick-role', 'picked')
                await table.boardAtRest()
                await expectPressablesClear(table, false)
                await expectOffTheBoard(table, full)
                await shot(page, `islands-${desk.width}-one-card${full ? '-full' : ''}`)
            })

            test(`Contract, Playing a card: two played cards leave every lit island clear and pressed${inFull(full)}`, async ({
                page
            }) => {
                await openFixture(page, 'cards-sulfur-migrate-islands')
                const table = new ScenarioTable(page, desk.touch)
                if (full) {
                    await enterFullScreen(table)
                }
                await table.press(table.twoCards())
                await table.playCard('Migrate')
                await table.playCard('Tax')
                await table.boardAtRest()
                await expect(table.playedSlot().locator('[data-played-card]')).toHaveCount(2)
                for (const island of Islands) {
                    await expect(table.pick(island)).toHaveAttribute('data-pick-role', 'lit')
                }
                await expectPressablesClear(table)
                await expectOffTheBoard(table, full)
                await shot(page, `islands-${desk.width}-two-cards${full ? '-full' : ''}`)
            })
        }
    })
}

/** docs/game-ui-layout.md */
const zoomRow = (page: Page) =>
    page.locator(
        [
            'button[aria-label="Zoom in"]',
            'button[aria-label="Zoom out"]',
            'button[aria-label="Enter full screen"]',
            'button[aria-label="Exit full screen"]'
        ]
            .map((button) => `${button}:visible`)
            .join(', ')
    )

for (const desk of Desks) {
    test.describe(`the zoom row at ${desk.width} x ${desk.height}`, () => {
        useDesk(desk)

        for (const [fixture, plays, full] of [
            ['cards-migrate', ['Migrate'], false],
            ['cards-migrate-islands', ['Migrate'], false],
            ['cards-sulfur-migrate-islands', ['Migrate', 'Tax'], false],
            ['cards-migrate', ['Migrate'], true],
            ['cards-sulfur-migrate-islands', ['Migrate', 'Tax'], true]
        ] as const) {
            test(`S85 Contract, Playing a card: no played card nor chip on it covers a button of the zoom row, ${fixture}${inFull(full)}`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, desk.touch)
                if (full) {
                    await enterFullScreen(table)
                }
                if (plays.length > 1) {
                    await table.press(table.twoCards())
                }
                for (const card of plays) {
                    await table.playCard(card)
                }
                await table.boardAtRest()
                await expect(table.playedSlot().locator('[data-played-forfeit]')).toHaveCount(1)
                const drawn = table
                    .playedSlot()
                    .locator('button.chip, [data-markers-left], [data-played-card] > svg')
                const row = await zoomRow(page).all()
                expect(row).toHaveLength(full ? 1 : 3)
                const covered: string[] = []
                for (const piece of await drawn.all()) {
                    const box = await boxOf(piece)
                    for (const button of row) {
                        if (overlapping(box, await boxOf(button))) {
                            const name =
                                (await button.getAttribute('aria-label')) ??
                                (await button.textContent())
                            const what =
                                (await piece.getAttribute('aria-label')) ??
                                (await piece.evaluate((element) => element.tagName))
                            covered.push(`${what} over ${name}`)
                        }
                    }
                }
                expect(covered).toEqual([])
                await shot(page, `zoom-row-${desk.width}-${fixture}${full ? '-full' : ''}`)
            })
        }
    })
}
