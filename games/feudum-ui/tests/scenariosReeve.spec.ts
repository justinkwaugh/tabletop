import { expect, type Locator } from '@playwright/test'
import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { PrintedGuildSlots } from '../src/lib/utils/printedGuilds.js'
import { shot as shotOf } from './helpers.js'
import { EveryWidth, expectFramed, expectPressable } from './pressable.js'
import { boardsPrinted } from './printedBoards.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

/** R-4.7 The journeyman's after a pull, the master's after a push. */
const MasterSpace = 'guild.merchant.track.master'
const JourneymanSpace = 'guild.merchant.track.journeyman'
const spotOf = (space: string) => `reeve:${space}`

const spot = (table: ScenarioTable, space: string) => table.pick(spotOf(space))
const spotPress = (table: ScenarioTable, space: string) =>
    spot(table, space).locator(':scope > rect[role="button"]')
const chipPress = (table: ScenarioTable, space: string) =>
    spot(table, space).locator('[data-chip-press]')
const cross = (table: ScenarioTable, space: string) =>
    spot(table, space).locator('[data-decline] [role="button"]')
const anySpot = (table: ScenarioTable) => table.reeveOffer()
const placed = (table: ScenarioTable, space: string) =>
    table.page.locator(`[data-board-surface] [data-world="reeve:${space}"]`)
const done = (table: ScenarioTable) => table.page.locator('[data-played-done]')

/** R-3.16, R-3.16.1 */
async function openFunction(table: ScenarioTable, guild: string, fn: 'pull' | 'push') {
    await table.playCard('Guild')
    await table.settled()
    await table.pressPick(`guild:${guild}`)
    // The strip is pressed once the board it lies on has grown and stands still.
    await table.boardAtRest(table.grownGuild().first())
    await table.openOnGrown(fn)
    await table.grown(table.page.locator('[data-guild-pair="picked"]'))
}

/** R-4.6.5 Four goods into the carts, the last sending it: +5. */
async function scoringPush(table: ScenarioTable) {
    await openFunction(table, 'merchant', 'push')
    await table.pressPair('good:food', 'good:food', 'good:sulfur', 'good:sulfur')
    await table.settled()
}

const scoreOf = async (table: ScenarioTable, of: string): Promise<number> => {
    const panel = await table.seatPanel(of)
    const score = await panel.locator('[data-seat-score]').getAttribute('data-seat-score')
    await table.closeSeatPanel()
    return Number(score)
}

const seatOf = (table: ScenarioTable): Promise<string> =>
    table.page.evaluate(() => window.feudumFixture.seat)

const sentActions = (table: ScenarioTable) =>
    table.page.evaluate(() => window.feudumFixture.host.actions)

async function sentBy(table: ScenarioTable, target: Locator) {
    await table.boardAtRest(target)
    const before = (await sentActions(table)).length
    await table.press(target)
    await table.settled()
    return (await sentActions(table)).slice(before).filter(({ source }) => source === 'user')
}

const placeDisc = (playerId: string, place: boolean) =>
    expect.objectContaining({ type: ActionType.PlaceDisc, playerId, place })

/**
 * In the board's units: neither a view that moves between nor a guild board that slides in or back
 * is a step.
 */
function boardBoxOf(target: Locator): Promise<BoundingBox> {
    return target.evaluate((element) => {
        const surface = element.closest('svg[data-board-surface]')
        if (!(surface instanceof SVGSVGElement)) {
            throw new Error('The element stands on the board')
        }
        const guild = surface.querySelector('[data-guild-board="merchant"]')
        const drawn = guild instanceof SVGGraphicsElement ? guild.getScreenCTM() : undefined
        if (!guild || !drawn) {
            throw new Error('The Merchant has its board')
        }
        const board = guild.getBoundingClientRect()
        // Held sideways the board stands smaller than the table it lies over.
        const scale = Math.hypot(drawn.a, drawn.b)
        const box = element.getBoundingClientRect()
        return {
            x: (box.x - board.x) / scale,
            y: (box.y - board.y) / scale,
            width: box.width / scale,
            height: box.height / scale
        }
    })
}

