import { expect, test, type Locator, type Page } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { boxOf, shot as shotOf } from './helpers.js'
import { edgeGlow, edgePast, mapPlace, type Edge } from './mapPlace.js'
import {
    chipSizeOn,
    cornerControls,
    EveryWidth,
    expectFramed,
    expectPressable,
    expectTargetSize,
    meets,
    shapeOf
} from './pressable.js'
import { openFixture, scenario, ScenarioTable } from './scenarioTable.js'
import { raiseWrit } from './writSteps.js'

const Desert3 = 'space:space.desert.3'
const Forest2 = 'space:space.forest.2'

/** In px on screen. */
const Tab = { height: 34, popup: 26, side: 22 } as const
/** The error of a size read in floating point, in px. */
const Hair = 0.1

const tabIn = (place: Locator) => place.locator('[data-cost-tab]')
const counts = (tab: Locator) => tab.locator('[data-cost-count]')
const pictures = (tab: Locator) => tab.locator('[data-cost-piece] svg:not([data-cost-arrow])')

async function shot(table: ScenarioTable, name: string): Promise<void> {
    const size = table.page.viewportSize()
    await shotOf(table.page, `cost-tab-${name}-${size?.width ?? 0}x${size?.height ?? 0}`)
}

const colour = (one: Locator, side: 'borderTopColor' | 'backgroundColor' | 'color') =>
    one.evaluate((element, property) => getComputedStyle(element)[property], side)

const widthOf = (table: ScenarioTable) => table.page.viewportSize()?.width ?? 0

const token = (table: ScenarioTable, name: string) =>
    table.page.locator('[data-board-view]').evaluate((view, variable) => {
        const probe = document.createElement('span')
        probe.style.color = `var(${variable})`
        view.append(probe)
        const painted = getComputedStyle(probe).color
        probe.remove()
        return painted
    }, name)

async function expectPopupTab(table: ScenarioTable, tab: Locator): Promise<void> {
    await expect(tab).toHaveCount(1)
    await table.boardAtRest(table.popup(), tab)
    const box = await boxOf(tab)
    expect(Math.abs(box.height - Tab.height)).toBeLessThanOrEqual(Hair)
    const popup = await boxOf(table.popup())
    expect(box.y).toBeGreaterThanOrEqual(popup.y - Hair)
    expect(box.x).toBeGreaterThanOrEqual(popup.x - Hair)
    expect(await colour(tab, 'borderTopColor')).toBe(await token(table, '--feudum-accent'))
    expect(await colour(tab, 'backgroundColor')).toBe(await token(table, '--feudum-surface-raised'))
    expect(await colour(tab, 'color')).toBe(await token(table, '--feudum-accent-light'))
}

async function expectPopupPlace(table: ScenarioTable, tab: Locator): Promise<void> {
    await expectFramed(table, [table.popup(), tab])
    expect(await table.litUnderPopup()).toEqual([])
}

scenario(
    'S13 Contract, Pick conventions: a popup’s cost of one is its picture alone, on a 34 px tab',
    'cards-migrate',
    async (table) => {
        await table.playCard('Migrate')
        await table.pressPick(Desert3)
        await table.settled()
        const tab = tabIn(table.popup())
        await expectPopupTab(table, tab)
        await expectPopupPlace(table, tab)
        await expect(tab).toHaveAttribute('aria-label', '1 food')
        await expect(counts(tab)).toHaveCount(0)
        const picture = await boxOf(pictures(tab))
        expect(Math.abs(picture.height - Tab.popup)).toBeLessThanOrEqual(Hair)
        await shot(table, 'migrate')
    },
    EveryWidth
)

