import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    isPayGeneralDividends,
    railroadDefinition,
    type RailroadId
} from '@tabletop/wabash-cannonball'
import type { WabashGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        wabashSession: WabashGameSession
    }
}

// Every harness scenario (src/scenarios), by the name the harness lists it under.
export const SCENARIOS = [
    'Opening auction',
    'Shared city',
    'Chicago and the wabash auction',
    'General dividends',
    'Expansion',
    'Decision at end',
    'Five shares to offer',
    'Five railroads to build',
    'Game end track built',
    'Game end shares sold',
    'Game end development cubes',
    'Game end detroit developed'
]

const pageErrors = new WeakMap<Page, string[]>()

// Every spec of the file fails on a page error or a console error.
export function failOnPageErrors() {
    test.beforeEach(({ page }) => {
        const errors: string[] = []
        pageErrors.set(page, errors)
        page.on('pageerror', (error) => errors.push(error.message))
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text())
        })
    })

    test.afterEach(({ page }) => {
        expect(pageErrors.get(page)).toEqual([])
    })
}

// Exposes the session the table's components read, so a spec can read the state it shows.
async function exposeSession(page: Page) {
    await page.route('**/model/sessionContext.svelte.ts*', async (route) => {
        const response = await route.fetch()
        const body = await response.text()
        expect(body).toContain('return getContext();')
        await route.fulfill({
            response,
            body: body.replace(
                'return getContext();',
                'return window.wabashSession = getContext();'
            )
        })
    })
}

export function table(page: Page) {
    return page.locator('[data-game-ui="wabash-cannonball"]')
}

export function actionArea(page: Page) {
    return table(page).locator('.action-area').first()
}

export function map(page: Page) {
    return table(page).getByRole('group', { name: 'Map' })
}

export function header(page: Page) {
    return table(page).locator('.header .turn')
}

// Waits until the session has published its state and is not busy with an action.
export async function settle(page: Page) {
    await expect
        .poll(() => page.evaluate(() => !!window.wabashSession && !window.wabashSession.busy))
        .toBe(true)
}

// Reads from the session on the page; the reader runs there, so it may use only its argument.
export function session<T>(page: Page, read: (session: WabashGameSession) => T): Promise<T> {
    return page.evaluate<T>(`(${read.toString()})(window.wabashSession)`)
}

// A new hotseat game in the harness, four seats unless others are named, so the seat on screen is
// the one on the clock. The first seat keeps the harness's own player name; the rest are named.
export async function createGame(
    page: Page,
    seats: readonly string[] = ['Dana', 'Rhys', 'Ann', 'Tovah']
) {
    await exposeSession(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'New game', exact: true }).click()
    await page.getByPlaceholder('choose a name for your game').fill('Wabash')
    await page
        .getByPlaceholder('optional reproduction seed')
        .fill('0123456789abcdef0123456789abcdef')
    const names = page.getByPlaceholder('player name')
    if ((await names.count()) !== seats.length) {
        await page.getByRole('button', { name: String(seats.length), exact: true }).click()
    }
    await expect(names).toHaveCount(seats.length)
    const count = await names.count()
    for (let i = 1; i < count; i++) await names.nth(i).fill(seats[i] ?? `Seat ${i + 1}`)
    await page.getByRole('button', { name: 'Create Game', exact: true }).click()
    await expect(map(page)).toBeVisible({ timeout: 30_000 })
    await settle(page)
}

// Opens one of the harness's scenarios by name, in hotseat.
export async function openScenario(page: Page, name: string) {
    await exposeSession(page)
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByRole('button', { name, exact: true }).click()
    await expect(map(page)).toBeVisible({ timeout: 30_000 })
    await settle(page)
}

// The payout panel's Continue, shown while a payout waits for the viewer.
export function continueButton(page: Page) {
    return actionArea(page).locator('.dividends').getByRole('button', { name: 'Continue' })
}

