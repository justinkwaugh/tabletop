import { expect, test, type Page } from '@playwright/test'
import {
    actionArea,
    failOnPageErrors,
    holdNextSave,
    map,
    openScenario,
    releaseSave,
    session,
    settle,
    table
} from './table.js'

// The railroads in the platform's right pane: from 1600 px wide and on a phone the six railroad
// cards stand in the end column and the ledger table leaves the game column; between the two the
// ledger table stays under the map.

failOnPageErrors()

function pane(page: Page) {
    return table(page).locator('.end-column .railroad-pane')
}

function cards(page: Page) {
    return pane(page).locator('.railroad-card')
}

function card(page: Page, railroadId: string) {
    return cards(page).filter({
        has: page.locator('.short', { hasText: new RegExp(`^${railroadId}$`) })
    })
}

function ledgerTable(page: Page) {
    return table(page).locator('.railroads')
}

function desktopOnly() {
    test.skip(test.info().project.name === 'phone', 'A desktop width')
}

function phoneOnly() {
    test.skip(test.info().project.name !== 'phone', 'The phone')
}

// Whether the whole map is drawn inside its frame, nothing cut off at any side.
async function wholeMapShown(page: Page) {
    return map(page).evaluate((svg) => {
        const frame = svg.closest('.board-frame')?.getBoundingClientRect()
        const drawn = svg.getBoundingClientRect()
        if (!frame) return false
        return (
            drawn.left >= frame.left - 1 &&
            drawn.right <= frame.right + 1 &&
            drawn.top >= frame.top - 1 &&
            drawn.bottom <= frame.bottom + 1
        )
    })
}

for (const width of [1600, 1880]) {
    test(`Pane: at ${width} px the railroads stand in the right pane, the ledger table leaves and the whole map fits`, async ({
        page
    }) => {
        desktopOnly()
        await page.setViewportSize({ width, height: 900 })
        await openScenario(page, 'Build targets')
        await expect(cards(page)).toHaveCount(6)
        await expect(ledgerTable(page)).toHaveCount(0)
        await expect(pane(page).getByRole('heading', { name: 'Railroads' })).toBeVisible()
        await expect.poll(() => wholeMapShown(page)).toBe(true)
        // Every card fits the pane at 900 px tall in the five-seat build.
        const overflow = await pane(page).evaluate((node) => node.scrollHeight - node.clientHeight)
        expect(overflow).toBeLessThanOrEqual(0)
        await page.screenshot({ path: test.info().outputPath(`pane-${width}.png`) })
    })
}

test('Pane: below 1600 px the ledger table stays under the map, with no pane', async ({ page }) => {
    desktopOnly()
    for (const width of [1280, 1599]) {
        await page.setViewportSize({ width, height: 900 })
        await openScenario(page, 'Build targets')
        await expect(table(page).locator('.end-column')).toHaveCount(0)
        await expect(ledgerTable(page)).toHaveCount(1)
        await expect(ledgerTable(page).locator('.ledger')).toHaveCount(6)
    }
    // The breakpoint: at 1599 the map would not fit whole beside a pane; at 1600 it does.
    await page.setViewportSize({ width: 1600, height: 900 })
    await expect(cards(page)).toHaveCount(6)
    await expect(ledgerTable(page)).toHaveCount(0)
    await expect.poll(() => wholeMapShown(page)).toBe(true)
})

test('Pane: on a phone the railroads are in the right pane only, a swipe past the game column', async ({
    page
}) => {
    phoneOnly()
    await openScenario(page, 'Build targets')
    await expect(cards(page)).toHaveCount(6)
    await expect(ledgerTable(page)).toHaveCount(0)
    const layout = await page.evaluate(() => {
        const root = document.querySelector('[data-game-ui="prairie-railroads"]')
        const column = root?.querySelector('.game-column')?.getBoundingClientRect()
        const end = root?.querySelector('.end-column')?.getBoundingClientRect()
        return {
            column: Math.round(column?.width ?? 0),
            endPeek: Math.round(innerWidth - (end?.left ?? innerWidth))
        }
    })
    // The game column keeps 90 vw; the pane peeks in at the right edge.
    expect(layout.column).toBe(351)
    expect(layout.endPeek).toBeGreaterThan(0)
    expect(layout.endPeek).toBeLessThanOrEqual(20)
})

// Each railroad's figures as the ledger table or the cards show them, label by label.
async function shownFigures(page: Page, selector: string) {
    return table(page)
        .locator(selector)
        .evaluateAll((rows) =>
            Object.fromEntries(
                rows.map((row) => {
                    const short = row.querySelector('.short')?.textContent?.trim() ?? ''
                    const figures: Record<string, string> = {}
                    for (const figure of row.querySelectorAll('.fig:not(.shares)')) {
                        const label = figure.querySelector('.label')?.textContent?.trim() ?? ''
                        const value = (figure.textContent ?? '').replace(label, '').trim()
                        if (label) figures[label] = value.replace(/\s+/g, ' ')
                    }
                    // A card's share line draws a dotted ring per unsold share; a ledger row
                    // writes "n left".
                    const shares = row.querySelector('.shares-line, .shares')
                    const sold = shares?.querySelector('.stamp') !== null && shares !== null
                    const rings = shares?.querySelectorAll('.share-ring').length ?? 0
                    const left = shares
                        ? sold
                            ? 0
                            : row.classList.contains('railroad-card')
                              ? rings
                              : Number((shares.textContent ?? '').match(/(\d+)(\s*left)?\s*$/)?.[1])
                        : undefined
                    const closed = row.querySelector('.closed')?.textContent?.trim()
                    const western = row.querySelector('.western')?.textContent?.trim()
                    return [short, { figures, left, sold, closed, western }]
                })
            )
        )
}

