import { expect } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { boxOf } from './helpers.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'
import { expectReplayLands, replayLast } from './replayWatch.js'

const Desert3 = 'space:space.desert.3'

/** R-3.16 */
const FunctionNames = { Trade: 'trade', Pull: 'pull', Push: 'push' } as const

/** R-3.16, R-3.16.1 */
async function openFunction(table: ScenarioTable, guild: string, fn: keyof typeof FunctionNames) {
    await table.playCard('Guild')
    await table.pressPick(`guild:${guild}`)
    await table.openOnGrown(FunctionNames[fn])
}

const scoreOf = async (table: ScenarioTable, of: string): Promise<number> => {
    const panel = await table.seatPanel(of)
    const score = await panel.locator('[data-seat-score]').getAttribute('data-seat-score')
    await table.closeSeatPanel()
    return Number(score)
}

const Guilds = ['guild:alchemist', 'guild:knight', 'guild:merchant', 'guild:monk', 'guild:noble']

scenario(
    'S40 R-3.16.1 Guild pick: the board grows with its functions on it',
    'guild-pick',
    async (table) => {
        await table.playCard('Guild')
        expect(Object.keys(await table.litChips()).sort()).toEqual(Guilds)
        await table.pressPick('guild:merchant')
        const grown = table.grownGuild()
        await expect(grown).toHaveAttribute('data-guild-grown', 'merchant')
        await expect(table.popup()).toHaveCount(0)
        // The seat holds no rank for the pull.
        await expect(grown.locator('[data-trade-medallion]')).toHaveCount(1)
        await expect(grown.locator('[data-trade-piece][data-trade-role="lit"]')).not.toHaveCount(0)
        await expect(grown.locator('[data-guild-open="push"]')).toHaveCount(1)
        await expect(grown.locator('[data-guild-open="pull"]')).toHaveCount(0)
        await table.press(table.undo())
        await expect(grown).toHaveCount(0)
        expect(Object.keys(await table.litChips()).sort()).toEqual(Guilds)
        await table.press(table.undo())
        await expect(table.lit()).toHaveCount(0)
        await expect(table.playedSlot()).toHaveCount(0)
        await expect(table.card('Guild')).toBeVisible()
    }
)

scenario('S40 R-3.16.2 a guild used this round is unlit', 'guild-pick-repeat', async (table) => {
    await table.playCard('Repeat')
    await table.replay('Guild')
    expect(Object.keys(await table.litChips()).sort()).toEqual(
        Guilds.filter((guild) => guild !== 'guild:alchemist')
    )
})

const done = (table: ScenarioTable) => table.page.locator('[data-played-done]')
const landedOn = (table: ScenarioTable, guild: string) =>
    table.page.locator(`[data-guild-grown="${guild}"] [data-pair-landed]`)
const rewardTab = (table: ScenarioTable) => table.page.locator('[data-pair-reward]')

scenario(
    'S41 R-4.6.4 Merchant pull: the barn and market grown side by side',
    'guild-merchant-pull',
    async (table) => {
        await openFunction(table, 'merchant', 'Pull')
        await table.boardAtRest(table.grownGuild())
        const [left, right] = [
            await boxOf(table.page.locator('[data-guild-grown="farmer"]')),
            await boxOf(table.page.locator('[data-guild-grown="merchant"]'))
        ]
        if (table.phone) {
            expect(left.y + left.height).toBeLessThanOrEqual(right.y)
        } else {
            expect(left.x + left.width).toBeLessThanOrEqual(right.x)
        }

        await table.pressPair('good:iron', 'good:iron', 'good:wood')
        await expect(landedOn(table, 'merchant')).toHaveCount(3)
        await expect(table.page.locator('[data-pair-line]')).toHaveCount(3)
        await expect(rewardTab(table)).toHaveAttribute('data-pair-reward', 'reached')
        await expect(rewardTab(table).locator('[data-reward-piece="lines"]')).toHaveText('3')

        await table.press(table.undo())
        await expect(landedOn(table, 'merchant')).toHaveCount(2)
        await table.pressPair('good:wood')
        const flights = await table.flightsOf(() => table.press(done(table)))
        expect(flights).toContain('token: good')
        await expect(table.grownGuild()).toHaveCount(0)
        await expect(table.page.locator('[data-writ-fan] [data-writ-offer]')).not.toHaveCount(0)
    }
)

