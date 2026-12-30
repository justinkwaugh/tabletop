import type { BoundingBox } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { bareMap, tapTwice, TheView } from './bareMap.js'
import { expect } from './errorWatch.js'
import { expectFeastTabOutside, middleOf } from './feastTab.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { downInTheView, edgeGlow, mapPlace, restScaleIn } from './mapPlace.js'
import { chipSizeOn, expectFramed, expectPressable, meets, shapeOf } from './pressable.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'

const Sizes: readonly Width[] = ['desk', 'tablet', 'phone', 'upright', 'sideways', 'narrow']
/** Too narrow for both sides' boards at the map's size. */
const SpaceSizes: readonly Width[] = [...Sizes, 'slim']
/** Its view may leave a meeting space out. */
const PhoneSizes: readonly Width[] = ['phone', 'upright', 'sideways', 'narrow']

const strip = (table: ScenarioTable) => table.grownGuild().locator('[data-guild-feast]')
const tab = (table: ScenarioTable) => table.grownGuild().locator('[data-feast-tab]')
const pair = (table: ScenarioTable) => table.page.locator('[data-guild-pair]')
/** R-4.6.1 */
const landed = (table: ScenarioTable) => table.page.locator('[data-pair-landed]')
const done = (table: ScenarioTable) => table.page.locator('[data-played-done]')

/** R-3.16.3 */
const Strips = [
    { fixture: 'guild-feast', guild: 'merchant', fn: 'push' },
    { fixture: 'guild-feast-alchemist-push', guild: 'alchemist', fn: 'push' },
    { fixture: 'guild-feast-knight-push', guild: 'knight', fn: 'push' },
    { fixture: 'guild-feast-noble-pull', guild: 'noble', fn: 'pull' },
    { fixture: 'guild-feast-monk-pull', guild: 'monk', fn: 'pull' }
] as const

async function grow(table: ScenarioTable, guild: string): Promise<void> {
    await table.playCard('Guild')
    await table.settled()
    if ((await table.grownGuild().count()) === 0) {
        await table.pressPick(`guild:${guild}`)
    }
    await table.boardAtRest(table.grownGuild().first())
    await expect(tab(table)).toHaveCount(1)
}

for (const { fixture, guild, fn } of Strips) {
    scenario(
        `R-3.16.3 the ${guild} ${fn}’s feast tab hangs outside the board, one press with its strip`,
        fixture,
        async (table) => {
            await grow(table, guild)
            await expectFeastTabOutside(table)
            await expectPressable(table, table.grownGuild().locator('[data-guild-open]'))
            for (const press of [tab(table), strip(table)]) {
                await table.boardAtRest(press)
                const { x, y } = middleOf(await boxOf(press))
                await table.page.mouse.click(x, y)
                await expect(pair(table)).toHaveCount(2)
                await expect(
                    table.page.locator(`[data-guild-pair="picked"][data-guild-grown="${guild}"]`)
                ).toHaveCount(1)
                await expect(tab(table)).toHaveCount(0)
                await table.press(table.undo())
                await table.boardAtRest(table.grownGuild().first())
                await expect(tab(table)).toHaveCount(1)
            }
        },
        Sizes
    )
}

scenario(
    'R-3.16.3 beside the seat’s own strip, only the feast’s has a tab',
    'guild-feast-beside-own',
    async (table) => {
        await grow(table, 'merchant')
        await expect(table.grownGuild().locator('[data-guild-open]')).toHaveCount(2)
        await expectFeastTabOutside(table)
    },
    Sizes
)

scenario(
    'R-3.16.3 a good bought on a board with a feast moves the board nowhere',
    'guild-feast',
    async (table) => {
        await grow(table, 'merchant')
        const before = await boxOf(table.grownGuild())
        await table.press(
            table.grownGuild().locator('[data-trade-piece][data-trade-role="lit"]').first()
        )
        await table.boardAtRest(table.grownGuild())
        await expect(tab(table)).toHaveCount(0)
        expect(await boxOf(table.grownGuild())).toEqual(before)
    },
    Sizes
)

scenario(
    'R-3.16.3 a feast’s reward tab ends in its barrel; the last good, pressed twice, sends it once, with no Done',
    'guild-feast',
    async (table) => {
        await grow(table, 'merchant')
        await table.press(strip(table))
        await table.boardAtRest(pair(table).last())
        await expectFramed(table, [table.page.locator('[data-reward-piece="feast"]')])
        await expect(
            table.page.locator('[data-pair-reward] [data-reward-piece]').last()
        ).toHaveAttribute('data-reward-piece', 'feast')
        for (const good of ['good:sulfur', 'good:sulfur', 'good:food']) {
            await table.press(table.pairPiece(good))
            await expect(done(table)).toHaveCount(0)
        }
        const last = table.pairPiece('good:food')
        await table.boardAtRest(last)
        const { x, y } = middleOf(await boxOf(last))
        await table.page.mouse.dblclick(x, y)
        await table.settled()
        await expect(done(table)).toHaveCount(0)
        await expect(pair(table)).toHaveCount(0)
        const feasts = await table.page.evaluate(
            (feast) =>
                window.feudumFixture.host.actions.filter(({ type }) => type === feast).length,
            ActionType.Feast
        )
        expect(feasts).toBe(1)
    },
    Sizes
)

