import { expect, type Locator } from '@playwright/test'
import type { GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { boxOf, shot as shotOf } from './helpers.js'
import {
    chipSizeOn,
    EveryWidth,
    expectFramed,
    expectPressable,
    meets,
    shapeOf
} from './pressable.js'
import { openFixture, scenario, type ScenarioTable } from './scenarioTable.js'

const grown = (table: ScenarioTable) => table.page.locator('[data-guild-grown]')
const litPieces = (table: ScenarioTable) =>
    grown(table).locator('[data-trade-piece][data-trade-role="lit"]')
const stagedPieces = (table: ScenarioTable) => grown(table).locator('[data-trade-role="staged"]')
const tabs = (table: ScenarioTable) => grown(table).locator('[data-trade-tab]')
const row = (table: ScenarioTable) => table.tradePiece('row:seat')
/** R-4.6.3 */
const tameChips = (table: ScenarioTable) => grown(table).locator('[data-tame-chip]')
const tameChip = (table: ScenarioTable, monster: string) =>
    grown(table).locator(`[data-tame-chip="${monster}"]`)
const tameCross = (table: ScenarioTable, monster: string) =>
    grown(table).locator(`[data-tame-cross="${monster}"] [role="button"]`)
const tameCrosses = (table: ScenarioTable) =>
    grown(table).locator('[data-tame-cross] [role="button"]')
const done = (table: ScenarioTable) => table.page.locator('[data-played-done]')

/** R-4.6.3 */
async function expectTameSizes(table: ScenarioTable): Promise<void> {
    const parts: { name: string; box: Awaited<ReturnType<typeof boxOf>> }[] = []
    const size = chipSizeOn(table)
    const wrong: string[] = []
    for (const chip of await tameChips(table).all()) {
        const box = await boxOf(chip)
        const name = `chip ${await chip.getAttribute('data-tame-chip')}`
        const { height } = await shapeOf(chip.locator('[data-chip] > rect').first())
        if (Math.round(height) !== size.chip) {
            wrong.push(`${name} ${height.toFixed(1)} px tall`)
        }
        parts.push({ name, box })
    }
    for (const cross of await grown(table).locator('[data-tame-cross]').all()) {
        const box = await boxOf(cross.locator('circle'))
        const name = `cross ${await cross.getAttribute('data-tame-cross')}`
        const { width } = await shapeOf(cross.locator('circle'))
        if (Math.round(width) !== size.cross) {
            wrong.push(`${name} ${width.toFixed(1)} px across`)
        }
        parts.push({ name, box })
    }
    for (const [index, one] of [
        ...(await tabs(table).all()),
        ...(await litPieces(table).all())
    ].entries()) {
        parts.push({ name: `tab or piece ${index}`, box: await boxOf(one) })
    }
    const meeting = parts.flatMap((one, index) =>
        parts
            .slice(index + 1)
            .flatMap((other) =>
                meets(one.box, other.box) ? [`${one.name} meets ${other.name}`] : []
            )
    )
    expect([...wrong, ...meeting]).toEqual([])
}
/** R-4.6.3 */
const rewards = (table: ScenarioTable) => table.popup().locator('[data-picture="reward"]')
const reward = (table: ScenarioTable, food: number) =>
    table.popup().locator(`[data-picture="reward"]:has([data-reward-food="${food}"])`)

const sentActions = (table: ScenarioTable): Promise<GameAction[]> =>
    table.page.evaluate(() => window.feudumFixture.host.actions)

async function sentBy(table: ScenarioTable, press: () => Promise<void>): Promise<GameAction[]> {
    const before = (await sentActions(table)).length
    await press()
    await table.settled()
    return (await sentActions(table)).slice(before).filter(({ source }) => source === 'user')
}

async function shot(table: ScenarioTable, name: string): Promise<void> {
    const size = table.page.viewportSize()
    await shotOf(table.page, `guild-trade-${name}-${size?.width ?? 0}x${size?.height ?? 0}`)
}

/** R-3.16 */
async function pick(table: ScenarioTable, guild: string): Promise<void> {
    await table.playCard('Guild')
    await table.settled()
    await table.pressPick(`guild:${guild}`)
    await table.openOnGrown('trade')
}

async function press(table: ScenarioTable, target: Locator): Promise<void> {
    await table.boardAtRest(target)
    await table.press(target)
    await table.settled()
}

/** R-4.6.3 */
const tradeFields = (guildId: string, params: Record<string, unknown>) => ({
    type: ActionType.GuildAction,
    guildId,
    fn: 'trade',
    params
})
const trade = (guildId: string, params: Record<string, unknown>) =>
    expect.objectContaining(tradeFields(guildId, params))

scenario(
    'S44 R-4.6.3 a Knight trade with no tame offered: the row lit with its tab, its press sends',
    'guild-knight-trade-untamed',
    async (table) => {
        await pick(table, 'knight')
        await expect(litPieces(table)).toHaveCount(1)
        await expect(row(table)).toHaveCount(1)
        await expect(tabs(table)).toHaveAttribute('data-trade-tab', '3')
        await expect(tameChips(table)).toHaveCount(0)
        await expectPressable(table, row(table))
        await expectPressable(table, tabs(table))
        await expectFramed(table, [grown(table), tabs(table)])
        await shot(table, 'knight')
        let sent: GameAction[] = []
        const flights = await table.flightsOf(async () => {
            sent = await sentBy(table, () => press(table, row(table)))
        })
        expect(sent).toEqual([trade('knight', {})])
        expect(
            flights.filter((flight) => flight === "markers: Ana's influence marker")
        ).toHaveLength(2)
        await expect(grown(table)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S44 R-4.6.3 Tame the Beast: two chips with their own crosses; one cross leaves one, the last cross sends',
    'guild-knight-trade',
    async (table) => {
        await pick(table, 'knight')
        expect(await sentBy(table, () => press(table, row(table)))).toEqual([])
        await expect(stagedPieces(table)).toHaveCount(1)
        await expect(tameChips(table)).toHaveCount(2)
        await expect(tameCrosses(table)).toHaveCount(2)
        await expectPressable(table, tameChips(table))
        await expectPressable(table, tameCrosses(table))
        await expectFramed(table, [tameChips(table), tameCrosses(table)])
        await expectTameSizes(table)
        await expect(done(table)).toBeVisible()
        await expectPressable(table, done(table))
        await shot(table, 'tame')
        expect(await sentBy(table, () => press(table, tameCross(table, 'sea-serpent')))).toEqual([])
        await expect(tameChips(table)).toHaveCount(1)
        await expect(tameChip(table, 'behemoth')).toHaveCount(1)
        const sent = await sentBy(table, () => press(table, tameCross(table, 'behemoth')))
        expect(sent).toEqual([trade('knight', {})])
    },
    EveryWidth
)

scenario(
    'S44 R-4.6.3 Done on the played card takes the row and leaves every monster untamed',
    'guild-knight-trade',
    async (table) => {
        await pick(table, 'knight')
        await press(table, row(table))
        await expect(tameChips(table)).toHaveCount(2)
        const sent = await sentBy(table, () => press(table, done(table)))
        expect(sent).toEqual([trade('knight', {})])
    }
)

scenario(
    'S44 R-4.6.3, R-4.6-H10 a monster with no space is not offered; one with one space is still asked',
    'guild-knight-tame-one',
    async (table) => {
        await pick(table, 'knight')
        expect(await sentBy(table, () => press(table, row(table)))).toEqual([])
        await expect(tameChips(table)).toHaveCount(1)
        await expect(tameChip(table, 'behemoth')).toHaveCount(1)
        await expect(tameChip(table, 'sea-serpent')).toHaveCount(0)
        await expect(tameCrosses(table)).toHaveCount(1)
    },
    ['desktop']
)

scenario(
    'S44 R-4.6.3 a Tame chip closes the board and lights the spaces; a space press sends the tame',
    'guild-knight-tame-one',
    async (table) => {
        await pick(table, 'knight')
        await press(table, row(table))
        expect(await sentBy(table, () => press(table, tameChip(table, 'behemoth')))).toEqual([])
        await expect(grown(table)).toHaveCount(0)
        expect(Object.keys(await table.litChips())).toEqual(['space:space.forest.2'])
        const space = table.pick('space:space.forest.2').locator('[role="button"]').first()
        await expectPressable(table, space)
        await expectFramed(table, [space])
        await shot(table, 'deploy')
        let sent: GameAction[] = []
        const flights = await table.flightsOf(async () => {
            sent = await sentBy(table, () => table.pressPick('space:space.forest.2'))
        })
        expect(sent).toEqual([
            trade('knight', { monster: 'behemoth', deploySpaceId: 'space.forest.2' })
        ])
        // R-4.6.3 The row's four to the seat, then the tame's three back: one to the icon.
        expect(
            flights.filter((flight) => flight === "markers: Ana's influence marker")
        ).toHaveLength(7)
        expect(flights).toContain("markers: Ana's behemoth")
        await expect(
            table.page.locator('[data-board-surface]').getByRole('img', { name: "Ana's behemoth" })
        ).toHaveCount(1)
    },
    EveryWidth
)

scenario(
    'S44 R-4.6.3 Undo from the map pick returns the whole trade to the grown board',
    'guild-knight-tame-one',
    async (table) => {
        await pick(table, 'knight')
        await press(table, row(table))
        await press(table, tameChip(table, 'behemoth'))
        await expect(grown(table)).toHaveCount(0)
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(grown(table)).toBeVisible()
        await table.grown(grown(table))
        await expect(stagedPieces(table)).toHaveCount(0)
        await expect(row(table)).toHaveCount(1)
        await expect(tameChips(table)).toHaveCount(0)
    }
)

scenario(
    'S46 R-4.6.3, R-4.6-H2 a Monk trade: the beads lit as one, its tab under the medallion; one press draws, no confirm',
    'guild-monk-trade',
    async (table) => {
        await pick(table, 'monk')
        await expect(litPieces(table)).toHaveCount(1)
        await expect(tabs(table)).toHaveCount(1)
        await expect(tabs(table)).toHaveAttribute('data-trade-tab-side', 'medallion')
        await expectPressable(table, litPieces(table))
        await expectPressable(table, tabs(table))
        await expectFramed(table, [grown(table), tabs(table)])
        await shot(table, 'monk')
        let sent: GameAction[] = []
        const flights = await table.flightsOf(async () => {
            sent = await sentBy(table, () => press(table, litPieces(table)))
        })
        // R-X.2 The draw reveals a bead: the Action says so, and sends with no confirm.
        expect(sent).toEqual([
            expect.objectContaining({ ...tradeFields('monk', {}), revealsInfo: true })
        ])
        await expect(table.popup()).toHaveCount(0)
        await expect(table.undo()).toHaveCount(0)
        expect(flights).toEqual(expect.arrayContaining(['seals: bead +2', 'seals: bead +5']))
    },
    EveryWidth
)

scenario(
    'S46 R-4.6.3 a Farmer trade from the map: a farm with its tab, then a reward in pictures sends',
    'guild-farmer-trade',
    async (table) => {
        await pick(table, 'farmer')
        await expect(grown(table)).toHaveCount(0)
        const farms = Object.keys(await table.litChips()).sort()
        expect(farms).toEqual(['space:space.island.3', 'space:space.sea.2'])
        const chips = table.chip('space:space.sea.2')
        await expectPressable(
            table,
            table.page.locator('[data-chip-of="space:space.sea.2"] [data-chip-press]')
        )
        await expectFramed(table, [chips])
        expect(await sentBy(table, () => table.pressPick('space:space.sea.2'))).toEqual([])
        await expect(rewards(table)).toHaveCount(3)
        await shot(table, 'farmer')
        await expectPressable(table, rewards(table))
        await expectFramed(table, [table.popup()])
        let sent: GameAction[] = []
        const flights = await table.flightsOf(async () => {
            sent = await sentBy(table, () => table.press(reward(table, 1)))
        })
        expect(sent).toEqual([trade('farmer', { farmSpaceId: 'space.sea.2', takeFood: 1 })])
        expect(flights.some((flight) => /good/.test(flight))).toBe(true)
    },
    EveryWidth
)

scenario(
    'S46 R-4.6.3, R-1.1-H2 a reward the haversack cannot give is dimmed, and its press refused',
    'guild-farmer-trade-short',
    async (table) => {
        await pick(table, 'farmer')
        await table.pressPick('space:space.sea.2')
        await expect(rewards(table)).toHaveCount(3)
        const short = reward(table, 2)
        await expect(short).toHaveAttribute('data-refused', '')
        // aria-disabled holds a test's press back, so it is forced: a hand's press still lands.
        const press = async () => {
            await (table.phone ? short.tap({ force: true }) : short.click({ force: true }))
            await expect(short).toHaveClass(/refused/)
        }
        // A forced press waits for nothing, so the popup is at rest first.
        await table.boardAtRest(table.popup())
        const before = await boxOf(table.popup())
        await expect(short).toHaveAccessibleName('2 food: The haversack holds 1 food.')
        for (const _ of [1, 2]) {
            expect(await sentBy(table, press)).toEqual([])
            await expect(table.page.locator('[data-refusal]')).toHaveCount(0)
            await expect(table.page.getByText('The haversack holds')).toHaveCount(0)
            await expect(short).not.toHaveClass(/refused/)
        }
        await table.boardAtRest(table.popup())
        const after = await boxOf(table.popup())
        for (const side of ['x', 'y', 'width', 'height'] as const) {
            expect(Math.abs(after[side] - before[side])).toBeLessThanOrEqual(1)
        }
        await expect(table.popup()).toBeVisible()
        const sent = await sentBy(table, () => table.press(reward(table, 1)))
        expect(sent).toEqual([trade('farmer', { farmSpaceId: 'space.sea.2', takeFood: 1 })])
    },
    EveryWidth
)

scenario(
    'S46 R-4.6.3 a lone farm is staged for the seat, never sent by itself: its reward stages, Done sends',
    'guild-farmer-trade-lone',
    async (table) => {
        expect(await sentBy(table, () => pick(table, 'farmer'))).toEqual([])
        await expect(rewards(table)).toHaveCount(3)
        expect(await sentBy(table, () => table.press(reward(table, 2)))).toEqual([])
        await expect(table.popup()).toHaveCount(0)
        await expect(done(table)).toBeVisible()
        await expectPressable(table, done(table))
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(rewards(table)).toHaveCount(3)
        const sent = await sentBy(table, async () => {
            await table.press(reward(table, 0))
            await table.press(done(table))
        })
        expect(sent).toEqual([trade('farmer', { farmSpaceId: 'space.sea.2', takeFood: 0 })])
    }
)

for (const [fixture, guild] of [
    ['guild-knight-trade', 'knight'],
    ['guild-monk-trade', 'monk'],
    ['guild-farmer-trade', 'farmer']
] as const) {
    scenario(
        `S40 R-X.1 a stored game reopened mid ${guild} trade shows the trade afresh, from State`,
        fixture,
        async (table) => {
            await pick(table, guild)
            if (guild === 'knight') {
                await press(table, row(table))
            } else if (guild === 'farmer') {
                await table.pressPick('space:space.sea.2')
            }
            await openFixture(table.page, fixture)
            await table.settled()
            await expect(grown(table)).toHaveCount(0)
            await expect(table.popup()).toHaveCount(0)
            const actions = await sentActions(table)
            expect(actions.some(({ type }) => type === ActionType.GuildAction)).toBe(false)
            await pick(table, guild)
            if (guild === 'farmer') {
                expect(Object.keys(await table.litChips()).length).toBe(2)
            } else {
                await expect(stagedPieces(table)).toHaveCount(0)
                await expect(litPieces(table)).toHaveCount(1)
            }
            await expect(table.page.locator('[data-bench]')).toHaveCount(0)
        }
    )
}

scenario(
    'S40 R-3.15, R-3.16.2 a Repeat second Guild action keeps the guild just traded dark',
    'guild-trade-repeat',
    async (table) => {
        await table.playCard('Repeat')
        await table.replay('Guild')
        const lit = Object.keys(await table.litChips())
        expect(lit).not.toContain('guild:knight')
        expect(lit.length).toBeGreaterThan(0)
    }
)
