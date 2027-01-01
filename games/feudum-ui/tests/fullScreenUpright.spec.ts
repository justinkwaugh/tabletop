import type { BoundingBox } from '@tabletop/common'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { drawnWith } from './mapPlace.js'
import { expectPressable } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

const Phones = [
    { width: 375, height: 812 },
    { width: 390, height: 844 }
] as const

interface LowPick {
    readonly name: string
    readonly fixture: string
    readonly opens?: (table: ScenarioTable) => Promise<void>
    readonly closes?: (table: ScenarioTable) => Promise<void>
    /** Its popup, or its tab, finds room over the hand itself, so the map has no need to move. */
    readonly stays?: true
    readonly only?: string
}

async function undoAll(table: ScenarioTable) {
    const played = table.page.locator('.expanded-hand [data-played-slot]')
    for (let step = 0; step < 4 && (await played.count()) > 0; step += 1) {
        await table.press(table.undo())
        await table.settled()
    }
    await expect(played).toHaveCount(0)
}

async function openStacks(table: ScenarioTable) {
    await table.playCard('Improve')
    await table.pressPick('space:space.forest.3')
    await table.press(table.popupRow('Monk feudum'))
}

const LowPicks: readonly LowPick[] = [
    {
        name: 'the disc of a service, with its chip and cross',
        fixture: 'conquer-service-ask',
        closes: async (table) => {
            await table.press(table.page.locator('[data-board-surface] [data-decline]'))
        }
    },
    {
        name: 'the tile stacks, each with its chip',
        fixture: 'cards-tile-gone-epoch-3',
        opens: openStacks
    },
    {
        name: 'the goods of a pilfer, each with its chip and cross',
        fixture: 'move-pilfers',
        opens: async (table) => {
            await table.playCard('Move')
            await table.pressPick('space:space.desert.1')
        }
    },
    {
        name: 'a popup by a space near the foot',
        fixture: 'cards-migrate',
        opens: async (table) => {
            await table.playCard('Migrate')
            await table.pressPick('space:space.desert.3')
        },
        stays: true
    },
    {
        name: 'a farm near the foot with its tab',
        fixture: 'cards-harvest-farmer',
        opens: (table) => table.playCard('Harvest'),
        only: 'space:space.desert.3',
        stays: true
    }
]

const stripOf = (table: ScenarioTable) => boxOf(table.page.locator('.expanded-hand'))
const fullView = (table: ScenarioTable) =>
    boxOf(table.page.locator('dialog:modal .scaling-surface > :first-child'))
const tableBox = (table: ScenarioTable) => boxOf(table.page.locator('[data-board-surface]'))

async function enterFullScreen(table: ScenarioTable) {
    await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
    await expect(table.page.locator('dialog:modal')).toHaveCount(1)
    await table.settled()
}

const watchTheTable = (table: ScenarioTable) =>
    table.page.locator('[data-board-surface]').evaluateHandle((board) => {
        const seen: { width: number; y: number }[] = []
        const read = () => {
            const { width, y } = board.getBoundingClientRect()
            seen.push({ width, y })
            requestAnimationFrame(read)
        }
        read()
        return seen
    })

interface TabsSeen {
    readonly map: BoundingBox
    readonly strip: number
    readonly tabs: readonly { readonly name: string; readonly box: BoundingBox }[]
}

const watchTheTabs = (table: ScenarioTable) =>
    table.page.locator('[data-board-surface]').evaluateHandle((board) => {
        const seen: TabsSeen[] = []
        const boxIn = (element: Element) => {
            const { x, y, width, height } = element.getBoundingClientRect()
            return { x, y, width, height }
        }
        const read = () => {
            const strip = document.querySelector('.expanded-hand')
            const drawn = [...document.querySelectorAll('[data-token="score"], [data-stage-tab]')]
            seen.push({
                map: boxIn(board),
                strip: strip ? boxIn(strip).y : Infinity,
                tabs: drawn.flatMap((tab, index) => {
                    const plate = tab.querySelector('[data-score-plate]')
                    const name = tab.getAttribute('data-transient')
                    const stage = tab.getAttribute('data-stage-tab')
                    return plate && Number(tab.getAttribute('opacity') ?? 1) > 0.99
                        ? [{ name: name ?? stage ?? String(index), box: boxIn(plate) }]
                        : []
                })
            })
            requestAnimationFrame(read)
        }
        read()
        return seen
    })