/** R-3.16.3 */
const Meetings = [
    {
        fixture: 'guild-feast',
        spaces: { 'space.desert.3': ['p1'] }
    },
    {
        fixture: 'guild-feast-monk-pull',
        spaces: { 'space.desert.3': ['p2'] }
    },
    {
        fixture: 'guild-feast-two-spaces',
        spaces: { 'space.desert.1': ['p4'], 'space.desert.3': ['p1', 'p3'] }
    },
    {
        fixture: 'guild-feast-far-spaces',
        spaces: { 'space.desert.3': ['p1', 'p3'], 'space.mountain.1': ['p4'] }
    }
] as const satisfies readonly {
    readonly fixture: string
    readonly spaces: Readonly<Record<string, readonly string[]>>
}[]

const litSpaces = (table: ScenarioTable) =>
    table.lit().and(table.page.locator('[data-pick^="space:"]'))
const chipOf = (table: ScenarioTable, spaceId: string) =>
    table.page.locator(
        `[data-board-surface] :is([data-chip-of="space:${spaceId}"], [data-pick="space:${spaceId}"]) [data-chip]`
    )

const chipFaults = (table: ScenarioTable, whole = true): Promise<string[]> =>
    table.page.evaluate(
        ([whole, theView]) => {
            const all = (selector: string) => [...document.querySelectorAll(selector)]
            const view = document.querySelector(theView)?.getBoundingClientRect()
            const meets = (a: DOMRect, b: DOMRect) =>
                Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
            const isIn = (box: DOMRect, room: DOMRect) =>
                box.left >= room.left - 1 &&
                box.right <= room.right + 1 &&
                box.top >= room.top - 1 &&
                box.bottom <= room.bottom + 1
            const boards = all('[data-board-surface] [data-guild-board]').map((board) => ({
                name: board.getAttribute('data-guild-board') ?? '',
                box: board.getBoundingClientRect()
            }))
            const spaces = all('[data-pick^="space:"][data-pick-role="lit"]').map((pick) => {
                const target = pick.getAttribute('data-pick') ?? ''
                const drawn = `:is([data-chip-of="${target}"], [data-pick="${target}"]) [data-chip]`
                return {
                    target,
                    ring: (pick.querySelector('[role="button"]') ?? pick).getBoundingClientRect(),
                    chip: document.querySelector(drawn)?.getBoundingClientRect()
                }
            })
            const faults: string[] = []
            for (const { target, ring, chip } of spaces) {
                const inView =
                    view && isIn(ring, view) && !boards.some(({ box }) => meets(box, ring))
                if (!inView || !chip) {
                    continue
                }
                if (whole && !isIn(chip, view)) {
                    faults.push(`the view cuts the chip of ${target}`)
                }
                for (const { name, box } of boards) {
                    if (meets(chip, box)) {
                        faults.push(`the ${name} board covers the chip of ${target}`)
                    }
                }
                for (const other of spaces) {
                    if (other.target === target) {
                        continue
                    }
                    if (meets(chip, other.ring) || (other.chip && meets(chip, other.chip))) {
                        faults.push(`the chip of ${target} meets ${other.target}`)
                    }
                }
            }
            return faults
        },
        [whole, TheView] as const
    )

/** The view may cut a chip while the map slides. */
async function faultsWhile(table: ScenarioTable, during: () => Promise<void>): Promise<string[]> {
    const seen = new Set<string>()
    let going = true
    const watch = (async () => {
        while (going) {
            for (const fault of await chipFaults(table, false)) {
                seen.add(fault)
            }
        }
    })()
    await during()
    going = false
    await watch
    return [...seen]
}

