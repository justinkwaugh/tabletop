import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    actionArea,
    boardFrameFigures,
    chooseDecision,
    expectMapAtRest,
    expectShareCircles,
    expectTwoSharesOfOne,
    expectNoSidewaysScroll,
    failOnPageErrors,
    hexWidth,
    map,
    openChicagoTurn,
    openScenario,
    press,
    restingHexWidth,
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

function actionsPanel(page: Page) {
    return tracks(page).getByRole('group', { name: 'Actions', exact: true })
}

function developmentPanel(page: Page) {
    return tracks(page).getByRole('group', { name: 'Development', exact: true })
}

async function boxOf(target: Locator) {
    const box = await target.boundingBox()
    if (!box) throw Error('The element has no box on screen')
    return { ...box, right: box.x + box.width, bottom: box.y + box.height }
}

// The colour a token resolves to on the page, as getComputedStyle reports colours.
function resolved(page: Page, token: string): Promise<string> {
    return table(page).evaluate((root, name) => {
        const probe = document.createElement('span')
        probe.style.color = `var(${name})`
        root.append(probe)
        const colour = getComputedStyle(probe).color
        probe.remove()
        return colour
    }, token)
}

for (const viewport of [
    { width: 1280, height: 900 },
    { width: 1440, height: 900 }
]) {
    test.describe(`at ${viewport.width} × ${viewport.height}`, () => {
        test.use({ viewport })

        test('the game column holds the turn header, the tracks, the action box once it has something to ask, the map’s frame and the five railroad cards in a row under it', async ({
            page
        }) => {
            await openChicagoTurn(page)
            const header = await boxOf(table(page).locator('.header'))
            const strip = await boxOf(tracks(page))
            const frame = await boxOf(table(page).locator('.board-frame'))
            expect(strip.y).toBeGreaterThanOrEqual(header.bottom)
            expect(frame.y).toBeGreaterThan(strip.bottom)
            // The tracks in line with the map's frame.
            expect(Math.abs(strip.x - frame.x)).toBeLessThan(1)
            expect(Math.abs(strip.right - frame.right)).toBeLessThan(1)
            // Picking a Decision: no action box.
            await expect(table(page).locator('.action-area')).toHaveCount(0)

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
            await expectNoSidewaysScroll(page)

            // A staged Decision: its prompt in the action box between the tracks and the map,
            // spanning the frame's width.
            await chooseDecision(page, 'Development')
            const action = await boxOf(actionArea(page))
            const under = await boxOf(table(page).locator('.board-frame'))
            expect(action.y).toBeGreaterThan(strip.bottom)
            expect(under.y).toBeGreaterThan(action.bottom)
            expect(Math.abs(action.x - under.x)).toBeLessThan(1)
            expect(Math.abs(action.right - under.right)).toBeLessThan(1)
            await expectNoSidewaysScroll(page)
        })
    })
}

// The tracks strip as laid out: whether its two panels sit side by side, and every tile whose
// name and value do not fit it whole.
function stripLayout(page: Page) {
    return tracks(page).evaluate((strip) => {
        const [actions, development] = [...strip.querySelectorAll(':scope > .group')].map((group) =>
            group.getBoundingClientRect()
        )
        const cut = [...strip.querySelectorAll('.tile')].flatMap((tile) => {
            const head = tile.querySelector('.head')
            const name = tile.querySelector('.name')
            const tooNarrow =
                (head && head.scrollWidth > head.clientWidth + 0.5) ||
                (name && name.scrollWidth > name.clientWidth + 0.5)
            return tooNarrow ? [tile.textContent?.trim() ?? '?'] : []
        })
        return {
            width: strip.getBoundingClientRect().width,
            sideBySide: !!actions && !!development && Math.abs(actions.top - development.top) < 1,
            stacked: !!actions && !!development && development.top >= actions.bottom,
            cut
        }
    })
}

