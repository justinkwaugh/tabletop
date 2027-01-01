import { expect, type Locator } from '@playwright/test'
import { scenario, type ScenarioTable } from './scenarioTable.js'
import { expectReplayLands, replayLast } from './replayWatch.js'
import { enlarged, seatLayer, stepBack } from './locators.js'

const Forest2 = 'space:space.forest.2'
const Badlands1 = 'space:space.badlands.1'
const Charter = 'writ.charter.central-kingdom'

const bright = (table: ScenarioTable) => table.page.locator('[data-board-surface] [data-bright]')
const trail = (table: ScenarioTable) => table.page.locator('[data-board-surface] [data-trail]')

const untouched = (table: ScenarioTable) =>
    table.page.evaluate(() =>
        JSON.stringify([
            window.feudumSession.gameState,
            window.feudumFixture.host.state,
            window.feudumFixture.host.actions.length
        ])
    )

async function expectEnlarges(table: ScenarioTable, target: Locator, kind: string) {
    await table.press(target)
    await expect(enlarged(table.page)).toHaveAttribute('data-enlarged', kind)
    await table.page.keyboard.press('Escape')
    await expect(enlarged(table.page)).toHaveCount(0)
}

scenario('S59 R-3.1, R-4.4.4, R-1.2.4 Enlarge', 'writs-charter-held', async (table) => {
    const before = await untouched(table)

    // A phone's list is for opening a seat, whose pieces are read there.
    const pieces = async (playerId: string) => {
        if (!table.phone) {
            return table.seatPanel(playerId)
        }
        await table.openSeat(playerId)
        return seatLayer(table.page).locator(`[data-seat-panel="${playerId}"]`)
    }
    const theirs = await pieces('p2')
    await expectEnlarges(table, theirs.locator('[data-enlarge$=" card"]').first(), 'card')
    await table.closeSeatPanel()

    const own = await pieces('p1')
    await expectEnlarges(table, own.locator(`[data-writ-face="${Charter}"]`), 'writ')
    await table.closeSeatPanel()

    await table.boardAtRest()
    await expectEnlarges(table, table.page.locator('[data-open-stack="forest"]'), 'stack')

    expect(await untouched(table)).toBe(before)
})

scenario('S60 R-3.9, R-3.2 Hover preview', 'cards-improve-town', async (table) => {
    await expect(table.lit()).toHaveCount(0)
    await expect(bright(table)).toHaveCount(0)
    const brightened = async () =>
        (
            await bright(table).evaluateAll((all) =>
                all.map((pick) => pick.getAttribute('data-pick'))
            )
        )
            .map(String)
            .sort()

    if (table.phone) {
        await expect(table.panel().locator('[data-preview="Improve"]')).toBeHidden()
        await table.playCard('Improve')
        await expect.poll(() => table.lit().count()).toBeGreaterThan(0)
        await table.press(table.undo())
        await expect(table.lit()).toHaveCount(0)
        await expect(bright(table)).toHaveCount(0)
        return
    }
    await table.card('Improve').hover()
    await expect.poll(() => bright(table).count()).toBeGreaterThan(0)
    const shown = await brightened()
    await expect(table.lit()).toHaveCount(0)
    await table.page.mouse.move(5, 5)
    await expect(bright(table)).toHaveCount(0)
    await table.playCard('Improve')
    expect(Object.keys(await table.litChips()).sort()).toEqual(shown)
})