async function expectNumberFloor(table: ScenarioTable, space: string): Promise<void> {
    const sizes = await spot(table, space)
        .locator('[data-chip-bonus]')
        .evaluateAll((texts) =>
            texts.map((text) => {
                if (!(text instanceof SVGTextElement)) {
                    throw new Error('A chip number is text')
                }
                const scale = text.getScreenCTM()?.a ?? 0
                return Number(text.getAttribute('font-size')) * scale
            })
        )
    expect(sizes).toHaveLength(1)
    for (const size of sizes) {
        expect(size).toBeGreaterThanOrEqual(10)
    }
}

async function expectOffer(table: ScenarioTable, space: string, points: number): Promise<void> {
    await expect(spot(table, space)).toHaveAttribute('data-pick-role', 'lit')
    await expect(table.chip(spotOf(space))).toHaveAttribute(
        'aria-label',
        `Reeve in Merchant, +${points} vp`
    )
    await expect(spot(table, space).locator(`[data-chip-bonus="${points}"]`)).toHaveCount(1)
    await expect(table.panel()).not.toContainText('Reeve in')
    await expect(table.panel()).not.toContainText('discs free')
    await expect(anySpot(table)).toHaveCount(1)
    const parts = [spotPress(table, space), chipPress(table, space), cross(table, space)]
    await table.boardAtRest(spot(table, space))
    // A phone's view frames the printed board's place; one drawn in code has its own.
    if (boardsPrinted() || !table.phone) {
        await expectPressable(table, parts[0].or(parts[1]).or(parts[2]))
        await expectFramed(table, parts)
    }
    await expectNumberFloor(table, space)
}

/** R-4.7 Its outline is measured, which the shadow under it does not move. */
function expectSameBox(spotBox: BoundingBox, reeveBox: BoundingBox): void {
    const centre = (box: BoundingBox) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
    expect(Math.abs(centre(spotBox).x - centre(reeveBox).x)).toBeLessThan(1)
    expect(Math.abs(centre(spotBox).y - centre(reeveBox).y)).toBeLessThan(1)
    expect(reeveBox.x).toBeGreaterThan(spotBox.x)
    expect(reeveBox.y).toBeGreaterThan(spotBox.y)
    expect(reeveBox.x + reeveBox.width).toBeLessThan(spotBox.x + spotBox.width)
    expect(reeveBox.y + reeveBox.height).toBeLessThan(spotBox.y + spotBox.height)
}

/** R-4.7 A phone's stands grown over the table. */
async function spotBoxOf(table: ScenarioTable, space: string): Promise<BoundingBox | undefined> {
    return table.phone ? undefined : boardBoxOf(spot(table, space).locator(':scope > rect').first())
}

/** R-4.7 */
const placedDisc = (table: ScenarioTable, space: string) =>
    placed(table, space).locator('[data-piece-outline]')

/**
 * R-4.7 From the corner of the Merchant's own board, with where that board then stood on the page.
 */
async function discThrough(
    table: ScenarioTable,
    space: string,
    act: () => Promise<void>
): Promise<{ x: number; y: number; board: number }[]> {
    const following = table.page.evaluate(
        (world) =>
            new Promise<{ x: number; y: number; board: number }[]>((resolve) => {
                const seen: { x: number; y: number; board: number }[] = []
                let still = 0
                const step = () => {
                    const surface = document.querySelector('svg[data-board-surface]')
                    const disc = surface?.querySelector(
                        `[data-world="${world}"] [data-piece-outline]`
                    )
                    const guild = surface?.querySelector('[data-guild-board="merchant"]')
                    const drawn =
                        guild instanceof SVGGraphicsElement ? guild.getScreenCTM() : undefined
                    if (disc && guild && drawn) {
                        const scale = Math.hypot(drawn.a, drawn.b)
                        const at = disc.getBoundingClientRect()
                        const board = guild.getBoundingClientRect()
                        const last = seen.at(-1)
                        still = last && Math.abs(last.board - board.x) < 0.01 ? still + 1 : 0
                        seen.push({
                            x: (at.x + at.width / 2 - board.x) / scale,
                            y: (at.y + at.height / 2 - board.y) / scale,
                            board: board.x
                        })
                    }
                    if (still > 90) {
                        resolve(seen)
                    } else {
                        requestAnimationFrame(step)
                    }
                }
                step()
            }),
        `reeve:${space}`
    )
    await act()
    return following
}

