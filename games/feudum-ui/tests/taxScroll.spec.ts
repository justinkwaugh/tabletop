import type { Page } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { openFixture, scenario, ScenarioTable } from './scenarioTable.js'

const Phone = { hasTouch: true, isMobile: true } as const
const Views = [
    {
        name: 'a desk',
        use: { viewport: { width: 1440, height: 900 } },
        foot: 28,
        rightOfZoomRow: false
    },
    {
        name: 'a laptop',
        use: { viewport: { width: 1280, height: 800 } },
        foot: 28,
        rightOfZoomRow: false
    },
    {
        name: 'a tablet',
        use: { viewport: { width: 1024, height: 768 }, ...Phone },
        foot: 28,
        rightOfZoomRow: false
    },
    {
        name: 'a phone at 375',
        use: { viewport: { width: 375, height: 812 }, ...Phone },
        foot: 40,
        rightOfZoomRow: false,
        lowKnight: 'head'
    },
    {
        name: 'a phone at 390',
        use: { viewport: { width: 390, height: 844 }, ...Phone },
        foot: 40,
        rightOfZoomRow: false,
        lowKnight: 'head'
    },
    {
        name: 'a phone held sideways at 812',
        use: { viewport: { width: 812, height: 375 }, ...Phone },
        foot: 4,
        rightOfZoomRow: true,
        lowKnight: 'head'
    },
    {
        name: 'a phone held sideways at 667',
        use: { viewport: { width: 667, height: 375 }, ...Phone },
        foot: 4,
        rightOfZoomRow: true,
        lowKnight: 'foot'
    }
] as const

interface Stand {
    readonly scroll: BoundingBox
    readonly view: BoundingBox
    readonly card: BoundingBox
    readonly zoomRow: BoundingBox
}