scenario('S61 R-2.2, R-3.7.5 History View', 'voyage-repeat', async (table) => {
    await table.playCard('Repeat')
    await table.replay('Move')
    await table.pressPick(Forest2)
    await expect(table.chip('voyage:1')).toHaveAttribute('aria-label', 'Voyage space 1')
    await table.press(
        table.page.locator(
            '[data-board-surface] [data-pick="voyage:1"] [data-chip-press], [data-board-surface] [data-chip-of="voyage:1"] [data-chip-press]'
        )
    )

    const line = table.page.locator('[data-history-description] [data-action-line]')
    await table.press(stepBack(table.page))
    await expect(line).toHaveAttribute('data-action-line', /^You took voyage space 1/)
    await table.press(stepBack(table.page))
    await expect(table.panel()).toHaveCount(0)
    await expect(table.lit()).toHaveCount(0)
    await expect(table.pick('voyage:1')).toHaveAttribute('data-pick-role', 'being-decided')
    await expect(line).toHaveAttribute('data-action-line', /^You moved /)

    const before = await untouched(table)
    if (table.phone) {
        await table.openSeat('p2')
        await expect(seatLayer(table.page)).toBeVisible()
        await expectEnlarges(
            table,
            seatLayer(table.page).locator('[data-enlarge$=" card"]').first(),
            'card'
        )
    } else {
        const read = await table.readGuild('monk')
        await table.page.keyboard.press('Escape')
        await expect(read).toHaveCount(0)
        await table.press(table.page.locator('[data-seat-column] [data-open-seat-of]').first())
        await expect(seatLayer(table.page)).toBeVisible()
    }
    await table.page.keyboard.press('Escape')
    await expect(seatLayer(table.page)).toHaveCount(0)
    expect(await untouched(table)).toBe(before)
    await expect(table.panel()).toHaveCount(0)
})

scenario(
    'S62 R-X.2, R-3.3 Undo through stages, then an Action',
    'undo-two-cards',
    async (table) => {
        // A Migrate, sent as the first of two cards, brings the second pawn the two steps need.
        await table.press(table.twoCards())
        await table.playCard('Migrate')
        await table.playCard('Move')
        await expect(table.hand()).toHaveCount(0)
        await table.pressPick(Forest2)
        await table.press(table.popupRowStarting('Farmer, '))
        const played = table.playedSlot().locator('[data-played-card]')
        await expect(played).toHaveCount(2)
        expect(
            await played.evaluateAll((all) =>
                all.map((one) => one.getAttribute('data-played-card'))
            )
        ).toEqual(['migrate', 'move'])
        expect(await table.piecesNamed('pawn:p1')).toHaveLength(2)

        await table.pressPick('pawn:p1:1')
        await table.pressPick(Badlands1)
        await table.pressPick('pawn:p1:2')
        await table.pressPick(Badlands1)
        // The last step opens the pilfer; its press would send, so Undo starts from the steps.
        expect(await table.litChips()).toEqual({
            'pilfer:space.badlands.1:space:food': 'Pilfer food'
        })
        await expect(trail(table)).toHaveCount(2)

        await table.press(table.undo())
        await expect(trail(table)).toHaveCount(1)
        await expect(table.page.locator('[data-played-done]')).toBeVisible()
        await table.press(table.undo())
        await expect(trail(table)).toHaveCount(0)
        await expect(table.pick('pawn:p1:1')).toHaveAttribute('data-pick-role', 'picked')
        expect(Object.keys(await table.litChips())).toContain(Badlands1)
        // Past its steps, Undo returns the second card to the hand, the Migrate still played; then
        // it takes back the Migrate.
        await table.press(table.undo())
        await expect(table.hand()).toBeVisible()
        await expect(table.card('Move')).toHaveCount(1)
        expect(await table.piecesNamed('pawn:p1')).toHaveLength(2)
        await expect(played).toHaveCount(0)
        await expect(table.playedSlot().locator('[data-played-card="migrate"]')).toHaveCount(0)
        await table.press(table.undo())
        expect(await table.piecesNamed('pawn:p1')).toEqual(['pawn:p1:1'])
        await expect(table.inHand()).toHaveCount(4)
        await expect(table.playedSlot()).toHaveCount(0)
        // The hands were finalised before it, so Undo is gone.
        await expect(table.undo()).toHaveCount(0)
    }
)

scenario(
    'S64 R-3.6, R-4.5.3 Replay a Migrate: the pawn and its rank land where they are drawn',
    'undo-two-cards',
    async (table) => {
        await table.press(table.twoCards())
        await table.playCard('Migrate')
        await table.playCard('Move')
        await table.pressPick(Forest2)
        await table.press(table.popupRowStarting('Farmer, '))
        expectReplayLands(await replayLast(table, '[data-world^="pawn:p1"], [data-world^="rank:"]'))
    }
)