scenario(
    'S13 Contract, Pick conventions, Phone layout: a phone’s and a small tablet’s six characters stand small, over no lit space nor the plate, each die a finger’s press, and the map keeps its size',
    'cards-migrate',
    async (table) => {
        await table.playCard('Migrate')
        await table.settled()
        const before = await mapPlace(table)
        await table.pressPick(Desert3)
        await table.settled()
        await table.boardAtRest(table.popup())
        const during = await mapPlace(table)
        expect(during.scale).toBeCloseTo(before.scale, 4)
        expect(await table.litUnderPopup()).toEqual([])
        const popup = await boxOf(table.popup())
        for (const plate of await table.page.locator('[data-own-plate]').all()) {
            expect(meets(popup, await boxOf(plate))).toBe(false)
        }
        const { view } = during
        expect(popup.x).toBeGreaterThanOrEqual(view.x - Hair)
        expect(popup.y).toBeGreaterThanOrEqual(view.y - Hair)
        expect(popup.x + popup.width).toBeLessThanOrEqual(view.x + view.width + Hair)
        expect(popup.y + popup.height).toBeLessThanOrEqual(view.y + view.height + Hair)
        await expect(table.popup().locator('[data-popup-tail]')).toHaveCount(1)

        const dice = table.popup().locator('[data-popup-dice] [data-die]')
        await expect(dice).toHaveCount(6)
        const presses = table.popup().locator('[data-popup-dice] [data-row] button')
        await expectTargetSize(table, presses)
        await expectPressable(table, presses)
        for (const press of await presses.all()) {
            await expect(press).toHaveAccessibleName(
                /^\w+, (master|journeyman|apprentice|no rank)$/
            )
            await expect(press.locator('[data-die-caption]')).toBeHidden()
        }
        await shot(table, 'migrate-small')
    },
    ['tablet', 'phone', 'sideways']
)

const wholeInView = (table: ScenarioTable) =>
    table.page.locator('[data-board-view]').evaluate((view) => {
        const { left, right } = view.getBoundingClientRect()
        return [...view.querySelectorAll('[data-board-surface] [data-pick-role="lit"]')]
            .filter((pick) => {
                const box = pick.getBoundingClientRect()
                return box.left >= left - 0.5 && box.right <= right + 0.5
            })
            .map((pick) => pick.getAttribute('data-pick') ?? '')
    })

const pawnsUnderTail = (table: ScenarioTable) =>
    table.page.locator('.feudum-table').evaluate((drawn) => {
        const rim = drawn.querySelector<SVGPathElement>('[data-popup-tail] .rim')
        const onScreen = rim?.getScreenCTM()?.inverse()
        return [
            ...drawn.querySelectorAll(
                '[data-board-surface] [data-pick-role="lit"][data-pick^="pawn:"]'
            )
        ]
            .filter((pick) => {
                const { x, y, width, height } = pick.getBoundingClientRect()
                const parts = [0.25, 0.5, 0.75]
                return parts.some((across) =>
                    parts.some((down) => {
                        const at = new DOMPoint(x + width * across, y + height * down)
                        return rim?.isPointInFill(at.matrixTransform(onScreen))
                    })
                )
            })
            .map((pick) => pick.getAttribute('data-pick') ?? '')
    })

/**
 * Too narrow for all Migrate lights, a tablet held upright frames all but badlands 4 round the
 * other spaces, and round badlands 4 only the two nearest it.
 */
const uprightHolds = (lit: readonly string[], space: string): readonly string[] => {
    const far = 'space:space.badlands.4'
    return space === far
        ? ['space:space.desert.4', 'space:space.badlands.1']
        : lit.filter((one) => one !== far)
}

for (const [fixture, spacesLit, widths] of [
    ['cards-migrate', 6, ['tablet', 'air', 'tall', 'slim']],
    ['cards-migrate-islands', 8, ['tablet', 'air']]
] as const) {
    scenario(
        `S13 Contract, Pick conventions: ${fixture}, a tablet’s six characters hide no other lit space nor pawn by each space Migrate lights: none is under the popup, no pawn under its tail, and none the view could hold is pushed out or cut; each die is on top at its middle, and the popup is one size by every space`,
        fixture,
        async (table) => {
            await table.playCard('Migrate')
            await table.settled()
            const spaces = Object.keys(await table.litChips()).filter((one) =>
                one.startsWith('space:')
            )
            expect(spaces).toHaveLength(spacesLit)
            const screen = table.page.viewportSize()
            assertExists(screen, 'A fixture page has a size')
            const { width: across, height: down } = screen
            const lit = Object.keys(await table.litChips())
            const held = (space: string) => (down > across ? uprightHolds(lit, space) : lit)
            const { scale } = await mapPlace(table)
            const hidden: Record<string, readonly string[]> = {}
            const sizes = new Set<string>()
            for (const space of spaces) {
                await table.pressPick(space)
                await table.settled()
                await table.boardAtRest(table.popup())
                const shown = await wholeInView(table)
                hidden[space] = [
                    ...(await table.litUnderPopup()),
                    ...(await pawnsUnderTail(table)),
                    ...held(space).filter((one) => one !== space && !shown.includes(one))
                ]
                expect((await mapPlace(table)).scale).toBeCloseTo(scale, 4)
                await expectFramed(table, [table.popup()])
                await expectPressable(
                    table,
                    table.popup().locator('[data-popup-dice] [data-row] button')
                )
                await expect(table.popup().locator('[data-die-caption]:visible')).toHaveCount(
                    Math.min(across, down) < 800 ? 0 : 6
                )
                const { width, height } = await boxOf(table.popup())
                sizes.add(`${Math.round(width)} x ${Math.round(height)}`)
                await table.press(table.undo())
                await table.settled()
            }
            expect(hidden).toEqual(Object.fromEntries(spaces.map((space) => [space, []])))
            expect([...sizes]).toHaveLength(1)
        },
        widths
    )
}

