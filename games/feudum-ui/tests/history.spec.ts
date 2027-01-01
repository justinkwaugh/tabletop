import type { Point } from '@tabletop/common'
import type { Page } from '@playwright/test'
import { expect, test } from './errorWatch.js'
import type { MotionFrame } from '../src/lib/testing/motionTablePage.js'
import {
    createGame,
    declineAfterSteps,
    openMotionTable,
    playFromHand,
    playToCards,
    settled,
    shot,
    wholeLog
} from './helpers.js'
import { panel } from './locators.js'
import { openFixture } from './scenarioTable.js'

const problems = new WeakMap<Page, string[]>()

test.beforeEach(({ page }) => {
    const seen: string[] = []
    problems.set(page, seen)
    page.on('pageerror', (error) => seen.push(error.message))
    page.on('console', (message) => {
        if (/Error (applying|handling|presenting)/.test(message.text())) {
            seen.push(message.text())
        }
    })
})

test.afterEach(({ page }) => {
    expect(problems.get(page)).toEqual([])
})

async function playAMove(page: Page, nameOf?: (seat: number) => string) {
    await createGame(page, nameOf)
    await playToCards(page)
    await playFromHand(page, 'Move')
    await settled(page)
    await page.locator('[data-pick-role="lit"]').first().locator('[role="button"]').click()
    await settled(page)
    await declineAfterSteps(page)
    await page.getByRole('tab', { name: 'History' }).click()
}

async function stepTo(page: Page, index: number) {
    await page.evaluate(
        (to) => window.feudumSession.history.goToActionIndex(to, { exact: true }),
        index
    )
    await settled(page)
}

const list = (page: Page) => page.locator('[data-history-list]')
const entry = (page: Page, first: number) => list(page).locator(`[data-first-index="${first}"]`)
const current = (page: Page) => page.evaluate(() => window.feudumSession.currentAction?.index)
const viewing = (page: Page) => page.evaluate(() => window.feudumSession.isViewingHistory)

test('R-X.1 A name in the log reads as the platform gives it', async ({ page }) => {
    await playAMove(page, (seat) => `seat ${seat}`)
    await wholeLog(page)
    // As painted, so that a style that changes the letters counts too.
    const painted = await list(page).innerText()
    expect(painted).toMatch(/^seat [1-4]\b/m)
    expect(painted).not.toMatch(/Seat [1-4]/)
})

test('R-X.1 and so does the name of a row, whose sentence begins with it', async ({ page }) => {
    await openFixture(page, 'log-turn')
    await page.evaluate(async () => {
        const { host, reload } = window.feudumFixture
        for (const player of host.game.players) {
            player.name = player.name.toLowerCase()
        }
        await reload()
    })
    await page.getByRole('tab', { name: 'History' }).click()
    const painted = await (await wholeLog(page)).innerText()
    await expect(
        list(page)
            .getByRole('img', { name: /^esme collected the silver mine/ })
            .first()
    ).toBeAttached()
    expect(painted).toMatch(/^esme$/m)
    expect(painted).not.toMatch(/Ana|Bram|Dov|Esme/)
})