scenario('S42 R-4.6.4, R-4.7-H1 Below threshold', 'guild-below-threshold', async (table) => {
    await openFunction(table, 'merchant', 'Pull')
    await table.pressPair('good:iron')
    await expect(landedOn(table, 'merchant')).toHaveCount(1)
    await expect(rewardTab(table)).toHaveAttribute('data-pair-reward', 'none')
    await expect(rewardTab(table).locator('[data-reward-piece="lines"]')).toHaveText('0')
    await expect(rewardTab(table).locator('[data-reward-piece="writ"]')).toHaveCount(0)
    await table.press(done(table))
    await expect(table.page.locator('[data-guild-pair]')).toHaveCount(0)
    if (!table.phone) {
        await expect(table.grownGuild()).toHaveCount(0)
    }
    // R-4.7-H1
    await expect(table.pick('reeve:guild.merchant.track.journeyman')).toHaveAttribute(
        'data-pick-role',
        'lit'
    )
})

scenario(
    'S43 R-4.6.5, R-4.6.6 Alchemist push inventions',
    'guild-alchemist-push',
    async (table) => {
        await openFunction(table, 'alchemist', 'Push')
        await table.pressPair('invention:ship')
        await expect(landedOn(table, 'alchemist')).toHaveCount(1)
        // R-4.6.5 The carts pay for nothing more once the barrel is staged, so its press sends.
        const flights = await table.flightsOf(() => table.pressPair('invention:krud-barrel'))
        expect(flights).toContain('token: marker')
        expect(flights.some((flight) => flight.startsWith('goods: '))).toBe(true)
        await expect(table.grownGuild()).toHaveCount(0)
    }
)

scenario('S44 R-4.6.3, R-4.2.4 Knight trade and tame', 'guild-knight-trade', async (table) => {
    await openFunction(table, 'knight', 'Trade')
    await table.press(table.tradePiece('row:seat'))
    await table.press(table.grownGuild().locator('[data-tame-chip="behemoth"]'))
    // R-4.6.3
    await expect(table.grownGuild()).toHaveCount(0)
    const [deploy] = Object.keys(await table.litChips())
    assertExists(deploy, 'The behemoth lights a space to deploy on')
    const flights = await table.flightsOf(() => table.pressPick(deploy))
    // R-4.6.3 The row's four to the seat; the tame's three back, one onto the icon.
    expect(flights.filter((flight) => flight === "markers: Ana's influence marker")).toHaveLength(7)
    expect(flights.filter((flight) => /^board: knight:knight-row-\d:4$/.test(flight))).toHaveLength(
        1
    )
    await expect(
        table.page.locator('[data-board-surface]').getByRole('img', { name: "Ana's behemoth" })
    ).toHaveCount(1)
})

scenario('S45 R-4.6.4, R-5-H1 Noble pull picks', 'guild-noble-pull', async (table) => {
    await openFunction(table, 'noble', 'Pull')
    await table.pressPair('row:knight-row-1', 'scroll:guild.noble.scroll.r1c2', 'row:knight-row-2')
    const seals = landedOn(table, 'noble')
    await expect(seals).toHaveCount(1)
    await expect(
        table.page.locator('[data-pair-piece="row:knight-row-1"][data-pair-role="staged"]')
    ).toHaveCount(1)
    await expect(table.pairPiece('row:knight-row-1')).toHaveCount(0)
    await expect(seals.getByRole('img', { name: "king's seal" })).toHaveCount(1)
    await expect(rewardTab(table).locator('[data-reward-piece="writ"]')).toHaveCount(1)
})