function underTheStrip(frames: readonly TabsSeen[], width: number): readonly string[] {
    const stops = frames.filter(({ map }, index) => {
        const [before, after] = [frames[index - Settles], frames[index + Settles]]
        return [before, after].every(
            (other) => other && Math.hypot(other.map.x - map.x, other.map.y - map.y) < 0.5
        )
    })
    expect(stops.flatMap(({ tabs }) => tabs)).not.toEqual([])
    const under = stops.flatMap(({ strip, tabs }) =>
        tabs.flatMap(({ name, box }) => {
            const by = box.y + box.height - strip
            const isInView = box.x < width && box.x + box.width > 0
            return isInView && by > 0.5 ? [`${name} ${by.toFixed(0)} px`] : []
        })
    )
    return [...new Set(under)]
}

const Settles = 6

async function notWhole(table: ScenarioTable, asked = table.lit()): Promise<string[]> {
    const view = await fullView(table)
    const strip = await stripOf(table)
    const wrong: string[] = []
    const drawn: { name: string; boxes: BoundingBox[] }[] = []
    if ((await table.popup().count()) > 0) {
        // Another lit space may stand under the hand, a pan away.
        drawn.push({ name: 'the popup', boxes: [await boxOf(table.popup())] })
    } else {
        for (const target of await asked.all()) {
            const name = (await target.getAttribute('data-pick')) ?? 'a target'
            drawn.push({ name, boxes: await drawnWith(table, target) })
        }
    }
    for (const { name, boxes } of drawn) {
        for (const box of boxes) {
            const past = {
                left: view.x - box.x,
                right: box.x + box.width - view.x - view.width,
                top: view.y - box.y,
                strip: box.y + box.height - strip.y
            }
            for (const [edge, by] of Object.entries(past)) {
                if (by > 0.5) {
                    wrong.push(`${name} ${by.toFixed(1)} px past the ${edge}`)
                }
            }
        }
    }
    return wrong
}

