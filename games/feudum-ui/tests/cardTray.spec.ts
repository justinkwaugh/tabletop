import type { Locator, Page } from '@playwright/test'
import { expect, test } from './errorWatch.js'
import { boxOf, openBenchTable, playFromHand, settled, shot } from './helpers.js'
import { panel } from './locators.js'

const tray = (page: Page) => panel(page).locator('[data-card-tray]')
const played = (page: Page) => page.locator('[data-played-slot]')

async function pressCard(page: Page, name: RegExp) {
    await playFromHand(page, name)
}

async function playedAt(page: Page): Promise<string> {
    const { x, y } = await boxOf(played(page).locator('[data-played-card]').first())
    return `${Math.round(x)},${Math.round(y)}`
}

async function trayFit(box: Locator) {
    return box.evaluate((node) => {
        const outer = node.getBoundingClientRect()
        const style = getComputedStyle(node)
        const inner = [...node.children].map((child) => child.getBoundingClientRect())
        const left = Math.min(...inner.map(({ left }) => left))
        const right = Math.max(...inner.map(({ right }) => right))
        const around =
            parseFloat(style.paddingLeft) +
            parseFloat(style.paddingRight) +
            parseFloat(style.borderLeftWidth) +
            parseFloat(style.borderRightWidth)
        return { width: outer.width, content: right - left + around }
    })
}

test('Playing a card: a tray of mode buttons is as wide as they are, and the played card stays put as a Move step changes its pips', async ({
    page
}) => {
    await openBenchTable(page, 'cardTray')
    await pressCard(page, /^Explore/)
    await expect(tray(page)).toBeVisible()
    await expect(tray(page).getByRole('button', { name: 'Forfeit', exact: true })).toHaveCount(0)
    const fit = await trayFit(tray(page))
    expect(fit.width).toBeLessThanOrEqual(fit.content + 2)
    await shot(page, 'tray-two-buttons')

    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await pressCard(page, /^Move/)
    const before = await playedAt(page)
    await expect(tray(page)).toHaveCount(0)
    const pips = played(page).locator('[data-steps-left]')
    const step = await pips.getAttribute('data-steps-left')
    await page
        .locator('[data-board-surface] [data-pick^="space:"][data-pick-role="lit"]')
        .first()
        .click()
    await settled(page)
    expect(await pips.getAttribute('data-steps-left')).not.toBe(step)
    expect(await playedAt(page)).toEqual(before)
})

test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    test('Playing a card: the played card takes the hand’s place, the hand hidden, and the tray stays in the panel', async ({
        page
    }) => {
        await openBenchTable(page, 'cardTray')
        await pressCard(page, /^Explore/)
        await expect(tray(page)).toBeVisible()
        await expect(page.locator('[data-bottom-hand]')).toHaveCount(0)
        const slot = page.locator('[data-played-in-hand] [data-played-slot]')
        await expect(slot.locator('[data-played-card="explore"]')).toBeVisible()
        await expect(panel(page).locator('[data-played-slot]')).toHaveCount(0)
        await shot(page, 'tray-two-buttons-phone')
    })
})