for (const width of [1280, 1880, 2400]) {
    test(`at ${width} × 900 the tracks strip holds the Actions and the Development, side by side from a 1060 px strip and stacked below it, no tile cut short`, async ({
        page
    }) => {
        await page.setViewportSize({ width, height: 900 })
        await openChicagoTurn(page)
        const laid = await stripLayout(page)
        expect(laid.cut).toEqual([])
        if (laid.width >= 1060) expect(laid.sideBySide).toBe(true)
        else expect(laid.stacked).toBe(true)
        if (width === 1280) expect(laid.stacked).toBe(true)
        if (width === 2400) expect(laid.sideBySide).toBe(true)
        // The three Decisions in one row, the cities and the cubes in one row.
        for (const panel of [actionsPanel(page), developmentPanel(page)]) {
            const tops = await panel
                .locator(':scope > .tile')
                .evaluateAll((tiles) => tiles.map((tile) => tile.getBoundingClientRect().top))
            for (const top of tops) expect(Math.abs(top - (tops[0] ?? 0))).toBeLessThan(1)
        }
        await expect(table(page).locator('.game-column')).not.toContainText(/Dividends\s*\d/)
    })
}

test('the Development panel shows each industrial city over its values with its value filled, and the cubes left over a purple bar, on the frame’s darker cream', async ({
    page
}) => {
    await openChicagoTurn(page)
    const state = await session(page, (s) => ({
        industry: s.gameState.industry,
        cubes: s.gameState.developmentCubesLeft()
    }))
    const [tan, frameCream, purple] = await Promise.all(
        ['--wc-tan', '--wc-board-frame', '--wc-development'].map((token) => resolved(page, token))
    )
    const panel = developmentPanel(page)
    for (const [key, name] of [
        ['detroit', 'Detroit'],
        ['wheeling', 'Wheeling'],
        ['pittsburgh', 'Pittsburgh']
    ] as const) {
        const tile = panel.getByRole('group', { name: new RegExp(`^${name}, \\d+$`) })
        await expect(tile.locator('.name')).toHaveText(name)
        const cells = await tile.locator('.tick').evaluateAll((ticks) =>
            ticks.map((tick) => ({
                value: tick.textContent?.trim() ?? '',
                fill: getComputedStyle(tick).backgroundColor
            }))
        )
        const at = state.industry[key]
        const filled = cells.flatMap((cell, index) => (cell.fill === tan ? [index] : []))
        expect(filled).toEqual([at])
        await expect(tile).toHaveAccessibleName(`${name}, ${cells[at]?.value}`)
        // Equal cells, and no separate number beside them.
        const widths = await tile
            .locator('.tick')
            .evaluateAll((ticks) => ticks.map((tick) => tick.getBoundingClientRect().width))
        for (const cell of widths) expect(Math.abs(cell - (widths[0] ?? 0))).toBeLessThan(1)
        await expect(tile.locator('.value')).toHaveCount(0)
        expect(await tile.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
            frameCream
        )
    }
    const cubes = panel.getByRole('group', { name: `${state.cubes} development cubes left` })
    await expect(cubes.locator('.name')).toHaveText('Cubes')
    await expect(cubes.locator('.value')).toHaveText(`${state.cubes}/20`)
    const bar = await cubes.evaluate((element) => {
        const meter = element.querySelector('.supply')?.getBoundingClientRect()
        const fill = element.querySelector('.supply .fill')
        return {
            share: fill && meter ? fill.getBoundingClientRect().width / meter.width : 0,
            colour: fill ? getComputedStyle(fill).backgroundColor : ''
        }
    })
    expect(bar.share).toBeCloseTo(state.cubes / 20, 2)
    expect(bar.colour).toBe(purple)
})

test('at 1280 × 900 the map’s frame sits 8 px in from the play area’s sides and 8 px under the tracks, the map fitted in it, and takes the height left above the cards', async ({
    page
}) => {
    await openChicagoTurn(page)
    const frame = await boardFrameFigures(page)
    expect(frame.left).toBeCloseTo(8, 0)
    expect(frame.right).toBeCloseTo(8, 0)
    expect(frame.top).toBeCloseTo(8, 0)
    expect(frame.hex).toBeCloseTo(await restingHexWidth(page), 0)
    // Nothing left to scroll: the frame took the room above the cards.
    const play = await table(page)
        .locator('.play')
        .evaluate((element) => element.scrollHeight - element.clientHeight)
    expect(play).toBeLessThanOrEqual(1)
    const board = await boxOf(table(page).locator('.board-frame'))
    const cards = await boxOf(railroadCards(page).first())
    expect(cards.y - board.bottom).toBeCloseTo(8, 0)
})