for (const { fixture, spaces } of Meetings) {
    scenario(
        `R-3.16.3 ${fixture}: each meeting space’s chip is its guests’ markers and a barrel, for the seat alone`,
        fixture,
        async (table) => {
            await table.playCard('Guild')
            await table.settled()
            await table.boardAtRest()
            const places = Object.entries(spaces)
            await expect(litSpaces(table)).toHaveCount(places.length)
            for (const [spaceId, guests] of places) {
                const chip = chipOf(table, spaceId)
                await expect(chip).toHaveCount(1)
                const names = await table.page.evaluate(
                    (ids) => ids.map((id) => window.feudumSession.getPlayerName(id)),
                    [...guests]
                )
                await expect(chip).toHaveAccessibleName(
                    `Feast with ${names.join(' or ')}, 1 barrel sulfur`
                )
                await expect(chip.locator('[data-feast-barrel]')).toHaveCount(1)
                await expect(chip.locator('[aria-label$="influence marker"]')).toHaveCount(
                    guests.length
                )
                await expect(chip.locator('text')).toHaveCount(0)
                const { height } = await shapeOf(chip.locator('rect').first())
                expect(height).toBeCloseTo(chipSizeOn(table).chip, 0)
            }
            await expect(table.page.locator('body')).not.toContainText(/feast/i, {
                useInnerText: true
            })

            // docs/hidden-information.md: what a seat may pick is on no other seat's page.
            for (const other of places.flatMap(([, guests]) => guests)) {
                await table.showSeat(other)
                await expect(table.lit()).toHaveCount(0)
                await expect(table.page.locator('[data-feast-barrel]')).toHaveCount(0)
                await expect(tab(table)).toHaveCount(0)
            }
        },
        Sizes
    )
}

async function isInSight(table: ScenarioTable, spaceId: string): Promise<boolean> {
    const view = await boxOf(table.page.locator(TheView))
    const ring = table.page.locator(`[data-pick="space:${spaceId}"] > rect`).first()
    const boards = await boardBoxes(table)
    const drawn = [await boxOf(ring), await boxOf(chipOf(table, spaceId))]
    return drawn.every((box) => isWithin(box, view) && !boards.some((board) => meets(board, box)))
}

async function spacesInSight(table: ScenarioTable): Promise<string[]> {
    const seen: string[] = []
    for (const one of await litSpaces(table).all()) {
        const id = (await one.getAttribute('data-pick'))?.replace('space:', '') ?? ''
        if (await isInSight(table, id)) {
            seen.push(id)
        }
    }
    return seen
}

for (const { fixture } of Meetings) {
    scenario(
        `R-3.16.3 ${fixture}: a feast’s chips stand clear of the boards as they come in, at rest and in a view of another size`,
        fixture,
        async (table) => {
            const coming = await faultsWhile(table, async () => {
                await table.playCard('Guild')
                await table.settled()
            })
            await table.boardAtRest()
            const seen = await spacesInSight(table)
            expect(seen.length).toBeGreaterThan(0)
            expect(coming.filter((fault) => seen.some((id) => fault.includes(id)))).toEqual([])
            const past = (await litSpaces(table).count()) - seen.length
            expect((await edgeGlow(table).count()) > 0).toBe(past > 0)
            expect(await chipFaults(table)).toEqual([])
            const { width = 0, height = 0 } = table.page.viewportSize() ?? {}
            for (const size of [
                // Under 640 px wide the shared table is laid out as for a phone held upright.
                { width: width > height ? Math.max(width - 60, 640) : width - 60, height },
                { width, height: height - 40 },
                { width, height }
            ]) {
                await table.page.setViewportSize(size)
                // The chips take their size once the view has rested.
                await expect
                    .poll(async () => (await spacesInSight(table)).length)
                    .toBeGreaterThan(0)
                await expect.poll(() => chipFaults(table)).toEqual([])
            }
        },
        SpaceSizes
    )
}

const isWithin = (box: BoundingBox, room: BoundingBox) =>
    box.x >= room.x - 1 &&
    box.y >= room.y - 1 &&
    box.x + box.width <= room.x + room.width + 1 &&
    box.y + box.height <= room.y + room.height + 1

const boardBoxes = async (table: ScenarioTable): Promise<BoundingBox[]> =>
    Promise.all(
        (await table.page.locator('[data-board-surface] [data-guild-board]').all()).map(boxOf)
    )

for (const { fixture, spaces } of Meetings) {
    scenario(
        `R-3.16.3 ${fixture}: the first meeting space, its ring and its chip stand whole beside the six boards, the map its size`,
        fixture,
        async (table) => {
            await table.boardAtRest()
            const before = await mapPlace(table)
            await table.playCard('Guild')
            await table.settled()
            await table.boardAtRest()
            const now = await mapPlace(table)
            expect(now.scale).toBeCloseTo(before.scale, 4)
            const [first] = Object.keys(spaces)
            expect(await spacesInSight(table)).toContain(first)
            const boards = await boardBoxes(table)
            expect(boards).toHaveLength(6)
            expect(boards.filter((board) => !isWithin(board, now.view))).toEqual([])
            if (now.view.height > now.view.width) {
                const foot = Math.max(...boards.map(({ y, height }) => y + height))
                expect(foot - now.view.y).toBeLessThanOrEqual(0.6 * now.view.height)
            }
        },
        SpaceSizes
    )
}

