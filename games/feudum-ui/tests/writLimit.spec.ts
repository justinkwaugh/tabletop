import type { Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { ActionType, type WritId } from '@tabletop/feudum'
import { RulesNotes } from '../src/lib/model/rulesText.js'
import { writName } from '../src/lib/model/writLabels.js'
import { expect, test } from './errorWatch.js'
import { boxOf, Target } from './helpers.js'
import { enlarged, ZoomRow } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { expectPressable, meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'
import {
    deck,
    half,
    raisedWrit,
    tabbedWrits,
    tabOf,
    writAt,
    writFramesOf,
    writPress,
    writsHeld,
    writsSentBy
} from './writSteps.js'

const Mandate5 = 'writ.mandate.5'
const Mandate4 = 'writ.mandate.4'
const Mandate7 = 'writ.mandate.7'
const Mandate3 = 'writ.mandate.3'
const Charter = 'writ.charter.central-kingdom'
const Drawn: readonly WritId[] = [Mandate5, Mandate4, Mandate7, Charter]
const WithMandate3: readonly WritId[] = [...Drawn, Mandate3]
const HalfA = 'writ.mandate.5.alt.1'
const HalfB = 'writ.mandate.5.alt.2'
const Theirs: readonly WritId[] = [
    'writ.mandate.8',
    'writ.mandate.4',
    'writ.charter.southern-kingdom'
]

/** Worked out apart from the code. */
const WritWide = { desk: 74, upright: 80, sideways: 54 } as const
/** In ms. */
const ListSlideMs = 250

const touched = { hasTouch: true, isMobile: true } as const
const Sizes = [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
    { width: 375, height: 812, ...touched },
    { width: 390, height: 844, ...touched },
    { width: 812, height: 375, ...touched },
    { width: 667, height: 375, ...touched }
]

const veil = ({ page }: ScenarioTable) => page.locator('[data-writs-veil]')
const actionCards = ({ page }: ScenarioTable) =>
    page.locator('[data-hand-card], [data-played-slot]').filter({ visible: true })
const lensOf = (table: ScenarioTable, writId: WritId) =>
    tabbedWrits(table).locator(`[data-mat-writ="${writId}"] [data-enlarge]`)
const expectRead = ({ page }: ScenarioTable, writId: WritId) =>
    expect(page.locator('[data-rules-note], [data-read-ladder]')).toContainText(
        RulesNotes[writId].lines[0].text
    )
const whose = ({ page }: ScenarioTable) => page.locator('[data-whose]')
const writsPress = ({ page }: ScenarioTable, seat: string) =>
    page.locator(`[data-seat-panel="${seat}"] [data-writs-press]`)

/** Not a face, a title, or an accessible name. */
async function expectNothingOf({ page }: ScenarioTable, writs: readonly WritId[]) {
    const written = await page.locator('.feudum-table').innerHTML()
    for (const writId of writs) {
        expect(written).not.toContain(writId)
        expect(written).not.toContain(writName(writId))
    }
}

async function pressAsItFlies({ page }: ScenarioTable, first: WritId, second: WritId) {
    const flew = await page.evaluate(
        async (writs) => {
            const [one, other] = writs.map((writId) =>
                document.querySelector<HTMLElement>(`[data-discard-tab="${writId}"]`)
            )
            const frame = () => new Promise((drawn) => requestAnimationFrame(drawn))
            one?.click()
            while (!window.feudumSession.updatingVisibleState) {
                await frame()
            }
            await frame()
            other?.click()
            return other?.isConnected && window.feudumSession.updatingVisibleState
        },
        [first, second]
    )
    expect(flew).toBe(true)
}

async function toldOf(
    table: ScenarioTable,
    writs: readonly WritId[],
    act: () => Promise<void>
): Promise<string[]> {
    const { page } = table
    const words = writs.flatMap((writId) => [writId, writName(writId)])
    const watch = page.evaluate(async (secrets) => {
        const told = new Set<string>()
        let frames = 0
        document.documentElement.removeAttribute('data-watch-over')
        await new Promise<void>((over) => {
            const look = () => {
                const written = document.querySelector('.feudum-table')?.innerHTML ?? ''
                secrets.filter((word) => written.includes(word)).forEach((word) => told.add(word))
                frames += 1
                if (document.documentElement.hasAttribute('data-watch-over')) {
                    over()
                } else {
                    requestAnimationFrame(look)
                }
            }
            requestAnimationFrame(look)
        })
        return { told: [...told], frames }
    }, words)
    await act()
    await table.settled()
    await page.evaluate(() => document.documentElement.setAttribute('data-watch-over', ''))
    const { told, frames } = await watch
    expect(frames).toBeGreaterThan(20)
    return told
}

for (const { width, height, ...touch } of Sizes) {
    const isPhone = Math.min(width, height) < 500
    const hold = !isPhone ? 'desk' : width > height ? 'sideways' : 'upright'
    const isNarrow = width === 667

    test.describe(`${width} x ${height}`, () => {
        test.use({ viewport: { width, height }, ...touch })

        async function opened(page: ScenarioTable['page'], fixture: string) {
            await openFixture(page, fixture)
            const table = new ScenarioTable(page, isPhone)
            await table.settled()
            await table.boardAtRest()
            return table
        }

        const mapNow = async (table: ScenarioTable) => {
            const { view, scale } = await mapPlace(table)
            return {
                left: Math.round(view.x),
                top: Math.round(view.y),
                right: Math.round(view.x + view.width),
                foot: Math.round(view.y + view.height),
                scale: Math.round(scale * 10_000)
            }
        }

        /** Sideways a hand's place that empties leaves the view its room. */
        async function expectMapAfter(
            table: ScenarioTable,
            before: Awaited<ReturnType<typeof mapNow>>
        ) {
            const after = await mapNow(table)
            expect(hold === 'sideways' ? after.scale : after).toEqual(
                hold === 'sideways' ? before.scale : before
            )
        }

        async function overTheLimit(page: ScenarioTable['page'], fixture = 'writs-limit-drawn') {
            const table = await opened(page, fixture)
            const before = await mapNow(table)
            await table.playCard('Tax')
            await table.press(table.forfeit())
            await expect(tabbedWrits(table)).toHaveCount(1)
            return { table, before }
        }

        async function sharedScreen(page: ScenarioTable['page']) {
            const table = await opened(page, 'writs-other')
            await page.evaluate(() => window.feudumFixture.showAll())
            await table.settled()
            await table.boardAtRest()
            return table
        }

        async function listIn({ page }: ScenarioTable) {
            await page.locator('.table-scroller').evaluate((scroller) => {
                scroller.scrollTo({ left: 0, behavior: 'instant' })
            })
        }

        const listScrolled = ({ page }: ScenarioTable) =>
            page.locator('.table-scroller').evaluate(({ scrollLeft }) => scrollLeft)

        const listPlace = ({ page }: ScenarioTable) =>
            page
                .locator('.table-scroller')
                .evaluate(({ scrollLeft, scrollWidth, clientWidth, style }) =>
                    scrollLeft >= scrollWidth - clientWidth - 1 && style.scrollSnapType === ''
                        ? 'away'
                        : scrollLeft
                )

        async function pressTheirWrits(table: ScenarioTable, seat = 'p2') {
            if (hold === 'sideways') {
                await table.openSeat(seat)
            } else if (hold === 'upright') {
                await listIn(table)
            }
            const press = writsPress(table, seat).last()
            await expect(press).toBeInViewport({ ratio: 1 })
            await table.press(press)
            if (hold === 'upright' && (await tabbedWrits(table).count()) > 0) {
                await expect.poll(() => listPlace(table)).toBe('away')
            }
        }

        const openWrits = async (table: ScenarioTable) =>
            tabbedWrits(table)
                .locator('[data-mat-writ]')
                .evaluateAll((all) => all.map((one) => one.getAttribute('data-mat-writ')))

        async function expectEachWhole(table: ScenarioTable, writs: readonly WritId[]) {
            const { page } = table
            const boxes: BoundingBox[] = []
            for (const writId of writs) {
                const writ = tabbedWrits(table).locator(`[data-mat-writ="${writId}"]`)
                await expect(writ).toBeInViewport({ ratio: 1 })
                const tab = tabOf(table, writId)
                await expect(tab).toBeInViewport({ ratio: 1 })
                await expectPressable(table, tab)
                const box = await boxOf(tab)
                expect(box.width).toBeGreaterThanOrEqual(Target)
                expect(box.height).toBeGreaterThanOrEqual(Target)
                boxes.push(box)
                const lens = lensOf(table, writId)
                if ((await lens.count()) > 0) {
                    await expectPressable(table, lens)
                    const reads = await boxOf(lens)
                    if (hold !== 'desk') {
                        expect(reads.height).toBeGreaterThanOrEqual(Target)
                    }
                    boxes.push(reads)
                } else {
                    const raised = page.locator(`[data-raised-writ="${writId}"]`)
                    const rises = hold === 'sideways' ? writ.locator('button.face') : raised
                    await expect(rises).toHaveCount(1)
                }
            }
            for (const [index, box] of boxes.entries()) {
                expect(boxes.slice(index + 1).some((other) => meets(box, other))).toBe(false)
            }
        }

        const expectWide = async (table: ScenarioTable, writ: Locator) => {
            const { width: wide } = await boxOf(writ)
            if (isNarrow) {
                expect(wide).toBeGreaterThanOrEqual(44)
            } else if (hold === 'upright' && (await writsHeld(table)).length > 3) {
                expect(wide).toBeGreaterThanOrEqual(72)
                expect(wide).toBeLessThanOrEqual(WritWide.upright)
            } else {
                expect(wide).toBeCloseTo(WritWide[hold], 0)
            }
        }

        test('R-4.4.4 over the limit every writ stands once in the hand’s place, each with its discard, over a dark map that keeps its size', async ({
            page
        }) => {
            const { table, before } = await overTheLimit(page)
            expect(await mapNow(table)).toEqual(before)
            await expect(veil(table)).toHaveCount(1)
            expect(await writsHeld(table)).toEqual(Drawn)
            for (const writId of Drawn) {
                await expect(
                    page.locator('.feudum-table').locator(`[data-mat-writ="${writId}"]`)
                ).toHaveCount(1)
            }
            await expect(actionCards(table)).toHaveCount(0)
            await expect(table.panel().locator('button')).toHaveCount(0)
            await expect(table.flowLine()).toHaveCount(0)
            await expect(table.page.locator('[data-spoken-line]')).toHaveText('Discard 1')
            await expectWide(table, writAt(table, Mandate5))
            await expectEachWhole(table, Drawn)

            await page.evaluate(() => window.feudumFixture.reload())
            await table.settled()
            await table.boardAtRest()
            await expectEachWhole(table, Drawn)
        })

        test('R-4.4.4 a tab’s press sends that writ’s one discard, and at three the map lights up', async ({
            page
        }) => {
            const { table, before } = await overTheLimit(page)
            const lies = await boxOf(writAt(table, Charter))
            let sent: Awaited<ReturnType<typeof writsSentBy>> = []
            const frames = await writFramesOf(table, async () => {
                sent = await writsSentBy(table, () => table.press(tabOf(table, Charter)))
            })
            expect(sent).toEqual([
                { type: ActionType.DiscardWrit, writId: Charter, alternative: undefined }
            ])
            const flown = frames.flatMap(({ writs }) => writs)
            expect(flown.length).toBeGreaterThan(5)
            expect(
                Math.abs(flown[0].x + flown[0].width / 2 - lies.x - lies.width / 2)
            ).toBeLessThan(lies.width / 4)
            expect(flown.at(-1)?.face).toBe('Writ back')
            expect(frames.flatMap(({ over }) => over)).toEqual([])
            await expect(deck(table)).toHaveCount(0)
            await expect(tabbedWrits(table)).toHaveCount(0)
            await expect(veil(table)).toHaveCount(0)
            expect(await table.activeSeats()).not.toContain('p1')
            await expectMapAfter(table, before)
        })

        test('R-4.4.4 with two over, one discard leaves the rest as they were', async ({
            page
        }) => {
            const { table } = await overTheLimit(page, 'writs-limit-two-over')
            await table.press(tabOf(table, Mandate3))
            expect(await openWrits(table)).toEqual(Drawn)
            await expect(veil(table)).toHaveCount(1)
            await expectEachWhole(table, Drawn)
        })

        test('R-4.4.4 with two over, a second tab pressed while the first writ flies goes after it, and Undo takes back that one alone', async ({
            page
        }) => {
            const { table } = await overTheLimit(page, 'writs-limit-two-over')
            const sent = await writsSentBy(table, async () => {
                await pressAsItFlies(table, Mandate3, Charter)
                await expect(tabbedWrits(table)).toHaveCount(0)
            })
            expect(sent.map(({ writId }) => writId)).toEqual([Mandate3, Charter])
            expect(await page.evaluate(() => window.feudumSession.hasLocalSelection)).toBe(false)
            await table.press(table.undo())
            await table.settled()
            expect(await openWrits(table)).toEqual(Drawn)
        })

        test('R-4.4.4 with one over, a second tab pressed while the first writ flies sends nothing', async ({
            page
        }) => {
            const { table } = await overTheLimit(page)
            const sent = await writsSentBy(table, async () => {
                await pressAsItFlies(table, Mandate7, Charter)
                await expect(tabbedWrits(table)).toHaveCount(0)
            })
            expect(sent.map(({ writId }) => writId)).toEqual([Mandate7])
            expect(await page.evaluate(() => window.feudumSession.hasLocalSelection)).toBe(false)
        })

        test('Contract, Keyboard and touch: each tab is named for its writ, and after a discard the focus goes to the next tab', async ({
            page
        }) => {
            const { table } = await overTheLimit(page, 'writs-limit-two-over')
            const row = page.getByRole('group', { name: 'Your writs', exact: true })
            await expect(row).toHaveCount(1)
            for (const writId of WithMandate3) {
                await expect(tabOf(table, writId)).toHaveAccessibleName(
                    `Put ${writName(writId)} under the deck`
                )
            }
            const [first, second] = await openWrits(table)
            const tab = row.locator(`[data-discard-tab="${first}"]`)
            await tab.focus()
            await page.keyboard.press('Enter')
            await expect(tab).toHaveCount(0)
            await table.settled()
            await expect(row.locator(`[data-discard-tab="${second}"]`)).toBeFocused()
        })

        test('R-4.4.2 a mandate may still be played there: it slides up with its halves, the others keep their tabs, and its half ends the limit', async ({
            page
        }) => {
            const { table, before } = await overTheLimit(page)
            await table.press(writPress(table, Mandate5))
            await expect(raisedWrit(table)).toHaveAttribute('data-raised-writ', Mandate5)
            expect(await mapNow(table)).toEqual(before)
            await expect(veil(table)).toHaveCount(1)
            if (hold === 'sideways') {
                await expect(tabbedWrits(table).locator('[data-mat-writ]')).toHaveCount(0)
                await expectPressable(table, page.locator('[data-raised-writ] [data-under-deck]'))
            } else {
                await expectEachWhole(table, Drawn)
                await expect(page.locator('[data-raised-writ] [data-under-deck]')).toHaveCount(0)
            }
            await expectPressable(table, half(table, HalfA))
            await table.press(raisedWrit(table).locator('[data-enlarge]'))
            await table.grown(enlarged(page))
            await expectRead(table, Mandate5)
            await table.press(enlarged(page))
            await expect(enlarged(page)).toHaveCount(0)
            await expect(raisedWrit(table)).toHaveAttribute('data-raised-writ', Mandate5)
            const sent = await writsSentBy(table, () => table.press(half(table, HalfA)))
            expect(sent).toEqual([
                { type: ActionType.PlayMandate, writId: Mandate5, alternative: HalfA }
            ])
            await expect(tabbedWrits(table)).toHaveCount(0)
            expect(await table.activeSeats()).not.toContain('p1')
        })

        test('R-4.4.4, R-4.4-H1 a mandate short of a good is paid by a tile there too: the tile stands whole, clear of the writs, their tabs and the raised one, and its press sends the half and ends the limit', async ({
            page
        }) => {
            const { table, before } = await overTheLimit(page)
            const tiles = page.locator('button[data-tile-pays]')
            await expect(tiles).toHaveCount(0)
            await table.press(writPress(table, Mandate5))
            await expect(raisedWrit(table)).toHaveAttribute('data-raised-writ', Mandate5)
            await expect(tiles).toHaveCount(1)
            await expectPressable(table, tiles)
            expect(await mapNow(table)).toEqual(before)
            const box = await boxOf(hold === 'desk' ? tiles : page.locator('[data-pay-box]'))
            const over: string[] = []
            for (const [name, part] of [
                ['a writ', page.locator('[data-mat-writ]')],
                ['a discard tab', page.locator('[data-discard-tab], [data-under-deck]')],
                ['the raised writ', raisedWrit(table).locator('[data-raised-card]')],
                ['a half’s cost', raisedWrit(table).locator('[data-cost-tab]')],
                ['the zoom row', page.locator(ZoomRow)],
                ['Undo', table.undo()]
            ] as const) {
                for (const one of await part.filter({ visible: true }).all()) {
                    over.push(...(meets(box, await boxOf(one)) ? [name] : []))
                }
            }
            expect(over, 'under the paying tile').toEqual([])
            const tileId = await tiles.getAttribute('data-tile-pays')
            const sent = await writsSentBy(table, () => table.press(tiles))
            expect(sent).toEqual([
                { type: ActionType.PlayMandate, writId: Mandate5, alternative: HalfB }
            ])
            const actions = await page.evaluate(() => window.feudumFixture.host.actions)
            expect(actions.findLast(({ type }) => type === ActionType.PlayMandate)).toMatchObject({
                wildTiles: [{ tileId, good: 'wood' }]
            })
            await expect(tabbedWrits(table)).toHaveCount(0)
        })

        test('R-4.4.4, R-5.1 another seat and a spectator see "Waiting on" and a count at the limit, never a face nor which is raised', async ({
            page
        }) => {
            for (const watcher of ['p2', 'spectator'] as const) {
                const { table } = await overTheLimit(page)
                await table.press(writPress(table, Mandate5))
                await page.evaluate(async (who) => {
                    if (who === 'spectator') {
                        await window.feudumFixture.showSpectator()
                    } else {
                        await window.feudumFixture.show(who)
                    }
                }, watcher)
                await table.settled()
                await table.boardAtRest()
                await expect(table.headerWaiting()).toHaveText(/^Waiting on/)
                await expect(tabbedWrits(table)).toHaveCount(0)
                await expect(raisedWrit(table)).toHaveCount(0)
                await expect(veil(table)).toHaveCount(0)
                await expect(page.locator('[data-writs-press]')).toHaveCount(0)
                await expectNothingOf(table, Drawn)
                const told = await toldOf(table, Drawn, () =>
                    table.another('p1', {
                        type: ActionType.DiscardWrit,
                        writId: Mandate7,
                        outOfTurn: true,
                        sequenced: true
                    })
                )
                expect(told).toEqual([])
                await expectNothingOf(table, Drawn)
            }
        })

        test('R-5.1 a host looking on sees the faces in the seat’s panel alone: no row at the limit, and nothing raised', async ({
            page
        }) => {
            const { table } = await overTheLimit(page)
            await table.press(writPress(table, Mandate5))
            await table.showSeat('p2')
            // The platform grants Host View and this page hosts no game, so a host's session is
            // staged.
            const looksOn = () =>
                page.evaluate(() => {
                    const session = window.feudumSession
                    const shown = session.gameState
                    const whole: typeof shown = Reflect.construct(shown.constructor, [
                        structuredClone(window.feudumFixture.host.state)
                    ])
                    Object.defineProperty(session, 'isViewingHost', { get: () => true })
                    session.gameState = whole
                })
            await looksOn()
            await table.settled()
            const theirs = await table.seatPanel('p1')
            await expect(theirs.locator(`[data-writ-face="${Mandate7}"]`)).toBeVisible()
            await table.closeSeatPanel()
            const shows = page.locator(
                '[data-writ-tabs], [data-raised-writ], [data-writs-press], [data-discard-tab]'
            )
            await expect(shows).toHaveCount(0)
            await expect(veil(table)).toHaveCount(0)
        })

        test('S52a R-4.4-H5 on a shared screen a press on another seat’s writs opens them, ringed and named, over a map left as it was', async ({
            page
        }) => {
            const table = await sharedScreen(page)
            const before = await mapNow(table)
            await expect(page.locator('[data-rows="off-turn-writs"]')).toHaveCount(0)
            await expectNothingOf(table, Theirs)
            await pressTheirWrits(table)
            expect(await openWrits(table)).toEqual(Theirs)
            await expect(whose(table)).toHaveText('Bram')
            await expect(page.getByRole('group', { name: "Bram's writs" })).toHaveCount(1)
            for (const writId of Theirs) {
                await expect(tabOf(table, writId)).toHaveAccessibleName(
                    `Put ${writName(writId)} under the deck`
                )
            }
            if (hold === 'desk') {
                const press = page.getByRole('button', { name: "Bram's writs: 3", pressed: true })
                await expect(press).toHaveCount(1)
                await table.press(press)
                await expect(
                    page.getByRole('button', { name: "Bram's writs: 3", pressed: false })
                ).toHaveCount(1)
                await pressTheirWrits(table)
            }
            await expect(whose(table)).toBeInViewport({ ratio: 1 })
            expect(await mapNow(table)).toEqual(before)
            await expect(veil(table)).toHaveCount(0)
            await expect(actionCards(table)).toHaveCount(0)
            await expect(tabbedWrits(table).locator('button.face')).toHaveCount(0)
            await expectEachWhole(table, Theirs)
            const name = await boxOf(whose(table))
            const writs = await Promise.all(
                Theirs.map((writId) =>
                    boxOf(tabbedWrits(table).locator(`[data-mat-writ="${writId}"]`))
                )
            )
            expect(writs.some((writ) => meets(writ, name))).toBe(false)
            const row = await boxOf(page.locator(ZoomRow))
            expect(meets(row, name)).toBe(false)
            if (hold === 'upright') {
                expect(Math.abs(name.y + name.height / 2 - row.y - row.height / 2)).toBeLessThan(
                    row.height / 2
                )
                expect(row.y + row.height - Math.min(...writs.map(({ y }) => y))).toBeLessThan(8)
            } else {
                expect(name.x + name.width).toBeLessThan(writs[0].x)
            }
        })

        test('R-4.4-H5 a second press, and Undo, each close another seat’s writs and send nothing, a staged step under them kept', async ({
            page
        }) => {
            const table = await sharedScreen(page)
            await table.playCard('Move')
            const [step] = Object.keys(await table.litChips()).filter((target) =>
                target.startsWith('space:')
            )
            await table.pressPick(step)
            const staged = () =>
                page.evaluate(() => window.feudumSession.move.value('steps')?.length)
            const count = await staged()
            expect(count).toBeGreaterThan(0)
            const lit = Object.keys(await table.litChips())
            const sent = await writsSentBy(table, async () => {
                await pressTheirWrits(table)
                expect(await openWrits(table)).toEqual(Theirs)
                expect(Object.keys(await table.litChips())).toEqual(lit)
                await pressTheirWrits(table)
                await expect(tabbedWrits(table)).toHaveCount(0)
                expect(await staged()).toBe(count)

                await pressTheirWrits(table)
                if (hold === 'upright') {
                    expect(await listPlace(table)).toBe('away')
                }
                await table.press(table.undo())
                await expect(tabbedWrits(table)).toHaveCount(0)
                expect(await staged()).toBe(count)
            })
            expect(sent).toEqual([])
        })

        test('R-4.4-H5 a press on a lit space takes the step and leaves another seat’s writs open', async ({
            page
        }) => {
            const table = await sharedScreen(page)
            await table.playCard('Move')
            await pressTheirWrits(table)
            const [step] = Object.keys(await table.litChips()).filter((target) =>
                target.startsWith('space:')
            )
            await table.pressPick(step)
            expect(
                await page.evaluate(() => window.feudumSession.move.value('steps')?.length)
            ).toBeGreaterThan(0)
            expect(await openWrits(table)).toEqual(Theirs)
        })

        test('R-4.4-H5 a tab sends that seat’s one discard from the hand’s place; the rest stay, and close as the turn passes', async ({
            page
        }) => {
            const table = await sharedScreen(page)
            await pressTheirWrits(table)
            const [going, ...rest] = Theirs
            const lies = await boxOf(tabbedWrits(table).locator(`[data-mat-writ="${going}"]`))
            const sent = () =>
                page.evaluate(() =>
                    window.feudumSession.actions
                        .filter(({ source }) => source === 'user')
                        .map(({ type, playerId }) => ({ type, playerId }))
                )
            const before = (await sent()).length
            const frames = await writFramesOf(table, () => table.press(tabOf(table, going)))
            expect((await sent()).slice(before)).toEqual([
                { type: ActionType.DiscardWrit, playerId: 'p2' }
            ])
            const [first] = frames.flatMap(({ writs }) => writs)
            expect(first.face).toBe(writName(going))
            expect(Math.abs(first.x + first.width / 2 - lies.x - lies.width / 2)).toBeLessThan(
                lies.width / 4
            )
            expect(await openWrits(table)).toEqual(rest)
            await expectEachWhole(table, rest)
            await table.press(table.undo())
            await expect(tabbedWrits(table)).toHaveCount(0)

            await pressTheirWrits(table)
            await page.evaluate(async () => {
                window.feudumSession.pressTurnCard('tax')
                await window.feudumSession.forfeitTurnCard()
            })
            await table.settled()
            await table.boardAtRest()
            expect(await page.evaluate(() => window.feudumSession.myPlayerId)).toBe('p2')
            await expect(tabbedWrits(table)).toHaveCount(0)
            await expect(whose(table)).toHaveCount(0)
        })

        async function withThree(page: ScenarioTable['page']) {
            const table = await opened(page, 'writs-other')
            await page.evaluate(async () => {
                window.feudumFixture.host.edit((state) => {
                    const cleo = state.getPlayerState('p3')
                    const [writ] = state.getPlayerState('p2').requireWrits().splice(0, 1)
                    state.getPlayerState('p2').writCount -= 1
                    cleo.writs = [writ]
                    cleo.writCount = 1
                })
                await window.feudumFixture.showAll()
            })
            await table.settled()
            await table.boardAtRest()
            return table
        }

        test('R-4.4-H5 a third seat’s writs swap in, and the last one gone closes the row', async ({
            page
        }) => {
            const table = await withThree(page)
            await pressTheirWrits(table)
            expect(await openWrits(table)).toEqual(Theirs.slice(1))
            await pressTheirWrits(table, 'p3')
            expect(await openWrits(table)).toEqual(Theirs.slice(0, 1))
            await expect(whose(table)).toHaveText('Cleo')
            await table.press(tabOf(table, Theirs[0]))
            await expect(tabbedWrits(table)).toHaveCount(0)
        })

        test('R-4.4-H5 the writs of a seat whose turn does not come close too as the turn passes: the next to play sees no face', async ({
            page
        }) => {
            const table = await withThree(page)
            await pressTheirWrits(table, 'p3')
            expect(await openWrits(table)).toEqual(Theirs.slice(0, 1))
            await page.evaluate(async () => {
                window.feudumSession.pressTurnCard('tax')
                await window.feudumSession.forfeitTurnCard()
            })
            await table.settled()
            await table.boardAtRest()
            expect(await page.evaluate(() => window.feudumSession.myPlayerId)).toBe('p2')
            await expect(tabbedWrits(table)).toHaveCount(0)
            await expectNothingOf(table, Theirs.slice(0, 1))
        })

        test('R-4.4-H5 a seat on its own screen has no press on another’s writs, and nor has a spectator', async ({
            page
        }) => {
            const table = await opened(page, 'writs-other')
            await expect(page.locator('[data-writs-press]')).toHaveCount(0)
            await expectNothingOf(table, Theirs.slice(0, 1))
            await page.evaluate(() => window.feudumFixture.showSpectator())
            await table.settled()
            await expect(page.locator('[data-writs-press]')).toHaveCount(0)
            await expectNothingOf(table, Theirs)
        })

        test('R-4.4-H5 another seat’s writs are read among themselves, and one being read is gone as the turn passes', async ({
            page
        }) => {
            const table = await sharedScreen(page)
            await pressTheirWrits(table)
            await table.press(lensOf(table, Theirs[0]))
            await table.grown(enlarged(page))
            await expectRead(table, Theirs[0])
            for (const writId of [...Theirs.slice(1), Theirs[0]]) {
                await table.press(page.locator('[data-read-step="1"]'))
                await table.grown(enlarged(page))
                await expectRead(table, writId)
                if (writId === Theirs[2]) {
                    await expect(page.locator('[data-read-ladder]')).toContainText('Bram rules')
                }
            }
            await page.evaluate(async () => {
                window.feudumSession.pressTurnCard('tax')
                await window.feudumSession.forfeitTurnCard()
            })
            await expect(enlarged(page)).toHaveCount(0)
            await table.settled()
            const next = await page.evaluate(() => window.feudumSession.myPlayerId)
            expect(next).not.toBe('p1')
            await expect(tabbedWrits(table)).toHaveCount(0)
            await expect(page.locator('[data-table-layer="enlarged"]')).toHaveCount(0)
        })

        test('Contract, Card preview: with the viewer’s own draw over the map, another seat’s writs still go round alone', async ({
            page
        }) => {
            const table = await opened(page, 'cards-explore')
            const theirs = await page.evaluate(async () => {
                const writs: WritId[] = []
                window.feudumFixture.host.edit((state) => {
                    writs.push(
                        ...state
                            .requireVault()
                            .writDeck.splice(-2)
                            .map((row) => row.writId)
                    )
                    const bram = state.getPlayerState('p2')
                    bram.requireWrits().push(...writs)
                    bram.writCount += writs.length
                })
                await window.feudumFixture.showAll()
                return writs
            })
            await table.settled()
            await table.boardAtRest()
            await table.playCard('Explore')
            await expect(page.locator('[data-writ-fan] [data-writ-offer]')).toHaveCount(3)
            await pressTheirWrits(table)
            await table.press(lensOf(table, theirs[0]))
            await table.grown(enlarged(page))
            for (const writId of [...theirs.slice(1), theirs[0]]) {
                await table.press(page.locator('[data-read-step="1"]'))
                await table.grown(enlarged(page))
                await expectRead(table, writId)
            }
        })

        test(`Contract, Phone layout: ${hold === 'upright' ? 'the press slides the list away once, as a swipe does' : 'the list keeps its place'}`, async ({
            page
        }) => {
            const table = await sharedScreen(page)
            if (hold !== 'upright') {
                const place = () => boxOf(page.locator('[data-seat-column]'))
                const before = await place()
                await pressTheirWrits(table)
                expect(await place()).toEqual(before)
                return
            }
            const rests = await listScrolled(table)
            await listIn(table)
            const slide = page.evaluate(
                () =>
                    new Promise<{ at: number; left: number }[]>((done) => {
                        const seen: { at: number; left: number }[] = []
                        const look = () => {
                            const left = document.querySelector('.table-scroller')?.scrollLeft ?? 0
                            seen.push({ at: performance.now(), left })
                            if (seen.length > 120) {
                                done(seen)
                            } else {
                                requestAnimationFrame(look)
                            }
                        }
                        requestAnimationFrame(look)
                    })
            )
            await writsPress(table, 'p2').tap()
            const seen = await slide
            const moving = seen.filter(({ left }) => left > seen[0].left + 1 && left < rests - 1)
            expect(moving.length).toBeGreaterThan(3)
            expect(moving[moving.length - 1].at - moving[0].at).toBeLessThanOrEqual(
                ListSlideMs + 34
            )
            const lefts = seen.map(({ left }) => left)
            expect(lefts).toEqual(lefts.toSorted((a, b) => a - b))
            expect(await listScrolled(table)).toBeCloseTo(rests, 0)
            await expectEachWhole(table, Theirs)
            await table.press(table.undo())
            expect(await listScrolled(table)).toBeCloseTo(rests, 0)

            await page.emulateMedia({ reducedMotion: 'reduce' })
            await listIn(table)
            await writsPress(table, 'p2').tap()
            expect(await listScrolled(table)).toBeCloseTo(rests, 0)
        })
    })
}
