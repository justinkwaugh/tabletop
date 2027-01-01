import { expect, type Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { expectFramed, expectPressable, meets, shapeOf } from './pressable.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'

const AnaKnight = 'pawn:p1:1'
const BramFarmer = 'pawn:p2:1'
const Behemoth = 'monster:behemoth'
const Feudum = 'feudum:space.forest.2'

const Shown: readonly Width[] = ['desk', 'tablet', 'phone', 'upright', 'sideways', 'narrow']

/** The panel is 204 of the board's own units on a desk; the same px at any zoom on a phone. */
const Sizes = {
    desk: { tab: 30, panel: (scale: number) => 204 * scale },
    phone: { tab: 44, panel: () => 204 * 1.3 * 0.5036 },
    sideways: { tab: 30, panel: () => 204 * 1.3 * 0.5036 }
} as const

const onBoard = (table: ScenarioTable, selector: string) =>
    table.page.locator(`[data-board-surface] ${selector}`)
const panel = (table: ScenarioTable) => onBoard(table, '[data-tally-panel]')
const send = (table: ScenarioTable) => onBoard(table, '[data-fight-send] [role="button"]')
const sendTab = (table: ScenarioTable) => onBoard(table, '[data-send-tab]')
const tabBodies = (table: ScenarioTable) => onBoard(table, '[data-chip="tab"] > rect:first-child')
const rings = (table: ScenarioTable) =>
    onBoard(
        table,
        ':is([data-pick-role="lit"], [data-pick-role="picked"] [data-pick-raised]) > rect:first-child'
    )
const RestingRing = '[data-pick-role="picked"] > rect:first-child'
const counts = (table: ScenarioTable) => onBoard(table, '[aria-label^="count +"] > rect')
const presses = (table: ScenarioTable) => onBoard(table, '[data-pick-role="lit"] [role="button"]')

function sizesAt({ page }: ScenarioTable) {
    const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
    return height < 500 ? Sizes.sideways : width < 500 ? Sizes.phone : Sizes.desk
}

async function shapesOf(parts: Locator): Promise<BoundingBox[]> {
    return Promise.all((await parts.all()).map(shapeOf))
}

/** Pixels on screen for one of the board's units. */
async function boardScale(table: ScenarioTable): Promise<number> {
    return onBoard(table, '[data-pick]')
        .first()
        .evaluate((node) => (node instanceof SVGGElement ? (node.getScreenCTM()?.a ?? 0) : 0))
}

const partsOf = (table: ScenarioTable) => [
    panel(table),
    sendTab(table),
    tabBodies(table),
    rings(table)
]

async function drawnOf(parts: readonly Locator[]): Promise<Locator[]> {
    const counted = await Promise.all(
        parts.map(async (part) => ((await part.count()) > 0 ? [part] : []))
    )
    return counted.flat()
}

async function expectApartAndWhole(table: ScenarioTable): Promise<void> {
    await expectFramed(table, await drawnOf(partsOf(table)))
    await expectApart(table)
}

/**
 * A desk's lone tab keeps its place as the piece beside it rises, so it may stand over that ring's
 * top.
 */
async function expectApart(table: ScenarioTable): Promise<void> {
    const [cards, sends, tabs, ringed, counted] = await Promise.all(
        [...partsOf(table), counts(table)].map(shapesOf)
    )
    const [resting] =
        tabs.length === 1 && sizesAt(table) === Sizes.desk
            ? await shapesOf(onBoard(table, RestingRing))
            : []
    const underTab = ringed.map(
        ({ x, y }) => resting !== undefined && Math.abs(x - resting.x) < 0.5 && y < resting.y - 0.5
    )
    const named = [
        ...cards.map((box) => ({ name: 'the panel', box })),
        ...sends.map((box) => ({ name: 'the send', box })),
        ...tabs.map((box, index) => ({ name: `tab ${index}`, box })),
        ...ringed.map((box, index) => ({
            name: `ring ${index}${underTab[index] ? ', raised' : ''}`,
            box
        })),
        ...counted.map((box, index) => ({ name: `ring's count ${index}`, box }))
    ]
    const together = (one: string, other: string) =>
        // The send stands over the panel's own foot; pawns side by side share a ring's edge, and
        // their count.
        (one === 'the panel' && other === 'the send') ||
        (one.startsWith('ring') && other.startsWith('ring')) ||
        (one.startsWith('tab') && other.endsWith('raised'))
    const meeting = named.flatMap((one, index) =>
        named
            .slice(index + 1)
            .filter((other) => !together(one.name, other.name) && meets(one.box, other.box))
            .map((other) => `${one.name} meets ${other.name}`)
    )
    expect(meeting).toEqual([])
}

const Fights = [
    { fixture: 'conquer-asks', target: AnaKnight, tabs: 1 },
    { fixture: 'conquer-broken', target: AnaKnight, tabs: 3 },
    { fixture: 'conquer-monster', target: Behemoth, tabs: 2 },
    { fixture: 'conquer-feudum', target: Feudum, tabs: 2 },
    { fixture: 'starve-asks', target: BramFarmer, tabs: 2 }
] as const

async function sideOf(table: ScenarioTable, target: string): Promise<string> {
    const { x, y, width } = await shapeOf(panel(table))
    const piece = await shapeOf(table.pick(target))
    const middle = { x: piece.x + piece.width / 2, y: piece.y + piece.height / 2 }
    if (x > middle.x) {
        return 'right'
    }
    return x + width < middle.x ? 'left' : y > middle.y ? 'below' : 'above'
}

for (const { fixture, target, tabs } of Fights) {
    scenario(
        `R-4.8.2 Contract, Pick conventions: ${fixture}: the panel, its send, the tabs and the rings stand whole and apart, and the send leaves the panel where it is`,
        fixture,
        async (table) => {
            const { tab, panel: size } = sizesAt(table)
            await table.playCard('Conquer')
            await expect(tabBodies(table)).toHaveCount(tabs)
            await expectApartAndWhole(table)
            const heights = await shapesOf(tabBodies(table))
            expect(heights.map(({ height }) => Math.round(height))).toEqual(heights.map(() => tab))
            await expectPressable(table, presses(table))

            await table.pressPick(target)
            await expect(tabBodies(table)).toHaveCount(tabs - 1)
            await expectApartAndWhole(table)
            const scale = await boardScale(table)
            const before = await shapeOf(panel(table))
            expect(before.width).toBeCloseTo(size(scale), 0)
            await expectPressable(table, send(table))
            await expectPressable(table, presses(table))
            const reach = await shapeOf(send(table))
            if (table.phone) {
                expect(reach.height).toBeGreaterThanOrEqual(44 - 0.1)
            }
            const lit = await shapesOf(rings(table))
            expect(lit.filter((ring) => meets(reach, ring))).toEqual([])

            const surface = onBoard(table, '[data-fight-tally]')
            const at = await surface.getAttribute('transform')
            await table.press(send(table))
            await table.settled()
            await expect(send(table)).toHaveCount(0)
            if ((await surface.count()) > 0) {
                expect(await surface.getAttribute('transform')).toBe(at)
            }
        },
        Shown
    )
}

async function pictures(table: ScenarioTable): Promise<Record<string, string | null>> {
    return Object.fromEntries(
        await Promise.all(
            (await onBoard(table, '[data-chip-of] [data-chip="tab"]').all()).map(async (chip) => {
                const target = await chip.evaluate(
                    (node) => node.closest('[data-chip-of]')?.getAttribute('data-chip-of') ?? ''
                )
                const picture = chip.locator('[data-chip-target]')
                return [
                    target,
                    (await picture.count()) > 0
                        ? await picture.getAttribute('data-chip-target')
                        : null
                ] as const
            })
        )
    )
}

scenario(
    'R-3.13.1 Contract, Pick conventions: with two targets each tab starts with its own target’s picture and is called by its name, also once one is picked',
    'conquer-monster',
    async (table) => {
        await table.playCard('Conquer')
        expect(await pictures(table)).toEqual({ [AnaKnight]: 'pawn', [Behemoth]: 'monster' })
        await expect(table.chip(AnaKnight)).toHaveAttribute('aria-label', /^Conquer Ana's knight: /)
        await expect(table.chip(Behemoth)).toHaveAttribute(
            'aria-label',
            /^Conquer Ana's behemoth: /
        )
        await table.pressPick(Behemoth)
        await table.settled()
        expect(await pictures(table)).toEqual({ [AnaKnight]: 'pawn' })
    },
    Shown
)

scenario(
    'R-3.13.1 Contract, Pick conventions: one tab alone has no picture of its target',
    'conquer-asks',
    async (table) => {
        await table.playCard('Conquer')
        expect(await pictures(table)).toEqual({ [AnaKnight]: null })
    },
    Shown
)

scenario(
    'R-3.13.2 Contract, Pick conventions: a Conquer’s one tab beside a Starve’s has no picture of its target',
    'starve-asks',
    async (table) => {
        await table.playCard('Conquer')
        expect(await pictures(table)).toEqual({
            [BramFarmer]: null,
            'marker:space.forest.2:p2:serf': null
        })
        await expect(onBoard(table, '[data-chip="tab"] [data-starved-food]')).toHaveCount(1)
    },
    Shown
)

scenario(
    'R-4.8.2 Contract, Watching: the other seats see the panel in the attacker’s colour, with no send, no gold, and nothing unsent',
    'conquer-asks',
    async (table) => {
        await table.playCard('Conquer')
        await table.pressPick(AnaKnight)
        await expect(panel(table)).toHaveAttribute('stroke', 'var(--feudum-accent)')
        await table.showSeat('p3')
        await expect(panel(table)).toHaveCount(0)
        await table.showSeat('p2')
        await table.press(send(table))
        await table.settled()
        const bram = await table.page.evaluate(() => window.feudumSession.paintOf('p2').fill)
        for (const seat of ['p2', 'p1', 'p3']) {
            await table.showSeat(seat)
            await expect(panel(table)).toHaveCount(1)
            await expect(panel(table)).toHaveAttribute('stroke', bram)
            await expect(send(table)).toHaveCount(0)
            await expect(
                onBoard(table, '[data-fight-tally] [stroke="var(--feudum-accent)"]')
            ).toHaveCount(0)
            await expect(
                onBoard(table, '[data-tally-entry="saltpeter"], [data-tally-entry="weapon"]')
            ).toHaveCount(0)
        }
    },
    ['desk', 'phone']
)

scenario(
    'R-3.13 Contract, Playing a card: Conquer’s words are a screen reader’s alone',
    'conquer-asks',
    async (table) => {
        await table.playCard('Conquer')
        await expect(table.spokenLine()).toHaveText('Choose a place.')
        await expect(table.spokenLine()).toHaveClass(/sr-only/)
        await expect(table.panel().locator('[data-flow-line]')).toHaveCount(0)
    },
    ['desk', 'phone']
)

for (const { width, side } of [
    { width: 640, side: 'right' },
    { width: 695, side: 'right' },
    { width: 696, side: 'left' },
    { width: 736, side: 'left' }
]) {
    for (const height of [360, 414]) {
        scenario(
            `R-4.8.2 Contract, Phone layout: held sideways at ${width}x${height} the panel stands at the ${side} of the fight, all of it whole and clear of the zoom row, and stays there once it is sent`,
            'conquer-asks',
            async (table) => {
                await table.page.setViewportSize({ width, height })
                await table.playCard('Conquer')
                await table.pressPick(AnaKnight)
                await expectApartAndWhole(table)
                await expectFramed(table, [
                    onBoard(table, `[data-world][data-space="space.forest.2"]`)
                ])
                await expectPressable(table, send(table))
                expect(await sideOf(table, AnaKnight)).toBe(side)
                await table.press(send(table))
                await table.settled()
                await expect(send(table)).toHaveCount(0)
                expect(await sideOf(table, AnaKnight)).toBe(side)
            },
            ['narrow']
        )
    }
}

for (const { fixture, target } of Fights) {
    scenario(
        `R-4.8.2 Contract, Phone layout: ${fixture}: zoomed out to the table’s rest the panel keeps its size, clear of the tabs and the rings, and its side of the fight once it is sent`,
        fixture,
        async (table) => {
            await table.boardAtRest()
            const rest = await boardScale(table)
            await table.playCard('Conquer')
            await table.pressPick(target)
            await table.boardAtRest(panel(table))
            const out = table.page.locator('[data-board-view] button[aria-label="Zoom out"]')
            for (let press = 0; press < 12 && (await boardScale(table)) > rest * 1.1; press += 1) {
                await out.click()
                await table.boardAtRest(panel(table))
            }
            expect(await boardScale(table)).toBeLessThan(rest * 1.1)
            await expect
                .poll(async () => (await shapeOf(panel(table))).width)
                .toBeCloseTo(Sizes.phone.panel(), 0)
            await expectApart(table)
            const reach = await shapeOf(send(table))
            expect(reach.height).toBeGreaterThanOrEqual(44 - 0.1)
            expect((await shapesOf(rings(table))).filter((ring) => meets(reach, ring))).toEqual([])

            const side = await sideOf(table, target)
            await table.press(send(table))
            await table.settled()
            await expect(send(table)).toHaveCount(0)
            await table.boardAtRest(panel(table))
            if ((await panel(table).count()) > 0) {
                expect(await sideOf(table, target)).toBe(side)
            }
        },
        ['phone', 'upright']
    )
}