// Continues from a payout if one is showing, so the action area asks what the step asks.
export async function continuePayout(page: Page) {
    if (await session(page, (s) => s.pendingDividends !== undefined)) {
        await press(page, continueButton(page))
    }
}

// Opens the Chicago scenario, continues from its Chicago Dividend and passes its Wabash auction
// out, so Dana is choosing a Decision.
export async function openChicagoTurn(page: Page) {
    await openScenario(page, 'Chicago and the wabash auction')
    await continuePayout(page)
    for (let step = 0; step < 10; step++) {
        if (!(await session(page, (s) => s.gameState.machineState === 'ShareBidding'))) break
        await press(page, actionArea(page).getByRole('button', { name: 'Pass', exact: true }))
    }
    await expect(header(page)).toContainText('Pick an Action')
}

// At the game's end each ticket lists what the recorded last General Dividends paid its player,
// railroad by railroad, and their total.
export async function expectLastDividendTickets(page: Page) {
    const action = await session(page, (s) => s.actions.at(-1))
    if (!isPayGeneralDividends(action) || !action.metadata) {
        throw Error('The game did not end with General Dividends')
    }
    const { payouts } = action.metadata
    const tickets = table(page).locator('[data-player]')
    await expect(tickets).toHaveCount(4)
    for (const ticket of await tickets.all()) {
        const playerId = await ticket.getAttribute('data-player')
        const paid = payouts.filter((payout) => payout.playerId === playerId)
        const total = paid.reduce((sum, payout) => sum + payout.amount, 0)
        await expect(ticket.locator('.cash')).toContainText('Final cash')
        await expect(ticket.locator('.line .amount')).toHaveText(
            paid.map((payout) => `+$${payout.amount}`)
        )
        await expect(ticket.locator('.total')).toHaveText(
            `Last dividend ${paid.length === 0 ? '–' : `+$${total}`}`
        )
    }
}

// The tracks above the map on a desktop: the Actions and the Development panels.
export function tracks(page: Page) {
    return table(page).getByRole('region', { name: 'Tracks', exact: true })
}

// A phone's Actions, at the top of its game column.
export function phoneActions(page: Page) {
    return table(page).locator('.strip.phone-actions')
}

// A phone's Development panel, at the top of its pane at the end of the row.
export function phoneDevelopment(page: Page) {
    return table(page).getByRole('region', { name: 'Development', exact: true })
}

// Waits until the map's place on screen is the same in two reads a quarter second apart.
export async function expectMapStill(page: Page) {
    let last = ''
    await expect
        .poll(async () => {
            await page.waitForTimeout(250)
            const box = JSON.stringify(await map(page).boundingBox())
            const still = box === last
            last = box
            return still
        })
        .toBe(true)
}

// The strip kept clear at the top of the map's frame: none, as the zoom controls sit over the
// ground at the map's lower left (BOARD_VIEW.insetTop).
const ZOOM_STRIP = 0

// The width of a hex on screen: a flat-top hex's corner-to-corner width, 60 map units, at the
// scale the map is drawn (a hex's own box would add its stroke's miter allowance).
export function hexWidth(page: Page): Promise<number> {
    return map(page).evaluate((svg) =>
        svg instanceof SVGSVGElement
            ? (60 * svg.getBoundingClientRect().width) / svg.viewBox.baseVal.width
            : 0
    )
}

// The width of a hex at the map's rest in its frame now: the whole map fitted in the frame, at most 1.5 times its size; where that is below 0.6 times (a phone), the frame covered.
// Given a frame height, the width a frame as wide as this one but that tall would rest at.
export function restingHexWidth(page: Page, frameHeight?: number): Promise<number> {
    return map(page).evaluate(
        (svg, { strip, frameHeight }) => {
            const frame = svg.closest('.board-frame')
            if (!(svg instanceof SVGSVGElement) || !frame) return 0
            const width = frame.clientWidth / svg.viewBox.baseVal.width
            const tall = frameHeight ?? frame.clientHeight
            const height = (tall - strip) / svg.viewBox.baseVal.height
            const fit = Math.min(width, height, 1.5)
            return 60 * (fit < 0.6 ? Math.min(Math.max(width, height), 1.5) : fit)
        },
        { strip: ZOOM_STRIP, frameHeight }
    )
}

