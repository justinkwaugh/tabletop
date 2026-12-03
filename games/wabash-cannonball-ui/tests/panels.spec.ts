import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    actionArea,
    chooseDecision,
    failOnPageErrors,
    openChicagoTurn,
    openScenario,
    press,
    session,
    table
} from './table.js'

failOnPageErrors()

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

function band(page: Page) {
    return actionArea(page).locator('.band')
}

// Every element in the action area and the railroad cards drawn with a dashed border.
function dashed(page: Page) {
    return table(page)
        .locator('.action-area, [data-railroad]')
        .evaluateAll((roots) =>
            roots.flatMap((root) =>
                [root, ...root.querySelectorAll('*')].flatMap((element) => {
                    const style = getComputedStyle(element)
                    return [style.borderTopStyle, style.borderLeftStyle].includes('dashed')
                        ? [`${element.tagName}.${element.className}`]
                        : []
                })
            )
        )
}

// The seats as their tokens read, in order: name and bid.
function tokens(page: Page) {
    return actionArea(page)
        .locator('.seat')
        .evaluateAll((all) =>
            all.map((token) => ({
                name: token.querySelector('.name')?.textContent?.trim() ?? '',
                bid: token.querySelector('.bid')?.textContent?.trim() ?? '',
                toAct: token.classList.contains('to-act'),
                passed: token.classList.contains('passed')
            }))
        )
}

test('the auction shows a band in the railroad’s colour, its share certificate and a token per seat in bidding order, at most 110 px tall', async ({
    page
}) => {
    await openScenario(page, 'Chicago and the wabash auction')
    const auction = await session(page, (s) => ({
        seats: s.auction?.seats.map((seat) => s.getPlayerName(seat.playerId)) ?? [],
        opener: s.auction?.openerId ? s.getPlayerName(s.auction.openerId) : ''
    }))
    await expect(band(page)).toContainText('Wabash')
    await expect(band(page)).toContainText(/Wabash opens/i)
    await expect(band(page)).toContainText(/one share/i)
    await expect(band(page)).toContainText(new RegExp(`opened by ${auction.opener}`, 'i'))
    await expect(band(page)).not.toContainText(/high/i)
    expect(await band(page).evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
        await resolved(page, '--wc-railroad-wabash')
    )
    expect((await tokens(page)).map((token) => token.name)).toEqual(auction.seats)
    await expect(actionArea(page).locator('svg.certificate')).toHaveCount(1)
    await expect(actionArea(page).getByLabel('Events')).toHaveCount(0)

    // A bid, then a pass: the band names the high bid; the tokens read "$n", "passed" and "?".
    const bidder = await session(page, (s) => s.getPlayerName(s.auction?.currentBidderId ?? ''))
    const bid = actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ })
    const amount = Number(/\d+/.exec((await bid.textContent()) ?? '')?.[0])
    await press(page, bid)
    await press(page, actionArea(page).getByRole('button', { name: 'Pass', exact: true }))
    await expect(band(page)).toContainText(new RegExp(`high \\$${amount} ${bidder}`, 'i'))
    const read = await tokens(page)
    expect(read.find((token) => token.name === bidder)?.bid).toBe(`$${amount}`)
    expect(read.filter((token) => token.passed).map((token) => token.bid)).toEqual(['passed'])
    expect(read.filter((token) => token.toAct).map((token) => token.bid)).toEqual(['?'])

    // The seat to act has a gold ring; a passed seat a grey outline.
    const gold = await resolved(page, '--wc-gold')
    expect(
        await actionArea(page)
            .locator('.seat.to-act')
            .evaluate((token) => getComputedStyle(token).boxShadow)
    ).toContain(gold)
    expect(
        await actionArea(page)
            .locator('.seat.passed')
            .evaluate((token) => getComputedStyle(token).boxShadow)
    ).toContain(await resolved(page, '--wc-line'))

    // One row: the stepper, Bid and Pass, then the tokens.
    const first = await boxOf(actionArea(page).locator('.seat').first())
    const pass = await boxOf(actionArea(page).getByRole('button', { name: 'Pass', exact: true }))
    expect(first.x).toBeGreaterThan(pass.right)
    expect(Math.abs(pass.y + pass.height / 2 - (first.y + first.height / 2))).toBeLessThan(12)
    expect((await boxOf(actionArea(page))).height).toBeLessThanOrEqual(110)
    expect(await dashed(page)).toEqual([])
})

