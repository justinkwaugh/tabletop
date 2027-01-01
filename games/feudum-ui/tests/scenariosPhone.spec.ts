import { expect, type Locator } from '@playwright/test'
import type { GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { boxOf } from './helpers.js'
import {
    expectFramed,
    expectFramedOrMarked,
    expectGuildsInReach,
    expectPressable,
    expectTargetSize
} from './pressable.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'
import { enlarged, seatLayer } from './locators.js'

/** A phone's scenario also runs at the desktop, where it proves the desk's counterpart. */

const Badlands1 = 'space:space.badlands.1'
const Forest2 = 'space:space.forest.2'
/** In board units. */
const TableWidth = 2388
const TableHeight = 841

async function expectOneTable(table: ScenarioTable) {
    await expect(
        table.page.locator('[data-focus-chooser], [data-focus-chip], [data-guild-side]')
    ).toHaveCount(0)
    await expect(table.page.locator('[data-board-surface] [data-guild-board]')).toHaveCount(6)
}
const view = (table: ScenarioTable) => table.page.locator('[data-board-view]')
const surface = (table: ScenarioTable) => table.page.locator('[data-board-surface]')

const boardScale = async (table: ScenarioTable) => (await boxOf(surface(table))).width / TableWidth

async function expectNoSidewaysScroll(table: ScenarioTable) {
    const over = await table.page.evaluate(() =>
        ['[data-action-cap]', '[data-phone] .game-stack', '.feudum-table']
            .flatMap((selector) => [...document.querySelectorAll(selector)])
            .map(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth)
    )
    for (const each of over) {
        expect(each).toBeLessThanOrEqual(0)
    }
    expect(
        await table.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    ).toBeLessThanOrEqual(0)
}

const feastsSent = ({ page }: ScenarioTable): Promise<GameAction[]> =>
    page.evaluate(
        (type) => window.feudumFixture.host.actions.filter((action) => action.type === type),
        ActionType.Feast
    )

async function touchPan(table: ScenarioTable, dx: number, dy: number) {
    const frame = await boxOf(view(table))
    const from = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 }
    const touch = await table.page.context().newCDPSession(table.page)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
    for (let step = 1; step <= 8; step += 1) {
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: from.x + (dx * step) / 8, y: from.y + (dy * step) / 8 }]
        })
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await touch.detach()
    await table.boardAtRest()
}

/** The face read takes no presses, so the hit lands on the layer that holds it. */
const onTop = (target: Locator) =>
    target.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        const hit = document.elementFromPoint(x + width / 2, y + height / 2)
        const layer = element.closest('[data-table-layer]') ?? element
        return hit !== null && layer.contains(hit)
    })

scenario(
    'S67 R-1.2, R-3.7 Phone board: the table at its cover fit at rest, a Move pick shows its reach at that size, a hand pan clears it',
    'move-reach-three',
    async (table) => {
        await table.boardAtRest()
        await expectOneTable(table)
        const rest = await boardScale(table)
        if (!table.phone) {
            await table.playCard('Move')
            await expectFramed(table, [table.lit()])
            const { height } = await boxOf(view(table))
            expect(await boardScale(table)).toBeCloseTo(Math.min(1, height / TableHeight), 2)
            await expectOneTable(table)
            return
        }
        // docs/game-ui-layout.md, coverBelowScale: upright, the guild boards are a pan to each
        // side.
        const size = table.page.viewportSize()
        if (size && size.width < size.height) {
            for (const board of await table.page
                .locator('[data-board-surface] [data-guild-board]')
                .all()) {
                await expect(board).not.toBeInViewport()
            }
        }

        await table.playCard('Move')
        await table.boardAtRest()
        // R-3.7.1
        await expect(table.pick(Badlands1)).toHaveAttribute('data-reach', '3')
        await expectFramedOrMarked(table, [table.lit()])
        expect(await boardScale(table)).toBeCloseTo(rest, 3)

        const framed = await boxOf(surface(table))
        await touchPan(table, 60, 30)
        const panned = await boxOf(surface(table))
        expect(panned.x).not.toBeCloseTo(framed.x, 0)
        await expect(table.pick(Badlands1)).toHaveAttribute('data-pick-role', 'lit')
    },
    ['desktop', 'phone', 'sideways']
)

