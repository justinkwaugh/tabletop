import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    actionArea,
    boardFrameFigures,
    chooseDecision,
    expectShareCircles,
    expectTwoSharesOfOne,
    expectNoSidewaysScroll,
    failOnPageErrors,
    openChicagoTurn,
    openScenario,
    press,
    session,
    table,
    tracks
} from './table.js'

failOnPageErrors()

const RAILROAD_ORDER = ['PA', 'BO', 'NYC', 'CO', 'Wabash']

// The row of railroad cards under the map.
function railroadCards(page: Page) {
    return table(page).getByRole('region', { name: 'Railroads' }).locator('[data-railroad]')
}

// The two panels over the map's frame: the decision track and the industrial city tracks.
function decisionPanel(page: Page) {
    return table(page).getByRole('region', { name: 'Decision track' })
}

function industryPanel(page: Page) {
    return table(page).getByRole('region', { name: 'Industrial city tracks' })
}

async function boxOf(target: Locator) {
    const box = await target.boundingBox()
    if (!box) throw Error('The element has no box on screen')
    return { ...box, right: box.x + box.width, bottom: box.y + box.height }
}

// The zoom strip at the top of the map's frame.
const ZOOM_STRIP = 44

for (const viewport of [
    { width: 1280, height: 900 },
    { width: 1440, height: 900 }
]) {
    test.describe(`at ${viewport.width} × ${viewport.height}`, () => {
        test.use({ viewport })

        test('the action box spans the frame’s width, the track panels sit inside the frame, and the five railroad cards in a row under it', async ({
            page
        }) => {
            await openChicagoTurn(page)
            const frame = await boxOf(table(page).locator('.board-frame'))
            if (viewport.width === 1280) expect(frame.height).toBeGreaterThanOrEqual(520)

            const action = await boxOf(actionArea(page))
            expect(Math.abs(action.x - frame.x)).toBeLessThan(1)
            expect(Math.abs(action.right - frame.right)).toBeLessThan(1)

            // The decision track at the top left, under the zoom strip; the city tracks at the
            // bottom left; no tracks block anywhere else.
            const decisions = await boxOf(decisionPanel(page))
            expect(decisions.x).toBeGreaterThanOrEqual(frame.x)
            expect(decisions.x - frame.x).toBeLessThan(20)
            expect(decisions.y).toBeGreaterThanOrEqual(frame.y + ZOOM_STRIP)
            expect(decisions.y - frame.y).toBeLessThan(ZOOM_STRIP + 20)
            const industry = await boxOf(industryPanel(page))
            expect(industry.x - frame.x).toBeLessThan(20)
            expect(industry.bottom).toBeLessThanOrEqual(frame.bottom)
            expect(frame.bottom - industry.bottom).toBeLessThan(20)
            expect(industry.y).toBeGreaterThan(decisions.bottom)
            await expect(tracks(page)).toHaveCount(0)

            const cards = railroadCards(page)
            await expect(cards).toHaveCount(RAILROAD_ORDER.length)
            expect(
                await cards.evaluateAll((all) => all.map((card) => card.dataset.railroad))
            ).toEqual(RAILROAD_ORDER)
            const boxes = await Promise.all(
                RAILROAD_ORDER.map((_, index) => boxOf(cards.nth(index)))
            )
            for (const [index, box] of boxes.entries()) {
                expect(box.y).toBeGreaterThanOrEqual(frame.bottom)
                expect(Math.abs(box.y - boxes[0].y)).toBeLessThan(1)
                if (index > 0) expect(box.x).toBeGreaterThan(boxes[index - 1].right)
            }

            await expect(table(page).getByText('50+')).toHaveCount(0)
            await expectNoSidewaysScroll(page)
        })
    })
}

// The map's frame on a Decision turn at 900 px tall: the least height it takes and the least
// width a hex draws when the whole map is fitted in it.
const DECISION_FRAME = [
    { width: 1280, height: 550, hex: 50 },
    { width: 1880, height: 628, hex: 58 }
]

for (const figure of DECISION_FRAME) {
    test(`at ${figure.width} × 900 the map’s frame sits 8 px inside the play area and 8 px under the action box, at least ${figure.height} px tall, the map fitted at ${figure.hex} px a hex or more`, async ({
        page
    }) => {
        await page.setViewportSize({ width: figure.width, height: 900 })
        await openChicagoTurn(page)
        const frame = await boardFrameFigures(page)
        expect(frame.left).toBeCloseTo(8, 0)
        expect(frame.right).toBeCloseTo(8, 0)
        expect(frame.top).toBeCloseTo(8, 0)
        expect(frame.height).toBeGreaterThanOrEqual(figure.height)
        expect(frame.hex).toBeGreaterThanOrEqual(figure.hex)
        const action = await boxOf(actionArea(page))
        const board = await boxOf(table(page).locator('.board-frame'))
        expect(Math.abs(action.x - board.x)).toBeLessThan(1)
        expect(Math.abs(action.right - board.right)).toBeLessThan(1)
    })
}