test('S61 S64 R-2.2 The hotseat log: grouped, jumped and replayed, and the seat stays who it was', async ({
    page
}) => {
    await playAMove(page)
    await shot(page, 'log')

    // Four seats' goods and pawns are 0 to 7, the round starts at 8, hands 9 to 12 and their reveal
    // 13.
    const hands = entry(page, 9)
    await expect(hands).toHaveAttribute('data-history-entry', 'hands')
    await expect(hands).toHaveAttribute('data-last-index', '13')
    await expect(hands.locator('[data-action-line]')).toHaveCount(4)
    // R-3.1-H1 No pouch held a good.
    await expect(hands).toHaveAccessibleName('All finalised')
    await expect(hands.locator('[data-history-opens]')).toHaveCount(1)
    await expect(hands.locator('[data-history-replay]')).toHaveCount(0)
    const turn = entry(page, 14)
    await expect(turn).toHaveAttribute('data-history-entry', 'turn')
    await expect(turn.locator('[data-action-line]').first()).toHaveAttribute(
        'data-action-line',
        /moved/
    )
    await expect(list(page).locator('[data-history-entry]').first()).toHaveAttribute(
        'data-first-index',
        '14'
    )
    await expect(list(page).locator('[data-history-entry]').nth(1)).toHaveAttribute(
        'data-first-index',
        '9'
    )
    const divider = (kind: 'round' | 'epoch') =>
        list(page).locator(`[data-history-divider="${kind}"]`)
    await expect(divider('round').getByRole('img', { name: 'Round 1', exact: true })).toBeVisible()
    await expect(divider('epoch').getByRole('img', { name: 'Epoch I', exact: true })).toBeVisible()

    const seat = await page.evaluate(() => window.feudumSession.myPlayerId)
    const frames = await page.evaluate(async () => {
        const session = window.feudumSession
        const list = document.querySelector('[data-history-list]')
        if (list === null) {
            throw new Error('The History tab shows its list')
        }
        const seen: { text: string; viewing: boolean; index?: number; refused: boolean }[] = []
        let running = true
        const sample = () => {
            if (running) {
                seen.push({
                    text: list.textContent ?? '',
                    viewing: session.isViewingHistory,
                    index: session.currentAction?.index,
                    refused: [...list.querySelectorAll('button')].every((each) => each.disabled)
                })
                requestAnimationFrame(sample)
            }
        }
        requestAnimationFrame(sample)
        const button = list.querySelector<HTMLButtonElement>(
            '[data-first-index="14"] [data-history-replay]'
        )
        button?.click()
        do {
            await new Promise((done) => setTimeout(done, 50))
        } while (session.historyLog.replaying)
        running = false
        return seen
    })
    expect(frames.some(({ viewing }) => viewing)).toBe(true)
    expect(frames.filter(({ viewing }) => viewing).every(({ refused }) => refused)).toBe(true)
    expect([...new Set(frames.map(({ text }) => text))]).toHaveLength(1)
    await settled(page)
    expect(await viewing(page)).toBe(false)
    expect(await page.evaluate(() => window.feudumSession.myPlayerId)).toBe(seat)

    await stepTo(page, 14)
    expect(await viewing(page)).toBe(true)
    expect(await current(page)).toBe(14)
    await expect(panel(page)).toHaveCount(0)
    await expect(page.locator('[data-history-description] [data-action-line]')).toHaveAttribute(
        'data-action-line',
        /moved/
    )
    await shot(page, 'jump-turn')

    await stepTo(page, 8)
    expect(await current(page)).toBe(8)
    expect(await page.evaluate(() => window.feudumSession.gameState.machineState)).toBe(
        'SelectingHands'
    )
    await shot(page, 'jump-round')
})

type Placed = MotionFrame & Point

function standings(frames: readonly MotionFrame[]): Placed[] {
    return frames
        .filter((frame): frame is Placed => frame.x !== undefined && frame.y !== undefined)
        .filter(
            (frame, index, all) =>
                index === 0 ||
                Math.hypot(frame.x - all[index - 1].x, frame.y - all[index - 1].y) > 0.25
        )
}

test('S64 R-3.7.1, R-3.7.4 Replaying a Move: the steps along the route, then the pilfer, then back', async ({
    page
}) => {
    await openMotionTable(page, 'openPilferTable()')
    await expect(page.locator('[data-plate-tag]')).toHaveCount(0)
    const before = await page.evaluate(() => window.motionTable.tableText())

    const frames = await page.evaluate(() => window.motionTable.replay())

    expect(standings(frames).length).toBeGreaterThan(5)
    const last = frames.at(-1)
    expect(last?.updating).toBe(false)
    const [ended] = standings(frames.filter(({ x }) => x !== undefined).slice(-1))
    const firstShown = frames.findIndex(({ shownTokens }) => shownTokens.includes('good'))
    expect(firstShown).toBeGreaterThan(0)
    const farthest = Math.max(
        ...standings(frames.slice(0, firstShown)).map(({ x, y }) =>
            Math.hypot(x - ended.x, y - ended.y)
        )
    )
    expect(farthest).toBeGreaterThan(20)
    expect(frames[firstShown].x).toBeCloseTo(ended.x, 0)
    expect(frames[firstShown].y).toBeCloseTo(ended.y, 0)
    expect(last?.tokens).toEqual([])
    expect(await viewing(page)).toBe(false)
    expect(await page.evaluate(() => window.motionTable.tableText())).toBe(before)
})