for (const viewport of Phones) {
    test.describe(`Contract, Full screen: a phone held upright at ${viewport.width} x ${viewport.height}`, () => {
        test.describe.configure({ mode: 'parallel' })
        test.use({ viewport, hasTouch: true, isMobile: true })

        for (const { name, fixture, opens, closes, only, stays } of LowPicks) {
            test(`Contract, Pick framing: ${name}, stand clear of the hand, and the map is at its rest after`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await enterFullScreen(table)
                await table.boardAtRest()
                const seen = await watchTheTable(table)
                await opens?.(table)
                await table.settled()
                const asked = only ? table.pick(only) : table.lit()
                await expect(asked).not.toHaveCount(0)
                await table.boardAtRest(asked)
                expect(await notWhole(table, asked)).toEqual([])
                const asks = (await table.popup().count()) > 0
                await expectPressable(
                    table,
                    asks ? table.popup().getByRole('button') : asked.locator('[role="button"]')
                )
                await expectPressable(table, page.locator('[data-board-surface] [data-decline]'))
                const view = await fullView(table)
                const strip = await stripOf(table)
                const up = await tableBox(table)
                if (stays) {
                    expect(up.y).toBeCloseTo(view.y, 0)
                } else {
                    expect(up.y).toBeLessThan(view.y - 0.5)
                }
                expect(up.y + up.height).toBeGreaterThanOrEqual(strip.y - 0.5)

                await (closes ? closes(table) : undoAll(table))
                await expect(table.lit()).toHaveCount(0)
                await table.settled()
                await table.boardAtRest()
                const down = await tableBox(table)
                expect(down.y).toBeCloseTo(view.y, 0)
                const widths = await seen.evaluate((all) => all.map(({ width }) => width))
                expect(Math.max(...widths) / down.width, 'one size').toBeCloseTo(1, 3)
                expect(Math.min(...widths) / down.width, 'one size').toBeCloseTo(1, 3)
            })
        }

        test('Contract, Pick framing: the table slides up to a low pick and back down, at one size', async ({
            page
        }) => {
            await page.emulateMedia({ reducedMotion: 'no-preference' })
            await openFixture(page, 'cards-tile-gone-epoch-3')
            const table = new ScenarioTable(page, true)
            await enterFullScreen(table)
            await openStacks(table)
            await table.boardAtRest(table.lit())
            const up = await tableBox(table)
            const seen = await watchTheTable(table)
            await undoAll(table)
            await table.boardAtRest()
            const down = await tableBox(table)
            expect(down.y - up.y).toBeGreaterThan(40)
            const all = await seen.evaluate((frames) => frames)
            const between = all.filter(({ y }) => y > up.y + 2 && y < down.y - 2)
            expect(between, 'frames on its way down').not.toEqual([])
            for (const { width } of all) {
                expect(width / down.width, 'one size').toBeCloseTo(1, 3)
            }
        })

        for (const { what, fixture, seat, ends } of [
            {
                what: 'R-4.12 a dawn’s scores',
                fixture: 'dawn-scores',
                seat: 'p2',
                ends: async (table: ScenarioTable) => {
                    const scores = table.page.locator('[data-dawn-table]')
                    await expect(scores).toBeVisible({ timeout: 20_000 })
                    await expect(scores).toHaveCount(0, { timeout: 20_000 })
                }
            },
            {
                what: 'R-6.2 the final stages',
                fixture: 'end-stages-five',
                seat: undefined,
                ends: (table: ScenarioTable) =>
                    expect(table.page.locator('[data-band-winner]').first()).toBeAttached({
                        timeout: 40_000
                    })
            }
        ]) {
            test(`Contract, Round end: ${what} stand clear of the strip on each stop of the map`, async ({
                page
            }) => {
                test.setTimeout(90_000)
                await page.emulateMedia({ reducedMotion: 'no-preference' })
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                if (seat) {
                    await table.showSeat(seat)
                }
                await enterFullScreen(table)
                await table.boardAtRest()
                const rest = await tableBox(table)
                const seen = await watchTheTabs(table)
                const sent = page.evaluate(() => window.feudumFixture.forfeitRound())
                await ends(table)
                await sent
                const frames = await seen.evaluate((all) => all)
                expect(underTheStrip(frames, viewport.width)).toEqual([])
                for (const { map } of frames) {
                    expect(map.width / rest.width, 'one size').toBeCloseTo(1, 3)
                }
            })
        }

        test('R-4.4-H1 a tile that pays, and the popup it pays in, take a press clear of the hand', async ({
            page
        }) => {
            await openFixture(page, 'short-with-tile')
            const table = new ScenarioTable(page, true)
            await enterFullScreen(table)
            await table.playCard('Migrate')
            const spaces = table.lit().and(page.locator('[data-pick^="space:"]'))
            for (const space of await spaces.evaluateAll((all) =>
                all.map((one) => one.getAttribute('data-pick') ?? '')
            )) {
                await table.pressPick(space)
                await table.boardAtRest(table.popup())
                expect(await notWhole(table)).toEqual([])
                const pays = page.locator('button[data-tile-pays]')
                await expect(pays).not.toHaveCount(0)
                await expectPressable(table, pays)
                await expectPressable(table, table.popup().getByRole('button'))
                const strip = await stripOf(table)
                const box = await boxOf(page.locator('[data-pay-box]'))
                expect(box.y + box.height).toBeLessThanOrEqual(strip.y)
                await table.press(table.undo())
                await expect(table.popup()).toHaveCount(0)
            }
        })
    })
}