scenario(
    'S13 Contract, Pick conventions: in a view too low to hold it, the popup of characters stands by its space as any other does, its tail gone',
    'cards-migrate',
    async (table) => {
        await table.playCard('Migrate')
        await table.pressPick(Desert3)
        const tail = table.popup().locator('[data-popup-tail]')
        await expect(tail).toHaveCount(1)
        await table.page.setViewportSize({ width: 812, height: 290 })
        await expect(tail).toHaveCount(0)
        await table.boardAtRest(table.popup())
        const popup = await boxOf(table.popup())
        const view = await boxOf(table.page.locator('[data-board-view]'))
        expect(popup.height).toBeGreaterThan(view.height)
        const space = await boxOf(table.pick(Desert3))
        const over = space.y - (popup.y + popup.height)
        expect(over).toBeGreaterThan(0)
        expect(over).toBeLessThan(12)
        expect(popup.x).toBeLessThan(space.x)
        expect(popup.x + popup.width).toBeGreaterThan(space.x + space.width)
    },
    ['sideways']
)

scenario(
    'S21 R-3.11.3 Contract, Pick conventions: a favour’s tab keeps its pips',
    'cards-harvest-short',
    async (table) => {
        await table.playCard('Harvest')
        await table.pressPick(Desert3)
        await table.settled()
        const tab = tabIn(table.popup())
        await expectPopupTab(table, tab)
        await expectPopupPlace(table, tab)
        await expect(tab.locator('[data-cost-pip]')).toHaveCount(1)
        await expect(counts(tab)).toHaveCount(0)
        await shot(table, 'pips')
    },
    EveryWidth
)

const Forest3 = 'space:space.forest.3'

const spaceTab = (table: ScenarioTable, target: string) =>
    table.chip(target).and(table.page.locator('[data-chip="cost-tab"]'))

async function expectSpaceTab(table: ScenarioTable, target: string, across: number): Promise<void> {
    const tab = spaceTab(table, target)
    await expect(tab).toHaveCount(1)
    const body = tab.locator('> rect').first()
    await table.boardAtRest(body)
    await expect.poll(async () => Math.round((await shapeOf(body)).height)).toBe(Tab.height)
    const { width, height } = await shapeOf(body)
    expect(Math.abs(width - across)).toBeLessThanOrEqual(4)
    // Its corners are rounded, not a pill's: about 9 px of the 17 a pill has.
    const corner = await body.evaluate((rect) => Number(rect.getAttribute('rx')))
    const tall = await body.evaluate((rect) => Number(rect.getAttribute('height')))
    expect((corner * height) / tall).toBeCloseTo(9, 0)
    expect(await body.getAttribute('stroke')).toBe('var(--feudum-accent)')
}

for (const [card, fixture, target, across] of [
    ['Improve', 'cards-improve-town', Forest3, 97],
    ['Improve', 'cards-tend-landscape', Forest2, 45]
] as const) {
    scenario(
        `Contract, Pick conventions: a lit space’s cost tab is one height at every width, and a finger’s press (${fixture})`,
        fixture,
        async (table) => {
            await table.playCard(card)
            await table.settled()
            await expectSpaceTab(table, target, across)
            await expectFramed(table, [table.chip(target).locator('> rect').first()])
            const press = table.chip(target).locator('[data-chip-press]')
            const { width, height } = await boxOf(press)
            expect(Math.round(width)).toBeGreaterThanOrEqual(44)
            expect(Math.round(height)).toBeGreaterThanOrEqual(44)
            await expectPressable(table, press)
            await shot(table, `lit-${fixture}`)
        },
        EveryWidth
    )
}

const panelOf = (table: ScenarioTable) => table.popup().locator('[data-popup-panel]')
const choicesOf = (table: ScenarioTable) => table.popup().locator('[data-row] button')