/**
 * R-4.7 Worked out apart from the code: on the corner of its marker up and out, the print 500 wide
 * drawn 388 wide.
 */
function standOn(space: typeof MasterSpace | typeof JourneymanSpace): Point {
    const marker = PrintedGuildSlots.get(space)
    assertExists(marker, 'The space is printed on the board')
    const scale = 388 / 500
    return { x: (marker.x - 19) * scale, y: (marker.y - 8) * scale }
}

/** R-4.7 The place is the print's. */
function expectKept(kept: Point, seen: { x: number; y: number; board: number }[]): void {
    expect(seen.length).toBeGreaterThan(0)
    const boards = seen.map(({ board }) => board)
    expect(Math.max(...boards) - Math.min(...boards)).toBeGreaterThan(5)
    for (const { x, y } of boardsPrinted() ? seen : []) {
        expect(Math.abs(x - kept.x)).toBeLessThan(1)
        expect(Math.abs(y - kept.y)).toBeLessThan(1)
    }
}

async function shot(table: ScenarioTable, name: string): Promise<void> {
    const size = table.page.viewportSize()
    await shotOf(table.page, `reeve-${name}-${size?.width ?? 0}x${size?.height ?? 0}`)
}

scenario(
    "S49 R-4.7 After a push the master's spot is lit with the reeve chip and a cross; the chip places it",
    'reeve-offer',
    async (table) => {
        const seat = await seatOf(table)
        await scoringPush(table)
        await expectOffer(table, MasterSpace, 1)
        await shot(table, 'push-offer')
        const spotBox = await spotBoxOf(table, MasterSpace)
        const before = await scoreOf(table, seat)
        let sent: unknown[] = []
        let flights: string[] = []
        const seen = await discThrough(table, MasterSpace, async () => {
            flights = await table.flightsOf(async () => {
                sent = await sentBy(table, chipPress(table, MasterSpace))
            })
        })
        expect(sent).toEqual([placeDisc(seat, true)])
        // R-4.7 The disc slides onto the spot, then the +1 flies to the seat.
        expect(flights.filter((flight) => /^markers: .*reeve/.test(flight))).toHaveLength(1)
        expect(flights.filter((flight) => flight.startsWith('score:'))).toHaveLength(1)
        await expect(anySpot(table)).toHaveCount(0)
        await expect(placed(table, MasterSpace)).toHaveCount(1)
        if (spotBox) {
            expectSameBox(spotBox, await boardBoxOf(placedDisc(table, MasterSpace)))
        }
        expectKept(standOn(MasterSpace), seen)
        expect(await scoreOf(table, seat)).toBe(before + 1)
    },
    EveryWidth
)

scenario(
    "S49 R-4.7 After a pull the journeyman's spot is lit; a press on the spot places it there",
    'guild-below-threshold',
    async (table) => {
        const seat = await seatOf(table)
        await openFunction(table, 'merchant', 'pull')
        await table.pressPair('good:iron')
        await table.press(done(table))
        await table.settled()
        await expectOffer(table, JourneymanSpace, 1)
        await shot(table, 'pull-offer')
        const spotBox = await spotBoxOf(table, JourneymanSpace)
        let sent: unknown[] = []
        const seen = await discThrough(table, JourneymanSpace, async () => {
            sent = await sentBy(table, spotPress(table, JourneymanSpace))
        })
        expect(sent).toEqual([placeDisc(seat, true)])
        await expect(placed(table, JourneymanSpace)).toHaveCount(1)
        if (spotBox) {
            expectSameBox(spotBox, await boardBoxOf(placedDisc(table, JourneymanSpace)))
        }
        expectKept(standOn(JourneymanSpace), seen)
    },
    EveryWidth
)

scenario(
    'S49 R-4.7 The red cross keeps the disc: no reeve, no point, the turn passes',
    'reeve-offer',
    async (table) => {
        const seat = await seatOf(table)
        await scoringPush(table)
        await expectOffer(table, MasterSpace, 1)
        const before = await scoreOf(table, seat)
        expect(await sentBy(table, cross(table, MasterSpace))).toEqual([placeDisc(seat, false)])
        await expect(anySpot(table)).toHaveCount(0)
        await expect(placed(table, MasterSpace)).toHaveCount(0)
        expect(await scoreOf(table, seat)).toBe(before)
    },
    EveryWidth
)

