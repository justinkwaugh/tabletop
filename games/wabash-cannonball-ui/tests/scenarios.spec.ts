import { expect, test, type Page } from '@playwright/test'
import { isPayGeneralDividends } from '@tabletop/wabash-cannonball'
import {
    SCENARIOS,
    actionArea,
    chooseDecision,
    continueButton,
    decisionButton,
    expectLastDividendTickets,
    expectNoAnimation,
    expectNoRulesText,
    failOnPageErrors,
    header,
    map,
    expectMapStill,
    openScenario,
    picksInFrame,
    press,
    session,
    table
} from './table.js'

failOnPageErrors()

// Every scenario loads in the harness, with no rules text and nothing moving.
for (const scenario of SCENARIOS) {
    test(`${scenario} loads in the harness, with no rules text and no animation`, async ({
        page
    }) => {
        await openScenario(page, scenario)
        await expect(map(page)).toHaveCount(1)
        await expectNoRulesText(page)
        await expectNoAnimation(page)
    })
}

test('the opening auction names the PRR in its band and offers a bidder Pass', async ({ page }) => {
    await openScenario(page, 'Opening auction')
    await expect(actionArea(page)).toContainText('Initial auction')
    await expect(actionArea(page).locator('.band')).toContainText('PRR')
    await expect(actionArea(page).getByRole('button', { name: 'Pass', exact: true })).toBeVisible()
})

test('the shared city draws four railroads’ cubes in one hex', async ({ page }) => {
    await openScenario(page, 'Shared city')
    const most = await session(page, (s) => {
        const counts = new Map<string, number>()
        for (const railroad of s.gameState.railroads) {
            for (const hexId of railroad.track) counts.set(hexId, (counts.get(hexId) ?? 0) + 1)
        }
        return Math.max(...counts.values())
    })
    expect(most).toBeGreaterThanOrEqual(4)
    await expect(header(page)).toContainText('Pick an Action')
})

test('with five shares to offer, Capitalization offers a share of every railroad, the Wabash among them, and Offer no share', async ({
    page
}) => {
    await openScenario(page, 'Five shares to offer')
    await expect(header(page)).toContainText('Pick an Action')
    await chooseDecision(page, 'Capitalization')
    const railroads = await session(page, (s) => s.gameState.railroads.map((r) => r.id))
    expect(railroads).toHaveLength(5)
    expect(await session(page, (s) => s.shareOffers.map((offer) => offer.railroadId))).toEqual(
        railroads
    )
    await expect(actionArea(page).locator('button.offer')).toHaveCount(5)
    await expect(actionArea(page).locator('button.offer').last()).toContainText('Wabash')
    await expect(actionArea(page).getByRole('button', { name: 'Offer no share' })).toBeVisible()
})

test('with five railroads to build, Expansion offers every railroad, the Wabash among them, and Build nothing', async ({
    page
}) => {
    await openScenario(page, 'Five railroads to build')
    await expect(header(page)).toContainText('Pick an Action')
    await chooseDecision(page, 'Expansion')
    const railroads = await session(page, (s) => s.gameState.railroads.map((r) => r.id))
    expect(railroads).toHaveLength(5)
    expect(await session(page, (s) => s.expandChoices.map((choice) => choice.railroadId))).toEqual(
        railroads
    )
    await expect(actionArea(page).locator('button.railroad')).toHaveCount(5)
    await expect(actionArea(page).locator('button.railroad').last()).toContainText('Wabash')
    await expect(actionArea(page).getByRole('button', { name: 'Build nothing' })).toBeVisible()
})

// The colour most of a screenshot shows, as #rrggbb, read back through a canvas on the page.
async function commonestColour(page: Page, png: Buffer): Promise<string> {
    const counts = await colourCounts(page, png)
    return Object.entries(counts).reduce(
        (best, entry) => (entry[1] > best[1] ? entry : best),
        ['', 0]
    )[0]
}

