import { expect, test, type Page } from '@playwright/test'
import type { BoardLookPreference } from '@tabletop/prairie-railroads'
import type { PrairieGameSession } from '../src/lib/model/session.svelte.js'

declare global {
    interface Window {
        prairieSession: PrairieGameSession
    }
}

// Every harness scenario (src/scenarios), by the name the harness lists it under.
export const SCENARIOS = [
    'Initial auction',
    'Free first segment',
    'Choose a card',
    'Choose a card without pay dividends',
    'Choose a card with the deck empty',
    'Growth result',
    'Growth fallback',
    'Railroad choice',
    'Build targets',
    'Drawn construct track',
    'Double build',
    'Delegation',
    'Offer stock own card',
    'Offer stock drawn card',
    'Offer stock auction',
    'Own share auction',
    'Game end',
    'Game end on a played card',
    'Game end out of cards',
    'Game end tied',
    'Game called'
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
                'return window.prairieSession = getContext();'
            )
        })
    })
}

export function table(page: Page) {
    return page.locator('[data-game-ui="prairie-railroads"]')
}

export function actionArea(page: Page) {
    return table(page).locator('.action-area').first()
}

export function map(page: Page) {
    return table(page).getByRole('img', { name: 'Map' })
}

// Waits until the session has published its state and is not busy with an action.
export async function settle(page: Page) {
    await expect
        .poll(() => page.evaluate(() => !!window.prairieSession && !window.prairieSession.busy))
        .toBe(true)
}

// Holds the next save open until released, as a slow connection would: the harness keeps the
// game in the browser's local store, and the save's transaction is kept busy so it does not land.
export async function holdNextSave(page: Page) {
    await page.evaluate(() => {
        const put = IDBObjectStore.prototype.put
        let held = true
        window.addEventListener('release-save', () => (held = false), { once: true })
        const keepOpen = (store: IDBObjectStore) => {
            if (held) store.count().onsuccess = () => keepOpen(store)
        }
        IDBObjectStore.prototype.put = function (
            this: IDBObjectStore,
            ...args: Parameters<IDBObjectStore['put']>
        ) {
            IDBObjectStore.prototype.put = put
            const request = put.apply(this, args)
            keepOpen(this)
            return request
        }
    })
}

export async function releaseSave(page: Page) {
    await page.evaluate(() => window.dispatchEvent(new Event('release-save')))
    await settle(page)
}

// Opens one of the harness's scenarios by name, in hotseat, so the seat on screen is the one
// the state waits on.
export async function openScenario(page: Page, name: string) {
    await exposeSession(page)
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByRole('button', { name, exact: true }).click()
    await expect(map(page)).toBeVisible({ timeout: 20_000 })
    await settle(page)
}

// Starts a new hotseat game in the harness with the first `count` of the example seats; it opens
// on the first initial offering.
export async function newGame(page: Page, count: number) {
    await exposeSession(page)
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'New game', exact: true }).click()
    await page.getByPlaceholder('choose a name for your game').fill('Prairie')
    await page.getByRole('button', { name: String(count), exact: true }).click()
    const names = page.getByPlaceholder('player name')
    await expect(names).toHaveCount(count)
    const seats = ['Dana', 'Rhys', 'Ann', 'Tovah', 'Imre']
    // The first seat is the harness user.
    for (let i = 1; i < count; i++) await names.nth(i).fill(seats[i])
    await page.getByRole('button', { name: 'Create Game', exact: true }).click()
    await expect(map(page)).toBeVisible({ timeout: 20_000 })
    await settle(page)
}

// Shows the table as one seat (by player id) or as a spectator, through the harness's
// protected mode.
export async function viewAs(page: Page, view: string) {
    const picker = page.getByLabel('Protected view', { exact: true })
    if (!(await picker.isVisible())) {
        await page.getByRole('button', { name: 'Options' }).click()
        await page.getByText('Protected mode', { exact: true }).click()
        await page.getByRole('button', { name: 'Options' }).click()
    }
    await picker.selectOption(view)
    await expect(map(page)).toBeVisible({ timeout: 20_000 })
    await settle(page)
}

// Reads from the session on the page; the reader runs there, so it may use only its argument.
export function session<T>(page: Page, read: (session: PrairieGameSession) => T): Promise<T> {
    return page.evaluate<T>(`(${read.toString()})(window.prairieSession)`)
}

// The board-look button beside the map's zoom and full-screen buttons.
export function boardLookButton(page: Page) {
    return table(page).locator('[data-board-look-button]')
}

// Switches the board to a look with its button, as a player would, unless it is on it already,
// and waits for its ground.
export async function chooseBoardLook(page: Page, look: BoardLookPreference) {
    const button = boardLookButton(page)
    if ((await button.getAttribute('aria-label')) !== `Board look: ${look}`) {
        if (test.info().project.use.hasTouch) await button.tap()
        else await button.click()
    }
    await expect(button).toHaveAccessibleName(`Board look: ${look}`)
    await expect(map(page).locator('g.ground')).toHaveAttribute('data-board-look', look)
}

// Taps a control. A target on the map that the cover fit has panned out of its frame is brought
// in the way a player would, with the map's Zoom out, rather than by Playwright's scrolling, which
// would slide the table sideways under the railroads' pane peeking in at the right edge.
export async function tap(page: Page, target: ReturnType<Page['locator']>) {
    const frame = target.locator('xpath=ancestor::*[contains(@class, "board-frame")]')
    if ((await frame.count()) === 0) {
        await target.tap()
        return
    }
    const placed = () =>
        target.evaluate((element) => {
            const view = element.closest('.board-frame')?.getBoundingClientRect()
            const box = element.getBoundingClientRect()
            const x = box.left + box.width / 2
            const y = box.top + box.height / 2
            const inside =
                !!view &&
                x > view.left + 8 &&
                x < view.right - 8 &&
                y > view.top + 52 &&
                y < view.bottom - 8
            return { x, y, inside }
        })
    const zoomOut = frame.getByRole('button', { name: 'Zoom out' })
    for (let step = 0; step < 12 && !(await placed()).inside; step++) {
        if (await zoomOut.isDisabled()) break
        await zoomOut.tap()
        // Apart, as a player's taps are, so two are not read as a double tap.
        await page.waitForTimeout(400)
    }
    const { x, y } = await placed()
    await page.touchscreen.tap(x, y)
}

// Presses a control the way the device would: a tap on a touch screen, a click otherwise.
export async function press(page: Page, target: ReturnType<Page['locator']>) {
    if (test.info().project.use.hasTouch) {
        await tap(page, target)
    } else {
        await target.click()
    }
    await settle(page)
}

// Nothing in the title's DOM, including titles and labels, reads as rules or a formula.
export async function expectNoRulesText(page: Page) {
    const found = await table(page).evaluate((root) => {
        const banned = [/÷/, /rounded up/i, /income ÷/i, /\brules?\b/i]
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
