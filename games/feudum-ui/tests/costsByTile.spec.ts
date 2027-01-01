import type { Locator } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { expectPressable, meets } from './pressable.js'
import { openFixture, scenario, ScenarioTable } from './scenarioTable.js'

const Phones = [
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const
const Desk = { width: 1440, height: 900 }
const Tablet = { width: 1024, height: 768 }

/** On the plate on a desk, in the box on a phone. */
const paying = ({ page }: ScenarioTable) => page.locator('button[data-tile-pays]')
const paid = ({ page }: ScenarioTable) => page.locator('button[data-tile-brings]')
const payBox = ({ page }: ScenarioTable) => page.locator('[data-pay-box]')
const owed = ({ page }: ScenarioTable) => page.locator('[data-owed-of]')
const shortOnMap = ({ page }: ScenarioTable) =>
    page.locator('[data-board-surface] [data-chip-short]')
const dejaVuChip = (table: ScenarioTable) => table.playedSlot().locator('[data-played-deja-vu]')
const faces = (table: ScenarioTable) => table.popup().locator('[data-row] button')

const spacesLit = (table: ScenarioTable) =>
    table.lit().and(table.page.locator('[data-pick^="space:"]'))

async function litTargets(table: ScenarioTable): Promise<readonly string[]> {
    return spacesLit(table).evaluateAll((all) =>
        all.flatMap((one) => one.getAttribute('data-pick') ?? [])
    )
}

async function asking(table: ScenarioTable, good: string): Promise<readonly string[]> {
    const chips = await table.litChips()
    return (await litTargets(table)).filter((target) => chips[target]?.includes(good))
}

async function pressTile(table: ScenarioTable, tile: Locator): Promise<string> {
    await table.boardAtRest()
    const tileId = (await tile.getAttribute('data-tile-pays')) ?? ''
    await table.press(tile)
    return tileId
}

async function pressThrough(table: ScenarioTable): Promise<void> {
    for (let press = 0; press < 4 && (await faces(table).count()) > 0; press += 1) {
        await table.boardAtRest()
        await table.press(faces(table).first())
        await table.settled()
    }
}

async function sentBy(table: ScenarioTable, act: () => Promise<void>) {
    const actions = () => table.page.evaluate(() => window.feudumFixture.host.actions)
    const before = (await actions()).length
    await act()
    await table.settled()
    return (await actions()).slice(before).filter(({ source }) => source === 'user')
}

async function expectOwedClear(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    const { page } = table
    const tab = await boxOf(owed(table).locator('[data-chip] > rect').first())
    const pieces = page.locator(
        '[data-board-surface] [role="img"]:is([aria-label*="pawn"], [aria-label*="marker"])'
    )
    const parts = {
        chips: await page
            .locator('[data-board-surface] [data-chip-of] [data-chip] > rect:first-of-type')
            .all(),
        spaces: await spacesLit(table).locator(':scope > rect:first-of-type').all(),
        pieces: await pieces.all()
    }
    expect(parts.pieces.length).toBeGreaterThan(0)
    for (const [name, shapes] of Object.entries(parts)) {
        const boxes = await Promise.all(shapes.map((shape) => shape.boundingBox()))
        const under = boxes.filter((box) => box && meets(box, tab))
        expect(under, `${name} under the short good's tab`).toEqual([])
    }
}

async function expectBoxClear(table: ScenarioTable, space: string): Promise<void> {
    await table.boardAtRest()
    const size = table.page.viewportSize() ?? { width: 0, height: 0 }
    const tiles = await Promise.all((await paying(table).all()).map((one) => boxOf(one)))
    const box = (await payBox(table).count()) > 0 ? [await boxOf(payBox(table))] : []
    const taken = [
        await boxOf(table.pick(space).locator(':scope > rect').first()),
        ...(await Promise.all(
            (
                await shortOnMap(table)
                    .locator('xpath=ancestor::*[@data-chip][1]/*[name()="rect"][1]')
                    .all()
            ).map((shape) => boxOf(shape))
        )),
        await boxOf(table.undo()),
        await boxOf(table.playedSlot().first())
    ]
    expect(taken.filter((other) => [...tiles, ...box].some((one) => meets(one, other)))).toEqual([])
    for (const one of [...tiles, ...box]) {
        expect(one.x).toBeGreaterThanOrEqual(-1)
        expect(one.y).toBeGreaterThanOrEqual(-1)
        expect(one.x + one.width).toBeLessThanOrEqual(size.width + 1)
        expect(one.y + one.height).toBeLessThanOrEqual(size.height + 1)
    }
}

/** docs/hidden-information.md: without the ids Svelte and the flights make anew. */
const tableSeen = ({ page }: ScenarioTable) =>
    page
        .locator('[data-board-content], [data-own-plate], [data-bottom-hand]')
        .evaluateAll((parts) =>
            parts.map((part) =>
                part.innerHTML.replace(/ (id|style|aria-labelledby)="[^"]*"|url\([^)]*\)/g, '')
            )
        )

async function expectHidden(table: ScenarioTable, act: () => Promise<void>): Promise<void> {
    const asked = await table.page.evaluate(() => window.feudumSession.myPlayerId)
    assertExists(asked, 'A seat is shown')
    const watchers = [...['p1', 'p2', 'p3'].filter((seat) => seat !== asked), 'spectator']
    const before: Record<string, readonly string[]> = {}
    for (const watcher of watchers) {
        await table.showSeat(watcher)
        before[watcher] = await tableSeen(table)
    }
    await table.showSeat(asked)
    await act()
    for (const watcher of watchers) {
        await table.showSeat(watcher)
        await expect(paying(table)).toHaveCount(0)
        await expect(payBox(table)).toHaveCount(0)
        await expect(owed(table)).toHaveCount(0)
        await expect(shortOnMap(table)).toHaveCount(0)
        await expect(dejaVuChip(table)).toHaveCount(0)
        expect(await tableSeen(table)).toEqual(before[watcher])
    }
    await table.showSeat(asked)
}

const rows = ({ page }: ScenarioTable) => page.locator('[data-commit-row]')
const commitChip = ({ page }: ScenarioTable, label: string) =>
    page.locator(`[data-commit-chip^="${label}"]`)
const fightSend = ({ page }: ScenarioTable) => page.locator('[data-fight-send]')
const tallyPanel = ({ page }: ScenarioTable) => page.locator('[data-tally-panel]')
const fightRings = ({ page }: ScenarioTable) =>
    page.locator(
        '[data-board-surface] :is([data-pick-role="lit"], [data-pick-role="picked"]) > rect:first-of-type'
    )
const answer = ({ page }: ScenarioTable) => page.locator('[data-board-surface] [data-answer]')

async function underTiles(table: ScenarioTable, parts: readonly Locator[]): Promise<number> {
    await table.boardAtRest()
    const all = [...(await paying(table).all()), ...(await payBox(table).all())]
    const tiles = await Promise.all(all.map((one) => boxOf(one)))
    const others = await Promise.all(
        (await Promise.all(parts.map((part) => part.all()))).flat().map((part) => boxOf(part))
    )
    expect(others.length).toBeGreaterThan(0)
    return others.filter((other) => tiles.some((one) => meets(one, other))).length
}

async function expectWhole({ page }: ScenarioTable, box: Locator): Promise<void> {
    const { x, y, width, height } = await boxOf(box)
    const screen = page.viewportSize() ?? { width: 0, height: 0 }
    expect(Math.min(x, y)).toBeGreaterThanOrEqual(0)
    expect(x + width).toBeLessThanOrEqual(screen.width)
    expect(y + height).toBeLessThanOrEqual(screen.height)
    for (const press of await box.locator('button').all()) {
        const { width: across, height: down } = await boxOf(press)
        expect(Math.min(across, down)).toBeGreaterThanOrEqual(43.9)
    }
}

/** R-4.8.2 */
async function expectFightClear(table: ScenarioTable): Promise<void> {
    const fight = [
        fightRings(table),
        tallyPanel(table),
        fightSend(table),
        rows(table),
        table.undo(),
        table.playedSlot(),
        table.page.locator(ZoomRow)
    ]
    expect(await underTiles(table, fight)).toBe(0)
    await expectPressable(table, paying(table))
}

const MeetingSpace = 'space:space.desert.3'
const guildBoards = ({ page }: ScenarioTable) =>
    page.locator('[data-board-surface] [data-guild-board]')
const litBoards = (table: ScenarioTable) =>
    table.lit().and(table.page.locator('[data-pick^="guild:"]'))
const pairOf = ({ page }: ScenarioTable) => page.locator('[data-guild-pair]')
const boardsIn = ({ page }: ScenarioTable) =>
    page.evaluate(() => window.feudumSession.guildSides !== undefined)

/** R-3.16.3 By its strip where the seat's own boards lie over the space. */
async function askFeast(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    const space = await boxOf(table.pick(MeetingSpace))
    const over = await Promise.all((await guildBoards(table).all()).map((board) => boxOf(board)))
    if ((await boardsIn(table)) && over.some((board) => meets(board, space))) {
        await table.pressPick('guild:merchant')
        await table.boardAtRest(table.grownGuild())
        await expect(
            table.grownGuild().locator('[data-feast-tab] [data-chip-short="barrel"]')
        ).toHaveCount(1)
        await table.press(table.grownGuild().locator('[data-guild-feast]'))
    } else {
        await table.pressPick(MeetingSpace)
    }
    await table.settled()
    await table.boardAtRest()
}

async function expectMeetingClear(table: ScenarioTable): Promise<void> {
    const parts = [
        await boxOf(table.pick(MeetingSpace).locator(':scope > rect').first()),
        await boxOf(table.chip(MeetingSpace))
    ]
    const boards = await Promise.all((await guildBoards(table).all()).map((one) => boxOf(one)))
    expect(boards).toHaveLength(6)
    expect(boards.filter((board) => parts.some((part) => meets(board, part)))).toEqual([])
}

for (const size of [Desk, ...Phones]) {
    const touch = size.width < 1100
    test.describe(`${size.width} x ${size.height}`, () => {
        test.describe.configure({ mode: 'parallel' })
        test.use({ viewport: size, hasTouch: touch, isMobile: touch })

        async function opened(page: ScenarioTable['page'], fixture: string) {
            await openFixture(page, fixture)
            return new ScenarioTable(page, touch)
        }

        test('R-3.9.1, R-4.3-H3 Improve: each place short of its good shows it ringed red by the place, clear of all else, and the map keeps its size', async ({
            page
        }) => {
            const table = await opened(page, 'improve-short-some')
            await table.playCard('Improve')
            const rest = await mapPlace(table)
            await expect(owed(table)).toHaveCount(0)
            const short = await asking(table, 'iron')
            expect(short).toHaveLength(3)
            for (const space of short) {
                const chip = await table.chip(space).getAttribute('aria-label')
                await table.pressPick(space)
                await expect(owed(table)).toHaveCount(1)
                await expect(owed(table)).toHaveAttribute('data-owed-of', space)
                await expect(owed(table).locator('[data-chip-short="iron"]')).toHaveCount(1)
                await expect(table.chip(space)).toHaveAttribute('aria-label', chip ?? '')
                await expect(table.popup()).toHaveCount(0)
                await expect(paying(table)).toHaveCount(2)
                await expect(payBox(table)).toHaveCount(touch ? 1 : 0)
                await expectOwedClear(table)
                await expectBoxClear(table, space)
                await expectPressable(table, paying(table))
                expect((await mapPlace(table)).scale).toBeCloseTo(rest.scale, 4)
                await table.press(table.undo())
                await expect(owed(table)).toHaveCount(0)
                await expect(paying(table)).toHaveCount(0)
            }
        })

        test('S15 R-3.9.1, R-4.3-H3 Improve: one tile pays, the popup opens with its cost paid, and one Improve goes with the tile', async ({
            page
        }) => {
            const table = await opened(page, 'improve-short-two-tiles')
            await table.playCard('Improve')
            const [space] = await litTargets(table)
            let tileId = ''
            const early = await sentBy(table, async () => {
                await table.pressPick(space)
                tileId = await pressTile(table, paying(table).last())
            })
            expect(early).toEqual([])
            await expect(owed(table)).toHaveCount(0)
            await expect(paid(table)).toHaveAttribute('data-tile-brings', 'iron')
            await expect(table.popup().locator('[data-cost-tab]')).toHaveCount(1)
            await expect(table.popup().locator('[data-cost-short]')).toHaveCount(0)
            const sent = await sentBy(table, () => pressThrough(table))
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({
                type: ActionType.Improve,
                spaceId: space.replace('space:', ''),
                wildTiles: [{ tileId, good: 'iron' }]
            })
            await expect(payBox(table)).toHaveCount(0)
        })

        test('S15 R-3.9.1, R-4.3-H3 Improve with nothing left to ask: the press on the tile sends it', async ({
            page
        }) => {
            const table = await opened(page, 'improve-short-lone-disc')
            await table.playCard('Improve')
            const [space] = await litTargets(table)
            await table.pressPick(space)
            let tileId = ''
            const sent = await sentBy(table, async () => {
                tileId = await pressTile(table, paying(table))
            })
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({
                type: ActionType.Improve,
                wildTiles: [{ tileId, good: 'iron' }]
            })
        })

        test('S17 R-3.9.3, R-4.3-H3 Tend the Landscape: the wood over the space is ringed red with no tab more; the tile pays, and the others are there to lay', async ({
            page
        }) => {
            const table = await opened(page, 'tend-short-three-tiles')
            await table.playCard('Improve')
            const rest = await mapPlace(table)
            const [space] = await litTargets(table)
            await table.pressPick(space)
            await expect(table.chip(space).locator('[data-chip-short="wood"]')).toHaveCount(1)
            await expect(owed(table)).toHaveCount(0)
            await expect(table.popup()).toHaveCount(0)
            await expect(paying(table)).toHaveCount(3)
            await expectBoxClear(table, space)
            await expectPressable(table, paying(table))

            const tileId = await pressTile(table, paying(table).first())
            await expect(shortOnMap(table)).toHaveCount(0)
            await expect(table.popup().locator('[data-cost-tab]')).toHaveCount(1)
            await expect(faces(table)).toHaveCount(2)
            await expect(paid(table)).toHaveCount(1)
            await expectBoxClear(table, space)
            expect((await mapPlace(table)).scale).toBeCloseTo(rest.scale, 4)
            const sent = await sentBy(table, async () => {
                await pressThrough(table)
                // R-3.9.3 The goods laid may be collected: the space takes that press.
                if ((await table.pick(space).count()) > 0) {
                    await table.pressPick(space)
                }
            })
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({
                type: ActionType.TendLandscape,
                spaceId: space.replace('space:', ''),
                wildTiles: [{ tileId, good: 'wood' }]
            })
            expect(Reflect.get(sent[0], 'tileId')).not.toBe(tileId)
        })

        test('S23 R-3.15.2, R-4.3-H3 Déjà Vu: the chip rings its saltpeter; pressed, the tiles glow; one tile pays and deals', async ({
            page
        }) => {
            const table = await opened(page, 'repeat-deja-vu-short')
            await table.playCard('Repeat')
            await table.replay('Explore')
            const rest = await mapPlace(table)
            await expect(dejaVuChip(table)).toHaveAttribute('data-played-deja-vu', 'short')
            await expect(paying(table)).toHaveCount(0)
            const early = await sentBy(table, () => table.press(dejaVuChip(table)))
            expect(early).toEqual([])
            await expect(dejaVuChip(table)).toHaveAttribute('data-played-deja-vu', 'asks')
            await expect(paying(table)).toHaveCount(1)
            await expect(payBox(table)).toHaveCount(touch ? 1 : 0)
            await expectPressable(table, paying(table))
            await expectPressable(table, dejaVuChip(table))
            expect((await mapPlace(table)).scale).toBeCloseTo(rest.scale, 4)
            let tileId = ''
            const sent = await sentBy(table, async () => {
                tileId = await pressTile(table, paying(table))
            })
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({
                type: ActionType.Explore,
                asRepeat: 'deja-vu',
                wildTiles: [{ tileId, good: 'saltpeter' }]
            })
        })

        test('S36 R-4.8.2, R-4.4-H1 an attack with every extra short: the rows stand as with the goods in hand, the tally follows the press, and tally, rows and tiles stand whole and apart', async ({
            page
        }) => {
            const place = async (table: ScenarioTable) => {
                await table.boardAtRest()
                const { table: at } = await mapPlace(table)
                const boxes = await Promise.all((await rows(table).all()).map((row) => boxOf(row)))
                return boxes.map(({ x, y, width, height }) =>
                    [x - at.x, y - at.y, width, height].map(Math.round)
                )
            }
            const held = await opened(page, 'conquer-commit-writs')
            const inHand = await place(held)
            const addSaltpeter = (table: ScenarioTable) =>
                table.press(commitChip(table, 'Add saltpeter').locator('[role="button"]'))
            await addSaltpeter(held)
            const pressedInHand = await place(held)
            const table = await opened(page, 'conquer-commit-short')
            expect(await place(table)).toEqual(inHand)
            await expect(rows(table).locator('[data-chip-short]')).toHaveCount(3)
            await expect(paying(table)).toHaveCount(0)

            const weapon = rows(table)
                .filter({ has: page.locator('[data-chip-short="iron"]') })
                .locator('[data-chip-press][aria-pressed]')
                .first()
            await expect(weapon).toHaveAttribute('aria-pressed', 'false')
            const early = await sentBy(table, () => addSaltpeter(table))
            expect(early).toEqual([])
            await expect(tallyPanel(table)).toHaveCount(1)
            await expect(page.locator('[data-tally-entry="saltpeter"]')).toHaveCount(1)
            await expect(paying(table)).toHaveCount(2)
            expect(await place(table)).toEqual(pressedInHand)
            expect(await fightRings(table).count()).toBeGreaterThan(1)
            await expectFightClear(table)
            await expect(fightSend(table)).toHaveAttribute('data-send-off', '')
            await table.press(weapon)
            await expect(weapon).toHaveAttribute('aria-pressed', 'true')
            await table.press(weapon)
            await expect(weapon).toHaveAttribute('aria-pressed', 'false')

            const tileId = await pressTile(table, paying(table).last())
            await expect(paid(table)).toHaveAttribute('data-tile-brings', 'saltpeter')
            const sent = await sentBy(table, () =>
                table.press(fightSend(table).locator('[role="button"]'))
            )
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({
                type: ActionType.CommitAttack,
                saltpeter: 1,
                wildTiles: [{ tileId, good: 'saltpeter' }]
            })
        })

        if (touch) {
            for (const [fixture, fewest] of [
                ['conquer-commit-short', 2],
                ['conquer-commit-short-three-tiles', 3],
                ['conquer-commit-short-thirteen-tiles', 4]
            ] as const) {
                test(`S36 ${fixture}: at rest and in full screen the box of tiles stands whole in the hand’s place, clear of the fight, the played card and the zoom row, and pays`, async ({
                    page
                }) => {
                    const table = await opened(page, fixture)
                    await table.press(commitChip(table, 'Add saltpeter').locator('[role="button"]'))
                    await expect(payBox(table)).toHaveAttribute('data-pay-box', 'hand')
                    expect(await paying(table).count()).toBeGreaterThanOrEqual(fewest)
                    await expectFightClear(table)
                    await expectWhole(table, payBox(table))
                    await table.press(page.getByRole('button', { name: 'Enter full screen' }))
                    await expectFightClear(table)
                    await expectWhole(table, payBox(table))
                    await pressTile(table, paying(table).last())
                    await expect(paid(table)).toHaveAttribute('data-tile-brings', 'saltpeter')
                })
            }
        }

        test('S38 R-3.14-H3 Royal Immunity short of its food: its chip asks, the tiles stand clear of it, Undo takes it back, and the tile sends', async ({
            page
        }) => {
            const table = await opened(page, 'starve-asked-short')
            await expect(answer(table).locator('[data-chip-short="food"]')).toHaveCount(1)
            const ask = () =>
                table.press(answer(table).locator('[data-answer-chip] [role="button"]'))
            expect(await sentBy(table, ask)).toEqual([])
            await expect(paying(table)).toHaveCount(2)
            expect(await underTiles(table, [answer(table), table.undo()])).toBe(0)
            await expectPressable(table, paying(table))
            await table.press(table.undo())
            await expect(paying(table)).toHaveCount(0)
            await ask()
            let tileId = ''
            const sent = await sentBy(table, async () => {
                tileId = await pressTile(table, paying(table).first())
            })
            expect(sent).toHaveLength(1)
            expect(sent[0]).toMatchObject({
                type: ActionType.AnswerStarve,
                royalImmunity: true,
                wildTiles: [{ tileId, good: 'food' }]
            })
        })
    })
}

scenario(
    'docs/hidden-information.md: an Improve short of its good, and the tile that pays, show on no other page',
    'improve-short-two-tiles',
    async (table) => {
        await expectHidden(table, async () => {
            await table.playCard('Improve')
            const [space] = await litTargets(table)
            await table.pressPick(space)
            await expect(paying(table)).toHaveCount(2)
        })
        await expectHidden(table, async () => {
            await pressTile(table, paying(table).first())
            await expect(paid(table)).toHaveCount(1)
        })
    },
    ['desk', 'phone']
)

scenario(
    'docs/hidden-information.md: a Tend short of its wood shows on no other page',
    'tend-short-three-tiles',
    async (table) => {
        await expectHidden(table, async () => {
            await table.playCard('Improve')
            const [space] = await litTargets(table)
            await table.pressPick(space)
            await expect(paying(table)).toHaveCount(3)
        })
    },
    ['desk', 'phone']
)

scenario(
    'docs/hidden-information.md: a Déjà Vu that asks a tile shows on no other page',
    'repeat-deja-vu-short',
    async (table) => {
        await expectHidden(table, async () => {
            await table.playCard('Repeat')
            await table.replay('Explore')
            await table.press(dejaVuChip(table))
            await expect(paying(table)).toHaveCount(1)
        })
    },
    ['desk', 'phone']
)

scenario(
    'R-4.3-H3 one tile is not both spent and tended: the card has no place to press',
    'tend-short-one-tile',
    async (table) => {
        await table.playCard('Improve')
        await expect(table.lit()).toHaveCount(0)
        await expect(paying(table)).toHaveCount(0)
    },
    ['desk', 'phone']
)

scenario(
    'docs/hidden-information.md: an attack’s short good and the tile that pays show on no other page',
    'conquer-commit-short',
    async (table) => {
        await expectHidden(table, async () => {
            await table.boardAtRest()
            await table.press(commitChip(table, 'Add saltpeter').locator('[role="button"]'))
            await pressTile(table, paying(table).first())
            await expect(paid(table)).toHaveCount(1)
        })
    },
    ['desk', 'phone']
)

scenario(
    'docs/hidden-information.md: an asked seat’s tiles glow for it alone',
    'starve-asked-short',
    async (table) => {
        await expectHidden(table, async () => {
            await table.boardAtRest()
            await table.press(answer(table).locator('[data-answer-chip] [role="button"]'))
            await expect(paying(table)).toHaveCount(2)
        })
    },
    ['desk', 'phone']
)

scenario(
    'docs/hidden-information.md: Shovels & Swords: neither the writ kept, the tile asked for nor which writ was kept once it pays shows on any other page',
    'cards-explore-two-tiles',
    async (table) => {
        const { page } = table
        const seenAfter = async (which: 'first' | 'last') => {
            await openFixture(page, 'cards-explore-two-tiles')
            await table.playCard('Explore')
            await expectHidden(table, async () => {
                await table.press(
                    page.locator('[data-writ-fan] [data-writ-offer] > button')[which]()
                )
                await table.settled()
                await table.press(page.locator('[data-played-shovels]'))
                await expect(paying(table)).toHaveCount(2)
            })
            const sent = await sentBy(table, async () => {
                await pressTile(table, paying(table).first())
            })
            expect(sent).toMatchObject([{ type: ActionType.KeepWrits, shovelsAndSwords: true }])
            const pages: Record<string, readonly string[]> = {}
            for (const watcher of ['p2', 'p3', 'spectator']) {
                await table.showSeat(watcher)
                await expect(paying(table)).toHaveCount(0)
                await expect(payBox(table)).toHaveCount(0)
                pages[watcher] = await tableSeen(table)
            }
            return pages
        }
        const first = await seenAfter('first')
        expect(await seenAfter('last')).toEqual(first)
    },
    ['desk', 'phone']
)

for (const size of [Desk, Tablet, ...Phones]) {
    const touch = size.width < 1100
    const phone = Math.min(size.width, size.height) < 500
    test.describe(`a feast at ${size.width} x ${size.height}`, () => {
        test.describe.configure({ mode: 'parallel' })
        test.use({ viewport: size, hasTouch: touch, isMobile: touch })

        for (const { fixture, own } of [
            { fixture: 'guild-feast-short', own: true },
            { fixture: 'guild-feast-short-alone', own: false }
        ]) {
            test(`S47 R-3.16.3, R-4.3-H3 ${fixture}: the space’s barrel is ringed red, clear of every guild board; one tile pays, the feast’s two boards open, and one Feast goes with the tile`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, touch)
                await table.playCard('Guild')
                await table.settled()
                await expect(paying(table)).toHaveCount(0)
                await expect(shortOnMap(table)).toHaveAttribute('data-chip-short', 'barrel')
                // R-3.16
                expect(await boardsIn(table)).toBe(own || !phone)
                expect((await litBoards(table).count()) > 0).toBe(own)
                await askFeast(table)
                await expect(shortOnMap(table)).toHaveAttribute('data-chip-short', 'barrel')
                await expect(litBoards(table)).toHaveCount(0)
                await expect(table.grownGuild()).toHaveCount(0)
                await expect(paying(table)).toHaveCount(2)
                await expect(payBox(table)).toHaveCount(phone ? 1 : 0)
                const pressed = table.pick(MeetingSpace).getByRole('button')
                await expect(pressed.first()).toHaveCSS('outline-style', 'none')
                expect(await boardsIn(table)).toBe(!phone)
                await expectMeetingClear(table)
                await expectBoxClear(table, MeetingSpace)
                await expectPressable(table, paying(table))
                let tileId = ''
                const early = await sentBy(table, async () => {
                    tileId = await pressTile(table, paying(table).last())
                })
                expect(early).toEqual([])
                await expect(shortOnMap(table)).toHaveCount(0)
                await expect(pairOf(table)).toHaveCount(2)
                await expect(payBox(table)).toHaveCount(0)
                expect(await boardsIn(table)).toBe(true)
                const plate = page.locator(`[data-own-plate] [data-tile-good="sulfur"]`)
                await expect(plate).toHaveCount(1)
                if (phone) {
                    await expect(page.locator('[data-own-plate] .pays')).toHaveCount(0)
                }
                const sent = await sentBy(table, async () => {
                    for (const good of ['sulfur', 'sulfur', 'food', 'food']) {
                        await table.press(table.pairPiece(`good:${good}`))
                    }
                })
                expect(sent).toHaveLength(1)
                expect(sent[0]).toMatchObject({
                    type: ActionType.Feast,
                    spaceId: MeetingSpace.replace('space:', ''),
                    guildId: 'merchant',
                    wildTiles: [{ tileId, good: 'sulfur', sulfurToBarrel: true }]
                })
                const seat = await page.evaluate(() => {
                    const { myPlayerId, gameState } = window.feudumSession
                    const { barrel, goods } = gameState.getPlayerState(myPlayerId ?? '')
                    return { barrel, sulfur: goods.sulfur }
                })
                expect(seat).toEqual({ barrel: 0, sulfur: 0 })
            })
        }
    })
}