// How many pixels of a screenshot show each colour, by #rrggbb, read back through a canvas.
function colourCounts(page: Page, png: Buffer): Promise<Record<string, number>> {
    return page.evaluate(async (data) => {
        const image = new Image()
        image.src = `data:image/png;base64,${data}`
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const context = canvas.getContext('2d')
        if (!context) throw new Error('No canvas to read the screenshot')
        context.drawImage(image, 0, 0)
        const pixels = context.getImageData(0, 0, image.width, image.height).data
        const counts = new Map<string, number>()
        for (let i = 0; i < pixels.length; i += 4) {
            const colour = `#${[pixels[i], pixels[i + 1], pixels[i + 2]]
                .map((channel) => channel.toString(16).padStart(2, '0'))
                .join('')}`
            counts.set(colour, (counts.get(colour) ?? 0) + 1)
        }
        return Object.fromEntries(counts)
    }, png.toString('base64'))
}

// The colour drawn at a point of a hex's ground, clear of its pips, value row and cubes:
// between the pips and the value row, left of both, well inside a city's cream centre. Read from
// a screenshot of that one pixel.
async function groundColour(page: Page, hexId: string): Promise<string> {
    const point = await map(page).evaluate((svg, id) => {
        const hex = svg.querySelector(`.map-layer polygon[data-hex="${id}"]`)
        if (!(svg instanceof SVGSVGElement) || !(hex instanceof SVGPolygonElement)) return null
        const corners = [...hex.points]
        const centre = {
            x: corners.reduce((sum, corner) => sum + corner.x, 0) / corners.length,
            y: corners.reduce((sum, corner) => sum + corner.y, 0) / corners.length
        }
        const matrix = hex.getScreenCTM()
        if (!matrix) return null
        const point = new DOMPoint(centre.x - 12, centre.y - 16).matrixTransform(matrix)
        return { x: point.x, y: point.y }
    }, hexId)
    if (!point) throw Error(`No hex ${hexId}`)
    const shot = await page.screenshot({ clip: { x: point.x, y: point.y, width: 1, height: 1 } })
    return commonestColour(page, shot)
}

function channels(colour: string): number[] {
    return [1, 3, 5].map((index) => Number.parseInt(colour.slice(index, index + 2), 16))
}

test('a development pick keeps its own colours, and a hex that is not a pick is dimmed beneath its marks', async ({
    page
}) => {
    await openScenario(page, 'Shared city')
    await chooseDecision(page, 'Development')
    await expect(actionArea(page)).toContainText('Choose a hex to develop')
    const picks = await session(page, (s) => s.picks)
    // The zoom to the picks done and the map still, so a pixel read lands where it was aimed.
    await expect.poll(() => picksInFrame(page)).toEqual(picks)
    await expectMapStill(page)
    // Two unnamed cities, one a pick and one not, each with its development mark.
    const cities = await map(page)
        .locator('.map-layer polygon[data-hex][fill="var(--wc-cream)"][stroke="none"]')
        .evaluateAll((hexes) => hexes.map((hex) => hex.getAttribute('data-hex') ?? ''))
    const picked = cities.find((hexId) => picks.includes(hexId))
    const other = cities.find((hexId) => !picks.includes(hexId))
    if (!picked || !other) throw Error('The scenario needs a city on each side')
    // A city's cream centre (--wc-cream) and a mark's cream panel fill (--wc-panel).
    expect(await groundColour(page, picked)).toBe('#f9eed1')
    const dimmed = channels(await groundColour(page, other))
    for (const [index, cream] of channels('#f9eed1').entries()) {
        expect(cream - (dimmed[index] ?? 255)).toBeGreaterThan(40)
    }
    // Every development mark keeps its own panel fill: the layer lies beneath the marks. Read
    // on the first and last marks wholly inside the frame: a mark is a few pixels wide there, its
    // dashes' gaps showing the dimmed ground, so its fill is read as panel pixels, which a mark
    // under the layer would have none of.
    const marks = map(page).locator('.map-layer rect[data-mark="Development"]')
    const inFrame = await marks.evaluateAll((rects) => {
        const frame = rects[0]?.closest('.board-frame')?.getBoundingClientRect()
        return rects.flatMap((rect, index) => {
            const box = rect.getBoundingClientRect()
            const inside =
                !!frame &&
                box.left >= frame.left &&
                box.right <= frame.right &&
                box.top >= frame.top &&
                box.bottom <= frame.bottom
            return inside ? [index] : []
        })
    })
    expect(inFrame.length).toBeGreaterThan(1)
    for (const index of [inFrame[0] ?? 0, inFrame.at(-1) ?? 0]) {
        const counts = await colourCounts(page, await marks.nth(index).screenshot())
        expect(counts['#f4ecd6'] ?? 0).toBeGreaterThanOrEqual(4)
    }
})

