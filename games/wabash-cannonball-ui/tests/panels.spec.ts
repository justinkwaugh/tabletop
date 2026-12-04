import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    actionArea,
    chooseDecision,
    continueButton,
    continuePayout,
    createGame,
    failOnPageErrors,
    openChicagoTurn,
    openScenario,
    press,
    session,
    table
} from './table.js'

failOnPageErrors()

// A full table of invented seats.
const SIX_SEATS = ['Dana', 'Rhys', 'Ann', 'Tovah', 'Imre', 'Bea']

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

function chips(page: Page) {
    return actionArea(page).locator('.bidder')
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

// The chips as the session has the auction: one per bidder in bidding order, each the seat's dot,
// its name and its bid, named (and titled) by the seat and its state: "Rhys, to bid, no bid",
// "Dana, passed", "Tovah, high bid $7", "Ann, $5".
async function expectNamedChips(page: Page) {
    const seats = await session(page, (s) => {
        const auction = s.auction
        return (auction?.seats ?? []).map((seat) => {
            const name = s.getPlayerName(seat.playerId)
            const high = auction?.high?.playerId === seat.playerId
            const bid =
                seat.bid === undefined ? 'no bid' : high ? `high bid $${seat.bid}` : `$${seat.bid}`
            const toAct = seat.playerId === auction?.currentBidderId
            return {
                name,
                label: seat.passed
                    ? `${name}, passed`
                    : toAct
                      ? `${name}, to bid, ${bid}`
                      : `${name}, ${bid}`,
                shown: seat.bid !== undefined && !seat.passed ? `${name} $${seat.bid}` : name,
                passed: seat.passed,
                toAct,
                high
            }
        })
    })
    expect(seats.length).toBeGreaterThan(1)
    await expect(chips(page)).toHaveCount(seats.length)
    for (const [index, seat] of seats.entries()) {
        const chip = chips(page).nth(index)
        await expect(chip).toHaveAccessibleName(seat.label)
        await expect(chip).toHaveAttribute('title', seat.label)
        await expect(chip).toHaveText(seat.shown)
        await expect(chip.locator('.dot')).toHaveCount(1)
        await expect(chip).toHaveClass(seat.passed ? /\bpassed\b/ : /^(?!.*\bpassed\b)/)
        await expect(chip).toHaveClass(seat.toAct ? /\bto-act\b/ : /^(?!.*\bto-act\b)/)
        await expect(chip).toHaveClass(seat.high ? /\bleading\b/ : /^(?!.*\bleading\b)/)
    }
    return seats
}

// The chips in an even grid: every chip as wide as the others and at least 150 px, the chips in
// rows and columns that line up, inside the action box.
async function expectChipGrid(page: Page) {
    const area = await boxOf(actionArea(page))
    const boxes = await Promise.all((await chips(page).all()).map((chip) => boxOf(chip)))
    const width = boxes[0]?.width ?? 0
    expect(width).toBeGreaterThanOrEqual(150)
    const columns = new Set(boxes.map((box) => Math.round(box.x)))
    for (const box of boxes) {
        expect(Math.abs(box.width - width)).toBeLessThan(1)
        expect(box.right).toBeLessThanOrEqual(area.right)
        expect(box.bottom).toBeLessThanOrEqual(area.bottom)
    }
    // Every row starts in the first column and fills the columns from the left.
    const rows = new Map<number, number[]>()
    for (const box of boxes) {
        const row = Math.round(box.y)
        rows.set(row, [...(rows.get(row) ?? []), Math.round(box.x)])
    }
    const ordered = [...columns].toSorted((a, b) => a - b)
    for (const xs of rows.values()) expect(xs).toEqual(ordered.slice(0, xs.length))
    return { columns: ordered.length, rows: rows.size }
}

test('the auction shows a band in the railroad’s colour with its kind and who offered the share, its share certificate, and a named chip per bidder in bidding order', async ({
    page
}) => {
    await openScenario(page, 'Chicago and the wabash auction')
    await continuePayout(page)
    const opener = await session(page, (s) =>
        s.auction?.openerId ? s.getPlayerName(s.auction.openerId) : ''
    )
    await expect(band(page)).toContainText('Wabash')
    await expect(band(page).locator('.terms')).toHaveText(`Wabash opens · offered by ${opener}`)
    await expect(band(page)).not.toContainText(/high/i)
    expect(await band(page).evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
        await resolved(page, '--wc-railroad-wabash')
    )
    // Its lower-left corner rounded where it meets the share.
    expect(
        await band(page).evaluate((element) => getComputedStyle(element).borderBottomLeftRadius)
    ).toBe('6px')
    await expect(actionArea(page).locator('svg.certificate')).toHaveCount(1)
    await expectNamedChips(page)
    await expectChipGrid(page)

    // A bid, then a pass: the bidder's chip filled with the railroad's colour and its bid, the
    // passed seat faded and struck through, the next seat to bid edged gold.
    const bid = actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ })
    const amount = Number(/\d+/.exec((await bid.textContent()) ?? '')?.[0])
    await press(page, bid)
    await press(page, actionArea(page).getByRole('button', { name: 'Pass', exact: true }))
    const seats = await expectNamedChips(page)
    expect(seats.filter((seat) => seat.high).map((seat) => seat.label)).toEqual([
        expect.stringMatching(new RegExp(`high bid \\$${amount}$`))
    ])
    await expect(band(page)).not.toContainText(/high/i)
    const look = (selector: string) =>
        actionArea(page)
            .locator(selector)
            .first()
            .evaluate((chip) => {
                const style = getComputedStyle(chip)
                return {
                    fill: style.backgroundColor,
                    edge: style.borderTopColor,
                    colour: style.color,
                    struck: getComputedStyle(chip.querySelector('.who-name') ?? chip)
                        .textDecorationLine
                }
            })
    const [wabash, gold, muted] = await Promise.all(
        ['--wc-railroad-wabash', '--wc-gold', '--wc-muted'].map((token) => resolved(page, token))
    )
    expect((await look('.bidder.leading')).fill).toBe(wabash)
    expect((await look('.bidder.to-act')).edge).toBe(gold)
    expect(await look('.bidder.passed')).toMatchObject({
        fill: 'rgba(0, 0, 0, 0)',
        colour: muted,
        struck: 'line-through'
    })
    expect(await dashed(page)).toEqual([])
})