/** In full screen the whole of the dialog under its toolbar. */
const TheView =
    'dialog:modal .scaling-surface > :first-child, [data-board-view]:not(:has(dialog:modal))'
/** A phone's boards stay out while the barrel waits; a tablet's come in. */
const heldInHand = ({ page }: ScenarioTable) => {
    const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
    return Math.min(width, height) < 500
}

/** R-3.16.3 */
async function bringIn(table: ScenarioTable, space: string): Promise<void> {
    await table.boardAtRest()
    const { page } = table
    const view = await boxOf(page.locator(TheView))
    const ring = await boxOf(table.pick(space).getByRole('button').first())
    const boards = (await boardsIn(table)) ? await guildBoards(table).all() : []
    const over = await Promise.all(boards.map((board) => boxOf(board)))
    const across = ring.x < view.x || ring.x + ring.width > view.x + view.width
    if (!across && !over.some((board) => meets(board, ring))) {
        return
    }
    await expect(page.locator('[data-edge-glow]')).toHaveCount(1)
    if (boards.length === 0) {
        return
    }
    const dx = 0.25 * view.width * (ring.x > view.x + view.width / 2 ? -1 : 1)
    await (table.phone ? table.touchPan(dx, 0) : table.dragView(dx, 0))
    await table.boardAtRest()
}