test('in a tall window the map’s frame is never taller than the map fitted to its width, the cards right under the map and the room left under them', async ({
    page
}) => {
    await page.setViewportSize({ width: 1280, height: 1500 })
    await openChicagoTurn(page)
    await expectMapAtRest(page)
    const frame = await boxOf(table(page).locator('.board-frame'))
    const board = await boxOf(map(page))
    // The map fitted to the frame's width, filling it top to bottom.
    expect(board.width).toBeCloseTo(frame.width, 0)
    expect(frame.height).toBeCloseTo(board.height, 0)
    expect(await hexWidth(page)).toBeCloseTo(await restingHexWidth(page), 0)
    const cards = await boxOf(railroadCards(page).first())
    expect(cards.y - frame.bottom).toBeCloseTo(8, 0)
    const play = await boxOf(table(page).locator('.play'))
    expect(play.bottom - cards.bottom).toBeGreaterThan(100)
})

test.describe('at 1880 × 900', () => {
    test.use({ viewport: { width: 1880, height: 900 } })

    test('the five railroad cards stack in the end column under a Railroads heading, each with Treasury in its band, three figures and a line of share circles that matches its shares', async ({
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
        }
        await expectShareCircles(page, cards)

        const ledgers = await session(page, (s) =>
            s.gameState.railroads.map((railroad) => ({
                id: railroad.id,
                open: s.gameState.isOpen(railroad.id),
                treasury: railroad.treasury
            }))
        )
        for (const ledger of ledgers.filter((each) => each.open)) {
            const card = cards.and(page.locator(`[data-railroad="${ledger.id}"]`))
            await expect(card.locator('.band')).toContainText(`Treasury $${ledger.treasury}`)
            await expect(card.locator('.stats .label')).toHaveText(['Income', 'Dividend', 'Track'])
            await expect(card.locator('.stats .mini')).toHaveCount(1)
        }

        // The heading reads like the turn line: cream Inter, the same size and weight.
        const style = (target: Locator) =>
            target.evaluate((element) => {
                const computed = getComputedStyle(element)
                return [
                    computed.color,
                    computed.fontFamily,
                    computed.fontSize,
                    computed.fontWeight,
                    computed.letterSpacing,
                    computed.textTransform
                ]
            })
        expect(await style(heading)).toEqual(await style(table(page).locator('.header')))

        // No cards under the map.
        await expect(table(page).locator('.game-column [data-railroad]')).toHaveCount(0)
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

// From 640 px, where the sidebar first sits beside the game column, the tracks stay in the
// column. At 744 px nothing scrolls sideways.
test('at 744 × 1133 the tracks sit inside the game column over the map’s frame, nothing scrolling sideways', async ({
    page
}) => {
    await page.setViewportSize({ width: 744, height: 1133 })
    await openChicagoTurn(page)
    await expectTracksOverFrame(page)
    expect((await stripLayout(page)).cut).toEqual([])
    await expectNoSidewaysScroll(page)
})

// At exactly 640 px the platform's row is wider than the screen: the sidebar's 320 px, the game
// column's 320 px minimum and the row's padding come to 656 px, so the row scrolls sideways by
// 16 px, and where it rests is the platform's (a tap that scrolls its target into view can move
// it). What this title controls: the game column keeps to its 320 px, nothing in it is wider than
// the column, and the page itself does not scroll sideways.
test('at 640 × 900 the tracks sit inside the game column over the map’s frame, and the game column keeps to its 320 px with nothing in it wider than the column, the page not scrolling sideways', async ({
    page
}) => {
    await page.setViewportSize({ width: 640, height: 900 })
    await openChicagoTurn(page)
    await expectTracksOverFrame(page)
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

// The tracks strip as wide as the map's frame and above it, inside the game column.
async function expectTracksOverFrame(page: Page) {
    const frame = await boxOf(table(page).locator('.board-frame'))
    const column = await boxOf(table(page).locator('.game-column'))
    const strip = await boxOf(tracks(page))
    expect(Math.abs(strip.x - frame.x)).toBeLessThan(1)
    expect(Math.abs(strip.right - frame.right)).toBeLessThan(1)
    expect(strip.bottom).toBeLessThanOrEqual(frame.y)
    expect(strip.x).toBeGreaterThanOrEqual(column.x)
    expect(strip.right).toBeLessThanOrEqual(column.right)
}

test('below the pane’s width a railroad card under the map carries “$treasury / track” and a locomotive in its band, then Income, Dividend and Shares in three centred columns', async ({
    page
}) => {
    await openChicagoTurn(page)
    const ledgers = await session(page, (s) =>
        s.gameState.railroads.map((railroad) => ({
            id: railroad.id,
            open: s.gameState.isOpen(railroad.id),
            treasury: railroad.treasury
        }))
    )
    for (const ledger of ledgers) {
        const card = railroadCards(page).and(table(page).locator(`[data-railroad="${ledger.id}"]`))
        const purse = card
            .locator('.band')
            .getByRole('img', { name: /^Treasury \$\d+, \d+ track left$/ })
        await expect(purse).toHaveAccessibleName(new RegExp(`^Treasury \\$${ledger.treasury}, `))
        await expect(card.locator('.band')).toContainText(
            new RegExp(`\\$${ledger.treasury}\\s*/\\s*\\d+`)
        )
        await expect(purse.locator('svg')).toHaveCount(1)
        if (!ledger.open) {
            await expect(card).toContainText('Not open')
            continue
        }
        const stats = card.locator('.stats .stat')
        await expect(stats.locator('.label')).toHaveText(['Income', 'Dividend', 'Shares'])
        await expect(stats.nth(0).locator('b')).toHaveText(/^\$\d+$/)
        await expect(stats.nth(1).locator('b')).toHaveText(/^(\$\d+|—)$/)
        await expect(stats.nth(2).locator('b')).toHaveText(/^(\d+ left|All sold)$/)
        // Three columns, each centred.
        const columns = await stats.evaluateAll((all) =>
            all.map((stat) => {
                const box = stat.getBoundingClientRect()
                const label = stat.querySelector('.label')?.getBoundingClientRect()
                return {
                    left: box.left,
                    centred: label
                        ? Math.abs(label.left + label.width / 2 - (box.left + box.width / 2)) < 1
                        : false
                }
            })
        )
        expect(columns.map((column) => column.centred)).toEqual([true, true, true])
        expect(columns[1].left).toBeGreaterThan(columns[0].left)
        expect(columns[2].left).toBeGreaterThan(columns[1].left)
    }
    await expect(railroadCards(page).locator('.shares')).toHaveCount(0)
})

// The cards drawn framed: a frame in the railroad's own colour over the card and a cream ring
// round it, read from the row under the map.
async function framedCards(page: Page) {
    const cream = await resolved(page, '--wc-on-table')
    return railroadCards(page).evaluateAll((all, ring) => {
        const colour = (value: string, host: Element) => {
            const probe = document.createElement('span')
            probe.style.color = value
            host.append(probe)
            const resolvedColour = getComputedStyle(probe).color
            probe.remove()
            return resolvedColour
        }
        return all.flatMap((card) => {
            const style = getComputedStyle(card)
            const frame = getComputedStyle(card, '::after')
            const rail = colour(style.getPropertyValue('--rail').trim(), card)
            const framed =
                frame.content !== 'none' &&
                frame.borderTopStyle === 'solid' &&
                frame.borderTopColor === rail &&
                style.outlineStyle === 'solid' &&
                style.outlineColor === ring
            return framed && card instanceof HTMLElement ? [card.dataset.railroad ?? '?'] : []
        })
    }, cream)
}

test('choosing a share or a railroad frames the matching cards in their own colours with a cream ring, and the building railroad’s card stays framed', async ({
    page
}) => {
    await openChicagoTurn(page)
    expect(await framedCards(page)).toEqual([])

    await chooseDecision(page, 'Capitalization')
    const offered = await session(page, (s) => s.shareOffers.map((offer) => offer.railroadId))
    expect(offered.length).toBeGreaterThan(0)
    expect(await framedCards(page)).toEqual(offered)

    await chooseDecision(page, 'Expansion')
    const held = await session(page, (s) => s.expandChoices.map((choice) => choice.railroadId))
    expect(held.length).toBeGreaterThan(0)
    expect(await framedCards(page)).toEqual(held)

    await press(page, actionArea(page).locator('button.railroad').first())
    const building = await session(page, (s) => s.expansion?.railroadId)
    expect(await framedCards(page)).toEqual([building])
})