scenario(
    "S49 R-4.7 With the seat's other reeve in the Noble, the chip reads +2 and scores it",
    'reeve-offer-second',
    async (table) => {
        const seat = await seatOf(table)
        await scoringPush(table)
        await expectOffer(table, MasterSpace, 2)
        const before = await scoreOf(table, seat)
        expect(await sentBy(table, chipPress(table, MasterSpace))).toEqual([placeDisc(seat, true)])
        expect(await scoreOf(table, seat)).toBe(before + 2)
    },
    EveryWidth
)

scenario(
    'S49 R-1.4 A stored game stopped at the reeve offer shows the chip and the cross, and plays on',
    'reeve-asked',
    async (table) => {
        const seat = await seatOf(table)
        await table.settled()
        await expectOffer(table, MasterSpace, 1)
        expect(await sentBy(table, cross(table, MasterSpace))).toEqual([placeDisc(seat, false)])
        await expect(anySpot(table)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S49 R-4.7 Another seat watching sees the spot being decided, with no chip, cross or press',
    'reeve-asked-watched',
    async (table) => {
        await table.settled()
        await expect(spot(table, MasterSpace)).toHaveAttribute('data-pick-role', 'being-decided')
        await table.boardAtRest(spot(table, MasterSpace))
        await expect(table.chip(spotOf(MasterSpace))).toHaveCount(0)
        await expect(spot(table, MasterSpace).locator('[data-decline]')).toHaveCount(0)
        await expect(spotPress(table, MasterSpace)).toHaveCount(0)
        await expect(table.panel()).not.toContainText('Reeve in')
        await shot(table, 'watched')
    },
    EveryWidth
)

scenario(
    "R-3.2-H3 A pull's writ keep comes before its reeve",
    'guild-merchant-pull',
    async (table) => {
        await openFunction(table, 'merchant', 'pull')
        await table.pressPair('good:iron', 'good:iron', 'good:wood')
        await table.press(done(table))
        await table.settled()
        const offers = table.page.locator('[data-writ-fan] [data-writ-offer] > button')
        await expect(offers).not.toHaveCount(0)
        await expect(anySpot(table)).toHaveCount(0)
        await expectPressable(table, offers)
        // A writ's face takes its own half's press; its foot is the magnifier's on a phone.
        const face = { position: { x: 12, y: 20 } }
        await (table.phone ? offers.first().tap(face) : offers.first().click(face))
        await table.settled()
        await expectOffer(table, JourneymanSpace, 1)
    },
    EveryWidth
)

/** R-4.7 */
async function expectNoOffer(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    await expect(anySpot(table)).toHaveCount(0)
    await expect(table.lit()).toHaveCount(0)
    await expect(table.panel()).not.toContainText('Reeve in')
}

scenario(
    'R-4.7 A reeve already in the guild scores with the push, and nothing is asked',
    'reeve-already',
    async (table) => {
        const seat = await seatOf(table)
        const before = await scoreOf(table, seat)
        await scoringPush(table)
        await expectNoOffer(table)
        await expect(placed(table, MasterSpace)).toHaveCount(1)
        // +5 for the push, +1 for the reeve standing there.
        expect(await scoreOf(table, seat)).toBe(before + 6)
    },
    EveryWidth
)

scenario(
    'R-4.7, R-1.1 With no free disc, nothing is asked',
    'reeve-no-disc',
    async (table) => {
        const seat = await seatOf(table)
        const before = await scoreOf(table, seat)
        await scoringPush(table)
        await expectNoOffer(table)
        expect(await scoreOf(table, seat)).toBe(before + 5)
    },
    EveryWidth
)

scenario(
    'R-4.7 With two reeves placed, nothing is asked',
    'reeve-two-placed',
    async (table) => {
        await scoringPush(table)
        await expectNoOffer(table)
        await expect(placed(table, MasterSpace)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'R-3.16.3, R-4.7 A feast asks no reeve, though the feaster holds a rank there with free discs',
    'reeve-feast-sent',
    async (table) => {
        await expectNoOffer(table)
        await expect(placed(table, JourneymanSpace)).toHaveCount(0)
    },
    EveryWidth
)
