import type { Page } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import type { WritId } from '@tabletop/feudum'
import { writName } from '../src/lib/model/writLabels.js'
import { expect, test } from './errorWatch.js'
import { panel, stepBack, stepForward, ZoomRow } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { openFixture, scenario, ScenarioTable, type Width } from './scenarioTable.js'

const Everywhere: readonly Width[] = [
    'desk',
    'laptop',
    'tablet',
    'slim',
    'phone',
    'upright',
    'sideways',
    'narrow'
]
const Columns = ['before-dawn', 'dawn', 'voyage', 'empire', 'shillings', 'charters', 'total']
const Unsealed = 'writ.charter.western-kingdom'

const namesOf = (id: WritId) => [
    id,
    writName(id),
    ...(id.startsWith('writ.charter.')
        ? [id.slice('writ.charter.'.length).replaceAll('-', ' ')]
        : [])
]

const endTable = (page: Page) => page.locator('[data-end-table]')
const band = (page: Page) => page.locator('[data-table-header]')

interface Drawn {
    readonly table: BoundingBox
    readonly place: BoundingBox
    readonly view: BoundingBox
    readonly zoomRow: BoundingBox | undefined
    readonly plate: BoundingBox | undefined
    readonly page: { readonly width: number; readonly height: number }
    readonly numbers: readonly { readonly ink: BoundingBox; readonly cell: BoundingBox }[]
    readonly rows: readonly BoundingBox[]
    readonly cutNames: readonly string[]
    readonly rings: readonly BoundingBox[]
}

function drawnNow(page: Page): Promise<Drawn> {
    return page.evaluate((zoom) => {
        const boxIn = ({ x, y, width, height }: DOMRect) => ({ x, y, width, height })
        const boxOf = (selector: string) => {
            const found = document.querySelector(selector)
            return found ? boxIn(found.getBoundingClientRect()) : undefined
        }
        const the = (selector: string) => {
            const box = boxOf(selector)
            if (!box) {
                throw new Error(`Nothing is drawn at ${selector}`)
            }
            return box
        }
        const inkOf = (element: Element) => {
            const range = document.createRange()
            range.selectNodeContents(element)
            return boxIn(range.getBoundingClientRect())
        }
        return {
            table: the('[data-end-table]'),
            place: the('[data-dawn-place]'),
            view: the('[data-board-view]'),
            zoomRow: boxOf(zoom),
            plate: boxOf('[data-plate-place] > *'),
            page: { width: innerWidth, height: innerHeight },
            numbers: [...document.querySelectorAll('[data-end-table] td [data-end-shown]')].flatMap(
                (shown) => {
                    const cell = shown.closest('td')
                    return cell
                        ? [{ ink: inkOf(shown), cell: boxIn(cell.getBoundingClientRect()) }]
                        : []
                }
            ),
            rows: [...document.querySelectorAll('[data-end-row]')].map((row) =>
                boxIn(row.getBoundingClientRect())
            ),
            cutNames: [...document.querySelectorAll('[data-end-row] .name')]
                .filter((name) => name.scrollWidth > name.clientWidth)
                .map((name) => name.textContent?.trim() ?? ''),
            rings: [...document.querySelectorAll('[data-end-total].level [data-end-shown]')].map(
                (ring) => boxIn(ring.getBoundingClientRect())
            )
        }
    }, ZoomRow)
}

function expectInside(inner: BoundingBox, outer: BoundingBox, slack = 0.5): void {
    expect(inner.x).toBeGreaterThanOrEqual(outer.x - slack)
    expect(inner.y).toBeGreaterThanOrEqual(outer.y - slack)
    expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + slack)
    expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height + slack)
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        )
    ).toBeLessThanOrEqual(0)
}

const apart = (a: BoundingBox, b: BoundingBox) =>
    a.x + a.width <= b.x + 0.5 ||
    b.x + b.width <= a.x + 0.5 ||
    a.y + a.height <= b.y + 0.5 ||
    b.y + b.height <= a.y + 0.5