// Waits until the map rests in its frame: hexes at the resting width, the map centred in it, and either all of it inside the frame or, at a cover fit, the frame all map.
export async function expectMapAtRest(page: Page) {
    await expectMapStill(page)
    expect(await hexWidth(page)).toBeCloseTo(await restingHexWidth(page), 0)
    const frame = await table(page).locator('.board-frame').boundingBox()
    const board = await map(page).boundingBox()
    if (!frame || !board) throw Error('No frame or map box')
    const view = { ...frame, y: frame.y + ZOOM_STRIP, height: frame.height - ZOOM_STRIP }
    expect(board.x + board.width / 2).toBeCloseTo(view.x + view.width / 2, 0)
    const fits = board.width <= view.width + 0.5 && board.height <= view.height + 0.5
    if (fits) {
        expect(board.x).toBeGreaterThanOrEqual(view.x - 0.5)
        expect(board.y).toBeGreaterThanOrEqual(view.y - 0.5)
        expect(board.x + board.width).toBeLessThanOrEqual(view.x + view.width + 0.5)
        expect(board.y + board.height).toBeLessThanOrEqual(view.y + view.height + 0.5)
    } else {
        expect(board.x).toBeLessThanOrEqual(view.x + 0.5)
        expect(board.y).toBeLessThanOrEqual(view.y + 0.5)
        expect(board.x + board.width).toBeGreaterThanOrEqual(view.x + view.width - 0.5)
        expect(board.y + board.height).toBeGreaterThanOrEqual(view.y + view.height - 0.5)
    }
}

// The map's frame where it rests in the play area: its gaps to the play area's sides (inside any
// scroll bar) and under what sits above it (the action box, or the tracks while none shows), its
// size, and the width of a hex at the map's rest.
export async function boardFrameFigures(page: Page) {
    await expectMapAtRest(page)
    const figures = await table(page)
        .locator('.board-frame')
        .evaluate((frame) => {
            const play = frame.closest('.play')
            const action = frame.previousElementSibling
            if (!play || !action) return undefined
            if (!(play instanceof HTMLElement)) return undefined
            const box = frame.getBoundingClientRect()
            const area = play.getBoundingClientRect()
            // Whole pixels both, so their difference is the scroll bar and the right border.
            const scrollBar = play.offsetWidth - play.clientWidth - play.clientLeft
            return {
                left: box.left - (area.left + play.clientLeft),
                right: area.right - scrollBar - box.right,
                top: box.top - action.getBoundingClientRect().bottom,
                width: box.width,
                height: box.height
            }
        })
    if (!figures) throw Error('No play area or box above the map')
    return { ...figures, hex: await hexWidth(page) }
}

// The picks drawn whole inside the map's frame, by hex.
export function picksInFrame(page: Page): Promise<string[]> {
    return map(page).evaluate((svg, strip) => {
        const frame = svg.closest('.board-frame')?.getBoundingClientRect()
        if (!frame) return []
        return [...svg.querySelectorAll('g.pick')].flatMap((pick) => {
            const box = pick.getBoundingClientRect()
            const inside =
                box.left >= frame.left - 0.5 &&
                box.right <= frame.right + 0.5 &&
                box.top >= frame.top + strip - 0.5 &&
                box.bottom <= frame.bottom + 0.5
            return inside ? [pick.getAttribute('data-hex') ?? '?'] : []
        })
    }, ZOOM_STRIP)
}