scenario(
    'R-3.16.3 a meeting space out of view has the edge’s glow, and a drag brings it in, whole beside the boards',
    'guild-feast-far-spaces',
    async (table) => {
        await table.playCard('Guild')
        await table.settled()
        await table.boardAtRest()
        expect(await spacesInSight(table)).toEqual(['space.desert.3'])
        const before = await mapPlace(table)
        await expect(edgeGlow(table)).toHaveCount(1)
        await expect(edgeGlow(table, 'right')).toHaveCount(1)
        const loose = new Set<string>()
        const watched = async () => {
            const { view } = await mapPlace(table)
            for (const board of await boardBoxes(table)) {
                if (!isWithin(board, view)) {
                    loose.add(JSON.stringify({ board, view }))
                }
            }
        }
        await table.touchPan(-0.25 * before.view.width, 0, watched)
        expect([...loose]).toEqual([])
        await table.boardAtRest()
        const now = await mapPlace(table)
        expect(now.scale).toBeCloseTo(before.scale, 4)
        expect(await spacesInSight(table)).toEqual(['space.mountain.1'])
        expect(await chipFaults(table)).toEqual([])
        const boards = await boardBoxes(table)
        expect(boards.filter((board) => !isWithin(board, now.view))).toEqual([])
        await expect(edgeGlow(table)).toHaveCount(1)
        expect(await edgeGlow(table, 'right').count()).toBe(0)
        await table.pressPick('space:space.mountain.1')
        await table.boardAtRest()
        await expect(tab(table).or(pair(table).first())).toBeVisible()
    },
    [...PhoneSizes, 'slim']
)

scenario(
    'R-3.16.3 a view of another size after a drag keeps the space, and a grown board and Undo do',
    'guild-feast-far-spaces',
    async (table) => {
        await table.playCard('Guild')
        await table.settled()
        await table.boardAtRest()
        const { view } = await mapPlace(table)
        await table.touchPan(-0.25 * view.width, 0)
        expect(await spacesInSight(table)).toEqual(['space.mountain.1'])
        const { width = 0, height = 0 } = table.page.viewportSize() ?? {}
        for (const size of [
            { width: width - 20, height: height - 20 },
            { width, height }
        ]) {
            await table.page.setViewportSize(size)
            await expect.poll(() => spacesInSight(table)).toEqual(['space.mountain.1'])
        }
        await table.boardAtRest()
        const before = await mapPlace(table)
        await table.pressPick('guild:merchant')
        await table.boardAtRest(table.grownGuild().first())
        await table.press(table.undo())
        await expect(table.grownGuild()).toHaveCount(0)
        await expect.poll(() => spacesInSight(table)).toEqual(['space.mountain.1'])
        const after = await mapPlace(table)
        expect(Math.abs(after.table.x - before.table.x)).toBeLessThanOrEqual(1)
    },
    [...PhoneSizes, 'slim']
)

scenario(
    'R-3.16.3 a mouse held still in a drag keeps the map under it, which goes on to the space once let go',
    'guild-feast-far-spaces',
    async (table) => {
        await table.playCard('Guild')
        await table.settled()
        await table.boardAtRest()
        const { view, table: from } = await mapPlace(table)
        const { mouse } = table.page
        const at = { x: view.x + view.width / 2, y: view.y + view.height - 40 }
        await mouse.move(at.x, at.y)
        await mouse.down()
        await mouse.move(at.x - 60, at.y, { steps: 6 })
        // Longer than a table that has come to rest takes to be told so.
        await table.page.waitForTimeout(900)
        const held = await boxOf(table.page.locator('[data-board-surface]'))
        expect(Math.abs(held.x - from.x + 60)).toBeLessThanOrEqual(8)
        await mouse.up()
        await expect.poll(() => spacesInSight(table)).toEqual(['space.mountain.1'])
    },
    ['tablet', 'slim']
)

scenario(
    'R-3.16.3 a table drawn anew under a feast’s two boards has the map where the space had it',
    'guild-feast',
    async (table) => {
        await grow(table, 'merchant')
        await table.press(strip(table))
        await table.boardAtRest(pair(table).last())
        const before = await mapPlace(table)
        const boards = await boardBoxes(table)
        await table.showSeat('p1')
        await expect(pair(table)).toHaveCount(0)
        await table.showSeat('p2')
        await expect(pair(table)).toHaveCount(2)
        await table.boardAtRest(pair(table).last())
        const after = await mapPlace(table)
        expect(Math.abs(after.table.x - before.table.x)).toBeLessThanOrEqual(1)
        const now = await boardBoxes(table)
        for (const [index, { x, width }] of now.entries()) {
            expect(Math.abs(x - boards[index].x)).toBeLessThanOrEqual(1)
            expect(Math.abs(width - boards[index].width)).toBeLessThanOrEqual(1)
        }
        await table.press(table.undo())
        await table.press(table.undo())
        await expect(table.grownGuild()).toHaveCount(0)
        await expect.poll(() => spacesInSight(table)).toEqual(['space.desert.3'])
        expect(await chipFaults(table)).toEqual([])
    },
    ['phone', 'upright', 'sideways', 'narrow']
)