async function rowsOf(choices: Locator): Promise<number[]> {
    const tops = await choices.evaluateAll((all) =>
        all.map((one) => Math.round(one.getBoundingClientRect().top))
    )
    return [...new Set(tops)].map((top) => tops.filter((one) => one === top).length)
}

interface PopupGrid {
    readonly fixture: string
    readonly target?: string
    /** Without its tab, in px. */
    readonly panel: {
        readonly desk: readonly [number, number]
        readonly phone: readonly [number, number]
    }
    readonly rows: readonly number[]
    readonly picture: string
    readonly size: {
        readonly desk: readonly [number, number]
        readonly phone: readonly [number, number]
    }
}

const Feudums = { fixture: 'cards-improve-town', target: Forest3 }
const TwoDiscs = { fixture: 'cards-improve-farm' }
const Tiles = { fixture: 'cards-tend-landscape', target: Forest2 }
const PopupGrids: readonly PopupGrid[] = [
    {
        ...Feudums,
        panel: { desk: [228, 156], phone: [228, 156] },
        rows: [3, 3],
        picture: '.front svg',
        size: { desk: [60, 60], phone: [60, 60] }
    },
    {
        ...TwoDiscs,
        panel: { desk: [204, 96], phone: [204, 96] },
        rows: [2],
        picture: '.disc',
        size: { desk: [84, 72], phone: [84, 72] }
    },
    {
        ...Tiles,
        panel: { desk: [212, 112], phone: [204, 108] },
        rows: [2],
        picture: 'svg',
        size: { desk: [88, 88], phone: [84, 84] }
    },
    {
        fixture: 'cards-tend-five-tiles',
        target: Forest2,
        panel: { desk: [312, 212], phone: [300, 204] },
        rows: [3, 2],
        picture: 'svg',
        size: { desk: [88, 88], phone: [84, 84] }
    }
]

for (const { fixture, target, panel, rows, picture, size } of PopupGrids) {
    scenario(
        `Contract, Pick conventions: a popup’s large pictures stand in columns, each the top thing at its centre (${fixture})`,
        fixture,
        async (table) => {
            await table.playCard('Improve')
            const [lit] = Object.keys(await table.litChips())
            await table.pressPick(target ?? lit)
            await table.settled()
            await table.boardAtRest(table.popup())
            await expectFramed(table, [table.popup()])
            await expectPressable(table, choicesOf(table))
            await expectTargetSize(table, choicesOf(table))
            await shot(table, `grid-${fixture}`)
            const sideways = widthOf(table) === 812
            expect(await rowsOf(choicesOf(table))).toEqual(rows)
            if (sideways) {
                return
            }
            const width = widthOf(table) === 375 ? 'phone' : 'desk'
            const box = await boxOf(panelOf(table))
            expect(Math.abs(box.width - panel[width][0])).toBeLessThanOrEqual(1.5)
            expect(Math.abs(box.height - panel[width][1])).toBeLessThanOrEqual(1.5)
            const drawn = await boxOf(choicesOf(table).first().locator(picture).first())
            expect(Math.abs(drawn.width - size[width][0])).toBeLessThanOrEqual(1)
            expect(Math.abs(drawn.height - size[width][1])).toBeLessThanOrEqual(1)
            // In px.
            const all = await Promise.all((await choicesOf(table).all()).map(boxOf))
            expect(all[1].x - all[0].x - all[0].width).toBeCloseTo(6, 0)
            const rim = await panelOf(table).evaluate((one) => getComputedStyle(one).borderTopWidth)
            expect(rim).toBe('2px')
            const tab = await boxOf(tabIn(table.popup()))
            expect(Math.abs(tab.x + tab.width / 2 - box.x - box.width / 2)).toBeLessThanOrEqual(1)
            expect(Math.abs(tab.y + tab.height - box.y)).toBeLessThanOrEqual(Hair)
            expect(await table.litUnderPopup()).toEqual([])
        },
        EveryWidth
    )
}

scenario(
    'Contract, Pick conventions: under its open popup a space’s own tab steps aside, and the other lit spaces keep theirs',
    'cards-improve-two-farms',
    async (table) => {
        await table.playCard('Improve')
        const tabs = table.page.locator('[data-board-surface] [data-chip="cost-tab"]')
        await expect(tabs).toHaveCount(2)
        const [other] = Object.keys(await table.litChips()).filter((space) => space !== Desert3)
        await table.pressPick(Desert3)
        await table.settled()
        await expect(tabIn(table.popup())).toHaveAttribute('aria-label', '1 iron')
        await expect(table.chip(Desert3)).toHaveCount(0)
        await expect(table.chip(other)).toHaveCount(1)
        await expect(tabs).toHaveCount(1)
        await shot(table, 'one-cost')
        await table.pressPick(Desert3)
        await expect(table.popup()).toHaveCount(0)
        await expect(table.chip(Desert3)).toHaveCount(1)
        await expect(tabs).toHaveCount(2)
    },
    EveryWidth
)