/** R-3.16.3, R-4.3-H3 */
async function expectAsksAt(table: ScenarioTable, space: string): Promise<void> {
    await table.boardAtRest()
    await expect(litBoards(table)).toHaveCount(0)
    await expect(table.chip(space).locator('[data-chip-short="barrel"]')).toHaveCount(1)
    const view = await boxOf(table.page.locator(TheView))
    const own = [
        await boxOf(table.pick(space).locator(':scope > rect').first()),
        await boxOf(table.chip(space))
    ]
    for (const { x, y, width, height } of own) {
        expect(x).toBeGreaterThanOrEqual(view.x - 1)
        expect(y).toBeGreaterThanOrEqual(view.y - 1)
        expect(x + width).toBeLessThanOrEqual(view.x + view.width + 1)
        expect(y + height).toBeLessThanOrEqual(view.y + view.height + 1)
    }
    const over = [
        ...(await guildBoards(table).all()),
        ...(await table.page.locator(`.expanded-hand, ${ZoomRow}, [data-own-plate]`).all())
    ]
    const boxes = await Promise.all(over.map((one) => boxOf(one)))
    expect(boxes.filter((box) => own.some((one) => meets(box, one)))).toEqual([])
    await expectBoxClear(table, space)
    await expectPressable(table, paying(table))
}