scenario(
    'R-3.16.3 the glow for a meeting space out of view lies on the map, along the boards’ inner edge, level with it',
    'guild-feast-far-spaces',
    async (table) => {
        await table.playCard('Guild')
        await table.settled()
        await table.boardAtRest()
        const glow = await boxOf(edgeGlow(table, 'right'))
        const { view } = await mapPlace(table)
        const boards = await boardBoxes(table)
        expect(isWithin(glow, view)).toBe(true)
        expect(boards.filter((board) => meets(board, glow))).toEqual([])
        const inner = Math.min(
            ...boards.filter(({ x }) => x > view.x + view.width / 2).map(({ x }) => x)
        )
        expect(Math.abs(glow.x + glow.width - inner)).toBeLessThanOrEqual(1)
        const far = table.page.locator('[data-pick="space:space.mountain.1"] > rect').first()
        const level = Math.max(middleOf(await boxOf(far)).y, view.y)
        expect(level).toBeGreaterThanOrEqual(glow.y - 1)
        expect(level).toBeLessThanOrEqual(glow.y + glow.height + 1)
    },
    SpaceSizes
)

/** docs/hidden-information.md */
async function expectNothingShownTo(table: ScenarioTable, guest: string, seat: string) {
    await table.showSeat(guest)
    await table.boardAtRest()
    await expect(table.lit()).toHaveCount(0)
    for (const shown of [
        '[data-guild-grown]',
        '[data-guild-pair]',
        '[data-feast-tab]',
        '[data-guild-feast]',
        '[data-feast-barrel]',
        '[data-pair-landed]',
        '[data-pair-reward]',
        '[data-board-surface] [data-chip]'
    ]) {
        await expect(table.page.locator(shown), shown).toHaveCount(0)
    }
    await table.showSeat(seat)
    await table.boardAtRest()
}

scenario(
    'R-3.16.3 a guest’s page has no lit space, chip or tab while the board is grown',
    'guild-feast',
    async (table) => {
        await grow(table, 'merchant')
        await expectNothingShownTo(table, 'p1', 'p2')
        await expect(tab(table)).toHaveCount(1)
    },
    Sizes
)

scenario(
    'R-3.16.3 a guest’s page has no lit space, chip or tab while a feast’s good is staged',
    'guild-feast',
    async (table) => {
        await grow(table, 'merchant')
        await table.press(strip(table))
        await table.boardAtRest(pair(table).last())
        await table.press(table.pairPiece('good:food'))
        await expect(landed(table)).toHaveCount(1)
        await expectNothingShownTo(table, 'p1', 'p2')
        await expect(landed(table)).toHaveCount(1)
    },
    Sizes
)

const writs = (table: ScenarioTable) => table.page.locator('[data-writ-fan] [data-writ-offer]')

const sentOf = (table: ScenarioTable, kind: ActionType) =>
    table.page.evaluate(
        (type) => window.feudumFixture.host.actions.filter((one) => one.type === type).length,
        kind
    )

scenario(
    'R-3.16.3, R-4.6.4 a feast on a Merchant’s pull: the last good sends it with no Done, and its writs are dealt',
    'guild-feast-merchant-pull',
    async (table) => {
        await grow(table, 'merchant')
        await table.press(strip(table))
        await table.boardAtRest(pair(table).last())
        for (const good of ['good:iron', 'good:iron']) {
            await table.press(table.pairPiece(good))
            await expect(done(table)).toHaveCount(0)
        }
        expect(await sentOf(table, ActionType.Feast)).toBe(0)
        await table.press(table.pairPiece('good:wood'))
        await table.settled()
        await expect(done(table)).toHaveCount(0)
        await expect(writs(table)).toHaveCount(2)
        expect(await sentOf(table, ActionType.Feast)).toBe(1)
    },
    Sizes
)

scenario(
    'R-4.6.4 the seat’s own Merchant pull, beside a feast, waits for Done, which deals its writs',
    'guild-feast-beside-own',
    async (table) => {
        await grow(table, 'merchant')
        const before = await sentOf(table, ActionType.GuildAction)
        await table.openOnGrown('pull')
        await table.boardAtRest(pair(table).last())
        for (const good of ['good:iron', 'good:iron', 'good:wood']) {
            await table.press(table.pairPiece(good))
        }
        await table.settled()
        await expect(done(table)).toHaveCount(1)
        await expect(writs(table)).toHaveCount(0)
        expect(await sentOf(table, ActionType.GuildAction)).toBe(before)
        await table.press(done(table))
        await table.settled()
        await expect(writs(table)).toHaveCount(2)
        expect(await sentOf(table, ActionType.GuildAction)).toBe(before + 1)
        expect(await sentOf(table, ActionType.Feast)).toBe(0)
    },
    Sizes
)