test('an initial auction’s band reads its kind and the railroads up next', async ({ page }) => {
    await openScenario(page, 'Opening auction')
    await expect(band(page)).toContainText('PA')
    await expect(band(page)).toContainText(/Initial auction/i)
    await expect(band(page).locator('.up-next')).toContainText(/Up next/i)
    expect(await band(page).locator('.up-next .badge').allTextContents()).toEqual([
        'B&O',
        'C&O',
        'NYC'
    ])
})

test('the Chicago events stay in History, not above the action box', async ({ page }) => {
    await openScenario(page, 'Chicago and the wabash auction')
    await expect(actionArea(page).getByLabel('Events')).toHaveCount(0)
    await expect(actionArea(page)).not.toContainText('reached Chicago')
    await table(page).getByRole('tab', { name: 'History' }).click()
    const history = table(page).locator('.history')
    await expect(history).toContainText(/reached Chicago · Chicago Dividend \$\d+ a share/)
    await expect(history).toContainText(/opens at Fort Wayne · income \$\d+/)
})

test('a Decision turn is a dark band and three solid Decision buttons, each named with its place on its track', async ({
    page
}) => {
    await openChicagoTurn(page)
    await expect(band(page)).toHaveText('Pick an Action')
    expect(await band(page).evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
        await resolved(page, '--wc-ink')
    )
    const views = await session(page, (s) => s.decisions)
    const buttons = actionArea(page).locator('.decision')
    await expect(buttons).toHaveCount(3)
    for (const [index, view] of views.entries()) {
        const place = view.available ? `${view.marker + 1} of ${view.end}` : 'at End'
        await expect(buttons.nth(index)).toHaveAccessibleName(`${view.decision}, ${place}`)
    }
    await expect(actionArea(page).locator('.pip')).toHaveCount(0)
    expect(await dashed(page)).toEqual([])
    // One row of choices under the band.
    const boxes = await Promise.all([0, 1, 2].map((index) => boxOf(buttons.nth(index))))
    for (const box of boxes) expect(Math.abs(box.y - boxes[0].y)).toBeLessThan(1)
})

test('shares to offer and railroads to build are solid buttons in each railroad’s colour, the plain choice after them', async ({
    page
}) => {
    await openChicagoTurn(page)
    await chooseDecision(page, 'Capitalization')
    await expect(band(page)).toContainText('Choose a share to offer')
    const offers = await session(page, (s) => s.shareOffers)
    const shares = actionArea(page).locator('button.offer')
    await expect(shares).toHaveCount(offers.length)
    for (const [index, offer] of offers.entries()) {
        await expect(shares.nth(index)).toContainText(`min $${offer.minimum}`)
        expect(
            await shares.nth(index).evaluate((button) => getComputedStyle(button).backgroundColor)
        ).toBe(await resolved(page, `--wc-railroad-${offer.railroadId.toLowerCase()}`))
    }
    const none = await boxOf(actionArea(page).getByRole('button', { name: 'Offer no share' }))
    const last = await boxOf(shares.last())
    expect(none.x).toBeGreaterThan(last.right)
    expect(await dashed(page)).toEqual([])

    await press(page, table(page).getByRole('button', { name: 'Undo', exact: true }))
    await chooseDecision(page, 'Expansion')
    await expect(band(page)).toContainText('Choose a railroad to build')
    const choices = await session(page, (s) => s.expandChoices)
    const railroads = actionArea(page).locator('button.railroad')
    await expect(railroads).toHaveCount(choices.length)
    for (const [index, choice] of choices.entries()) {
        await expect(railroads.nth(index)).toContainText(
            `Treasury $${choice.treasury} · ${choice.cubesLeft} track`
        )
    }
    await expect(actionArea(page).getByRole('button', { name: 'Build nothing' })).toBeVisible()
    expect(await dashed(page)).toEqual([])
})