for (const { fixture, tiles } of [
    { fixture: 'guild-feast-short-far-spaces', tiles: 1 },
    { fixture: 'guild-feast-short-far-spaces-alone', tiles: 5 }
]) {
    for (const full of [false, true]) {
        scenario(
            `S47 R-3.16.3, R-4.3-H3 ${fixture}${full ? ' in full screen' : ''}: a space near and one past the edge each ask a tile there, clear of all; Undo gives the tile back, then the space`,
            fixture,
            async (table) => {
                const { page } = table
                if (full) {
                    await table.press(page.getByRole('button', { name: 'Enter full screen' }))
                    await table.settled()
                }
                await table.playCard('Guild')
                await table.settled()
                for (const space of [MeetingSpace, 'space:space.mountain.1']) {
                    await bringIn(table, space)
                    await table.pressPick(space)
                    expect(await boardsIn(table)).toBe(!heldInHand(table))
                    expect(await paying(table).count()).toBeGreaterThanOrEqual(Math.min(tiles, 2))
                    await expectAsksAt(table, space)
                    const early = await sentBy(table, async () => {
                        await pressTile(table, paying(table).first())
                    })
                    expect(early).toEqual([])
                    await expect(shortOnMap(table)).toHaveCount(0)
                    await expect(payBox(table)).toHaveCount(0)
                    expect(await boardsIn(table)).toBe(true)
                    await table.press(table.undo())
                    await expect(paid(table)).toHaveCount(0)
                    await expectAsksAt(table, space)
                    await table.press(table.undo())
                    await expect(paying(table)).toHaveCount(0)
                    await expect(table.pick(space)).toHaveAttribute('data-pick-role', 'lit')
                    await table.settled()
                }
            },
            full
                ? ['phone', 'upright', 'sideways', 'narrow']
                : ['desk', 'tablet', 'slim', 'phone', 'upright', 'sideways', 'narrow']
        )
    }
}