scenario(
    'R-3.16.3 the map keeps its box and its scale before, during and after a feast',
    'guild-feast',
    async (table) => {
        const { table: box, scale, view } = await mapPlace(table)
        const expectSameMap = async (when: string) => {
            const now = await mapPlace(table)
            expect(now.scale, when).toBeCloseTo(scale, 3)
            for (const side of ['x', 'y', 'width', 'height'] as const) {
                expect(
                    Math.abs(now.table[side] - stands[side]),
                    `${when}: ${side}`
                ).toBeLessThanOrEqual(1)
            }
        }
        let stands = box
        await table.playCard('Guild')
        await table.settled()
        await table.boardAtRest()
        if (table.phone && view.height > view.width) {
            const [id] = await spacesInSight(table)
            const chip = middleOf(await boxOf(chipOf(table, id)))
            expect(Math.abs(chip.x - view.x - view.width / 2)).toBeLessThanOrEqual(2)
            stands = { ...box, x: (await mapPlace(table)).table.x }
        }
        await expectSameMap('the Guild card played')
        await table.pressPick('guild:merchant')
        await table.boardAtRest(table.grownGuild().first())
        await expectSameMap('the board grown')
        await table.press(strip(table))
        await table.boardAtRest(pair(table).last())
        await expectSameMap('the two boards open')
        for (const good of ['good:sulfur', 'good:sulfur', 'good:food', 'good:food']) {
            await table.press(table.pairPiece(good))
        }
        await expect(pair(table)).toHaveCount(0)
        await table.settled()
        expect(await sentOf(table, ActionType.Feast)).toBe(1)
        await table.boardAtRest()
        stands = box
        if (await table.isHeldSideways()) {
            const { view: grown } = await mapPlace(table)
            const y = grown.y + downInTheView(box.y - view.y, box.width, grown.height)
            stands = { ...box, y }
        }
        await expectSameMap('the feast sent')
    },
    ['desk', 'phone', 'sideways']
)

const FeastChips = '[data-chip-of^="space:"] [data-chip]'

const inFull = (table: ScenarioTable) => table.page.locator('dialog:modal')

/** The hand's strip lies over a phone's zoom row, so out of it is by Escape. */
async function turnFull(table: ScenarioTable, full: boolean): Promise<void> {
    if (full) {
        await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
    } else {
        await table.page.keyboard.press('Escape')
    }
    await expect(inFull(table)).toHaveCount(full ? 1 : 0)
    await table.settled()
    await table.boardAtRest()
}

async function spacesClear(table: ScenarioTable): Promise<string[]> {
    const over = await Promise.all(
        (await table.page.locator(`.expanded-hand, ${ZoomRow}`).all()).map(boxOf)
    )
    const clear: string[] = []
    for (const id of await spacesInSight(table)) {
        const ring = table.page.locator(`[data-pick="space:${id}"] > rect`).first()
        const drawn = [await boxOf(ring), await boxOf(chipOf(table, id))]
        if (!drawn.some((box) => over.some((other) => meets(box, other)))) {
            clear.push(id)
        }
    }
    return clear
}

async function expectFeastStands(table: ScenarioTable, first: string): Promise<void> {
    await expect.poll(() => spacesClear(table)).toContain(first)
    await table.boardAtRest()
    const { scale } = await mapPlace(table)
    const view = await boxOf(table.page.locator(TheView))
    const hold = view.height > view.width ? 'upright' : 'sideways'
    expect(scale).toBeCloseTo(restScaleIn(view.width, view.height, hold), 3)
    const boards = await boardBoxes(table)
    expect(boards).toHaveLength(6)
    expect(boards.filter((board) => !isWithin(board, view))).toEqual([])
    expect(await chipFaults(table)).toEqual([])
    const past = (await litSpaces(table).count()) - (await spacesInSight(table)).length
    expect((await edgeGlow(table).count()) > 0).toBe(past > 0)
}