test('General Dividends show as a payout in the action box and stay in History, numbered', async ({
    page
}) => {
    await openScenario(page, 'General dividends')
    await expect(actionArea(page).locator('.dividends')).toHaveCount(1)
    await table(page).getByRole('tab', { name: 'History' }).click()
    await expect(table(page).locator('.history')).toContainText(/Detroit to \d+/)
    await expect(
        table(page).getByRole('button', { name: /^Show General Dividends \d+$/ })
    ).not.toHaveCount(0)
})

// The payout panel against the payout it shows: its title, each railroad's rate a share (those
// that paid), a row per player paid with each railroad's part and the total, the markers' note.
async function expectPayoutPanel(page: Page) {
    const action = await session(page, (s) => s.pendingDividends)
    if (!isPayGeneralDividends(action) || !action.metadata) {
        throw Error('No General Dividends to show')
    }
    const { cycle, rates, payouts, detroitStep } = action.metadata
    const totals = new Map<string, number>()
    for (const payout of payouts) {
        totals.set(payout.playerId, (totals.get(payout.playerId) ?? 0) + payout.amount)
    }
    const names = await session(page, (s) =>
        Object.fromEntries(
            s.gameState.players.map((player) => [player.playerId, s.getPlayerName(player.playerId)])
        )
    )
    const paid = {
        cycle,
        rates: rates.filter((rate) => rate.perShare > 0).map((rate) => rate.perShare),
        players: [...totals].map(([playerId, total]) => ({ name: names[playerId], total })),
        detroit: detroitStep?.to
    }
    const panel = actionArea(page).getByRole('region', { name: `General Dividends ${paid.cycle}` })
    await expect(panel).toBeVisible()
    await expect(panel.locator('.title')).toHaveText(`General Dividends ${paid.cycle}`)
    await expect(panel.getByRole('list', { name: 'Paid a share' }).locator('li')).toHaveText(
        paid.rates.map((rate) => new RegExp(`\\$${rate}\\s*a share`))
    )
    await expect(panel.locator('.payouts > li')).toHaveText(
        paid.players.map((player) => new RegExp(`^${player.name}.*\\+\\$${player.total}$`))
    )
    await expect(panel.locator('.notes')).toHaveText(
        `Markers back to Start · Detroit to ${paid.detroit}`
    )
    await expect(continueButton(page)).toBeEnabled()
}

test('General Dividends show a payout panel with each rate a share, each player’s payout and total, and Continue, which sends nothing', async ({
    page
}) => {
    await openScenario(page, 'General dividends')
    await expect(header(page)).toContainText('Pick an Action')
    await expectPayoutPanel(page)
    const before = await session(page, (s) => s.actions.length)

    await press(page, continueButton(page))
    await expect(table(page).locator('.action-area')).toHaveCount(0)
    await expect(header(page)).toContainText('Pick an Action')
    expect(await session(page, (s) => s.actions.length)).toBe(before)
    expect(await session(page, (s) => s.pendingDividends === undefined)).toBe(true)
})

// A system action's id comes from the game state's seeded generator, which Undo takes back with
// the state, so the payout played again can carry the id of the one continued from; an Undo back
// past it makes the session forget it.
test('a payout continued from shows again when the action that paid it is undone and played again', async ({
    page
}) => {
    await openScenario(page, 'General dividends')
    const paidBy = await session(page, (s) => s.pendingDividends?.id)
    await press(page, continueButton(page))
    await expect(table(page).locator('.action-area')).toHaveCount(0)

    // Undo takes back the last track, which ended the Expansion and paid the dividends.
    await press(page, table(page).getByRole('button', { name: 'Undo', exact: true }))
    await expect(actionArea(page)).toContainText('End expansion')
    await expect(actionArea(page).locator('.dividends')).toHaveCount(0)
    // Played again: the same track, the C&O's last, which ends the Expansion and pays again.
    expect(await session(page, (s) => s.picks)).toContain('c11r09')
    await press(page, map(page).locator('g.pick[data-hex="c11r09"]'))

    // The payout shows again, whether or not the seeded generator gave it the same id.
    await expect.poll(() => session(page, (s) => s.pendingDividends?.id ?? 'none')).not.toBe('none')
    expect(paidBy).toBeDefined()
    await expectPayoutPanel(page)
})