for (const scenario of [
    'Initial auction',
    'Build targets',
    'Delegation',
    'Double build',
    'Game end',
    'Game called'
]) {
    test(`Pane: in ${scenario} the cards' figures equal the ledger table's`, async ({ page }) => {
        desktopOnly()
        await openScenario(page, scenario)
        const ledgers = await shownFigures(page, '.railroads .ledger')
        expect(Object.keys(ledgers)).toHaveLength(6)
        await page.setViewportSize({ width: 1880, height: 900 })
        await expect(cards(page)).toHaveCount(6)
        const shown = await shownFigures(page, '.railroad-pane .railroad-card')
        expect(shown).toEqual(ledgers)
    })
}

for (const scenario of ['Build targets', 'Game end']) {
    test(`Pane: in ${scenario} a card's share line is a seat circle per share held, a dotted ring per unsold share, or the stamp, named as one`, async ({
        page
    }) => {
        desktopOnly()
        await page.setViewportSize({ width: 1880, height: 900 })
        await openScenario(page, scenario)
        const railroads = await session(page, (s) =>
            s.shownState.openRailroads().map((railroadId) => {
                const holders = s.shownState.players
                    .map((player) => ({
                        name: s.getPlayerName(player.playerId),
                        shares:
                            s.shownState
                                .holdings(player.playerId)
                                .find((holding) => holding.railroadId === railroadId)?.shares ?? 0
                    }))
                    .filter((holder) => holder.shares > 0)
                return { railroadId, left: s.shownState.unsoldShares(railroadId), holders }
            })
        )
        expect(railroads.length).toBeGreaterThan(0)
        // Build targets has both kinds of line: shares left, and sold out.
        if (scenario === 'Build targets') {
            expect(railroads.some((railroad) => railroad.left === 0)).toBe(true)
            expect(railroads.some((railroad) => railroad.left > 0)).toBe(true)
        }
        for (const railroad of railroads) {
            const line = card(page, railroad.railroadId).locator('.shares-line')
            // In seat order, one circle per share: a seat with two shares is two circles.
            await expect(line.locator('.seat-circle')).toHaveText(
                railroad.holders.flatMap((holder) =>
                    Array.from({ length: holder.shares }, () => holder.name[0])
                )
            )
            await expect(line.locator('.share-ring')).toHaveCount(railroad.left)
            await expect(line.locator('.stamp')).toHaveCount(railroad.left === 0 ? 1 : 0)
            if (railroad.left === 0) await expect(line.locator('.stamp')).toHaveText('All sold')
            // One accessible name for the line; no name is spelled out on the card.
            const said = [
                ...railroad.holders.map((holder) => `${holder.name} ${holder.shares}`),
                railroad.left > 0 ? `${railroad.left} left` : 'all sold'
            ]
            await expect(line.getByRole('img')).toHaveAccessibleName(`Shares: ${said.join(', ')}`)
            for (const holder of railroad.holders) {
                await expect(card(page, railroad.railroadId)).not.toContainText(holder.name)
            }
            // One line: every piece's middle within a few pixels of the line's.
            const off = await line.evaluate((node) => {
                const box = node.getBoundingClientRect()
                const middle = box.top + box.height / 2
                return [...node.querySelectorAll('.seat-circle, .share-ring, .western, .stamp')]
                    .map((piece) => piece.getBoundingClientRect())
                    .filter((piece) => Math.abs(piece.top + piece.height / 2 - middle) > 3)
                    .map((piece) => Math.round(piece.top))
            })
            expect(off).toEqual([])
        }
    })
}

// The cards' heights in pane order, which have the 3 px edge (acting or pickable), and how far
// the pane would scroll.
async function cardHeights(page: Page) {
    return pane(page).evaluate((node) => ({
        cards: [...node.querySelectorAll('.railroad-card')].map((element) => ({
            short: element.querySelector('.short')?.textContent?.trim() ?? '',
            edged: element.classList.contains('acting') || element.classList.contains('pick'),
            height: element.getBoundingClientRect().height
        })),
        overflow: node.scrollHeight - node.clientHeight
    }))
}

for (const scenario of ['Build targets', 'Game end', 'Delegation', 'Own share auction']) {
    test(`Pane: in ${scenario} each card is 96 px (100 with an edge) and the pane does not scroll`, async ({
        page
    }) => {
        // 1880 × 900 on desktop, 390 × 844 on the phone.
        if (test.info().project.name !== 'phone') {
            await page.setViewportSize({ width: 1880, height: 900 })
        }
        await openScenario(page, scenario)
        await expect(cards(page)).toHaveCount(6)
        const shown = await cardHeights(page)
        const wrong = shown.cards.filter(
            (shownCard) => Math.abs(shownCard.height - (shownCard.edged ? 100 : 96)) > 1
        )
        expect(wrong).toEqual([])
        expect(shown.overflow).toBeLessThanOrEqual(0)
    })
}

