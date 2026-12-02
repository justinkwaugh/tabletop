import { expect, test, type Locator, type Page } from '@playwright/test'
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

// Opens the Chicago scenario and passes its Wabash auction out, so Dana is choosing a Decision.
export async function openChicagoTurn(page: Page) {
    await openScenario(page, 'Chicago and the wabash auction')
    for (let step = 0; step < 10; step++) {
        if (!(await session(page, (s) => s.gameState.machineState === 'ShareBidding'))) break
        await press(page, actionArea(page).getByRole('button', { name: 'Pass', exact: true }))
    }
    await expect(actionArea(page)).toContainText('Choose a Decision')
}

// The phone's tracks block under the map: the decision and industrial city tracks and the cubes.
export function tracks(page: Page) {
    return table(page).getByRole('region', { name: 'Tracks', exact: true })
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

// The zoom strip at the top of the map's frame, which the map keeps its drawing below.
const ZOOM_STRIP = 44

// The picks drawn whole inside the map's frame, under its zoom strip, by hex.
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
// column scrolled to its rest at the end of the sideways scroller, and the target the element
// found at its centre. Just after a press the page can find nothing but the document there for a
// frame or two; a tap then makes Playwright retry with a forced scroll that pushes the scroller
// off the game column, which no finger does.
async function expectTappable(target: Locator) {
    await expect(target).toBeEnabled()
    await expect(target).toBeInViewport({ ratio: 1 })
    await expect
        .poll(() =>
            target.evaluate((element) => {
                const scroller = element.closest('.table-scroller')
                const atColumn =
                    !scroller ||
                    scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft < 1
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
    const found = await table(page).evaluate((root) => {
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