test('the bidder’s joined field starts at the smallest bid and stops at their cash, then Bid and Pass', async ({
    page
}) => {
    await openScenario(page, 'Opening auction')
    const range = await session(page, (s) => s.bidRange)
    if (!range) throw Error('The seat on the clock has no bid to make')
    const field = actionArea(page).locator('.stepper .field')
    const amount = field.getByRole('spinbutton', { name: 'Bid amount' })
    const lower = field.getByRole('button', { name: 'Lower the bid' })
    const raise = field.getByRole('button', { name: 'Raise the bid' })
    await expect(amount).toHaveValue(String(range.lowest))
    await expect(lower).toBeDisabled()
    await expect(raise).toBeEnabled()
    const bid = actionArea(page).getByRole('button', { name: `Bid $${range.lowest}` })
    await expect(bid).toBeEnabled()

    // One field: −, the amount and + touching, the amount centred between them.
    const [minus, value, plus] = await Promise.all(
        [lower, field.locator('.value'), raise].map((part) => boxOf(part))
    )
    expect(Math.abs(value.x - minus.right)).toBeLessThan(1.5)
    expect(Math.abs(plus.x - value.right)).toBeLessThan(1.5)

    await press(page, raise)
    await expect(amount).toHaveValue(String(range.lowest + 1))
    await expect(
        actionArea(page).getByRole('button', { name: `Bid $${range.lowest + 1}` })
    ).toBeVisible()
    await amount.fill(String(range.highest))
    await expect(raise).toBeDisabled()
    await expect(
        actionArea(page).getByRole('button', { name: `Bid $${range.highest}` })
    ).toBeEnabled()
    await amount.fill(String(range.highest + 1))
    await expect(actionArea(page).getByRole('button', { name: 'Bid', exact: true })).toBeDisabled()

    // Then Bid and Pass, Pass last.
    const order = await actionArea(page)
        .locator('.controls')
        .getByRole('button')
        .evaluateAll((buttons) =>
            buttons
                .toSorted((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
                .map((button) => button.getAttribute('aria-label') ?? button.textContent?.trim())
        )
    expect(order).toEqual(['Lower the bid', 'Raise the bid', expect.stringMatching(/^Bid/), 'Pass'])
})

test('an initial auction’s band reads its kind, who offered the share and the railroads up next', async ({
    page
}) => {
    await openScenario(page, 'Opening auction')
    const opener = await session(page, (s) =>
        s.auction?.openerId ? s.getPlayerName(s.auction.openerId) : ''
    )
    await expect(band(page)).toContainText('PRR')
    await expect(band(page).locator('.terms')).toHaveText(`Initial auction · offered by ${opener}`)
    await expect(band(page).locator('.up-next')).toContainText(/Up next/i)
    expect(await band(page).locator('.up-next .badge').allTextContents()).toEqual([
        'B&O',
        'C&O',
        'NYC'
    ])
})

test('a Capitalization auction’s band names only who offered the share', async ({ page }) => {
    await openChicagoTurn(page)
    await chooseDecision(page, 'Capitalization')
    await press(page, actionArea(page).locator('button.offer', { hasText: 'NYC' }))
    const opener = await session(page, (s) =>
        s.auction?.openerId ? s.getPlayerName(s.auction.openerId) : ''
    )
    await expect(band(page).locator('.railroad')).toHaveText('NYC')
    await expect(band(page).locator('.terms')).toHaveText(`offered by ${opener}`)
    await expect(band(page)).not.toContainText(/Capitalization/i)
})

test('a Chicago Dividend shows as a payout naming the railroad that reached Chicago, until Continue; the events are written in History', async ({
    page
}) => {
    await openScenario(page, 'Chicago and the wabash auction')
    const payout = actionArea(page).getByRole('region', { name: 'Chicago Dividend' })
    await expect(payout).toBeVisible()
    await expect(payout.locator('.head')).toContainText(/reached Chicago/)
    await expect(payout.locator('.head .badge')).toHaveCount(1)
    await expect(payout.getByRole('list', { name: 'Paid a share' }).locator('li')).toHaveCount(1)
    await expect(payout.locator('.payouts > li').first()).toContainText(/\+\$\d+$/)
    await expect(actionArea(page).locator('.auction')).toHaveCount(0)
    await press(page, continueButton(page))
    await expect(payout).toHaveCount(0)
    await expect(actionArea(page).locator('.auction')).toBeVisible()

    await table(page).getByRole('tab', { name: 'History' }).click()
    const history = table(page).locator('.history')
    await expect(history).toContainText(/reached Chicago · Chicago Dividend \$\d+ a share/)
    await expect(history).toContainText(/opens at Fort Wayne · income \$\d+/)
})

test('shares to offer and railroads to build are solid buttons in each railroad’s colour, under a plain prompt, the plain choice after them', async ({
    page
}) => {
    await openChicagoTurn(page)
    await chooseDecision(page, 'Capitalization')
    await expect(band(page).locator('.title')).toHaveText('Choose a share to offer')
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
    await expect(actionArea(page)).not.toContainText('Capitalization')
    expect(await dashed(page)).toEqual([])

    await chooseDecision(page, 'Expansion')
    await expect(band(page).locator('.title')).toHaveText('Choose a railroad to build')
    const choices = await session(page, (s) => s.expandChoices)
    const railroads = actionArea(page).locator('button.railroad')
    await expect(railroads).toHaveCount(choices.length)
    for (const [index, choice] of choices.entries()) {
        const button = railroads.nth(index)
        await expect(button).toContainText(
            new RegExp(`\\$${choice.treasury}\\s*/\\s*${choice.cubesLeft}`)
        )
        await expect(
            button.getByRole('img', {
                name: `Treasury $${choice.treasury}, ${choice.cubesLeft} track left`
            })
        ).toBeVisible()
        await expect(button.locator('svg')).toHaveCount(1)
    }
    await expect(actionArea(page).getByRole('button', { name: 'Build nothing' })).toBeVisible()
    await expect(actionArea(page)).not.toContainText('Expansion')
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
    await expect(band(page)).toContainText(
        `Treasury $${expansion.treasury} · Income $${expansion.income}`
    )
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

test('developing is one plain heading line with the prompt and Develop nothing', async ({
    page
}) => {
    await openChicagoTurn(page)
    await chooseDecision(page, 'Development')
    await expect(band(page).locator('.title')).toHaveText('Choose a hex to develop')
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

        test('the auction sets the chips in an even grid right of the certificate, and the field, Bid and Pass beside them, Pass last', async ({
            page
        }) => {
            await openScenario(page, 'Opening auction')
            await expectChipGrid(page)
            const certificate = await boxOf(actionArea(page).locator('.certificate-holder'))
            const bidders = await boxOf(actionArea(page).locator('.bidders'))
            const controls = actionArea(page).locator('.controls')
            const laid = await boxOf(controls)
            expect(bidders.x).toBeGreaterThan(certificate.right)
            expect(laid.x).toBeGreaterThan(bidders.right)
            // Beside the chips, level with them.
            expect(laid.y).toBeLessThan(bidders.bottom)
            expect(laid.bottom).toBeGreaterThan(bidders.y)
            const order = await controls
                .getByRole('button')
                .evaluateAll((buttons) =>
                    buttons
                        .toSorted(
                            (a, b) =>
                                a.getBoundingClientRect().left - b.getBoundingClientRect().left
                        )
                        .map((button) => button.textContent?.trim())
                )
            expect(order.at(-1)).toBe('Pass')
        })

        test('six seats’ chips keep an even grid of named chips, each at least 150 px, before and after a bid and four passes', async ({
            page
        }) => {
            await createGame(page, SIX_SEATS)
            await expect(chips(page)).toHaveCount(SIX_SEATS.length)
            await expectNamedChips(page)
            const before = await expectChipGrid(page)
            expect(before.columns).toBeGreaterThan(1)
            await press(page, actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ }))
            for (let seat = 0; seat < 4; seat++) {
                await press(
                    page,
                    actionArea(page).getByRole('button', { name: 'Pass', exact: true })
                )
            }
            await expect(actionArea(page).locator('.bidder.passed')).toHaveCount(4)
            await expectNamedChips(page)
            expect(await expectChipGrid(page)).toEqual(before)
        })

        test('a row of choices ends with its plain choice right after the others, one gap apart, nothing pinned to the right edge', async ({
            page
        }) => {
            await openChicagoTurn(page)
            await chooseDecision(page, 'Capitalization')
            await expectLeftAligned(actionArea(page).locator('.row.choices'), 'Offer no share')
            await chooseDecision(page, 'Expansion')
            await expectLeftAligned(actionArea(page).locator('.row.choices'), 'Build nothing')
        })
    })
}