scenario(
    'S67 R-3.16 Guild pick: the lit boards stay in view, each with its ⌕, the rest dimmed with none',
    'guild-pick',
    async (table) => {
        await table.playCard('Guild')
        await table.boardAtRest()
        await expectOneTable(table)
        const lit = table.page.locator(
            '[data-board-surface] [data-pick^="guild:"][data-pick-role="lit"]'
        )
        expect(await lit.count()).toBeGreaterThan(1)
        await expectGuildsInReach(table, lit)
        const guilds = await lit.evaluateAll((all) =>
            all.map((one) => (one.getAttribute('data-pick') ?? '').slice('guild:'.length))
        )
        for (const guild of guilds) {
            const lens = table.page.locator(`[data-guild-lens="${guild}"]`)
            await expect(lens).toHaveCount(1)
            const box = await boxOf(lens)
            expect(Math.min(box.width, box.height)).toBeGreaterThan(0)
        }
        await expect(table.page.locator('[data-guild-lens]')).toHaveCount(guilds.length)
    },
    ['desktop', 'phone', 'sideways']
)

scenario(
    'S68 R-4.6.5 Phone: a Feast’s Farmer push stands on its two boards in the view, no sheet; the press of its count sends',
    'guild-feast-farmer-push',
    async (table) => {
        await table.playCard('Guild')
        await table.pressPick('guild:farmer')
        const boards = table.page.locator('[data-guild-pair]')
        await expect(boards).toHaveCount(2)
        await table.boardAtRest(boards)
        for (const board of await boards.all()) {
            await expect(board).toBeInViewport({ ratio: 1 })
        }
        // R-X.2
        await expect(table.page.locator('[data-primary]')).toHaveCount(0)
        await table.pressPair('good:iron', 'good:iron', 'good:wood')
        await expect(table.page.locator('[data-played-done]')).toHaveCount(0)
        await expect(table.page.locator('[data-played-forfeit]')).toBeInViewport()
        await expectNoSidewaysScroll(table)
        expect(await feastsSent(table)).toEqual([])
        await table.press(table.page.locator('[data-pair-count="rows"]'))
        const sent = await feastsSent(table)
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({
            guildId: 'farmer',
            params: { goods: ['iron', 'iron', 'wood'], count: 'rows' }
        })
        await expect(table.page.locator('[data-primary]')).toHaveCount(0)
        await expect(boards).toHaveCount(0)
    },
    ['desktop', 'phone', 'sideways']
)

scenario(
    'S68 R-3.1 Phone hand: the eleven at the bottom, a carousel on a phone and a fan on a desk, none of it in the panel',
    'hands-first-saltpeter',
    async (table) => {
        const hand = table.hand()
        await expect(hand).toHaveAttribute('data-bottom-hand', table.phone ? 'carousel' : 'fan')
        if (table.phone) {
            await expect(hand.locator('[data-hand-dots] [data-dot]')).toHaveCount(11)
            await expect(hand.locator('[data-hand-card][data-focus]')).toHaveCount(1)
        } else {
            await expect(hand.locator('[data-hand-card]')).toHaveCount(11)
        }
        await expect(hand.locator('[data-hand-side] [data-pouch-disc]')).toBeVisible()
        await expect(table.panel().locator('[data-hand-card], [data-cards]')).toHaveCount(0)
        const view = await boxOf(table.page.locator('[data-board-view]'))
        const place = await boxOf(table.page.locator('.hand-place'))
        expect(place.y).toBeGreaterThanOrEqual(view.y + view.height - 1)
        const bottom = await boxOf(hand)
        expect(bottom.y + bottom.height).toBeLessThanOrEqual(
            table.page.viewportSize()!.height + 0.5
        )
        await expectNoSidewaysScroll(table)
    }
)