scenario(
    'Contract, Pick conventions: a popup of dice keeps its tab at the left of its top edge',
    'cards-migrate',
    async (table) => {
        await table.playCard('Migrate')
        await table.pressPick(Desert3)
        await table.settled()
        await table.boardAtRest(table.popup())
        const box = await boxOf(panelOf(table))
        const tab = await boxOf(tabIn(table.popup()))
        expect(tab.x - box.x).toBeCloseTo(8, 0)
    },
    EveryWidth
)

const VesselPopups = [
    ['move-port-abandoned', 'space:space.desert.2'],
    ['move-board-or-place', 'space:space.badlands.3']
] as const
for (const [fixture, space] of VesselPopups) {
    scenario(
        `S27 R-4.2.2 a tab over a picture counts in its popup’s height (${fixture})`,
        fixture,
        async (table) => {
            await table.playCard('Move')
            await table.pressPick(space)
            await table.settled()
            const tab = tabIn(table.popupRow('Place your ship'))
            await expectPopupTab(table, tab)
            await expectPopupPlace(table, tab)
            await expect(tab).toHaveAttribute('aria-label', '1 ship from your supply')
            await expect(counts(tab)).toHaveCount(0)
            const picture = await boxOf(table.popupRow('Place your ship'))
            const box = await boxOf(tab)
            expect(box.y + box.height).toBeLessThanOrEqual(picture.y)
            expect(
                Math.abs(box.x + box.width / 2 - (picture.x + picture.width / 2))
            ).toBeLessThanOrEqual(1)
            await shot(table, fixture)
        },
        EveryWidth
    )
}

scenario(
    'S10 R-3.8.3 a cost of one on a chip is its picture alone, the chip no wider than it needs',
    'cards-merchant-under-marker',
    async (table) => {
        await table.playCard('Influence')
        await table.settled()
        const chip = table.page
            .locator(
                '[data-board-surface] [data-chip][aria-label="Money is Influence · 1 shilling"]'
            )
            .first()
        await expect(chip).toHaveCount(1)
        // A coin drawn without its artwork has its value on its own face.
        const beside = chip
            .locator('text')
            .evaluateAll((texts) =>
                texts
                    .filter((text) => !text.closest('[data-chip] [role="img"]'))
                    .map((text) => text.textContent)
            )
        expect(await beside).toEqual([])
        await table.boardAtRest(chip)
        const body = chip.locator('> rect').first()
        await expect
            .poll(async () => Math.round((await shapeOf(body)).height))
            .toBe(chipSizeOn(table).chip)
        const { width, height } = await shapeOf(body)
        // Its picture and the chip's padding each side: 44 of the chip's units to its 34 in height.
        expect(width / height).toBeCloseTo(44 / 34, 1)
        await shot(table, 'money')
    },
    EveryWidth
)

const Mandate5 = 'writ.mandate.5'
const raisedTabs = (table: ScenarioTable) =>
    table.page.locator('[data-raised-writ] [data-cost-tab]')

scenario(
    'R-4.4.2, R-4.3.3 the tabs beside a raised writ: 22 px pictures, gold where pressed, grey where no tile can pay, only the short goods ringed red',
    'writs-mat-one-tile',
    async (table) => {
        await raiseWrit(table, Mandate5)
        await expect(raisedTabs(table)).toHaveCount(2)
        const [lit, short] = [
            table.page.locator('[data-mat-half] [data-cost-tab]'),
            table.page.locator('[data-mat-half-short] [data-cost-tab]')
        ]
        await expect(lit).toHaveAttribute('aria-label', '1 food, short for 3 shillings')
        await expect(counts(lit)).toHaveText(['+3'])
        await expect(short).toHaveAttribute(
            'aria-label',
            '1 wood, short, 1 food, short for 7 shillings'
        )
        await expect(counts(short)).toHaveText(['+7'])
        expect(await colour(lit, 'borderTopColor')).toBe(await token(table, '--feudum-accent'))
        expect(await colour(short, 'borderTopColor')).toBe(
            await token(table, '--feudum-text-muted')
        )
        const card = await boxOf(table.page.locator('[data-raised-writ] .card'))
        for (const tab of [lit, short]) {
            expect(await colour(tab, 'backgroundColor')).toBe(
                await token(table, '--feudum-surface-raised')
            )
            const box = await boxOf(tab)
            expect(box.height).toBeGreaterThanOrEqual(Tab.height - Hair)
            expect(meets(box, card)).toBe(false)
            await expect(tab).toBeInViewport({ ratio: 1 })
            for (const picture of await pictures(tab).all()) {
                const { height } = await boxOf(picture)
                expect(Math.abs(height - Tab.side)).toBeLessThanOrEqual(Hair)
            }
        }
        await shot(table, 'mat')
    },
    EveryWidth
)

