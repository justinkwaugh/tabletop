import { expect, test, type Locator } from '@playwright/test'
import type { GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { boxOf, shot as shotOf } from './helpers.js'
import { expectFeastTabOutside } from './feastTab.js'
import { edgeGlow } from './mapPlace.js'
import {
    EveryWidth,
    expectFramed,
    expectGuildsInReach,
    expectLitBesideGrown,
    expectPressable,
    meets
} from './pressable.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'
import { expectReplayLands, replayLast } from './replayWatch.js'

/** R-3.16.3 */
const Meeting = 'space.desert.3'

const boards = (table: ScenarioTable) => table.page.locator('[data-guild-pair]')
const strip = (table: ScenarioTable) => table.page.locator('[data-pair-strip]')
const lit = (table: ScenarioTable) => table.page.locator('[data-pair-piece][data-pair-role="lit"]')
/** R-4.6.1 */
const landed = (table: ScenarioTable, guild: string) =>
    table.page.locator(`[data-guild-grown="${guild}"] [data-pair-landed]`)
const tab = (table: ScenarioTable) => table.page.locator('[data-pair-reward]')
const tabPiece = (table: ScenarioTable, kind: string) =>
    tab(table).locator(`[data-reward-piece="${kind}"]`)
const done = (table: ScenarioTable) => table.page.locator('[data-played-done]')
/** R-3.16.3 */
const feastStrip = (table: ScenarioTable, opponentId: string) =>
    table.grownGuild().locator(`[data-guild-feast="${opponentId}"]`)
const feastTab = (table: ScenarioTable, opponentId: string) =>
    table.grownGuild().locator(`[data-feast-tab="${opponentId}"]`)
const piece = (table: ScenarioTable, id: string): Locator => table.pairPiece(id)
const litBoardsOf = (table: ScenarioTable, except?: string) =>
    table.page.locator(
        `[data-board-surface] [data-pick-role="lit"][data-pick^="guild:"]${except ? `:not([data-pick="guild:${except}"])` : ''}`
    )

const isSideways = (table: ScenarioTable) => {
    const size = table.page.viewportSize()
    return size !== null && size.width > size.height
}

const sentActions = (table: ScenarioTable): Promise<GameAction[]> =>
    table.page.evaluate(() => window.feudumFixture.host.actions)

async function sentBy(table: ScenarioTable, press: () => Promise<void>): Promise<GameAction[]> {
    const before = (await sentActions(table)).length
    await press()
    await table.settled()
    return (await sentActions(table)).slice(before).filter(({ source }) => source === 'user')
}

async function press(table: ScenarioTable, target: Locator): Promise<GameAction[]> {
    await table.boardAtRest(target)
    return sentBy(table, () => table.press(target))
}

/** R-3.16.3 */
const feast = (opponentId: string, guildId: string, params: Record<string, unknown>) =>
    expect.objectContaining({
        type: ActionType.Feast,
        spaceId: Meeting,
        opponentId,
        guildId,
        params
    })

async function shot(table: ScenarioTable, name: string): Promise<void> {
    const size = table.page.viewportSize()
    await shotOf(table.page, `guild-feast-${name}-${size?.width ?? 0}x${size?.height ?? 0}`)
}

/** R-3.16, R-3.16.3 */
async function playGuild(table: ScenarioTable, guild: string): Promise<void> {
    await table.playCard('Guild')
    await table.settled()
    await expect(table.panel().getByRole('button', { name: /^Feast/ })).toHaveCount(0)
    await expect(table.pick(`space:${Meeting}`)).toHaveAttribute('data-pick-role', 'lit')
    await expect(table.pick(`guild:${guild}`)).toHaveAttribute('data-pick-role', 'lit')
    // Held sideways the zoom row covers the foot of the lowest left board, the Farmer's, as it does
    // with no feast lit; its centre still takes its press.
    const boards = litBoardsOf(table, isSideways(table) ? 'farmer' : undefined)
    await expectGuildsInReach(table, boards)
    await expectPressable(table, boards)
    await expect(edgeGlow(table)).toHaveCount(0)
    await expectPressable(table, table.pick(`space:${Meeting}`))
    await shot(table, 'pick')
}

/** R-3.16.3 */
async function pressTab(table: ScenarioTable, opponentId: string): Promise<GameAction[]> {
    const at = feastTab(table, opponentId)
    await table.boardAtRest(at)
    const { x, y, width, height } = await boxOf(at)
    const sent = await sentBy(table, () => table.page.mouse.click(x + width / 2, y + height / 2))
    await expect(boards(table)).toHaveCount(2)
    return sent
}

/** R-3.16.3 */
async function growWithFeast(table: ScenarioTable, guild: string, opponentId: string) {
    await table.pressPick(`guild:${guild}`)
    await table.boardAtRest(table.grownGuild().first())
    await expect(feastStrip(table, opponentId)).toHaveCount(1)
    await expect(feastTab(table, opponentId)).toBeVisible()
    await expect(feastTab(table, opponentId).locator('[data-feast-barrel]')).toHaveCount(1)
    await expectPressable(table, table.grownGuild().locator('[data-guild-open]'))
    await expectFramed(table, [feastStrip(table, opponentId), feastTab(table, opponentId)])
    await expectFeastTabOutside(table, opponentId)
    await expect(table.lit().and(table.page.locator('[data-pick^="space:"]'))).toHaveCount(0)
    await expectLitBesideGrown(table)
}

async function tabShot(table: ScenarioTable, opponentId: string): Promise<void> {
    const at = await boxOf(feastStrip(table, opponentId))
    const size = table.page.viewportSize()
    const margin = 24
    await table.page.screenshot({
        path: test
            .info()
            .outputPath(`guild-feast-tab-${size?.width ?? 0}x${size?.height ?? 0}.png`),
        clip: {
            x: Math.max(0, at.x - margin),
            y: Math.max(0, at.y - margin),
            width: at.width + 2 * margin,
            height: at.height + 2 * margin
        }
    })
}

async function expectFeastBoards(table: ScenarioTable, from: string, to: string): Promise<void> {
    await expect(boards(table)).toHaveCount(2)
    const [first, second] = await boards(table).all()
    if (!first || !second) {
        throw new Error('Two boards')
    }
    expect(await first.getAttribute('data-guild-grown')).toBe(from)
    expect(await second.getAttribute('data-guild-grown')).toBe(to)
    await expect(strip(table)).toHaveCount(1)
    await expectFramed(table, [boards(table), tab(table), strip(table)])
    expect(meets(await boxOf(first), await boxOf(second))).toBe(false)
    await expect(tabPiece(table, 'feast')).toContainText('+3')
    await expect(tabPiece(table, 'feast').locator('[data-feast-barrel]')).toHaveCount(1)
    await expect(tabPiece(table, 'reeve')).toHaveCount(0)
    await expectPressable(table, lit(table))
}

scenario(
    'R-3.16.3 a Feast on the Merchant master’s push: the strip and its tab, the two boards, Undo, the last good sends one Feast',
    'guild-feast',
    async (table) => {
        await playGuild(table, 'merchant')
        await growWithFeast(table, 'merchant', 'p1')
        await shot(table, 'merchant-strip')
        await tabShot(table, 'p1')
        expect(await pressTab(table, 'p1')).toEqual([])
        await expectFeastBoards(table, 'merchant', 'alchemist')
        for (const id of ['good:sulfur', 'good:sulfur', 'good:food']) {
            expect(await press(table, piece(table, id))).toEqual([])
        }
        await expect(landed(table, 'alchemist')).toHaveCount(3)
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(landed(table, 'alchemist')).toHaveCount(2)
        expect(await press(table, piece(table, 'good:food'))).toEqual([])
        await expect(done(table)).toHaveCount(0)
        await shot(table, 'merchant-push')
        expect(await press(table, piece(table, 'good:food'))).toEqual([
            feast('p1', 'merchant', { goods: ['sulfur', 'sulfur', 'food', 'food'] })
        ])
        await expect(boards(table)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'R-3.16.3, R-4.6.5 a Feast on the Farmer master’s push: the lone feast opens on its boards; the count, Undo, its pick sends one Feast and the purse’s share flies',
    'guild-feast-farmer-push',
    async (table) => {
        await playGuild(table, 'farmer')
        await table.pressPick('guild:farmer')
        await table.grown(boards(table).last())
        await expectFeastBoards(table, 'farmer', 'merchant')
        for (const id of ['good:iron', 'good:iron', 'good:wood']) {
            expect(await press(table, piece(table, id))).toEqual([])
        }
        const rows = table.page.locator('[data-pair-count="rows"]')
        await expect(rows).toHaveAttribute('aria-pressed', 'false')
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(rows).toHaveCount(0)
        expect(await press(table, piece(table, 'good:wood'))).toEqual([])
        await expect(done(table)).toHaveCount(0)
        await shot(table, 'farmer-push')
        let sent: GameAction[] = []
        const flights = await table.flightsOf(async () => {
            sent = await press(table, rows)
        })
        expect(sent).toEqual([
            feast('p1', 'farmer', { goods: ['iron', 'iron', 'wood'], count: 'rows' })
        ])
        expect(flights.some((flight) => /shilling/i.test(flight))).toBe(true)
    },
    EveryWidth
)

scenario(
    'R-3.16.3 a Feast on the Alchemist master’s push: the strip, the two boards, Undo, Done sends one Feast',
    'guild-feast-alchemist-push',
    async (table) => {
        await playGuild(table, 'alchemist')
        await growWithFeast(table, 'alchemist', 'p1')
        expect(await pressTab(table, 'p1')).toEqual([])
        await expectFeastBoards(table, 'alchemist', 'knight')
        expect(await press(table, piece(table, 'invention:ship'))).toEqual([])
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(piece(table, 'invention:ship')).toHaveCount(1)
        expect(await press(table, piece(table, 'invention:ship'))).toEqual([])
        await expectPressable(table, done(table))
        expect(await press(table, done(table))).toEqual([
            feast('p1', 'alchemist', { inventions: ['ship'] })
        ])
    },
    EveryWidth
)

scenario(
    'R-3.16.3 a Feast on the Knight master’s push: the strip, the two boards, Undo, Done sends one Feast',
    'guild-feast-knight-push',
    async (table) => {
        await playGuild(table, 'knight')
        await growWithFeast(table, 'knight', 'p1')
        expect(await pressTab(table, 'p1')).toEqual([])
        await expectFeastBoards(table, 'knight', 'noble')
        expect(await press(table, piece(table, 'row:knight-row-1'))).toEqual([])
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        expect(await press(table, piece(table, 'row:knight-row-1'))).toEqual([])
        expect(await press(table, piece(table, 'scroll:guild.noble.scroll.r1c2'))).toEqual([])
        await expectPressable(table, done(table))
        await shot(table, 'knight-push')
        expect(await press(table, done(table))).toEqual([
            feast('p1', 'knight', {
                knightRows: ['knight-row-1'],
                scrollSpaces: ['guild.noble.scroll.r1c2']
            })
        ])
    },
    EveryWidth
)

scenario(
    'R-3.16.3, R-X.2 a Feast on the Noble journeyman’s pull: the tab keeps its writ; Undo; the last press sends one Feast, unasked',
    'guild-feast-noble-pull',
    async (table) => {
        await playGuild(table, 'noble')
        await growWithFeast(table, 'noble', 'p2')
        expect(await pressTab(table, 'p2')).toEqual([])
        await expectFeastBoards(table, 'knight', 'noble')
        expect(await press(table, piece(table, 'row:knight-row-1'))).toEqual([])
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        for (const id of [
            'row:knight-row-1',
            'scroll:guild.noble.scroll.r1c2',
            'row:knight-row-2'
        ]) {
            expect(await press(table, piece(table, id))).toEqual([])
        }
        await expect(tabPiece(table, 'writ')).toHaveCount(1)
        await shot(table, 'noble-pull')
        const sent = await press(table, piece(table, 'scroll:guild.noble.scroll.r2c1'))
        expect(sent).toEqual([
            feast('p2', 'noble', {
                knightRows: ['knight-row-1', 'knight-row-2'],
                scrollSpaces: ['guild.noble.scroll.r1c2', 'guild.noble.scroll.r2c1']
            })
        ])
        expect(sent[0]?.revealsInfo).toBe(true)
        await expect(table.page.locator('[data-writ-fan] [data-writ-offer]')).toHaveCount(2)
    },
    EveryWidth
)

scenario(
    'R-3.16.3, R-X.2 a Feast on the Monk journeyman’s pull: Undo closes the boards; the scroll’s press sends one Feast, unasked',
    'guild-feast-monk-pull',
    async (table) => {
        await playGuild(table, 'monk')
        await growWithFeast(table, 'monk', 'p2')
        expect(await pressTab(table, 'p2')).toEqual([])
        await expectFeastBoards(table, 'noble', 'monk')
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(boards(table)).toHaveCount(0)
        await table.boardAtRest(table.grownGuild().first())
        expect(await press(table, feastStrip(table, 'p2'))).toEqual([])
        await expect(tabPiece(table, 'writ')).toHaveCount(1)
        const sent = await press(table, piece(table, 'scroll:guild.noble.scroll.r1c1'))
        expect(sent).toEqual([feast('p2', 'monk', { scrollSpaces: ['guild.noble.scroll.r1c1'] })])
        expect(sent[0]?.revealsInfo).toBe(true)
    },
    EveryWidth
)

scenario(
    'R-3.16.3 a meeting space pressed first: it sends nothing, the boards narrow to its feast, Undo steps back through it, and the Feast is the strip’s',
    'guild-feast',
    async (table) => {
        await playGuild(table, 'merchant')
        expect(await press(table, table.pick(`space:${Meeting}`))).toEqual([])
        await expectFeastBoards(table, 'merchant', 'alchemist')
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(boards(table)).toHaveCount(0)
        await expect(table.pick(`space:${Meeting}`)).toHaveAttribute('data-pick-role', 'lit')
        await expect(table.pick('guild:merchant')).toHaveAttribute('data-pick-role', 'lit')
        expect(await press(table, table.pick(`space:${Meeting}`))).toEqual([])
        await expectFeastBoards(table, 'merchant', 'alchemist')
        for (const id of ['good:sulfur', 'good:sulfur', 'good:food']) {
            expect(await press(table, piece(table, id))).toEqual([])
        }
        expect(await press(table, piece(table, 'good:food'))).toEqual([
            feast('p1', 'merchant', { goods: ['sulfur', 'sulfur', 'food', 'food'] })
        ])
    },
    EveryWidth
)

scenario(
    'R-3.16.3 the one guild the seat may use grows at once beside its feast: no space lit, the board, strip and tab framed and pressed',
    'guild-feast-beside-own',
    async (table) => {
        await table.playCard('Guild')
        await table.settled()
        await table.boardAtRest(table.grownGuild().first())
        await expect(table.grownGuild()).toHaveAttribute('data-guild-grown', 'merchant')
        await expect(table.grownGuild().locator('[data-guild-open]')).toHaveCount(2)
        await expect(feastStrip(table, 'p1')).toHaveCount(1)
        await expect(table.lit()).toHaveCount(0)
        await expectFramed(table, [
            table.grownGuild(),
            feastStrip(table, 'p1'),
            feastTab(table, 'p1')
        ])
        await expectFeastTabOutside(table, 'p1')
        await expectPressable(table, table.grownGuild().locator('[data-guild-open]'))
        await shot(table, 'one-guild-grown')
        expect(await pressTab(table, 'p1')).toEqual([])
        await expectFeastBoards(table, 'merchant', 'alchemist')
        await expect(table.lit()).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'R-1.4, R-3.16.3 a stored game stopped mid-feast opens at its writs, and plays on',
    'guild-feast-keeping-writs',
    async (table) => {
        await expect(boards(table)).toHaveCount(0)
        const offers = table.page.locator('[data-writ-fan] [data-writ-offer] > button')
        await expect(offers).toHaveCount(2)
        await expectPressable(table, offers)
        const sent = await sentBy(table, () => table.press(offers.last()))
        expect(sent.map(({ type }) => type)).toEqual([ActionType.KeepWrits])
        await expect(table.page.locator('[data-writ-fan]')).toHaveCount(0)
    }
)

scenario(
    'S64 R-3.16.3 Replay a stored Feast on the Merchant push: each good lands in its cart',
    'guild-feast-sent',
    async (table) => {
        await table.watchBoard('alchemist')
        expectReplayLands(await replayLast(table, '[data-world^="good:guild.alchemist"]'))
    }
)