scenario(
    'S69 R-5.1 Phone seats: a ribbon in the players list opens the seat as a sheet, a card enlarges above it',
    'seats-five',
    async (table) => {
        await expect(table.page.locator('[data-seat-strip], [data-guilds-chip]')).toHaveCount(0)
        await expect(table.page.locator('[data-seat-column] [data-seat-panel]')).toHaveCount(5)
        if (!table.phone) {
            await table.press(
                table.page.locator('[data-seat-panel="p2"] [data-enlarge$=" card"]').first()
            )
            await expect(enlarged(table.page)).toBeVisible()
            expect(await onTop(enlarged(table.page))).toBe(true)
            await table.page.keyboard.press('Escape')
            await expect(enlarged(table.page)).toHaveCount(0)
            return
        }
        // In px: each ribbon its own press.
        const ribbons = table.page.locator('[data-seat-column] [data-open-seat-of]')
        await expect(ribbons).toHaveCount(5)
        for (const ribbon of await ribbons.all()) {
            await ribbon.scrollIntoViewIfNeeded()
            await table.settled()
            await expectPressable(table, ribbon)
            await expectTargetSize(table, ribbon)
        }
        await table.openSeat('p2')
        const sheet = seatLayer(table.page).locator('[data-sheet]')
        await expect(sheet).toBeVisible()
        await expect(sheet.locator('[data-seat-panel="p2"]')).toHaveCount(1)
        const enlarge = sheet.locator('[data-enlarge$=" card"]').first()
        const { width, height } = await boxOf(enlarge)
        expect(Math.min(width, height)).toBeGreaterThan(0)
        await table.press(enlarge)
        await expect(enlarged(table.page)).toBeVisible()
        expect(await onTop(enlarged(table.page))).toBe(true)
        await table.page.keyboard.press('Escape')
        await expect(enlarged(table.page)).toHaveCount(0)
        await expect(sheet).toBeVisible()
        await table.page.keyboard.press('Escape')
        await expect(seatLayer(table.page)).toHaveCount(0)

        // The hand itself is on the desk.
        await table.openSeat('p1')
        const own = sheet.locator('[data-seat-panel="p1"]')
        await expect(own.locator('[data-hand-backs]')).toHaveAccessibleName(/^\d+ in hand$/)
        await expect(own.locator('[data-seat-card]:not([data-card-played])')).toHaveCount(0)
        await table.page.keyboard.press('Escape')
        await expect(seatLayer(table.page)).toHaveCount(0)
    }
)

scenario(
    'S70 R-3.16, R-4.6.4 Full screen: the panel in the toolbar, the two grown boards and popups in the dialog, a send works',
    'guild-below-threshold',
    async (table) => {
        await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
        const dialog = table.page.locator('dialog:modal')
        await expect(dialog).toHaveCount(1)
        await expect(dialog.locator('[data-action-panel]')).toBeVisible()
        await table.playCard('Guild')
        await table.boardAtRest()
        const merchant = dialog.locator('[data-pick="guild:merchant"] [role="button"]').first()
        await table.panTo(merchant)
        await table.press(merchant)
        await expect(dialog.locator('[data-guild-grown="merchant"]')).toBeVisible()
        await table.press(dialog.locator('[data-guild-grown] [data-guild-open="pull"]'))
        await expect(dialog.locator('[data-guild-pair]')).toHaveCount(2)
        await table.press(dialog.locator('[data-pair-piece="good:iron"][data-pair-role="lit"]'))
        const send = dialog.locator('[data-played-done]')
        await expect(send).toBeVisible()
        const sent = await table.page.evaluate(() => window.feudumFixture.host.actions.length)
        await table.press(send)
        await expect(dialog.locator('[data-guild-pair]')).toHaveCount(0)
        // R-4.7-H1
        const by = await table.page.evaluate(
            (from) => window.feudumFixture.host.actions[from]?.playerId ?? 'none',
            sent
        )
        expect(by).toBe(await table.page.evaluate(() => window.feudumFixture.seat))
        // R-4.7
        await expect(
            dialog.locator('[data-pick="reeve:guild.merchant.track.journeyman"]')
        ).toHaveAttribute('data-pick-role', 'lit')
        await expect(dialog).toHaveCount(1)
    }
)

scenario(
    'S73 R-1.2, R-3.7.5 the tracks are read on the table, with no button or sheet; a disc pick shows the voyage track',
    'voyage-repeat',
    async (table) => {
        await table.boardAtRest()
        const rest = await boardScale(table)
        await table.playCard('Repeat')
        await table.replay('Move')
        await table.pressPick(Forest2)
        await table.boardAtRest()
        await expect(table.pick('voyage:1')).toHaveAttribute('data-pick-role', 'lit')
        await expect(table.page.getByRole('button', { name: /^(Tracks|Guilds)$/ })).toHaveCount(0)
        if (!table.phone) {
            await expectOneTable(table)
            await expectFramed(table, [
                table.page.locator('[data-board-surface] [data-pick^="voyage:"]')
            ])
            return
        }
        await expectFramed(table, [table.pick('voyage:1')])
        await expectFramed(table, [table.chip('voyage:1')])
        await expectFramed(table, [
            table.page.locator(
                '[data-board-surface] :is([data-pick="voyage:1"], [data-chip-of="voyage:1"]) [data-decline]'
            )
        ])
        expect(await boardScale(table)).toBeCloseTo(rest, 3)
    },
    ['desktop', 'phone', 'upright']
)