/** R-4.6.2 */
const Trades = [
    ['guild-pick', 'merchant'],
    ['guild-pick', 'alchemist'],
    ['guild-pick', 'noble'],
    ['guild-pick', 'knight'],
    ['guild-pick-full-barrel', 'merchant'],
    ['guild-merchant-trade-members', 'merchant'],
    ['guild-noble-trade', 'noble'],
    ['guild-knight-trade', 'knight'],
    ['guild-monk-trade', 'monk']
] as const

interface DrawnTab {
    readonly id: string
    readonly price: string
    readonly written: string
    readonly font: number
    readonly coin: number
    readonly piece: BoundingBox
    readonly tab: BoundingBox
}

const drawnTabs = (table: ScenarioTable): Promise<DrawnTab[]> =>
    table.page
        .locator('[data-guild-grown] [data-trade-piece][data-trade-role="lit"]')
        .evaluateAll((all) => {
            const box = (one: Element) => {
                const { x, y, width, height } = one.getBoundingClientRect()
                return { x, y, width, height }
            }
            return all.flatMap((piece) => {
                const tab = piece.querySelector('[data-trade-tab]')
                const number = tab?.querySelector(':scope > span:last-child')
                const coin = tab?.querySelector(':scope > :first-child')
                return tab && number && coin
                    ? [
                          {
                              id: piece.getAttribute('data-trade-piece') ?? '',
                              price: tab.getAttribute('data-trade-tab') ?? '',
                              written: number.textContent ?? '',
                              font: Number.parseFloat(getComputedStyle(number).fontSize),
                              coin: box(coin).width,
                              piece: box(piece),
                              tab: box(tab)
                          }
                      ]
                    : []
            })
        })

function covered(tabs: readonly DrawnTab[]): string[] {
    return tabs.flatMap((one, index) => [
        ...tabs
            .filter(({ piece }) => meets(one.tab, piece))
            .map(({ id }) => `${one.id}'s tab over ${id}`),
        ...tabs
            .slice(index + 1)
            .filter(({ tab }) => meets(one.tab, tab))
            .map(({ id }) => `${one.id}'s tab meets ${id}'s tab`)
    ])
}

for (const [fixture, guild] of Trades) {
    scenario(
        `R-4.6.2 ${fixture}, ${guild}: each price says its number, on a tab beside its piece that covers no lit piece and no other tab`,
        fixture,
        async (table) => {
            await table.playCard('Guild')
            await table.settled()
            const mode = table.panel().getByRole('button', { name: /^Guild/ })
            if ((await mode.count()) > 0) {
                await table.press(mode.first())
            }
            await table.pressPick(`guild:${guild}`)
            await table.openOnGrown('trade')
            const grown = table.page.locator(`[data-guild-grown="${guild}"]`)
            await table.grown(grown)
            await table.settled()
            const tabs = await drawnTabs(table)
            expect(tabs.length).toBeGreaterThan(0)
            expect(tabs.map(({ written }) => written)).toEqual(tabs.map(({ price }) => price))
            await expectFramed(table, [grown.locator('[data-trade-tab]')])
            await shot(table, `price-${fixture}-${guild}`)
            const size = table.page.viewportSize()
            const phone = Math.min(size?.width ?? 0, size?.height ?? 0) < 500
            for (const { font, coin } of tabs) {
                expect(font).toBeGreaterThanOrEqual(phone ? 10 : 16)
                expect(coin).toBeGreaterThanOrEqual((phone ? 10 : 20) - Hair)
            }
            expect(covered(tabs)).toEqual([])
        },
        EveryWidth
    )
}