test('placing track is one band in the railroad’s colour with the count, Treasury, Income and End expansion', async ({
    page
}) => {
    await openChicagoTurn(page)
    await chooseDecision(page, 'Expansion')
    await press(page, actionArea(page).locator('button.railroad').first())
    const expansion = await session(page, (s) => s.expansion)
    if (!expansion) throw Error('No expansion')
    await expect(band(page)).toContainText(/Build track · 3 left/i)
    await expect(band(page)).toContainText(`Treasury $${expansion.treasury}`)
    await expect(band(page)).toContainText(`Income $${expansion.income}`)
    await expect(band(page).getByRole('button', { name: 'End expansion' })).toBeVisible()
    const colour = `--wc-railroad-${expansion.railroadId.toLowerCase()}`
    expect(await band(page).evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
        await resolved(page, colour)
    )
    // The band is the whole box.
    expect((await boxOf(actionArea(page))).height).toBeLessThanOrEqual(
        (await boxOf(band(page))).height + 4
    )
})

test('developing is one dark band with the prompt and Develop nothing', async ({ page }) => {
    await openChicagoTurn(page)
    await chooseDecision(page, 'Development')
    await expect(band(page)).toContainText('Choose a hex to develop')
    await expect(band(page).getByRole('button', { name: 'Develop nothing' })).toBeVisible()
    expect((await boxOf(actionArea(page))).height).toBeLessThanOrEqual(
        (await boxOf(band(page))).height + 4
    )
})

// A row of controls as laid out: its buttons left to right, how far each one's right edge stands
// from the row's inner right edge, and each control or block whose left neighbour is a sibling,
// with the gap between them and the gap their parent sets.
function controlRow(row: Locator) {
    return row.evaluate((element) => {
        const style = getComputedStyle(element)
        const inner = element.getBoundingClientRect().right - Number.parseFloat(style.paddingRight)
        const name = (control: Element) =>
            control.getAttribute('aria-label') ?? control.textContent?.trim() ?? '?'
        const buttons = [...element.querySelectorAll('button')]
        const neighbours = [...element.children, ...buttons].flatMap((control) => {
            const before = control.previousElementSibling
            const parent = control.parentElement
            if (!before || !parent) return []
            return [
                {
                    name: name(control),
                    gap: Math.round(
                        control.getBoundingClientRect().left - before.getBoundingClientRect().right
                    ),
                    rowGap: Math.round(Number.parseFloat(getComputedStyle(parent).columnGap))
                }
            ]
        })
        return {
            buttons: buttons
                .toSorted((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
                .map(name),
            clearOfEdge: buttons.map((button) => inner - button.getBoundingClientRect().right),
            neighbours
        }
    })
}

async function expectLeftAligned(row: Locator, last: string) {
    const laid = await controlRow(row)
    expect(laid.buttons.at(-1)).toBe(last)
    for (const clear of laid.clearOfEdge) expect(clear).toBeGreaterThan(1)
    for (const pair of laid.neighbours) expect(pair, pair.name).toMatchObject({ gap: pair.rowGap })
}

for (const width of [1280, 1880]) {
    test.describe(`at ${width} × 900`, () => {
        test.use({ viewport: { width, height: 900 } })

        test('the auction row sets the stepper, Bid and Pass first, Pass last, then the seat chips, one gap apart, nothing pinned to the right edge', async ({
            page
        }) => {
            await openScenario(page, 'Chicago and the wabash auction')
            const row = actionArea(page).locator('.auction .row')
            await expectLeftAligned(row, 'Pass')
            const pass = await boxOf(row.getByRole('button', { name: 'Pass', exact: true }))
            const certificate = await boxOf(actionArea(page).locator('.certificate-holder'))
            const lower = await boxOf(row.getByRole('button', { name: 'Lower the bid' }))
            expect(lower.x).toBeGreaterThan(certificate.right)
            for (const chip of await row.locator('.seat').all()) {
                expect((await boxOf(chip)).x).toBeGreaterThan(pass.right)
            }
        })

        test('a row of choices ends with its plain choice right after the others, one gap apart, nothing pinned to the right edge', async ({
            page
        }) => {
            await openChicagoTurn(page)
            await chooseDecision(page, 'Capitalization')
            await expectLeftAligned(actionArea(page).locator('.row.choices'), 'Offer no share')
            await press(page, table(page).getByRole('button', { name: 'Undo', exact: true }))
            await chooseDecision(page, 'Expansion')
            await expectLeftAligned(actionArea(page).locator('.row.choices'), 'Build nothing')
        })
    })
}