// Waits until a finger could tap the target where it is: enabled, wholly on screen, the game
// column scrolled to its rest between the two side panes (wholly inside the sideways scroller),
// and the target the element found at its centre. Just after a press the page can find nothing
// but the document there for a frame or two; a tap then makes Playwright retry with a forced
// scroll that pushes the scroller off the game column, which no finger does.
async function expectTappable(target: Locator) {
    await expect(target).toBeEnabled()
    await expect(target).toBeInViewport({ ratio: 1 })
    await expect
        .poll(() =>
            target.evaluate((element) => {
                const scroller = element.closest('.table-scroller')?.getBoundingClientRect()
                const column = element.closest('.game-column')?.getBoundingClientRect()
                const atColumn =
                    !scroller ||
                    !column ||
                    (column.left >= scroller.left - 0.5 && column.right <= scroller.right + 0.5)
                const box = element.getBoundingClientRect()
                const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
                return atColumn && hit !== null && element.contains(hit)
            })
        )
        .toBe(true)
}

// Presses a control the way the device would: a tap on a touch screen, a click otherwise.
export async function press(page: Page, target: Locator) {
    if (test.info().project.use.hasTouch) {
        await expectTappable(target)
        await target.tap()
    } else {
        await target.click()
    }
    await settle(page)
}

// A Decision's tile in the Actions, pressable while the player chooses, by the Decision's name.
export function decisionButton(page: Page, name: string) {
    return table(page)
        .locator('.strip')
        .getByRole('button', { name: new RegExp(`^${name}, `) })
}

// Chooses a Decision with its button and waits until the session has staged it.
export async function chooseDecision(page: Page, name: string) {
    await press(page, decisionButton(page, name))
    await expect
        .poll(() => page.evaluate(() => window.wabashSession.stagedDecision ?? 'none'))
        .toBe(name)
}

// Plays the opening auctions with the panel's own buttons: each railroad goes to the first
// seat to bid, at the smallest bid, and every other seat passes.
export async function playOpeningsByHand(page: Page) {
    for (let step = 0; step < 40; step++) {
        const state = await session(page, (s) => ({
            bidding: s.gameState.machineState === 'ShareBidding',
            opened: s.auction?.seats.some((seat) => seat.bid !== undefined) ?? false
        }))
        if (!state.bidding) return
        const bid = actionArea(page).getByRole('button', { name: /^Bid \$\d+$/ })
        await press(
            page,
            state.opened ? actionArea(page).getByRole('button', { name: 'Pass', exact: true }) : bid
        )
    }
    throw Error('The opening auctions did not finish')
}

// Nothing in the title's DOM, including titles and labels, reads as rules or a formula.
export async function expectNoRulesText(page: Page) {
    const found = await table(page).evaluate((shown) => {
        const root = shown.cloneNode(true)
        if (!(root instanceof Element)) return ['the table is not an element']
        const banned = [/÷/, /×/, /rounded/i, /\brules?\b/i, /how to/i]
        const texts = [
            root.textContent ?? '',
            ...[...root.querySelectorAll('[title], [aria-label]')].flatMap((element) => [
                element.getAttribute('title') ?? '',
                element.getAttribute('aria-label') ?? ''
            ])
        ]
        return texts.flatMap((text) =>
            banned.filter((pattern) => pattern.test(text)).map((pattern) => String(pattern))
        )
    })
    expect(found).toEqual([])
}

// Nothing in the title's DOM is running a CSS animation or transition.
export async function expectNoAnimation(page: Page) {
    const running = await table(page).evaluate((root) =>
        root.getAnimations({ subtree: true }).map((animation) => {
            const target =
                animation.effect instanceof KeyframeEffect ? animation.effect.target : null
            return `${animation.constructor.name} on ${target?.tagName ?? '?'}.${target?.className ?? ''}`
        })
    )
    expect(running).toEqual([])
}