scenario(
    'S23, S47 R-3.15, R-4.3-H3 a feast by Repeat, three tiles held: the last pays, the plate shows it with its sulfur where the three are one picture, and Undo opens them again',
    'repeat-guild-short-feast',
    async (table) => {
        const { page } = table
        await table.playCard('Repeat')
        await table.replay('Guild')
        await table.settled()
        await askFeast(table)
        await expect(paying(table)).toHaveCount(3)
        await expectPressable(table, paying(table))
        const tileId = await pressTile(table, paying(table).last())
        await expect(pairOf(table)).toHaveCount(2)
        const plate = page.locator('[data-own-plate] [data-tile-good="sulfur"]')
        await expect(plate).toHaveCount(1)
        await expect(plate).toBeVisible()
        await table.press(table.undo())
        await expect(paying(table)).toHaveCount(3)
        await expect(plate).toHaveCount(0)
        await pressTile(table, paying(table).last())
        const sent = await sentBy(table, async () => {
            for (const good of ['sulfur', 'sulfur', 'food', 'food']) {
                await table.press(table.pairPiece(`good:${good}`))
            }
        })
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({
            type: ActionType.Feast,
            asRepeat: 'repeat',
            wildTiles: [{ tileId, good: 'sulfur', sulfurToBarrel: true }]
        })
    },
    ['desk', 'tablet', 'phone', 'upright', 'sideways', 'narrow']
)

for (const pays of [false, true]) {
    scenario(
        `docs/hidden-information.md: a feast short of its barrel’s sulfur, a tile ${pays ? 'having paid' : 'asked for'}: no other page shows it, nor that a tile could pay`,
        'guild-feast-short',
        async (table) => {
            await expectHidden(table, async () => {
                await table.playCard('Guild')
                await table.settled()
                await askFeast(table)
                await expect(paying(table)).toHaveCount(2)
                if (pays) {
                    await pressTile(table, paying(table).first())
                    await expect(pairOf(table)).toHaveCount(2)
                }
            })
        },
        ['desk', 'phone']
    )
}