scenario(
    'R-4.6.2 with a good picked, no price tab stands over the middle of another lit piece: each press takes its own',
    'guild-pick',
    async (table) => {
        await table.playCard('Guild')
        await table.pressPick('guild:merchant')
        await table.openOnGrown('trade')
        const lit = table
            .grownGuild()
            .locator('button[data-trade-piece][data-trade-role="lit"]:not([disabled])')
        await table.press(lit.and(table.page.locator('[aria-label^="Sulfur,"]')).first())
        await table.settled()
        expect(await lit.count()).toBeGreaterThan(1)
        await expectPressable(table, lit)
        await shot(table, 'price-sulfur-picked')
    },
    EveryWidth
)

scenario(
    'S17 R-3.9.3 Tend Landscape’s popup and its space’s chip both show the wood alone',
    'cards-tend-landscape',
    async (table) => {
        await table.playCard('Improve')
        await expect(table.chip(Forest2)).toHaveAccessibleName('Tend Landscape · 1 wood')
        await expect(table.chip(Forest2).locator('text')).toHaveCount(0)
        await table.pressPick(Forest2)
        await table.settled()
        const tab = tabIn(table.popup())
        await expectPopupTab(table, tab)
        await expectPopupPlace(table, tab)
        await expect(tab).toHaveAttribute('aria-label', '1 wood')
        await expect(counts(tab)).toHaveCount(0)
    },
    EveryWidth
)

/** The lit spaces stand further apart than an upright phone's view is wide. */
const Uprights = [
    { name: '375x812', width: 375, height: 812 },
    { name: '390x844', width: 390, height: 844 }
] as const

interface SeenSpace {
    readonly target: string
    readonly ring: BoundingBox
    readonly tab: BoundingBox
    readonly past: Edge | undefined
}

const viewOf = (table: ScenarioTable) => boxOf(table.page.locator('[data-board-view]'))
const bodyOf = (table: ScenarioTable, target: string) =>
    spaceTab(table, target).locator('> rect').first()

/** Read in one go, so each box is of the same moment of a slide. */
async function seenSpaces(table: ScenarioTable): Promise<SeenSpace[]> {
    const view = await viewOf(table)
    const drawn = await table.page.locator('[data-board-surface]').evaluate((surface) => {
        const boxIn = (part: Element | null) => {
            if (part === null) {
                throw new Error('A lit space has its ring and its tab')
            }
            const { x, y, width, height } = part.getBoundingClientRect()
            return { x, y, width, height }
        }
        return [...surface.querySelectorAll('[data-chip-of]:has([data-chip="cost-tab"])')].map(
            (holder) => {
                const target = holder.getAttribute('data-chip-of') ?? ''
                return {
                    target,
                    ring: boxIn(surface.querySelector(`[data-pick="${target}"] > rect`)),
                    tab: boxIn(holder.querySelector('[data-chip] > rect'))
                }
            }
        )
    })
    return drawn.map((space) => ({ ...space, past: edgePast(space.ring, view) }))
}

async function tabFaults(table: ScenarioTable): Promise<string[]> {
    const spaces = await seenSpaces(table)
    const view = await viewOf(table)
    const controls = await cornerControls(table)
    return spaces
        .filter(({ past }) => past === undefined)
        .flatMap(({ target, tab }) => {
            const others = spaces.filter((other) => other.target !== target)
            return [
                ...(tab.x < view.x ||
                tab.y < view.y ||
                tab.x + tab.width > view.x + view.width ||
                tab.y + tab.height > view.y + view.height
                    ? [`${target}'s tab is cut by the view's edge`]
                    : []),
                ...others.flatMap((other) => [
                    ...(meets(tab, other.ring) ? [`${target}'s tab meets ${other.target}`] : []),
                    ...(meets(tab, other.tab) ? [`${target}'s tab meets ${other.target}'s`] : [])
                ]),
                ...controls
                    .filter(({ box }) => meets(tab, box))
                    .map(({ name }) => `${target}'s tab meets ${name}`)
            ]
        })
}