scenario('S46 R-4.6.3 Monk trade', 'guild-monk-trade', async (table) => {
    const rosary = () => table.countOnBoard('[data-motion^="bead:"]')
    const beads = await rosary()
    expect(beads).toBeGreaterThan(0)
    await openFunction(table, 'monk', 'Trade')
    await expect(table.tradePiece('beads')).toHaveCount(1)
    const flights = await table.flightsOf(() => table.press(table.tradePiece('beads')))
    expect(flights).toEqual(expect.arrayContaining(['seals: bead +2', 'seals: bead +5']))
    await expect(table.spokenLine()).toContainText('kept bead +2')
    const panel = await table.seatPanel('p1')
    await expect(panel.locator('[data-supply-bead]')).toHaveAttribute('data-supply-bead', '2')
    await table.closeSeatPanel()
    await expect.poll(rosary).toBe(beads - 1)
})

scenario('S47 R-3.16.3 Feast', 'guild-feast', async (table) => {
    await table.playCard('Guild')
    // R-3.4 The card asks no mode.
    await expect(table.row('Feast · 1 barrel sulfur')).toHaveCount(0)
    await expect(table.pick(Desert3)).toHaveAttribute('data-pick-role', 'lit')
    await table.pressPick('guild:merchant')
    await table.boardAtRest(table.grownGuild().first())
    const strip = table.grownGuild().locator('[data-guild-feast="p1"]')
    await expect(strip).toHaveAccessibleName('Merchant push, feast with Ana, 1 barrel sulfur')
    await table.press(strip)
    await table.pressPair('good:food', 'good:food')
    await expect(rewardTab(table).locator('[data-reward-piece="feast"]')).toContainText('+3')
    await expect(rewardTab(table).locator('[data-reward-piece="reeve"]')).toHaveCount(0)
})

scenario('S48 R-4.4-H1 Short payment covered with a tile', 'short-with-tile', async (table) => {
    await table.playCard('Migrate')
    await table.pressPick(Desert3)
    const short = table.popup().locator('[data-cost-short]')
    await expect(short).toHaveCount(1)
    const monk = table.popupRowStarting('Monk')
    await expect(monk).toHaveAttribute('aria-disabled', 'true')
    await expect(table.cardSend()).toHaveCount(0)
    await expect(table.panel().locator('[data-row]')).toHaveCount(0)
    await table.press(table.page.locator('button[data-tile-pays]'))
    await expect(short).toHaveCount(0)
    await expect(monk).not.toHaveAttribute('aria-disabled', 'true')
})

scenario('S48 R-3.6, R-4.4-H1 Short payment with no tile', 'short-no-tile', async (table) => {
    await table.playCard('Migrate')
    await expect(table.flowLine()).toHaveCount(0)
    await expect(table.panel().locator('[data-refusal]')).toHaveCount(0)
    expect(Object.values(await table.litChips())).toEqual([''])
})

scenario(
    'S48 R-4.6.2 a guild price short of shillings is not drawn, and offers no cover',
    'short-with-tile',
    async (table) => {
        await table.playCard('Guild')
        await table.settled()
        await expect(table.page.locator('[data-trade-medallion], [data-trade-piece]')).toHaveCount(
            0
        )
        await expect(table.page.locator('[data-action-panel]')).not.toContainText(/cover/i)
    }
)

scenario(
    'S48 R-3.4, R-4.3-H3 a Feast short of sulfur, with a tile, has no row and no refusal',
    'short-with-tile',
    async (table) => {
        await table.playCard('Guild')
        await expect(table.panel().getByRole('button', { name: /^Feast/ })).toHaveCount(0)
        await expect(table.panel().locator('[data-refusal], [data-reason]')).toHaveCount(0)
    }
)

