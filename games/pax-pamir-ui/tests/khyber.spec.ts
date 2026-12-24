import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    expectNoErrors,
    openScenario,
    panel,
    region,
    settle,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce', actionTimeout: 8_000 })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const machineState = (page: Page) => page.evaluate(() => window.ppSession.gameState.machineState)
const rupees = (page: Page, playerId: string) =>
    page.evaluate((id) => window.ppSession.gameState.getPlayerState(id).rupees, playerId)

const ring = (page: Page) => page.getByTestId('pp-ring')
const powers = (page: Page) => page.getByTestId('pp-powers')
const kept = (page: Page) => page.getByRole('group', { name: /^Capabilities of/ })

test('a capability is used from its slip for one action', async ({ page }) => {
    await openScenario(page, 'Capabilities')
    const before = await actionCount(page)
    await powers(page).getByRole('button', { name: 'Use Ghilzai Outreach' }).click()
    await region(page, 'Kandahar').click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 1)
    expect(
        await page.evaluate(() => {
            const { gameState, myPlayerId = '' } = window.ppSession
            return gameState.units.tribes.kandahar?.[myPlayerId]
        })
    ).toBe(1)
})

test('all capabilities are on the faction panel, and over the tableau those to use now', async ({
    page
}) => {
    await openScenario(page, 'Capabilities')
    const held = (part: ReturnType<typeof kept>) => part.locator('[data-capability] .name')
    const all = [
        'Dungeon',
        'Spy Recruiter',
        'Hiding',
        'Ghilzai Outreach',
        'Safe House',
        'Koh-i-Noor'
    ]
    await expect(held(kept(page))).toHaveText(all)
    await expect(held(powers(page))).toHaveText(all.filter((name) => name !== 'Safe House'))
    await expect(held(ring(page))).toHaveCount(0)
    await powers(page).getByRole('button', { name: 'Use Spy Recruiter' }).click()
    await expect(held(powers(page))).toHaveCount(5)
})

test('the row of capabilities stays, and releases a prisoner, with no action left', async ({
    page
}) => {
    await openScenario(page, 'Capabilities')
    for (let count = 0; count < 2; count++) {
        await powers(page).getByRole('button', { name: 'Use Ghilzai Outreach' }).click()
        await region(page, 'Kandahar').click()
        await settle(page)
    }
    expect(await page.evaluate(() => window.ppSession.gameState.turn.actionsLeft)).toBe(0)
    await expect(powers(page).getByRole('button', { name: /^Use/ })).toHaveCount(0)
    await expect(kept(page).getByRole('button', { name: 'Dungeon, active' })).toBeVisible()
    await expect(powers(page).getByRole('button', { name: 'Release a prisoner' })).toBeEnabled()
})

test('the row of capabilities waits, in place, while units are placed', async ({ page }) => {
    await openScenario(page, 'Terror tactics')
    const names = powers(page).locator('[data-capability] .name')
    const before = await names.allTextContents()
    expect(before.length).toBeGreaterThan(0)
    await page.evaluate(() => {
        const session = window.ppSession
        session.buy(217, { augments: 74 })
    })
    await expect.poll(() => machineState(page)).toBe('PlacingUnits')
    await settle(page)
    await expect(names).toHaveText(before)
    await expect(powers(page).getByRole('button', { name: /^Use/ }).first()).toBeDisabled()
})

test('Koh-i-Noor takes a standing order to pay, kept until it is changed', async ({ page }) => {
    await openScenario(page, 'Capabilities')
    const cover = kept(page).getByRole('button', { name: 'Koh-i-Noor, inactive' })
    await cover.click({ position: { x: 12, y: 8 } })
    const order = page.getByRole('group', { name: 'When a Topple is bought' })
    await order.getByRole('button', { name: /^Pay the 2 rupees/ }).click()
    await settle(page)
    await cover.click({ position: { x: 12, y: 8 } })
    await expect(order.getByRole('button', { name: /^Pay the 2 rupees/ })).toHaveAttribute(
        'aria-pressed',
        'true'
    )
})

test('a campaign waits for the owner of Supply Raid, who stops it', async ({ page }) => {
    await openScenario(page, 'Supply raid')
    const before = await rupees(page, 'vera')
    await expect(panel(page)).toContainText(/is about to march/)
    await panel(page).getByRole('button', { name: 'Tajik Warband' }).click()
    await settle(page)
    expect(await machineState(page)).toBe('Acting')
    expect(await rupees(page, 'vera')).toBe(before - 2)
})