/** One that nothing asks about soon goes again. */
async function standOf(page: Page): Promise<Stand> {
    const found = await page.waitForFunction((zoomRow) => {
        const scroll = document.querySelector('[data-tax-scroll]')
        const parts = {
            view: document.querySelector('[data-board-view]'),
            card: document.querySelector('[data-played-place="tax"]'),
            zoomRow: document.querySelector(zoomRow)
        }
        if (!scroll || !parts.view || !parts.card || !parts.zoomRow) {
            return undefined
        }
        const { transform, visibility } = getComputedStyle(scroll)
        if (!['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(transform) || visibility === 'hidden') {
            return undefined
        }
        const plain = ({ x, y, width, height }: DOMRect) => ({ x, y, width, height })
        const drawn = [scroll, ...scroll.querySelectorAll('*:not(svg *)')].map((part) =>
            part.getBoundingClientRect()
        )
        const left = Math.min(...drawn.map((box) => box.left))
        const top = Math.min(...drawn.map((box) => box.top))
        return {
            scroll: {
                x: left,
                y: top,
                width: Math.max(...drawn.map((box) => box.right)) - left,
                height: Math.max(...drawn.map((box) => box.bottom)) - top
            },
            view: plain(parts.view.getBoundingClientRect()),
            card: plain(parts.card.getBoundingClientRect()),
            zoomRow: plain(parts.zoomRow.getBoundingClientRect())
        }
    }, ZoomRow)
    const stand = await found.jsonValue()
    if (!stand) {
        throw new Error('The scroll stands')
    }
    return stand
}

const meets = (a: BoundingBox, b: BoundingBox) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

function expectOverTheMap({ scroll, view, card, zoomRow }: Stand) {
    expect(scroll.x, 'left').toBeGreaterThanOrEqual(view.x - 0.5)
    expect(scroll.y, 'top').toBeGreaterThanOrEqual(view.y - 0.5)
    expect(scroll.x + scroll.width, 'right').toBeLessThanOrEqual(view.x + view.width + 0.5)
    expect(scroll.y + scroll.height, 'foot').toBeLessThanOrEqual(view.y + view.height + 0.5)
    expect(meets(scroll, card), 'the played card').toBe(false)
    expect(meets(scroll, zoomRow), 'the zoom row').toBe(false)
}

/**
 * The hand and the played card round their heights apart, by hundredths of a pixel held sideways.
 */
function expectSameView(after: BoundingBox, before: BoundingBox) {
    for (const side of ['x', 'y', 'width', 'height'] as const) {
        expect(Math.abs(after[side] - before[side]), `the view's ${side}`).toBeLessThan(0.1)
    }
}

const isPhone = (view: (typeof Views)[number]) => 'lowKnight' in view

for (const view of Views) {
    test.describe(`on ${view.name}`, () => {
        test.use(view.use)
        const touch = 'hasTouch' in view.use

        for (const { fixture, places } of [
            { fixture: 'cards-tax-knight', places: 3 },
            { fixture: 'cards-tax-knight-six-places', places: 6 },
            { fixture: 'cards-tax-eight', places: 7 },
            { fixture: 'cards-tax-knight-low', places: 5 }
        ] as const) {
            test(`S22 R-3.12-H1 the scroll of ${places} places lies inside the map’s view, off the asked Knight, its chip and its cross, the zoom row and the card (${fixture})`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, touch)
                const before = await mapPlace(table)
                await table.playCard('Tax')
                await expect(page.locator('[data-tax-place]')).toHaveCount(places)
                const after = await mapPlace(table)
                const stand = await standOf(page)
                expectOverTheMap(stand)

                const surface = page.locator('[data-board-surface]')
                const knight = surface.locator('[data-pick^="pawn:"][data-pick-role="lit"]')
                const target = await knight.getAttribute('data-pick')
                for (const [name, asked] of [
                    ['the Knight', surface.locator(`[data-world="${target}"]`)],
                    ['its chip', table.chip(target ?? '')],
                    ['its cross', surface.locator('[data-decline]')]
                ] as const) {
                    const box = await boxOf(asked)
                    expect(meets(stand.scroll, box), name).toBe(false)
                    expect(meets(stand.zoomRow, box), `${name}, the zoom row`).toBe(false)
                    expect(box.y, `${name}, in the view`).toBeGreaterThanOrEqual(stand.view.y)
                }

                if (isPhone(view) && fixture === 'cards-tax-knight-low') {
                    const { view: shown, table: drawn } = after
                    if (view.lowKnight === 'foot') {
                        const foot = shown.y + shown.height - stand.scroll.y - stand.scroll.height
                        expect(
                            Math.abs(foot - view.foot),
                            'at the view’s foot'
                        ).toBeLessThanOrEqual(1)
                    } else {
                        expect(stand.scroll.y - shown.y, 'at the view’s head').toBeLessThan(5)
                    }
                    expect(drawn.y, 'the table’s head').toBeLessThanOrEqual(shown.y + 0.5)
                    // An upright phone's table rests with a band under its foot, and keeps it.
                    const restsTo = Math.min(
                        shown.y + shown.height,
                        before.table.y + before.table.height
                    )
                    expect(drawn.y + drawn.height, 'the table’s foot').toBeGreaterThanOrEqual(
                        restsTo - 0.5
                    )
                }

                expectSameView(after.view, before.view)
                expect(Math.abs(after.rest / before.rest - 1)).toBeLessThan(0.0005)
                expect(after.scale / after.rest).toBeGreaterThan(0.995)
                if (!isPhone(view)) {
                    expect(after.scale).toBeCloseTo(before.scale, 3)
                }
            })
        }

        test('S22 R-3.12 with no Knight to ask, the scroll lies in the middle of the room at the view’s foot, and the map stays as it was', async ({
            page
        }) => {
            await openFixture(page, 'cards-tax-plain')
            const table = new ScenarioTable(page, touch)
            const before = await mapPlace(table)
            await table.startCard('Tax')
            const stand = await standOf(page)
            const map = await boxOf(page.locator('[data-board-surface]'))
            expectOverTheMap(stand)
            const { scroll, view: shown, zoomRow } = stand
            expectSameView(shown, before.view)
            expect(map.width).toBeCloseTo(before.table.width, 0)
            const from = view.rightOfZoomRow ? zoomRow.x + zoomRow.width : shown.x
            const middle = (from + shown.x + shown.width) / 2
            expect(Math.abs(scroll.x + scroll.width / 2 - middle)).toBeLessThanOrEqual(
                view.rightOfZoomRow ? 4 : 1
            )
            const foot = shown.y + shown.height - scroll.y - scroll.height
            expect(Math.abs(foot - view.foot)).toBeLessThanOrEqual(1)
        })
    })
}

async function rowsOf(table: ScenarioTable): Promise<string[]> {
    return table.page.locator('[data-tax-place], [data-tax-total]').evaluateAll((lines) => {
        const rows = new Map<number, { x: number; text: string }[]>()
        for (const line of lines) {
            const { x, y, height } = line.getBoundingClientRect()
            const at = Math.round((y + height / 2) / 4)
            const near = [...rows.keys()].find((row) => Math.abs(row - at) <= 1) ?? at
            rows.set(near, [
                ...(rows.get(near) ?? []),
                { x, text: line.querySelector(':scope > span')?.textContent ?? '' }
            ])
        }
        return [...rows]
            .toSorted(([one], [other]) => one - other)
            .map(([, row]) =>
                row
                    .toSorted((one, other) => one.x - other.x)
                    .map(({ text }) => text)
                    .join(' ')
            )
    })
}