for (const { name, width, height } of Uprights) {
    test.describe(`Contract, Pick conventions: a half-seen space’s cost tab at ${name}`, () => {
        test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

        async function improve(page: Page, fixture: string): Promise<ScenarioTable> {
            await openFixture(page, fixture)
            const table = new ScenarioTable(page, true)
            await table.playCard('Improve')
            await table.settled()
            await table.boardAtRest()
            return table
        }

        async function cutSpace(table: ScenarioTable) {
            const view = await viewOf(table)
            const spaces = await seenSpaces(table)
            const [cut, ...rest] = spaces.filter(
                ({ ring }) => ring.x < view.x || ring.x + ring.width > view.x + view.width
            )
            expect(rest).toEqual([])
            return { target: cut.target, inwards: cut.ring.x < view.x ? 1 : -1 }
        }

        const seen = async (table: ScenarioTable, target: string) => {
            const space = (await seenSpaces(table)).find((each) => each.target === target)
            assertExists(space, `${target} is lit`)
            return space
        }

        test('stands whole in the view beside the other lit space’s, over nothing, and opens its popup', async ({
            page
        }) => {
            const table = await improve(page, 'cards-improve-or-tend')
            const spaces = await seenSpaces(table)
            expect(spaces.map(({ past }) => past)).toEqual([undefined, undefined])
            const bodies = spaces.map(({ target }) => bodyOf(table, target))
            await expectFramed(table, bodies)
            expect(await tabFaults(table)).toEqual([])
            await shot(table, 'half-seen')
            const presses = table.page.locator(
                '[data-board-surface] [data-chip="cost-tab"] [data-chip-press]'
            )
            await expect(presses).toHaveCount(2)
            await expectTargetSize(table, presses)
            await expectPressable(table, presses)
            const { target } = await cutSpace(table)
            const { tab, ring } = await seen(table, target)
            expect(tab.y + tab.height).toBeLessThanOrEqual(ring.y)
            await page.touchscreen.tap(tab.x + tab.width / 2, tab.y + tab.height / 2)
            await expect(table.popup()).toHaveAttribute('data-board-popup', target)
        })

        test('goes back over its ring as a slide brings the space in, with no jump', async ({
            page
        }) => {
            const table = await improve(page, 'cards-improve-or-tend')
            const { target, inwards } = await cutSpace(table)
            const steps = [await seen(table, target)]
            await table.touchPan(
                inwards * 100,
                0,
                async () => {
                    expect(await tabFaults(table)).toEqual([])
                    steps.push(await seen(table, target))
                },
                25
            )
            const offs = steps.map(({ ring, tab }) => tab.x - ring.x)
            const jumps = steps.slice(1).flatMap(({ ring }, index) => {
                const slid = Math.abs(ring.x - steps[index].ring.x)
                const moved = Math.abs(offs[index + 1] - offs[index])
                return moved > slid + 0.5 ? [`${moved} px in a slide of ${slid}`] : []
            })
            expect(jumps).toEqual([])
            const { ring, tab } = await seen(table, target)
            const off = tab.x - ring.x
            expect(Math.abs(offs[0] - off)).toBeGreaterThan(10)
            expect(Math.abs(offs[offs.length - 4] - off)).toBeLessThan(0.5)
            expect(tab.x).toBeLessThan(ring.x + ring.width)
            expect(tab.x + tab.width).toBeGreaterThan(ring.x)
        })

        test('a space wholly past the view has the edge’s glow alone', async ({ page }) => {
            const table = await improve(page, 'cards-improve-or-tend')
            const { target, inwards } = await cutSpace(table)
            await table.touchPan(-inwards * 160, 0)
            const side = inwards > 0 ? 'left' : 'right'
            const { tab, past } = await seen(table, target)
            expect(past).toBe(side)
            expect(edgePast(tab, await viewOf(table))).toBe(side)
            await expect(edgeGlow(table, side)).toHaveCount(1)
        })

        test('two farms too far apart for the view each keep a whole tab while any of their rings shows', async ({
            page
        }) => {
            const table = await improve(page, 'cards-improve-two-farms')
            expect(await tabFaults(table)).toEqual([])
            await shot(table, 'two-farms')
            const view = await viewOf(table)
            const spaces = await seenSpaces(table)
            expect(spaces.map(({ target }) => target)).toContain(Desert3)
            const lefts = spaces.map(({ ring }) => ring.x)
            const rights = spaces.map(({ ring }) => ring.x + ring.width)
            const middle = (Math.min(...lefts) + Math.max(...rights)) / 2
            const both: number[] = []
            const dx = view.x + view.width / 2 - middle
            await table.touchPan(
                dx,
                0,
                async () => {
                    const shown = (await seenSpaces(table)).filter(({ past }) => !past)
                    if (shown.length === 2) {
                        // A tab whose ring has just come in is on its way.
                        await expect.poll(() => tabFaults(table)).toEqual([])
                        both.push(shown.length)
                    }
                },
                24
            )
            expect(both.length).toBeGreaterThan(0)
        })
    })
}
