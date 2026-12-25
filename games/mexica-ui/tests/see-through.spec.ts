import { expect, test, type Page } from '@playwright/test'
import { actionCount, expectNoErrors, openScenario, settle, watchErrors } from './harness.js'

const FADED = 'svg.mx-board .temple.see-through'
const FADED_PILLI = 'svg.mx-board .pilli.see-through'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

// A point on a temple's upper part that lies over a square the Pilli Mexica can walk to behind it,
// and one on such a square clear of every temple.
async function walkPoints(page: Page) {
    const points = await page.evaluate(() => {
        const temples = [...document.querySelectorAll('svg.mx-board .temple image')].map((node) =>
            node.getBoundingClientRect()
        )
        const over = (x: number, y: number) =>
            temples.some((box) => x > box.left && x < box.right && y > box.top && y < box.bottom)
        let covered: { x: number; y: number } | undefined
        let clear: { x: number; y: number } | undefined
        for (const node of document.querySelectorAll('svg.mx-board .hit.active')) {
            const box = node.getBoundingClientRect()
            const x = box.x + box.width / 2
            const low = box.bottom - 2
            if (document.elementFromPoint(x, low) !== node) continue
            if (over(x, low)) covered ??= { x, y: low }
            else if (!over(x, box.y + box.height / 2)) clear ??= { x, y: box.y + box.height / 2 }
        }
        return { covered, clear }
    })
    if (points.covered === undefined || points.clear === undefined) throw new Error('No such walk')
    return { covered: points.covered, clear: points.clear }
}

// Where a Pilli Mexica's figure stands on the page, the viewer's own or the first of the others'
// with a founded district's token on the square behind it.
async function figure(page: Page, whose: 'mine' | 'hiding a token') {
    const at = await page.evaluate((whose) => {
        const { view, gameState, myPlayer } = window.mexicaSession
        const behind = (cell: number) => cell - view.nearer.column - view.nearer.row * 21
        const cell = gameState.players.find(({ playerId, pilli }) =>
            whose === 'mine'
                ? playerId === myPlayer?.id
                : playerId !== myPlayer?.id &&
                  pilli !== undefined &&
                  gameState.districts.some((district) => district.cell === behind(pilli))
        )?.pilli
        const svg = document.querySelector<SVGSVGElement>('svg.mx-board')
        if (cell === undefined || svg === null) return undefined
        const [shown, frame, centre] = [
            svg.getBoundingClientRect(),
            svg.viewBox.baseVal,
            view.centre(cell)
        ]
        const scale = shown.width / frame.width
        return {
            x: shown.left + (centre.x - frame.x) * scale,
            y: shown.top + (centre.y - 14 - frame.y) * scale
        }
    }, whose)
    if (at === undefined) throw new Error('No such Pilli Mexica')
    return at
}

test("another player's figure under the mouse is seen through, the viewer's own not", async ({
    page
}) => {
    await openScenario(page, 'Middle game')
    const { x, y } = await figure(page, 'hiding a token')
    await page.mouse.move(x, y)
    await expect(page.locator(FADED_PILLI)).toHaveCount(1)
    const own = await figure(page, 'mine')
    await page.mouse.move(own.x, own.y)
    await expect(page.locator(FADED_PILLI)).toHaveCount(0)
})

test('a temple under the mouse is seen through until it leaves', async ({ page }) => {
    await openScenario(page, 'Canal rides')
    const { covered, clear } = await walkPoints(page)
    await page.mouse.move(covered.x, covered.y)
    await expect(page.locator(FADED)).toHaveCount(1)
    await page.mouse.move(clear.x, clear.y)
    await expect(page.locator(FADED)).toHaveCount(0)
})

test.describe('by touch', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    async function finger(page: Page) {
        const client = await page.context().newCDPSession(page)
        const send = (
            type: 'touchStart' | 'touchMove' | 'touchEnd',
            points: { x: number; y: number }[]
        ) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points })
        return {
            down: (at: { x: number; y: number }) => send('touchStart', [at]),
            up: () => send('touchEnd', [])
        }
    }

    test('a hold on a temple sees through it and chooses nothing', async ({ page }) => {
        await openScenario(page, 'Canal rides')
        const before = await actionCount(page)
        const { covered } = await walkPoints(page)
        const { down, up } = await finger(page)
        await down(covered)
        await expect(page.locator(FADED)).toHaveCount(1)
        await up()
        await expect(page.locator(FADED)).toHaveCount(0)
        await page.waitForTimeout(400)
        expect(await actionCount(page)).toBe(before)

        // A quick tap there still walks.
        await page.touchscreen.tap(covered.x, covered.y)
        await expect.poll(() => actionCount(page)).toBe(before + 1)
        await settle(page)
    })

    test("a hold on another player's figure sees through it", async ({ page }) => {
        await openScenario(page, 'Canal rides')
        const { down, up } = await finger(page)
        await down(await figure(page, 'hiding a token'))
        await expect(page.locator(FADED_PILLI)).toHaveCount(1)
        await up()
        await expect(page.locator(FADED_PILLI)).toHaveCount(0)
    })

    test('a press held off the temples is a tap', async ({ page }) => {
        await openScenario(page, 'Canal rides')
        const before = await actionCount(page)
        const { clear } = await walkPoints(page)
        const { down, up } = await finger(page)
        await down(clear)
        await page.waitForTimeout(450)
        await expect(page.locator(FADED)).toHaveCount(0)
        await up()
        await expect.poll(() => actionCount(page)).toBe(before + 1)
        await settle(page)
    })
})

test('a move cost keeps clear of the temples in front of it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    for (const scenario of ['Canal rides', 'Jump over', 'Pilli cover']) {
        await openScenario(page, scenario)
        await page.evaluate(() => {
            if (!window.mexicaSession.moveCosts) window.mexicaSession.toggleMoveCosts()
        })
        await expect(page.locator('.cost-number').first()).toBeVisible()
        // The share of each number's height that a temple's picture lies over.
        const covered = await page.evaluate(() => {
            const temples = [...document.querySelectorAll('svg.mx-board .temple image')].map(
                (node) => node.getBoundingClientRect()
            )
            return [...document.querySelectorAll('.cost-number')].map((node) => {
                const box = node.getBoundingClientRect()
                const x = box.x + box.width / 2
                // The digits stand on the text's line, a fifth of its box from the foot.
                const foot = box.bottom - box.height * 0.2
                const height = box.height * 0.6
                const tops = temples
                    .filter((t) => x > t.left && x < t.right && t.bottom > foot && t.top < foot)
                    .map((t) => (foot - t.top) / height)
                return Math.max(0, ...tops)
            })
        })
        expect(Math.max(...covered)).toBeLessThan(0.35)
    }
})