test('an action let through is carried out at once', async ({ page }) => {
    await openScenario(page, 'Man on the inside')
    const target = await page.evaluate(() => {
        const { held } = window.ppSession.gameState
        return held && 'targetId' in held ? held.targetId : undefined
    })
    expect(target).toBeDefined()
    await panel(page).getByRole('button', { name: 'Let it happen' }).click()
    await settle(page)
    expect(await machineState(page)).toBe('Acting')
    expect(
        await page.evaluate((id) => window.ppSession.gameState.ownerOf(id ?? 0), target)
    ).toBeUndefined()
})

test('the spy that stops an action is picked on its card', async ({ page }) => {
    await openScenario(page, 'Man on the inside')
    await ring(page).getByRole('button', { name: 'Mohan Lal' }).click()
    await settle(page)
    expect(await machineState(page)).toBe('Acting')
    await expect(ring(page).getByRole('button', { name: 'Russo-Persian Trade' })).toHaveCount(1)
})

test('units a Headline removes are chosen one by one and sent together', async ({ page }) => {
    await openScenario(page, 'Units to remove')
    const before = await actionCount(page)
    const send = panel(page).getByRole('button', { name: /^Remove 2/ })
    await expect(send).toBeDisabled()
    const roads = page.getByTestId('pp-map').getByRole('button', { name: /road/ })
    await roads.first().click()
    await expect(panel(page)).toContainText('Press 1 more')
    await expect(send).toBeDisabled()
    await roads.first().click()
    expect(await actionCount(page)).toBe(before)
    await send.click()
    await settle(page)
    expect(await actionCount(page)).toBeGreaterThan(before)
})

test('in a player’s own view the setting changes in another player’s turn, unseen by others', async ({
    page
}) => {
    await openScenario(page, 'Supply raid')
    await page.getByRole('button', { name: 'Options' }).click()
    await page.getByText('Protected mode').click()
    const view = page.getByLabel('Protected view')
    await view.selectOption('vera')
    await settle(page)
    await panel(page).getByRole('button', { name: 'Let it happen' }).click()
    await settle(page)
    expect(await machineState(page)).toBe('Acting')
    expect(await page.evaluate(() => window.ppSession.isMyTurn)).toBe(false)

    const mark = kept(page).getByRole('button', { name: 'Supply Raid: Asks if mine' })
    await mark.click()
    await page.getByRole('button', { name: 'Always ask me' }).click()
    await settle(page)
    await expect(kept(page).getByRole('button', { name: 'Supply Raid: Always asks' })).toBeVisible()

    await view.selectOption('flo')
    await expect.poll(() => page.evaluate(() => window.ppSession.myPlayerId)).toBe('flo')
    await settle(page)
    await expect(page.getByTestId('pp-map')).toBeVisible()
    await expect(page.getByRole('button', { name: /Always asks|Asks if mine/ })).toHaveCount(0)

    await view.selectOption('vera')
    await expect(kept(page).getByRole('button', { name: 'Supply Raid: Always asks' })).toBeVisible()
})

test('an order given with a choice in hand leaves the choice alone', async ({ page }) => {
    await openScenario(page, 'Capabilities')
    await powers(page).getByRole('button', { name: 'Use Ghilzai Outreach' }).click()
    await expect(panel(page)).toContainText('Press the region the tribe goes to')
    await kept(page)
        .getByRole('button', { name: 'Koh-i-Noor, inactive' })
        .click({ position: { x: 12, y: 8 } })
    await page.getByRole('button', { name: /^Pay the 2 rupees/ }).click()
    await settle(page)
    await expect(panel(page)).toContainText('Press the region the tribe goes to')
})

test('a prisoner can be let go after the Dungeon is lost', async ({ page }) => {
    await openScenario(page, 'Capabilities')
    await page.getByTestId('pp-market').getByRole('button', { name: 'Increasing Overhead' }).click()
    await page.getByRole('button', { name: /and it happens$/ }).click()
    await settle(page)
    for (const name of [
        'Spy Recruiter',
        'Hiding',
        'Ghilzai Outreach',
        'Safe House',
        'Koh-i-Noor'
    ]) {
        await panel(page).getByRole('button', { name, exact: true }).click()
    }
    await panel(page)
        .getByRole('group', { name: 'Put the last rupee on' })
        .getByRole('button')
        .first()
        .click()
    await panel(page).getByRole('button', { name: /^Pay/ }).click()
    await settle(page)
    await expect(kept(page).getByRole('button', { name: /^Dungeon/ })).toHaveCount(0)
    await powers(page).getByRole('button', { name: 'Release a prisoner' }).click()
    await panel(page).getByRole('button', { name: 'Dost Mohammad' }).click()
    await settle(page)
    expect(
        await page.evaluate(() => {
            const { gameState, myPlayerId = '' } = window.ppSession
            return gameState.getPlayerState(myPlayerId).prisoners
        })
    ).toEqual([])
})