async function scoreTabsDuring(page: Page, run: () => Promise<unknown>): Promise<string[]> {
    await page.evaluate(() => {
        const seen = new Set<string>()
        Object.assign(window, { scoreTabsSeen: seen })
        const sample = () => {
            for (const tab of document.querySelectorAll('[data-token="score"] [data-score-tab]')) {
                seen.add(tab.textContent?.trim() ?? '')
            }
            if (Reflect.get(window, 'scoreTabsSeen') === seen) {
                requestAnimationFrame(sample)
            }
        }
        requestAnimationFrame(sample)
    })
    await run()
    return page.evaluate(() => {
        const seen = Reflect.get(window, 'scoreTabsSeen') as Set<string>
        Reflect.deleteProperty(window, 'scoreTabsSeen')
        return [...seen]
    })
}

test('S64 R-4.12 Replaying a dawn: the epoch marker moves and the scores stand where they are earned, then back', async ({
    page
}) => {
    await openMotionTable(page, 'openDawnTable()')
    const before = await page.evaluate(() => window.motionTable.tableText())

    const replaying = page.evaluate(() => window.motionTable.replay('epoch-marker'))
    await page.waitForTimeout(1_000)
    await page.screenshot({ path: test.info().outputPath('dawn-replaying.png') })
    const marker = await replaying

    expect(standings(marker).length).toBeGreaterThan(5)
    await settled(page)
    expect(await viewing(page)).toBe(false)
    expect(await page.evaluate(() => window.motionTable.tableText())).toBe(before)
    await page.screenshot({ path: test.info().outputPath('dawn-replayed.png') })

    const shown = await scoreTabsDuring(page, () =>
        page.evaluate(() => window.motionTable.replay('epoch-marker'))
    )
    expect(shown.length).toBeGreaterThan(0)
    await settled(page)
    expect(await page.locator('[data-flight]').count()).toBe(0)
    expect(await page.evaluate(() => window.motionTable.tableText())).toBe(before)
})

test('S64 R-4.12 Replaying a dawn on a phone: the scores stand on the map, then back', async ({
    page
}) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await openMotionTable(page, 'openDawnTable()')
    const before = await page.evaluate(() => window.motionTable.tableText())
    await expect(page.locator('[data-score-ring], [data-score-space]')).toHaveCount(0)
    const shown = await scoreTabsDuring(page, () =>
        page.evaluate(() => window.motionTable.replay('epoch-marker'))
    )
    expect(shown.length).toBeGreaterThan(0)
    await settled(page)
    expect(await viewing(page)).toBe(false)
    expect(await page.evaluate(() => window.motionTable.tableText())).toBe(before)
})

test.describe('on a phone', () => {
    test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

    test('S64 R-2.2 The log fits, and each of its buttons is big enough to tap', async ({
        page
    }) => {
        await playAMove(page)
        await shot(page, 'phone-log')

        const buttons = list(page).locator('[data-history-replay], [data-history-opens]')
        expect(await buttons.count()).toBeGreaterThan(1)
        for (const button of await buttons.all()) {
            const box = await button.boundingBox()
            expect(box?.height).toBeGreaterThanOrEqual(44)
            expect(box?.width).toBeGreaterThanOrEqual(44)
        }
        const wide = await list(page).evaluate((element) => ({
            across: element.scrollWidth - element.clientWidth,
            right: element.getBoundingClientRect().right
        }))
        expect(wide.across).toBe(0)
        expect(wide.right).toBeLessThanOrEqual(375)

        await entry(page, 14).locator('[data-history-opens]').tap()
        await expect(page.locator('[data-moment]')).toBeVisible()
        await settled(page)
        expect(await viewing(page)).toBe(false)
    })
})