test('the track panels read short labels with full names, the cube count as Development Cubes, and no General Dividends count', async ({
    page
}) => {
    await openChicagoTurn(page)
    const decisions = decisionPanel(page)
    for (const [name, short] of [
        ['Capitalization', 'Cap'],
        ['Development', 'Dev'],
        ['Expansion', 'Exp']
    ]) {
        const row = decisions.getByRole('group', { name, exact: true })
        await expect(row).toContainText(short)
        await expect(row).toContainText('End')
    }
    const cubes = await session(page, (s) => s.gameState.developmentCubesLeft())
    await expect(decisions).toContainText(new RegExp(`${cubes}\\s*Development Cubes`))
    await expect(decisions).not.toContainText('left')
    for (const city of ['Detroit', 'Wheeling', 'Pittsburgh']) {
        await expect(industryPanel(page).getByRole('group', { name: city })).toBeVisible()
    }
    await expect(table(page).locator('.game-column')).not.toContainText(/Dividends\s*\d/)
})

// A railroad card in the end column at the base: the band, two rows and the Held by row.
const BASE_PANE_CARD = 100

// The board frame on a Decision turn at 900 px tall with the railroad cards in a row under the map.
const FRAME_HEIGHT_WITH_CARDS_UNDER = 554

test.describe('at 1880 × 900', () => {
    test.use({ viewport: { width: 1880, height: 900 } })

    test('the five railroad cards stack in the end column under a Railroads heading, each holding a line of share circles that matches its shares, each shorter than before, and the frame grows into the room under the map', async ({
        page
    }) => {
        await openChicagoTurn(page)
        const end = table(page).locator('.end-column')
        const heading = end.getByRole('heading', { name: 'Railroads' })
        await expect(heading).toBeVisible()
        const cards = end.getByRole('region', { name: 'Railroads' }).locator('[data-railroad]')
        await expect(cards).toHaveCount(RAILROAD_ORDER.length)
        expect(await cards.evaluateAll((all) => all.map((card) => card.dataset.railroad))).toEqual(
            RAILROAD_ORDER
        )
        const title = await boxOf(heading)
        const boxes = await Promise.all(RAILROAD_ORDER.map((_, index) => boxOf(cards.nth(index))))
        for (const [index, box] of boxes.entries()) {
            expect(Math.abs(box.x - boxes[0].x)).toBeLessThan(1)
            expect(box.y).toBeGreaterThan(index > 0 ? boxes[index - 1].bottom : title.bottom)
            expect(box.height).toBeLessThan(BASE_PANE_CARD - 20)
        }
        await expectShareCircles(page, cards)

        // The heading reads like the turn line: cream Playfair, letterspaced capitals.
        const style = (target: Locator) =>
            target.evaluate((element) => {
                const computed = getComputedStyle(element)
                return [
                    computed.color,
                    computed.fontFamily,
                    computed.fontSize,
                    computed.letterSpacing,
                    computed.textTransform
                ]
            })
        expect(await style(heading)).toEqual(await style(table(page).locator('.header')))

        // No cards under the map, and the frame takes their room.
        await expect(table(page).locator('.game-column [data-railroad]')).toHaveCount(0)
        const frame = await boxOf(table(page).locator('.board-frame'))
        expect(frame.height).toBeGreaterThan(FRAME_HEIGHT_WITH_CARDS_UNDER + 60)
        await expectNoSidewaysScroll(page)
    })

    test('a seat holding two shares of a railroad shows two circles with its initial, then an open circle per unsold share, the line named once with the counts', async ({
        page
    }) => {
        await openScenario(page, 'Shared city')
        const cards = table(page)
            .locator('.end-column')
            .getByRole('region', { name: 'Railroads' })
            .locator('[data-railroad]')
        await expectTwoSharesOfOne(page, cards)
    })
})

// From 640 px, where the sidebar first sits beside the game column, the panels stay inside the
// frame. At 744 px nothing scrolls sideways.
test('at 744 × 1133 the track panels sit inside the map’s frame, nothing scrolling sideways', async ({
    page
}) => {
    await page.setViewportSize({ width: 744, height: 1133 })
    await openChicagoTurn(page)
    await expectPanelsInsideFrame(page)
    await expectNoSidewaysScroll(page)
})