async function scoringPush(table: ScenarioTable) {
    await openFunction(table, 'merchant', 'Push')
    await table.pressPair('good:food', 'good:food', 'good:sulfur')
    await expect(rewardTab(table).locator('[data-reward-vp]')).toHaveText('+4')
    // R-4.6.5 The fourth good sends.
    await table.pressPair('good:sulfur')
    await expect(table.reeveOffer()).toHaveAttribute('data-pick-role', 'lit')
}

/** R-4.7 */
const reeveChip = (table: ScenarioTable) => table.reeveOffer().locator('[data-chip-press]')

const reeveOf = (table: ScenarioTable) => table.countOnBoard('[data-world^="reeve:guild.merchant"]')

scenario('S49 R-4.7 Reeve offer: Place', 'reeve-offer', async (table) => {
    await scoringPush(table)
    const before = await scoreOf(table, 'p1')
    await table.press(reeveChip(table))
    expect(await reeveOf(table)).toBe(1)
    expect(await scoreOf(table, 'p1')).toBe(before + 1)
})

scenario('S49 R-4.7 Reeve offer: its red cross keeps the disc', 'reeve-offer', async (table) => {
    await scoringPush(table)
    const before = await scoreOf(table, 'p1')
    await table.keepTheDisc()
    expect(await reeveOf(table)).toBe(0)
    expect(await scoreOf(table, 'p1')).toBe(before)
})

async function watchingTheBoards(table: ScenarioTable, guild?: string) {
    // R-4.7 The reeve offer's pick would frame its area again as the replay takes the pick away.
    await table.keepTheDiscIfAsked()
    // docs/game-ui-layout.md: a phone's cover fit pans to the board the replay moves pieces on.
    if (guild) {
        await table.watchBoard(guild)
    }
}

scenario(
    "S64 R-4.6.5 Replay a Noble pull: each seal lands where its scroll's seal is drawn",
    'guild-noble-pull',
    async (table) => {
        await openFunction(table, 'noble', 'Pull')
        // R-4.6.4
        await table.pressPair(
            'row:knight-row-1',
            'scroll:guild.noble.scroll.r1c2',
            'row:knight-row-2',
            'scroll:guild.noble.scroll.r2c1'
        )
        // R-4.4.1 The map holds still under the pull's drawn writs, so one is kept before a pan.
        await table.press(table.page.locator('[data-writ-fan] [data-writ-offer] > button').first())
        await table.settled()
        await watchingTheBoards(table, 'noble')
        expectReplayLands(await replayLast(table, '[data-world^="seal:guild.noble.scroll"]'))
    }
)

scenario(
    'S64 R-4.6.6 Replay a krud barrel: the Knight rows fill where their markers are drawn',
    'guild-alchemist-push',
    async (table) => {
        await openFunction(table, 'alchemist', 'Push')
        await table.pressPair('invention:ship', 'invention:krud-barrel')
        await watchingTheBoards(table, 'knight')
        expectReplayLands(await replayLast(table, '[data-world^="knight:"]'))
    }
)

scenario(
    'S64 R-4.7 Replay a reeve placed: it lands where the track draws it',
    'reeve-offer',
    async (table) => {
        await scoringPush(table)
        await table.press(reeveChip(table))
        // R-4.7 The reeve now flies onto its spot from the seat, so a phone watches its board.
        await watchingTheBoards(table, 'merchant')
        expectReplayLands(await replayLast(table, '[data-world^="reeve:"]'))
    }
)

scenario(
    "S64 R-4.6.3 Replay a Knight trade: each marker bought lands where the seat's row draws it",
    'guild-knight-trade',
    async (table) => {
        await openFunction(table, 'knight', 'Trade')
        await table.press(table.tradePiece('row:seat'))
        await table.press(table.grownGuild().locator('[data-tame-chip="behemoth"]'))
        const [deploy] = Object.keys(await table.litChips())
        assertExists(deploy, 'The behemoth lights a space to deploy on')
        await table.pressPick(deploy)
        await watchingTheBoards(table, 'knight')
        expectReplayLands(await replayLast(table, '[data-world^="knight:"]'))
    }
)