// Nothing in the game column scrolls sideways or sticks out of the screen. The page itself is
// measured too where the harness's own top bar fits (390 px and wider); at 375 px that bar,
// which the site does not use, is wider than the screen.
export async function expectNoSidewaysScroll(page: Page) {
    const widths = await page.evaluate(() => {
        const column = document.querySelector('[data-game-ui="wabash-cannonball"] .game-column')
        const box = column?.getBoundingClientRect()
        return {
            column: column ? column.scrollWidth - column.clientWidth : -1,
            columnInside: box ? box.right <= window.innerWidth + 0.5 : false,
            page:
                window.innerWidth < 390
                    ? 0
                    : document.documentElement.scrollWidth - document.documentElement.clientWidth
        }
    })
    expect(widths).toEqual({ column: 0, columnInside: true, page: 0 })
}

// The ratio WCAG reads between two `rgb()` colours (the contrast of text on its fill).
export function contrastOf(text: string, fill: string): number {
    const luminance = (colour: string) => {
        const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map((part) => {
            const c = Number(part) / 255
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const [light, dark] = [luminance(text), luminance(fill)].sort((a, b) => b - a)
    return (light + 0.05) / (dark + 0.05)
}

// Each piece of text under the roots (a text field's typed value counts), with its colour and the
// fill it is drawn on: the nearest box, itself or an ancestor, whose background is not
// transparent. Colours are read back through a canvas as `rgb()`, whatever space a style declares
// them in (the platform's classes declare `oklch()`).
function textOnFills(roots: Locator) {
    return roots.evaluateAll((all) => {
        const canvas = document.createElement('canvas').getContext('2d', {
            willReadFrequently: true
        })
        const pixel = (colour: string) => {
            if (!canvas) return [0, 0, 0, 0]
            canvas.clearRect(0, 0, 1, 1)
            canvas.fillStyle = colour
            canvas.fillRect(0, 0, 1, 1)
            return [...canvas.getImageData(0, 0, 1, 1).data]
        }
        const rgb = (colour: string) => `rgb(${pixel(colour).slice(0, 3).join(', ')})`
        return all.flatMap((root) =>
            [root, ...root.querySelectorAll('*')].flatMap((element) => {
                const typed = element instanceof HTMLTextAreaElement ? element.value.trim() : ''
                const own =
                    typed !== '' ||
                    [...element.childNodes].some(
                        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()
                    )
                // A disabled control's text is exempt, as WCAG has it.
                if (!own || element.closest('svg, button:disabled')) return []
                let box: Element | null = element
                let fill = 'rgb(0, 0, 0)'
                while (box) {
                    const background = getComputedStyle(box).backgroundColor
                    if (pixel(background)[3] !== 0) {
                        fill = rgb(background)
                        break
                    }
                    box = box.parentElement
                }
                return [
                    {
                        text: typed || (element.textContent?.trim() ?? ''),
                        colour: rgb(getComputedStyle(element).color),
                        fill
                    }
                ]
            })
        )
    })
}

export async function expectReadable(roots: Locator) {
    const found = await textOnFills(roots)
    expect(found.length).toBeGreaterThan(0)
    const poor = found
        .filter((entry) => contrastOf(entry.colour, entry.fill) < 4.5)
        .map((entry) => `${entry.text}: ${entry.colour} on ${entry.fill}`)
    expect(poor).toEqual([])
}

// Posts a line in the Chat tab, then reads the message's time and text on its fill, at rest and
// under the pointer, and the composer's text on its own fill: each at AA.
export async function expectChatReadable(page: Page) {
    await table(page).getByRole('tab', { name: 'Chat' }).click()
    const composer = table(page).locator('textarea[name="message"]')
    await expect(composer).toBeEnabled()
    await composer.fill('All aboard at Fort Wayne')
    await composer.press('Enter')
    // The message's own block: the desktop's chat line, or a phone's message row (the innermost
    // block holding the text and its time).
    const panel = table(page).getByRole('tabpanel', { name: 'Chat' })
    const message = panel
        .locator('.chat-line, div.group')
        .filter({ hasText: 'All aboard at Fort Wayne' })
        .last()
    await expect(message).toBeVisible()
    // Its time: a desktop line's <time>, a phone row's small line over the text.
    await expect(message.locator('time, p.text-xs').first()).toBeVisible()
    await expect(message).toContainText('All aboard at Fort Wayne')
    await expectReadable(message)
    await message.hover()
    await expectReadable(message)

    await composer.fill('Next stop Chicago')
    await expectReadable(composer)
}

// The most shares a railroad has (the C&O), so six seats can hold one each.
const MOST_SHARES = 6

// Each open railroad card's line of share circles against the state. A seat circle per share
// held, in the order of the holders (in seat order, a holder's shares together), its initial on the seat's colour; then an open circle per unsold share, empty, a
// ring of 1.5 px dots at 3:1 or more on the card; "All sold" after the circles exactly when none is
// left. One accessible name for the line, the holdings once ("Shares: Rhys 2, 1 left"), and no
// name on any circle. No Held by or Shares n left text. The circles 22 px, on one line inside the
// card, with room on that line for six seats each holding a share of the largest railroad and
// "All sold".
export async function expectShareCircles(page: Page, cards: Locator) {
    const railroads = await session(page, (s) =>
        s.gameState.railroads.map((railroad) => {
            const shares = s.gameState.seatOrder.flatMap((playerId): [string, number][] => {
                const held = railroad.shares[playerId] ?? 0
                return held > 0 ? [[playerId, held]] : []
            })
            return {
                id: railroad.id,
                open: s.gameState.isOpen(railroad.id),
                sold: shares.reduce((sold, [, held]) => sold + held, 0),
                holders: shares.map(([playerId, count]) => ({
                    name: s.getPlayerName(playerId),
                    initial: s.playerInitial(playerId),
                    colour: s.colors.getPlayerBgColorValue(playerId),
                    count
                }))
            }
        })
    )
    const unsoldOf = (id: RailroadId, sold: number) => railroadDefinition(id).shares - sold
    expect(
        railroads.some((railroad) => railroad.open && unsoldOf(railroad.id, railroad.sold) === 0)
    ).toBe(true)
    expect(railroads.some((railroad) => railroad.holders.length > 1)).toBe(true)
    const fits: { room: number; circle: number; gap: number; sold: number }[] = []
    for (const railroad of railroads) {
        const card = cards.and(page.locator(`[data-railroad="${railroad.id}"]`))
        await expect(card).toHaveCount(1)
        await expect(card).not.toContainText('Held by')
        await expect(card).not.toContainText(/Shares\s*(\d+ left|All sold)/)
        const line = card.locator('.shares')
        if (!railroad.open) {
            await expect(line).toHaveCount(0)
            await expect(card).toContainText('Not open')
            continue
        }
        const unsold = unsoldOf(railroad.id, railroad.sold)
        const seats = railroad.holders.flatMap((holder) =>
            Array.from({ length: holder.count }, () => holder)
        )
        await expect(line.locator('.share.seat')).toHaveText(seats.map((seat) => seat.initial))
        await expect(line.locator('.share.open')).toHaveCount(unsold)
        await expect(line.locator('.share.open')).toHaveText(
            Array.from({ length: unsold }, () => '')
        )
        if (unsold === 0) await expect(line.locator('.sold')).toHaveText('All sold')
        else await expect(line.locator('.sold')).toHaveCount(0)
        const held = railroad.holders.map((holder) => `${holder.name} ${holder.count}`)
        await expect(line).toHaveAccessibleName(
            `Shares: ${[...held, unsold > 0 ? `${unsold} left` : 'all sold'].join(', ')}`
        )
        await expect(line.locator('[aria-label], [role]')).toHaveCount(0)

        // Each seat circle in the colour the session gives its seat.
        const colours = await line.locator('.share.seat').evaluateAll(
            (circles, declared) =>
                circles.map((circle, index) => {
                    const probe = document.createElement('span')
                    probe.style.backgroundColor = declared[index] ?? ''
                    circle.append(probe)
                    const want = getComputedStyle(probe).backgroundColor
                    probe.remove()
                    return getComputedStyle(circle).backgroundColor === want
                }),
            seats.map((seat) => seat.colour)
        )
        expect(colours).toEqual(seats.map(() => true))

        // The open circles: a ring of 1.5 px round dots, nothing inside, at 3:1 or more on the
        // card.
        const rings = await line.locator('.share.open').evaluateAll((circles) =>
            circles.map((circle) => {
                const ring = circle.querySelector('circle')
                const card = circle.closest('[data-railroad]')
                if (!ring || !card) return undefined
                const style = getComputedStyle(ring)
                const dashes = style.strokeDasharray.split(/[\s,]+/).map(parseFloat)
                return {
                    width: style.strokeWidth,
                    fill: style.fill,
                    cap: style.strokeLinecap,
                    dot: dashes[0],
                    space: dashes[1] ?? 0,
                    ring: style.stroke,
                    panel: getComputedStyle(card).backgroundColor
                }
            })
        )
        for (const ring of rings) {
            if (!ring) throw Error('An open circle has no ring')
            expect(ring).toMatchObject({ width: '1.5px', fill: 'none', cap: 'round', dot: 0 })
            // Sixteen dots round the ring: about 4 px apart.
            expect(ring.space).toBeGreaterThan(1.5)
            expect(ring.space).toBeLessThan(4.5)
            expect(contrastOf(ring.ring, ring.panel)).toBeGreaterThanOrEqual(3)
        }

        // The circles and any "All sold" on one line, inside the line's padding, the line in its
        // card.
        const fit = await line.evaluate((element) => {
            const style = getComputedStyle(element)
            const box = element.getBoundingClientRect()
            const left = box.left + parseFloat(style.paddingLeft)
            const right = box.right - parseFloat(style.paddingRight)
            const parts = [...element.children].map((child) => child.getBoundingClientRect())
            const card = element.closest('[data-railroad]')?.getBoundingClientRect()
            const circle = element.querySelector('.share')?.getBoundingClientRect()
            return {
                lines: new Set(parts.map((part) => Math.round(part.top + part.height / 2))).size,
                inside: parts.every((part) => part.left >= left - 0.5 && part.right <= right + 0.5),
                inCard:
                    card !== undefined &&
                    box.left >= card.left &&
                    box.right <= card.right &&
                    box.bottom <= card.bottom,
                room: right - left,
                circle: circle?.width ?? 0,
                round: circle ? Math.abs(circle.width - circle.height) < 0.5 : false,
                gap: parseFloat(style.columnGap),
                sold: element.querySelector('.sold')?.getBoundingClientRect().width ?? 0,
                soldGap: parseFloat(
                    getComputedStyle(element.querySelector('.sold') ?? element).marginLeft
                )
            }
        })
        expect(fit).toMatchObject({ lines: 1, inside: true, inCard: true, round: true })
        expect(fit.circle).toBeCloseTo(22, 0)
        fits.push({ ...fit, sold: fit.sold ? fit.sold + fit.soldGap : 0 })
    }
    // Six circles and "All sold" fit one line, in every card.
    const sold = Math.max(...fits.map((fit) => fit.sold))
    for (const fit of fits) {
        expect(MOST_SHARES * (fit.circle + fit.gap) + sold).toBeLessThanOrEqual(fit.room)
    }
}

// The Shared city scenario's PA card: Rhys holds two of its three shares, so two circles with
// "R", then one open circle, and no "All sold"; the line named once with the count; the other
// cards as the state has them.
export async function expectTwoSharesOfOne(page: Page, cards: Locator) {
    await expectShareCircles(page, cards)
    const line = cards.and(page.locator('[data-railroad="PA"]')).locator('.shares')
    await expect(line.locator('.share.seat')).toHaveText(['R', 'R'])
    await expect(line.locator('.share.open')).toHaveCount(1)
    await expect(line.locator('.sold')).toHaveCount(0)
    await expect(line).toHaveAccessibleName('Shares: Rhys 2, 1 left')
    await expect(line.locator('.share').first()).toBeVisible()
}