for (const [fixture, seats] of [
    ['end-two', 2],
    ['end-won', 3],
    ['end-four', 4],
    ['end-three-level', 5],
    ['end-five', 5],
    ['end-long-names', 5],
    ['end-long-winner', 5],
    ['end-in-debt', 5]
] as const) {
    scenario(
        `R-6.2 ${fixture}: ${seats} rows stand whole, no number cut, nothing over a button or the plate`,
        fixture,
        async ({ page, phone }) => {
            await expect(page.locator('[data-end-row]')).toHaveCount(seats)
            const drawn = await drawnNow(page)
            const window = { x: 0, y: 0, ...drawn.page }
            expectInside(drawn.table, window)
            expectInside(drawn.table, drawn.place)
            if (!phone) {
                expect(drawn.table.y - drawn.place.y).toBeCloseTo(4, 0)
            }
            expect(drawn.numbers).toHaveLength(
                seats * 7 + (await page.locator('[data-end-barrel]').count())
            )
            if (!fixture.startsWith('end-long')) {
                expect(drawn.cutNames).toEqual([])
            }
            for (const { ink, cell } of drawn.numbers) {
                expect(ink.width).toBeLessThanOrEqual(cell.width + 0.5)
                expectInside(ink, drawn.table)
            }
            for (const row of drawn.rows) {
                expectInside(row, drawn.table)
            }
            for (const [index, ring] of drawn.rings.entries()) {
                expect(drawn.rings.slice(index + 1).every((other) => apart(ring, other))).toBe(true)
            }
            for (const other of [drawn.zoomRow, drawn.plate, drawn.view]) {
                expect(!other || apart(drawn.table, other)).toBe(true)
            }
            expect(!drawn.plate || apart(drawn.plate, drawn.view)).toBe(true)
            await expectNoSidewaysScroll(page)
        },
        Everywhere
    )
}

scenario(
    'R-6.1 the map keeps the size and the box of the last card turn, under an empty action area',
    'end-next',
    async (table) => {
        const before = await mapPlace(table)
        await table.page.evaluate(() => window.feudumFixture.forfeitRound())
        await expect(endTable(table.page)).toBeVisible({ timeout: 30_000 })
        await table.settled()
        const after = await mapPlace(table)
        expect(after.scale).toBeCloseTo(before.scale, 3)
        for (const side of ['x', 'y', 'width', 'height'] as const) {
            expect(Math.abs(after.view[side] - before.view[side])).toBeLessThan(1)
        }
        await expect(panel(table.page).locator(':scope *:visible')).toHaveCount(0)
    },
    Everywhere
)