/** Without the rods' turned ends. */
const rodOf = (table: ScenarioTable) =>
    boxOf(table.page.locator('[data-tax-scroll] > :first-child'))

scenario(
    'S22 a desk’s scroll: its places in a row, the total last; six in two rows',
    'cards-tax-knight',
    async (table) => {
        await table.playCard('Tax')
        expect(await rowsOf(table)).toEqual(['+2 +1 +1 4'])
        const three = await boxOf(table.page.locator('[data-tax-scroll]'))
        expect(Math.abs((await rodOf(table)).width - 416)).toBeLessThanOrEqual(12)
        expect(Math.abs(three.height - 76)).toBeLessThanOrEqual(2)

        await openFixture(table.page, 'cards-tax-knight-six-places')
        await table.playCard('Tax')
        expect(await rowsOf(table)).toEqual(['+2 +1 +1 +1 +1', '+1 7'])
        const six = await boxOf(table.page.locator('[data-tax-scroll]'))
        expect(Math.abs(six.height - 108)).toBeLessThanOrEqual(2)
    },
    ['desk']
)

scenario(
    'S22 an upright phone’s scroll: three places across, the total under them',
    'cards-tax-knight',
    async (table) => {
        await table.playCard('Tax')
        expect(await rowsOf(table)).toEqual(['+2 +1 +1', '4'])
        const three = await boxOf(table.page.locator('[data-tax-scroll]'))
        expect(Math.abs(three.height - 112)).toBeLessThanOrEqual(2)
        const total = await boxOf(table.page.locator('[data-tax-total]'))
        expect(Math.abs(total.x + total.width / 2 - three.x - three.width / 2)).toBeLessThanOrEqual(
            1
        )

        await openFixture(table.page, 'cards-tax-knight-six-places')
        await table.playCard('Tax')
        expect(await rowsOf(table)).toEqual(['+2 +1 +1', '+1 +1 +1', '7'])
        const six = await boxOf(table.page.locator('[data-tax-scroll]'))
        expect(Math.abs(six.height - 144)).toBeLessThanOrEqual(2)
    },
    ['phone']
)

scenario(
    'S22 a phone held sideways at 812: three places and the total in one row, six in two',
    'cards-tax-knight',
    async (table) => {
        await table.playCard('Tax')
        expect(await rowsOf(table)).toEqual(['+2 +1 +1 4'])

        await openFixture(table.page, 'cards-tax-knight-six-places')
        await table.playCard('Tax')
        expect(await rowsOf(table)).toEqual(['+2 +1 +1', '+1 +1 +1 7'])
    },
    ['sideways']
)

scenario(
    'S22 the scroll is drawn with no filter, mask or fade',
    'cards-tax-knight',
    async (table) => {
        await table.playCard('Tax')
        const effects = await table.page.locator('[data-tax-scroll]').evaluate((scroll) =>
            [scroll, ...scroll.querySelectorAll('*')].flatMap((part) => {
                const { filter, backdropFilter, opacity, maskImage, mixBlendMode } =
                    getComputedStyle(part)
                return [filter, backdropFilter, maskImage, mixBlendMode, opacity].filter(
                    (value) => !['none', 'normal', '1', ''].includes(value)
                )
            })
        )
        expect(effects).toEqual([])
    },
    ['phone', 'sideways']
)

for (const fixture of ['cards-tax-knight', 'cards-tax-knight-low'] as const) {
    scenario(
        `S22 in full screen the scroll lies over the strip the played card stands in (${fixture})`,
        fixture,
        async (table) => {
            await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
            await table.boardAtRest()
            await table.playCard('Tax')
            await table.boardAtRest()
            const { scroll, card, zoomRow } = await standOf(table.page)
            const strip = await boxOf(table.page.locator('[data-played-in-hand]'))
            expect(meets(scroll, card), 'the played card').toBe(false)
            expect(meets(scroll, zoomRow), 'the zoom row').toBe(false)
            expect(scroll.y + scroll.height).toBeLessThanOrEqual(strip.y)
            const surface = table.page.locator('[data-board-surface]')
            const knight = surface.locator('[data-pick^="pawn:"][data-pick-role="lit"]')
            const target = await knight.getAttribute('data-pick')
            for (const [name, asked] of [
                ['the Knight', knight],
                ['its chip', table.chip(target ?? '')],
                ['its cross', surface.locator('[data-decline]')]
            ] as const) {
                const box = await boxOf(asked)
                expect(meets(scroll, box), name).toBe(false)
                expect(meets(zoomRow, box), `${name}, the zoom row`).toBe(false)
                expect(meets(strip, box), `${name}, the strip`).toBe(false)
            }
        },
        ['desk', 'phone', 'sideways']
    )
}