// The card's edge as drawn: its colour and width, read from the browser.
async function edges(page: Page) {
    return pane(page).evaluate((node) => {
        const resolve = (colour: string) => {
            const swatch = document.createElement('div')
            swatch.style.color = colour
            node.append(swatch)
            const value = getComputedStyle(swatch).color
            swatch.remove()
            return value
        }
        return {
            ink: resolve('var(--pr-ink)'),
            gold: resolve('var(--pr-grown-ring)'),
            slate: resolve('var(--pr-slate)'),
            cards: [...node.querySelectorAll('.railroad-card')].map((element) => ({
                short: element.querySelector('.short')?.textContent?.trim() ?? '',
                acting: element.classList.contains('acting'),
                pick: element.classList.contains('pick'),
                edge: getComputedStyle(element).borderTopColor,
                width: Number.parseFloat(getComputedStyle(element).borderTopWidth),
                button: element.tagName === 'BUTTON'
            }))
        }
    })
}

test('Pane: the railroad acting now has an ink edge', async ({ page }) => {
    desktopOnly()
    await page.setViewportSize({ width: 1880, height: 900 })
    for (const scenario of ['Initial auction', 'Build targets']) {
        await openScenario(page, scenario)
        const acting = await session(
            page,
            (s) => s.gameState.auction?.railroadId ?? s.buildingRailroad ?? ''
        )
        const drawn = await edges(page)
        expect(drawn.cards.filter((entry) => entry.acting).map((entry) => entry.short)).toEqual([
            acting
        ])
        for (const entry of drawn.cards) {
            if (entry.acting) {
                expect(entry.edge).toBe(drawn.ink)
                expect(entry.width).toBeGreaterThanOrEqual(2.5)
            } else {
                expect(entry.edge).toBe(drawn.slate)
            }
        }
        if (scenario === 'Initial auction') {
            await expect(card(page, acting)).toContainText('At auction')
            await expect(cards(page).filter({ hasText: 'Up next' }).first()).toBeVisible()
        }
    }
})

for (const width of [1880, 390]) {
    test(`Pane: at ${width} px a pickable railroad has a gold edge and a press on its card picks it`, async ({
        page
    }, info) => {
        test.skip(width < 640 !== (info.project.name === 'phone'), 'Another width')
        if (width >= 640) await page.setViewportSize({ width, height: 900 })
        await openScenario(page, 'Railroad choice')
        const choices = await session(page, (s) => s.railroadChoices)
        expect(choices.length).toBeGreaterThan(1)
        const drawn = await edges(page)
        expect(drawn.cards.filter((entry) => entry.pick).map((entry) => entry.short)).toEqual(
            choices
        )
        for (const entry of drawn.cards.filter((candidate) => candidate.pick)) {
            expect(entry.edge).toBe(drawn.gold)
            expect(entry.button).toBe(true)
        }
        const picked = choices[1]
        const target = pane(page).getByRole('button', { name: `Choose ${picked}`, exact: true })
        await target.scrollIntoViewIfNeeded()
        if (info.project.use.hasTouch) await target.tap()
        else await target.click()
        await settle(page)
        await expect.poll(() => session(page, (s) => s.selectedRailroad)).toBe(picked)
        await expect(map(page).locator('[data-link]:not([aria-pressed])').first()).toBeAttached()
        await expect(pane(page).locator('.railroad-card.pick')).toHaveCount(0)
        await expect(card(page, picked)).toHaveClass(/\bacting\b/)
    })
}

test('Pane: a share to offer is a pickable card, and no card takes a press while a save is in flight', async ({
    page
}) => {
    desktopOnly()
    await page.setViewportSize({ width: 1880, height: 900 })
    await openScenario(page, 'Choose a card')
    const before = await session(page, (s) => s.gameState.actionCount)
    await holdNextSave(page)
    await actionArea(page).locator('.card-button').filter({ hasText: 'OS' }).click()
    await expect.poll(() => session(page, (s) => s.gameState.actionCount)).toBeGreaterThan(before)
    const offers = pane(page).getByRole('button', { name: /^Offer a .* share$/ })
    expect(await offers.count()).toBeGreaterThan(0)
    for (const offer of await offers.all()) await expect(offer).toBeDisabled()
    await releaseSave(page)
    for (const offer of await offers.all()) await expect(offer).toBeEnabled()
    const first = (await offers.first().getAttribute('aria-label')) ?? ''
    await offers.first().click()
    await settle(page)
    await expect.poll(() => session(page, (s) => s.gameState.machineState)).toBe('Bidding')
    const railroadId = first.replace(/^Offer a (.*) share$/, '$1')
    await expect.poll(() => session(page, (s) => s.gameState.auction?.railroadId)).toBe(railroadId)
})