test('pressing a Decision while a payout shows continues from it and stages the Decision', async ({
    page
}) => {
    await openScenario(page, 'General dividends')
    await expect(actionArea(page).locator('.dividends')).toBeVisible()
    await press(page, decisionButton(page, 'Development'))
    expect(await session(page, (s) => s.stagedDecision)).toBe('Development')
    await expect(actionArea(page).locator('.dividends')).toHaveCount(0)
    await expect(actionArea(page)).toContainText('Choose a hex to develop')
    // Undo pops the stage; the payout stays continued from.
    await press(page, table(page).getByRole('button', { name: 'Undo', exact: true }))
    await expect(header(page)).toContainText('Pick an Action')
    await expect(table(page).locator('.action-area')).toHaveCount(0)
})

for (const scenario of SCENARIOS.filter((name) => name.startsWith('Game end'))) {
    test(`${scenario} names the winner, ranks every player and shows the last dividends on each ticket`, async ({
        page
    }) => {
        await openScenario(page, scenario)
        await expect(header(page)).toHaveText(/End of game/i)
        await expect(actionArea(page).locator('h2')).toHaveText(/ wins$| share the win$/)
        await expect(
            actionArea(page).getByRole('list', { name: 'Final cash' }).locator('li')
        ).toHaveCount(4)
        await expect(table(page).getByText('Final cash').first()).toBeVisible()
        await expectLastDividendTickets(page)
    })
}

// The colour a token resolves to on the page, as getComputedStyle reports colours.
function resolvedColours(page: Page, tokens: readonly string[]): Promise<string[]> {
    return page.evaluate((names) => {
        const root = document.querySelector('[data-game-ui="wabash-cannonball"]') ?? document.body
        return names.map((name) => {
            const probe = document.createElement('span')
            probe.style.color = `var(${name})`
            root.append(probe)
            const resolved = getComputedStyle(probe).color
            probe.remove()
            return resolved
        })
    }, tokens)
}

// What development gives is a hollow square with a dashed purple outline; a development cube on a
// developed hex stays filled purple. The map key's Development swatch is the dashed square.
test('an undeveloped hex shows a dashed development mark, a developed hex a filled development cube, and the key the dashed mark', async ({
    page
}) => {
    await openScenario(page, 'Game end track built')
    const [panel, purple] = await resolvedColours(page, ['--wc-panel', '--wc-development'])
    const looks = (selector: string) =>
        map(page)
            .locator(selector)
            .evaluateAll(
                (rects, [panelColour, purpleColour]) => [
                    ...new Set(
                        rects.map((rect) => {
                            const style = getComputedStyle(rect)
                            const name = (colour: string) =>
                                colour === panelColour
                                    ? 'panel'
                                    : colour === purpleColour
                                      ? 'purple'
                                      : colour
                            const dashed = style.strokeDasharray === 'none' ? 'solid' : 'dashed'
                            return `${name(style.fill)} ${name(style.stroke)} ${dashed}`
                        })
                    )
                ],
                [panel, purple]
            )
    expect(await looks('.map-layer rect[data-mark="Development"]')).toEqual(['panel purple dashed'])
    expect(await looks('.map-layer rect[data-mark="Developed"]')).toEqual(['purple purple solid'])
    expect(await looks('.map-key rect[data-mark="Development"]')).toEqual(['panel purple dashed'])
    // A city's mark carries its figure in purple; a developed cube's figure is white on purple.
    await expect(
        map(page).locator('.map-layer rect[data-mark="Development"] + text').first()
    ).toHaveAttribute('fill', 'var(--wc-development)')
    await expect(
        map(page).locator('.map-layer rect[data-mark="Developed"] + text').first()
    ).toHaveAttribute('fill', 'var(--wc-on-development)')
})
