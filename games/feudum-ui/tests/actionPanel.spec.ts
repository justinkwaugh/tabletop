import { locationKindOf } from '@tabletop/feudum'
import type { Page } from '@playwright/test'
import { expect, test } from './errorWatch.js'
import {
    createGame,
    declineAfterSteps,
    playToCards,
    playToHands,
    playToPawn,
    settled,
    shot
} from './helpers.js'
import { panel, primary, lit, bright, enlarged } from './locators.js'

const problems = new WeakMap<Page, string[]>()

test.beforeEach(({ page }) => {
    const seen: string[] = []
    problems.set(page, seen)
    page.on('pageerror', (error) => seen.push(error.message))
    page.on('console', (message) => {
        if (/Error (applying|handling)/.test(message.text())) {
            seen.push(message.text())
        }
    })
})

test.afterEach(({ page }) => {
    expect(problems.get(page)).toEqual([])
})

const handFace = (page: Page, label: string) =>
    page.locator(`[data-hand-mode="playing"] [data-hand-card] button.face[aria-label="${label}"]`)

test('S2 R-1.4.9 the spaces are lit from the start; a space pressed asks for its die beside it', async ({
    page
}) => {
    await createGame(page)
    await playToPawn(page)
    await expect(panel(page).locator('[data-rows="characters"]')).toHaveCount(0)
    await expect.poll(() => lit(page).count()).toBe(6)
    await lit(page).first().locator('[role="button"]').first().click()
    await settled(page)
    const dice = page.locator('[data-board-popup] [data-popup-dice] [data-row]')
    await expect(dice).toHaveCount(6)
    await expect(dice.first().locator('[data-die] svg')).toBeVisible()
    await expect(dice.first().locator('[data-badge]')).toBeVisible()
    await shot(page, 'characters-popup')
})

test('S4 to S8 R-3.1 the eleven at the bottom, the magnifier, the king, and nothing in the panel', async ({
    page
}) => {
    await createGame(page)
    await playToHands(page)
    await expect(
        panel(page).locator(
            '[data-finalise-seat], [data-cards="draft"], [data-plan], [data-hand-count], [data-primary]'
        )
    ).toHaveCount(0)
    const cards = page.locator('[data-bottom-hand] [data-hand-card]')
    await expect(cards).toHaveCount(11)
    await shot(page, 'draft-empty')

    await cards.first().hover()
    await cards.first().locator('[data-enlarge]').click()
    await expect(enlarged(page)).toBeVisible()
    await shot(page, 'draft-enlarged')
    await page.keyboard.press('Escape')
    await expect(enlarged(page)).toHaveCount(0)
    await expect(page.locator('[data-hand-card][data-picked]')).toHaveCount(0)

    for (const index of [0, 1, 2, 3]) {
        await cards.nth(index).locator('button.face').click()
    }
    await expect(page.locator('[data-hand-card][data-picked]')).toHaveCount(4)
    await shot(page, 'draft-four-picked')

    const king = page.locator('[data-king]')
    await expect(king).toHaveAccessibleName("Long live the king · can't be undone")
    await king.click()
    await settled(page)
    // A shared screen: the next seat drafts its own hand, none of it picked.
    await expect(page.locator('[data-hand-card][data-picked]')).toHaveCount(0)
    await expect(page.locator('[data-bottom-hand]')).toHaveAttribute('data-hand-mode', 'drafting')
    await shot(page, 'draft-next-seat')
})

test('S5 R-3.3 a pouch good the seat does not hold is not drawn, and no line says why', async ({
    page
}) => {
    await createGame(page)
    await playToHands(page)
    // Each seat took saltpeter at setup and no sulfur.
    await expect(page.locator('[data-bottom-hand]')).toBeVisible()
    await expect(page.locator('[data-sulfur-token]')).toHaveCount(0)
    await expect(page.locator('[data-hand-side] [data-pouch-disc="empty"]')).toHaveCount(1)
    await expect(page.getByText(/You hold no/)).toHaveCount(0)
    await shot(page, 'pouch-one')
})