// At exactly 640 px the platform's row is wider than the screen: the sidebar's 320 px, the game
// column's 320 px minimum and the row's padding come to 656 px, so the row scrolls sideways by
// 16 px, and where it rests is the platform's (a tap that scrolls its target into view can move
// it). What this title controls: the game column keeps to its 320 px, nothing in it is wider than
// the column, and the page itself does not scroll sideways.
test('at 640 × 900 the track panels sit inside the map’s frame, and the game column keeps to its 320 px with nothing in it wider than the column, the page not scrolling sideways', async ({
    page
}) => {
    await page.setViewportSize({ width: 640, height: 900 })
    await openChicagoTurn(page)
    await expectPanelsInsideFrame(page)
    const widths = await table(page)
        .locator('.game-column')
        .evaluate((column) => ({
            width: column.getBoundingClientRect().width,
            overflow: column.scrollWidth - column.clientWidth,
            page: document.documentElement.scrollWidth - document.documentElement.clientWidth
        }))
    expect(widths.width).toBeLessThanOrEqual(320.5)
    expect(widths.overflow).toBe(0)
    expect(widths.page).toBe(0)
})

async function expectPanelsInsideFrame(page: Page) {
    const frame = await boxOf(table(page).locator('.board-frame'))
    for (const panel of [decisionPanel(page), industryPanel(page)]) {
        const box = await boxOf(panel)
        expect(box.x).toBeGreaterThanOrEqual(frame.x)
        expect(box.right).toBeLessThanOrEqual(frame.right)
        expect(box.y).toBeGreaterThanOrEqual(frame.y)
        expect(box.bottom).toBeLessThanOrEqual(frame.bottom)
    }
}

test('below the pane’s width a railroad card under the map reads its Treasury, Income and Dividend, its shares left and its track, with no share circles', async ({
    page
}) => {
    await openChicagoTurn(page)
    const ledgers = await session(page, (s) =>
        s.gameState.railroads.map((railroad) => ({
            id: railroad.id,
            treasury: railroad.treasury
        }))
    )
    for (const ledger of ledgers) {
        const card = railroadCards(page).and(table(page).locator(`[data-railroad="${ledger.id}"]`))
        await expect(card.locator('.band')).toContainText(`Treasury $${ledger.treasury}`)
        await expect(card).toContainText(/Income \$\d+/)
        await expect(card).toContainText(/Dividend (\$\d+|—)/)
        await expect(card).toContainText(/Shares (\d+ left|All sold)/)
        await expect(card).toContainText(/Track\s*\d+/)
        await expect(card.locator('.mini')).toHaveCount(1)
    }
    await expect(railroadCards(page).locator('.shares')).toHaveCount(0)
})

// The cards that carry each edge, read from the row under the map.
async function cardMarks(page: Page) {
    return railroadCards(page).evaluateAll((all) => {
        const colour = (value: string) => {
            const probe = document.createElement('span')
            probe.style.color = value
            all[0]?.append(probe)
            const resolved = getComputedStyle(probe).color
            probe.remove()
            return resolved
        }
        const gold = colour('var(--wc-gold)')
        const ink = colour('var(--wc-ink)')
        return all.flatMap((card) => {
            const style = getComputedStyle(card)
            const edge =
                style.borderTopColor === gold
                    ? 'gold'
                    : style.borderTopColor === ink
                      ? 'ink'
                      : undefined
            return edge ? [`${card.dataset.railroad} ${style.borderTopStyle} ${edge}`] : []
        })
    })
}

test('choosing a share or a railroad edges the matching cards in solid gold, and the building railroad’s card is outlined dark', async ({
    page
}) => {
    await openChicagoTurn(page)

    await chooseDecision(page, 'Capitalization')
    const offered = await session(page, (s) => s.shareOffers.map((offer) => offer.railroadId))
    expect(offered.length).toBeGreaterThan(0)
    expect(await cardMarks(page)).toEqual(offered.map((railroadId) => `${railroadId} solid gold`))

    await press(page, table(page).getByRole('button', { name: 'Undo', exact: true }))
    await chooseDecision(page, 'Expansion')
    const held = await session(page, (s) => s.expandChoices.map((choice) => choice.railroadId))
    expect(held.length).toBeGreaterThan(0)
    expect(await cardMarks(page)).toEqual(held.map((railroadId) => `${railroadId} solid gold`))

    await press(page, actionArea(page).locator('button.railroad').first())
    const building = await session(page, (s) => s.expansion?.railroadId)
    expect(await cardMarks(page)).toEqual([`${building} solid ink`])
})