for (const { fixture, spaces } of Meetings) {
    const [first] = Object.keys(spaces)
    scenario(
        `R-3.16.3 ${fixture}: in full screen the first meeting space and its chip stand whole beside the six boards, clear of the hand`,
        fixture,
        async (table) => {
            await turnFull(table, true)
            await table.playCard('Guild')
            await table.settled()
            await expectFeastStands(table, first)
            const inView = Object.keys(spaces).length - (await edgeGlow(table).count())
            expect(await spacesClear(table)).toHaveLength(inView)
        },
        PhoneSizes
    )

    scenario(
        `R-3.16.3 ${fixture}: into full screen and out of it mid-feast, and after a board grown there, the space stands whole`,
        fixture,
        async (table) => {
            await table.playCard('Guild')
            await table.settled()
            await table.boardAtRest()
            const before = await mapPlace(table)
            const { view } = before
            const boards = await boardBoxes(table)
            await turnFull(table, true)
            await expectFeastStands(table, first)
            const full = await mapPlace(table)
            await table.pick('guild:merchant').locator('[role="button"]').first().tap()
            await table.boardAtRest(table.grownGuild().first())
            await table.undo().tap()
            await expect(table.grownGuild()).toHaveCount(0)
            await expectFeastStands(table, first)
            const again = await mapPlace(table)
            expect(Math.abs(again.table.x - full.table.x)).toBeLessThanOrEqual(1)
            expect(Math.abs(again.table.y - full.table.y)).toBeLessThanOrEqual(1)
            await turnFull(table, false)
            await expectFeastStands(table, first)
            const after = await mapPlace(table)
            expect(after.scale).toBeCloseTo(before.scale, 4)
            const now = await boardBoxes(table)
            for (const [index, { width }] of now.entries()) {
                expect(width).toBeLessThanOrEqual(boards[index].width + 1)
                if (view.height > view.width) {
                    expect(width).toBeGreaterThanOrEqual(boards[index].width - 1)
                }
            }
        },
        PhoneSizes
    )
}

scenario(
    'R-3.16.3 in full screen a drag brings in a space out of view, whole beside the boards and clear of the hand',
    'guild-feast-far-spaces',
    async (table) => {
        await turnFull(table, true)
        await table.playCard('Guild')
        await table.settled()
        await expectFeastStands(table, 'space.desert.3')
        await expect(edgeGlow(table)).toHaveCount(1)
        const view = await boxOf(table.page.locator(TheView))
        const from = middleOf(view)
        const to = middleOf(await boxOf(chipOf(table, 'space.mountain.1')))
        const part = (0.25 * view.width) / Math.hypot(to.x - from.x, to.y - from.y)
        await table.touchPan((from.x - to.x) * part, (from.y - to.y) * part)
        await expectFeastStands(table, 'space.mountain.1')
        expect(await spacesInSight(table)).toEqual(['space.mountain.1'])
    },
    PhoneSizes
)

scenario(
    'Contract, Full screen: with no feast an upright phone’s boards keep their places, at the map’s size',
    'guild-merchant-pull',
    async (table) => {
        await turnFull(table, true)
        const placed = async () => {
            const drawn = (await mapPlace(table)).table
            return (await boardBoxes(table)).map(({ x, y, width }) => ({
                x: Math.round(x - drawn.x),
                y: Math.round(y - drawn.y),
                width: Math.round(width)
            }))
        }
        const before = await placed()
        await table.playCard('Guild')
        await table.settled()
        await expect(litSpaces(table)).toHaveCount(0)
        expect(before).toHaveLength(6)
        expect(await placed()).toEqual(before)
    },
    ['phone', 'upright']
)

for (const fixture of ['guild-feast', 'guild-feast-far-spaces', 'guild-merchant-pull']) {
    scenario(
        `Contract, Full screen: ${fixture}: two taps on the bare map lead out of it and in while the boards stand in, and after Undo`,
        fixture,
        async (table) => {
            await turnFull(table, true)
            await table.playCard('Guild')
            await table.settled()
            await table.boardAtRest()
            const before = await mapPlace(table)
            const boards = await boardBoxes(table)
            const { x, y } = await bareMap(table)
            await table.page.touchscreen.tap(x, y)
            // Longer than two taps may stand apart.
            await table.page.waitForTimeout(500)
            await expect(inFull(table)).toHaveCount(1)
            expect((await mapPlace(table)).table).toEqual(before.table)
            expect(await boardBoxes(table)).toEqual(boards)
            for (const full of [0, 1, 0, 1]) {
                await tapTwice(table)
                await expect(inFull(table)).toHaveCount(full)
                await table.settled()
                await table.boardAtRest()
            }
            await table.undo().tap()
            await expect(table.lit()).toHaveCount(0)
            await table.settled()
            await table.boardAtRest()
            await tapTwice(table)
            await expect(inFull(table)).toHaveCount(0)
        },
        PhoneSizes
    )
}