scenario(
    'S56 R-6.3 the seats in their places, each source and the barrels that broke the tie',
    'end-five',
    async ({ page }) => {
        const rows = page.locator('[data-end-row]')
        expect(
            await rows.evaluateAll((all) => all.map((row) => row.getAttribute('data-end-row')))
        ).toEqual(['Ana', 'Bram', 'Dov', 'Cleo', 'Esme'])
        for (const column of Columns) {
            await expect(page.locator(`[data-end-${column}]`)).toHaveCount(5)
        }
        await expect(page.locator('[data-end-total] [data-end-shown]')).toHaveText([
            '80',
            '80',
            '71',
            '65',
            '58'
        ])
        await expect(page.locator('[data-end-barrel] [data-end-shown]')).toHaveText(['2', '1'])
        await expect(endTable(page).getByRole('columnheader').last()).toHaveAccessibleName(
            'Tie broken by barrel sulfur'
        )
        await expect(rows.nth(0).locator('[data-end-place] [data-score-leader]')).toHaveCount(1)
        await expect(endTable(page).locator('[data-score-leader]')).toHaveCount(1)
        await expect(rows.nth(1).locator('[data-end-place]')).toHaveText('Place 2')
        await expect(panel(page).locator('[data-primary]')).toHaveCount(0)
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'R-6.3 the band names the winner by its laurel; two that share the win are both named',
    'end-shared',
    async (table) => {
        const winners = band(table.page).locator('[data-band-winner]')
        await expect(winners).toHaveCount(2)
        const { plate } = await drawnNow(table.page)
        const words = await table.page.locator('[data-band-words]').boundingBox()
        expect(plate && words && apart(plate, words)).toBe(true)
        await expect(band(table.page)).toContainText('End of game')
        await expect(band(table.page).locator('[data-score-leader]')).toHaveCount(2)
        await expect(endTable(table.page).locator('[data-score-leader]')).toHaveCount(2)
        for (const [index, name] of ['Ana', 'Bram'].entries()) {
            await expect(winners.nth(index)).toHaveAttribute('data-band-winner', name)
        }
    },
    ['desk', 'tablet', 'phone', 'sideways']
)

scenario(
    'R-6.3 a long name in the band is cut, and the plate stands as it does over a short one',
    'end-long-names',
    async (table) => {
        const plateAt = () => drawnNow(table.page).then(({ plate }) => plate)
        const long = await plateAt()
        const names = band(table.page).locator('[data-band-winner]')
        await expect(names).toHaveCount(2)
        for (const name of await names.all()) {
            const box = await name.boundingBox()
            const header = await band(table.page).boundingBox()
            expect(box && header).toBeTruthy()
            if (box && header) {
                expectInside(box, header)
                expect(!long || apart(box, long)).toBe(true)
            }
        }
        await openFixture(table.page, 'end-shared')
        const short = await plateAt()
        expect(long && short).toBeTruthy()
        if (long && short) {
            expect(Math.abs(long.y - short.y)).toBeLessThan(1)
            expect(Math.abs(long.x - short.x)).toBeLessThan(1)
        }
    },
    Everywhere
)

scenario(
    'S56 R-6.3 a finished game opened again has its table at once, and runs nothing',
    'end-won',
    async ({ page }) => {
        const seen = await page.evaluate(async () => {
            const frames: { readonly table: string | undefined; readonly moving: number }[] = []
            let watching = true
            const read = () => {
                if (document.querySelector('.feudum-table')) {
                    frames.push({
                        table: document.querySelector('[data-end-table]')?.outerHTML,
                        moving: document.querySelectorAll(
                            '[data-flight], [data-transient], [data-dawn-table]'
                        ).length
                    })
                }
                if (watching) {
                    requestAnimationFrame(read)
                }
            }
            requestAnimationFrame(read)
            await window.feudumFixture.reload()
            await new Promise((resolve) => setTimeout(resolve, 600))
            watching = false
            return frames
        })
        expect(seen.length).toBeGreaterThan(3)
        expect(new Set(seen.slice(-20).map(({ table }) => table)).size).toBe(1)
        expect(seen.filter(({ table }) => table === undefined)).toEqual([])
        expect(seen.filter(({ moving }) => moving > 0)).toEqual([])
    },
    ['desk', 'phone']
)

scenario(
    'S61 R-6.3 one step back tells nothing of the result; the last step has it again',
    'end-lost',
    async (table) => {
        const { page } = table
        const frame = page.locator('.feudum-table')
        const totals = await page.locator('[data-end-total] [data-end-shown]').allTextContents()
        await table.press(stepBack(page))
        await table.settled()
        await expect(band(page)).toContainText('History')
        await expect(endTable(page)).toHaveCount(0)
        await expect(page.locator('[data-band-winner]')).toHaveCount(0)
        const html = await frame.evaluate((element) => element.outerHTML)
        expect(html).not.toMatch(/data-end-|End of game|\bwins?\b|winner/i)
        const scores = await page.evaluate(() =>
            window.feudumSession.gameState.players.map(({ score }) => String(score))
        )
        expect(scores).not.toEqual(totals)
        const leads = Math.max(...scores.map(Number))
        await expect(
            page.locator('[data-seat-column] [data-score-leader] ~ [data-score-number]').first()
        ).toHaveText(String(leads))
        await table.press(stepForward(page))
        await table.settled()
        await expect(endTable(page)).toBeVisible()
        await expect(page.locator('[data-end-total] [data-end-shown]')).toHaveText(totals)
        await expect(band(page).locator('[data-band-winner="Ana"]')).toHaveCount(1)
    },
    ['desk', 'phone']
)

scenario(
    'S57 R-4.4.3, R-4.4.4 a writ left in a hand is named to its own seat alone',
    'end-in-debt',
    async (table) => {
        const { page } = table
        const held = await page.evaluate(() =>
            window.feudumFixture.host.state.players.map(({ playerId, writs }) => ({
                playerId,
                writs: [...writs]
            }))
        )
        expect(held.flatMap(({ writs }) => writs)).toHaveLength(3)
        for (const [on, show] of [
            ['the first seat’s page', () => window.feudumFixture.show('p1')],
            ['the second’s', () => window.feudumFixture.show('p2')],
            ['the third’s', () => window.feudumFixture.show('p3')],
            ['a watcher’s', () => window.feudumFixture.showSpectator()],
            ['a screen the seats share', () => window.feudumFixture.showAll()]
        ] as const) {
            await page.evaluate(show)
            await table.settled()
            await expect(endTable(page)).toBeVisible()
            const viewer = await page.evaluate(() => window.feudumSession.myPlayerId)
            const others = held.filter(({ playerId }) => playerId !== viewer)
            const markup = await page.evaluate(() => document.body.outerHTML.toLowerCase())
            const named = others
                .flatMap(({ writs }) => writs)
                .filter((id) => namesOf(id).some((name) => markup.includes(name.toLowerCase())))
            expect(named, `named on ${on}`).toEqual([])
            await expect(page.locator('[data-end-row].own')).toHaveCount(viewer ? 1 : 0)
        }
        await table.showSeat('p2')
        const own = (await table.seatPanel('p2')).locator(`[data-writ-face="${Unsealed}"]`)
        await expect(own).toHaveCount(1)
        await expect(own).not.toHaveAttribute('data-writ-sealed')
        expect(await endTable(page).evaluate((element) => element.outerHTML)).not.toMatch(
            /writ|kingdom/i
        )
    },
    ['desk', 'phone']
)

scenario(
    'R-6.3 a called game has its line and no table, and the band names the winner the players named',
    'end-called',
    async ({ page }) => {
        await expect(endTable(page)).toHaveCount(0)
        await expect(panel(page)).toContainText(/called|ended/i)
        await expect(band(page)).toContainText('End of game')
        await expect(band(page).locator('[data-band-winner]')).toHaveCount(1)
        await expect(band(page).locator('[data-band-winner="Bram"]')).toHaveCount(1)
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'R-6.3 called with no winner named, the band says the game is over and names nobody',
    'end-conceded',
    async ({ page }) => {
        await expect(endTable(page)).toHaveCount(0)
        await expect(band(page)).toContainText('End of game')
        await expect(band(page).locator('[data-band-winner], [data-score-leader]')).toHaveCount(0)
    },
    ['desk', 'phone', 'sideways']
)

test.describe('a tablet, full screen', () => {
    test.use({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true })

    test('R-6.2 the table stands in the hand’s place over the board’s foot', async ({ page }) => {
        await openFixture(page, 'end-five')
        const table = new ScenarioTable(page, true)
        await table.press(page.getByRole('button', { name: 'Enter full screen' }))
        await expect(page.locator('dialog:modal')).toHaveCount(1)
        await table.boardAtRest()
        const drawn = await drawnNow(page)
        expectInside(drawn.table, { x: 0, y: 0, ...drawn.page })
        expect(!drawn.zoomRow || apart(drawn.table, drawn.zoomRow)).toBe(true)
    })
})