test('S9 S10 S10a R-3.3 the hand at the bottom; a Move goes to its slot with Forfeit and its steps on it, and no tray', async ({
    page
}) => {
    await createGame(page)
    await playToCards(page)
    await expect(page.locator('[data-bottom-hand="fan"][data-hand-mode="playing"]')).toBeVisible()
    await expect(panel(page).locator('[data-hand-card], [data-cards], .hand-card')).toHaveCount(0)
    await expect(panel(page).locator('[data-turn-line]')).toHaveCount(0)
    await shot(page, 'hand-faces')

    const move = handFace(page, 'Move')
    await move.hover()
    await expect.poll(() => bright(page).count()).toBeGreaterThan(0)
    await page.mouse.move(1, 1)
    await move.click()
    await settled(page)
    await expect(page.locator('[data-played-slot] [data-steps-left]')).toBeVisible()
    await expect(panel(page).locator('[data-flow-line]')).toHaveCount(0)
    await expect(page.locator('[data-bottom-hand]')).toHaveCount(0)
    await expect(page.locator('[data-played-slot] [data-played-card="move"]')).toBeVisible()
    await expect(page.locator('[data-played-forfeit]')).toHaveAccessibleName('Forfeit')
    await expect(panel(page).getByRole('button', { name: 'Forfeit', exact: true })).toHaveCount(0)

    // R-3.2
    await expect(panel(page).locator('[data-card-tray="Move"]')).toHaveCount(0)
    await shot(page, 'move-picked')
})

async function draftForExplore(page: Page) {
    await playToHands(page)
    await page.evaluate(async () => {
        const session = window.feudumSession
        while (session.handPanel?.drafting) {
            for (const kind of ['influence', 'explore', 'move', 'tax'] as const) {
                session.toggleHandCard(kind)
            }
            await session.finaliseHand()
            await new Promise((resolve) => setTimeout(resolve, 300))
        }
    })
    await expect
        .poll(() => page.evaluate(() => window.feudumSession.gameState.machineState))
        .toBe('PlayingCards')
    return page.evaluate(() => window.feudumSession.myPlayerId)
}

async function passBackTo(page: Page, playerId: string | undefined) {
    for (let turns = 0; turns < 8; turns++) {
        const here = await page.evaluate(() => window.feudumSession.myPlayerId)
        if (here === playerId) {
            return
        }
        await page
            .locator('[data-hand-mode="playing"] [data-hand-card] button.face')
            .first()
            .click()
        await settled(page)
        await page.locator('[data-played-forfeit]').click()
        await settled(page)
    }
}

test('S18 R-3.10 a real Explore: its name, the drawn faces, the keep', async ({ page }) => {
    await createGame(page)
    const explorer = await draftForExplore(page)

    await handFace(page, 'Move').click()
    await settled(page)
    const { locations, targets } = await page.evaluate(() => {
        const session = window.feudumSession
        return {
            locations: Object.entries(session.gameState.spaces).map(
                ([id, { location }]) => [id, location] as const
            ),
            targets: [...session.boardOffer.targets.keys()]
        }
    })
    const outposts = locations
        .filter(([, location]) => locationKindOf(location) === 'outpost')
        .map(([id]) => `space:${id}`)
    const outpost = targets.find((target) => outposts.includes(target))
    expect(outpost).toBeDefined()
    await page.locator(`[data-pick="${outpost}"] [role="button"]`).first().click()
    await settled(page)
    await declineAfterSteps(page)
    await passBackTo(page, explorer)

    await handFace(page, 'Influence').click()
    await settled(page)
    await shot(page, 'influence-picked')
    await page
        .locator('[data-board-surface] [data-pick^="space:"][data-pick-role="lit"] [role="button"]')
        .first()
        .click()
    await settled(page)
    await passBackTo(page, explorer)

    await handFace(page, 'Explore').click()
    await settled(page)
    const writs = page.locator('[data-writ-fan] [data-writ-offer] > button')
    await expect(writs.first()).toBeVisible()
    await expect(primary(page)).toHaveCount(0)
    await shot(page, 'keep-writs')
})

test.describe('at phone width with no hover', () => {
    test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

    test('S9 a card has no preview button: its press is undoable, puts it in its slot, and is itself the preview', async ({
        page
    }) => {
        await createGame(page)
        await playToCards(page)
        await expect(page.locator('[data-preview]')).toHaveCount(0)
        const middle = page.locator('[data-hand-mode="playing"] [data-hand-card][data-focus]')
        const kind = await middle.getAttribute('data-hand-card')
        await middle.locator('button.face').tap()
        await expect(page.locator(`[data-played-slot] [data-played-card="${kind}"]`)).toBeVisible()
        await expect.poll(() => page.locator('[data-pick-role="lit"]').count()).toBeGreaterThan(0)
        await shot(page, 'phone-hand-preview')
    })
})