for (const fixture of ['guild-feast-two-spaces', 'guild-feast-far-spaces']) {
    scenario(
        `Contract, The step shown: ${fixture}: stepped back mid-feast in full screen no board, chip or hold of the feast stands, and the card pressed again on the live table has them where they stood`,
        fixture,
        async (table) => {
            const { page } = table
            const atRest = async () => {
                await table.settled()
                await table.boardAtRest()
            }
            const placed = async () => {
                const { x, y, width } = (await mapPlace(table)).table
                return (await boardBoxes(table)).map((board) => [
                    Math.round(board.x - x),
                    Math.round(board.y - y),
                    Math.round(board.width),
                    Math.round(width)
                ])
            }
            const stands = async () => ({
                map: (await mapPlace(table)).table,
                boards: await boardBoxes(table),
                chips: await Promise.all((await table.page.locator(FeastChips).all()).map(boxOf)),
                clear: await spacesClear(table)
            })
            await turnFull(table, true)
            const bare = await placed()
            await table.playCard('Guild')
            await atRest()
            const live = await stands()
            expect(live.clear.length).toBeGreaterThan(0)

            await page.evaluate(() => window.feudumSession.history.goToPreviousAction())
            await atRest()
            await expect(page.locator('[data-step-place]')).toHaveCount(1)
            await expect(litSpaces(table)).toHaveCount(0)
            await expect(page.locator(FeastChips)).toHaveCount(0)
            expect(await placed()).toEqual(bare)
            for (const full of [0, 1]) {
                await tapTwice(table)
                await expect(inFull(table)).toHaveCount(full)
                await atRest()
            }

            await page.evaluate(() => window.feudumSession.history.goToEnd())
            await atRest()
            await expect(page.locator('[data-step-place]')).toHaveCount(0)
            // docs/user-interactions.md: a pick not sent is dropped as the table shows another
            // state.
            await expect(table.lit()).toHaveCount(0)
            expect(await placed()).toEqual(bare)
            await table.playCard('Guild')
            await atRest()
            expect(await stands()).toEqual(live)
        },
        PhoneSizes
    )
}

scenario(
    'Contract, Full screen: a drag moves no map the boards hold, and leaves full screen as it was',
    'guild-feast',
    async (table) => {
        await turnFull(table, true)
        await table.playCard('Guild')
        await table.settled()
        await table.boardAtRest()
        const before = await mapPlace(table)
        await table.touchPan(-60, 0)
        await table.touchPan(60, 0)
        expect((await mapPlace(table)).table).toEqual(before.table)
        await expect(inFull(table)).toHaveCount(1)
    },
    PhoneSizes
)

scenario(
    'Contract, Full screen: a tap as the map slides to a meeting space neither stops nor turns the slide',
    'guild-feast',
    async (table) => {
        await turnFull(table, true)
        await table.playCard('Guild')
        await table.settled()
        await table.boardAtRest()
        const { table: stands } = await mapPlace(table)
        await table.undo().tap()
        await expect(table.lit()).toHaveCount(0)
        await table.settled()
        await table.boardAtRest()
        const { table: from } = await mapPlace(table)
        await table.page.emulateMedia({ reducedMotion: 'no-preference' })
        const surface = table.page.locator('[data-board-surface]')
        const seen = await surface.evaluateHandle((board) => {
            const xs: number[] = []
            const began = board.getBoundingClientRect().x
            let tapped = false
            const tap = () => {
                const scroller = board.closest('[data-board-view]')
                const { x, y, width } = (scroller ?? board).getBoundingClientRect()
                const at = { x: x + width / 2, y: y + 120 }
                const target = document.elementFromPoint(at.x, at.y) ?? board
                const finger = new Touch({
                    identifier: 1,
                    target,
                    clientX: at.x,
                    clientY: at.y
                })
                const how = { bubbles: true, cancelable: true }
                target.dispatchEvent(new TouchEvent('touchstart', { ...how, touches: [finger] }))
                target.dispatchEvent(new TouchEvent('touchend', { ...how, touches: [] }))
            }
            const read = () => {
                const { x } = board.getBoundingClientRect()
                xs.push(x)
                if (!tapped && Math.abs(x - began) > 2) {
                    tapped = true
                    tap()
                }
                requestAnimationFrame(read)
            }
            read()
            return { xs, wasTapped: () => tapped }
        })
        await table.playCard('Guild')
        await table.settled()
        await table.boardAtRest()
        const { table: after } = await mapPlace(table)
        const { xs, tapped } = await seen.evaluate((one) => ({
            xs: [...one.xs],
            tapped: one.wasTapped()
        }))
        if (Math.abs(stands.x - from.x) > 4) {
            expect(tapped).toBe(true)
        }
        expect(Math.abs(after.x - stands.x)).toBeLessThanOrEqual(1)
        expect(Math.abs(after.y - stands.y)).toBeLessThanOrEqual(1)
        const way = Math.sign(stands.x - from.x)
        const back = xs.filter((x, index) => index > 0 && (x - xs[index - 1]) * way < -0.5)
        expect(back, 'it never turns back').toEqual([])
        await expect(inFull(table)).toHaveCount(1)
    },
    PhoneSizes
)
