import type { Locator } from '@playwright/test'
import type { GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { boxOf, shot as shotOf, turnOf, UprightTurn } from './helpers.js'
import { EveryWidth, expectFramed, expectPressable, meets } from './pressable.js'
import { boardsPrinted } from './printedBoards.js'
import { expect, test } from './errorWatch.js'
import { openFixture, scenario, ScenarioTable } from './scenarioTable.js'
import { expectReplayLands, replayLast } from './replayWatch.js'

const boards = (table: ScenarioTable) => table.page.locator('[data-guild-pair]')
const picked = (table: ScenarioTable) => table.page.locator('[data-guild-pair="picked"]')
const other = (table: ScenarioTable) => table.page.locator('[data-guild-pair="other"]')
const strip = (table: ScenarioTable) => table.page.locator('[data-pair-strip]')
const lit = (table: ScenarioTable) => table.page.locator('[data-pair-piece][data-pair-role="lit"]')
const staged = (table: ScenarioTable) => table.page.locator('[data-pair-role="staged"]')
const landed = (table: ScenarioTable, guild: string) =>
    table.page.locator(`[data-guild-grown="${guild}"] [data-pair-landed]`)
const lines = (table: ScenarioTable) => table.page.locator('[data-pair-line]')
const tab = (table: ScenarioTable) => table.page.locator('[data-pair-reward]')
const tabPiece = (table: ScenarioTable, kind: string) =>
    tab(table).locator(`[data-reward-piece="${kind}"]`)
const done = (table: ScenarioTable) => table.page.locator('[data-played-done]')
const pips = (table: ScenarioTable) => table.page.locator('[data-trade-pips]')
/** R-1.3 */
const grownGoods = (table: ScenarioTable, guild: string, world: string) =>
    table.page.locator(
        `[data-guild-grown="${guild}"] [data-world^="good:"][data-world*="${world}"]`
    )
const tableGoods = (table: ScenarioTable, guild: string, world: string) =>
    table.page.locator(
        `[data-board-surface] [data-guild="${guild}"] [data-world^="good:"][data-world*="${world}"]`
    )
const grownBarn = (table: ScenarioTable) =>
    table.page.locator('[data-guild-grown="farmer"] [data-barn]').first()
const tableBarn = (table: ScenarioTable) =>
    table.page.locator('[data-board-surface] [data-guild="farmer"] [data-barn]').first()

const sentActions = (table: ScenarioTable): Promise<GameAction[]> =>
    table.page.evaluate(() => window.feudumFixture.host.actions)

async function sentBy(table: ScenarioTable, press: () => Promise<void>): Promise<GameAction[]> {
    const before = (await sentActions(table)).length
    await press()
    await table.settled()
    return (await sentActions(table)).slice(before).filter(({ source }) => source === 'user')
}

/** R-4.6.4, R-4.6.5 */
const guildAction = (guildId: string, fn: string, params: Record<string, unknown>) =>
    expect.objectContaining({ type: ActionType.GuildAction, guildId, fn, params })

async function shot(table: ScenarioTable, name: string): Promise<void> {
    const size = table.page.viewportSize()
    await shotOf(table.page, `guild-fn-${name}-${size?.width ?? 0}x${size?.height ?? 0}`)
}

/**
 * R-4.1 A lit pile's count stands inside its own piece, so however small the boards are grown it
 * covers no other piece.
 */
async function expectCountsInTheirPieces(table: ScenarioTable): Promise<void> {
    const out = await lit(table).evaluateAll((pieces) =>
        pieces.flatMap((piece) => {
            const count = piece.querySelector('[data-pile-count]')
            if (!count) {
                return []
            }
            const [box, badge] = [piece.getBoundingClientRect(), count.getBoundingClientRect()]
            const over = Math.max(
                box.left - badge.left,
                box.top - badge.top,
                badge.right - box.right,
                badge.bottom - box.bottom
            )
            const small = Math.min(badge.width, badge.height) < 10
            return over > 0.5 || small
                ? [
                      `${piece.getAttribute('data-pair-piece')} ${box.width.toFixed(1)} px, its count ${badge.width.toFixed(1)} x ${badge.height.toFixed(1)}, ${over.toFixed(1)} px out`
                  ]
                : []
        })
    )
    await expect(table.page.locator('[data-pile-count]')).not.toHaveCount(0)
    expect(out).toEqual([])
}

/** R-3.16, R-3.16.1 */
async function open(table: ScenarioTable, guild: string, fn: 'pull' | 'push'): Promise<void> {
    await table.playCard('Guild')
    await table.settled()
    await table.pressPick(`guild:${guild}`)
    // The strip is pressed once the board it lies on has grown and stands still.
    await table.boardAtRest(table.grownGuild().first())
    await table.openOnGrown(fn)
    await table.grown(picked(table))
}

const piece = (table: ScenarioTable, id: string): Locator => table.pairPiece(id)

async function press(table: ScenarioTable, target: Locator): Promise<GameAction[]> {
    await table.boardAtRest(target)
    return sentBy(table, () => table.press(target))
}

type Guild = keyof typeof UprightTurn

/** The other board first on an upright phone, stacked; side by side else, in the ring's order. */
async function expectTwoBoards(table: ScenarioTable, from: Guild, to: Guild): Promise<void> {
    await expect(boards(table)).toHaveCount(2)
    const [first, second] = await boards(table).all()
    if (!first || !second) {
        throw new Error('Two boards')
    }
    expect(await first.getAttribute('data-guild-grown')).toBe(from)
    expect(await second.getAttribute('data-guild-grown')).toBe(to)
    await expect(strip(table)).toHaveCount(1)
    await expectFramed(table, [boards(table), tab(table), strip(table)])
    const view = table.page.viewportSize()
    if ((view?.height ?? 0) > 500) {
        await expectLensesClear(table)
    }
    const [a, b] = [await boxOf(first), await boxOf(second)]
    expect(meets(a, b)).toBe(false)
    const upright = (view?.height ?? 0) > (view?.width ?? 0)
    if (upright) {
        const [above, under] = [await boxOf(other(table)), await boxOf(picked(table))]
        expect(above.y + above.height).toBeLessThanOrEqual(under.y + 1)
    } else {
        expect(a.x + a.width).toBeLessThanOrEqual(b.x + 1)
    }
    for (const box of [a, b]) {
        expect(box.height).toBeGreaterThan(box.width)
    }
    for (const [board, guild] of [
        [first, from],
        [second, to]
    ] as const) {
        expect(await turnOf(board.locator('[data-upright-turned]')), guild).toBe(UprightTurn[guild])
    }
}

async function expectLensesClear(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    const parts = [
        ...(await boards(table).all()),
        ...(await table.page.locator('[data-pick-card]').all())
    ]
    const boxes = await Promise.all(parts.map((part) => boxOf(part)))
    const wrong: string[] = []
    for (const lens of await table.page.locator('[data-board-surface] [data-guild-lens]').all()) {
        const box = await boxOf(lens)
        if (boxes.some((one) => meets(one, box))) {
            wrong.push(`the ${(await lens.getAttribute('data-guild-lens')) ?? ''} lens is covered`)
        }
    }
    expect(wrong).toEqual([])
}

scenario(
    'R-4.6.4 a Merchant pull on the Farmer and Merchant boards: stage, the lines and the tab, Done sends',
    'guild-merchant-pull',
    async (table) => {
        await open(table, 'merchant', 'pull')
        await expectTwoBoards(table, 'farmer', 'merchant')
        await expect(lit(table)).not.toHaveCount(0)
        await expectPressable(table, lit(table))
        await expectCountsInTheirPieces(table)
        const view = table.page.viewportSize()
        if (Math.min(view?.width ?? 0, view?.height ?? 0) < 400) {
            await shot(table, 'merchant-pull-open')
        }
        expect(await press(table, piece(table, 'good:iron'))).toEqual([])
        expect(await press(table, piece(table, 'good:iron'))).toEqual([])
        await expect(pips(table)).toBeVisible()
        expect(await press(table, piece(table, 'good:wood'))).toEqual([])
        await expect(landed(table, 'merchant')).toHaveCount(3)
        // R-4.6.1 The table's barn keeps State.
        await expect(grownGoods(table, 'farmer', ':iron:')).toHaveCount(0)
        await expect(grownGoods(table, 'farmer', ':wood:')).toHaveCount(0)
        await expect(grownBarn(table)).toHaveAttribute('data-barn', '0')
        await expect(tableBarn(table)).toHaveAttribute('data-barn', '3')
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(grownGoods(table, 'farmer', ':wood:')).toHaveCount(1)
        await expect(grownBarn(table)).toHaveAttribute('data-barn', '1')
        expect(await press(table, piece(table, 'good:wood'))).toEqual([])
        await expect(lines(table)).toHaveCount(3)
        await expect(tab(table)).toHaveAttribute('data-pair-reward', 'reached')
        await expect(tabPiece(table, 'lines')).toHaveText('3')
        await expect(tabPiece(table, 'writ')).toHaveCount(1)
        await expectFramed(table, [lines(table), tab(table)])
        await expectPressable(table, done(table))
        await shot(table, 'merchant-pull')
        expect(await press(table, done(table))).toEqual([
            guildAction('merchant', 'pull', { goods: ['iron', 'iron', 'wood'] })
        ])
        await expect(boards(table)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S62 R-4.6.4 Undo before the send takes back the latest staged good, and sends nothing',
    'guild-merchant-pull',
    async (table) => {
        await open(table, 'merchant', 'pull')
        await press(table, piece(table, 'good:iron'))
        await press(table, piece(table, 'good:wood'))
        await expect(landed(table, 'merchant')).toHaveCount(2)
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(landed(table, 'merchant')).toHaveCount(1)
        await expect(piece(table, 'good:wood')).toHaveCount(1)
        await expect(boards(table)).toHaveCount(2)
    },
    ['desktop', 'phone']
)

scenario(
    'R-4.6.4 a pull below the threshold: a grey tab with no writ; Done sends',
    'guild-below-threshold',
    async (table) => {
        await open(table, 'merchant', 'pull')
        await press(table, piece(table, 'good:iron'))
        await expect(tab(table)).toHaveAttribute('data-pair-reward', 'none')
        await expect(tabPiece(table, 'writ')).toHaveCount(0)
        expect(await press(table, done(table))).toEqual([
            guildAction('merchant', 'pull', { goods: ['iron'] })
        ])
    },
    ['desktop', 'sideways']
)

scenario(
    'R-4.6.5 a Merchant push: the market lit on the Merchant, each good lands in its cart; the last sends',
    'reeve-offer',
    async (table) => {
        await open(table, 'merchant', 'push')
        await expectTwoBoards(table, 'merchant', 'alchemist')
        await expectPressable(table, lit(table))
        const goods: string[] = []
        for (const id of ['good:food', 'good:food', 'good:sulfur']) {
            expect(await press(table, piece(table, id))).toEqual([])
            await expect(done(table)).toHaveCount(0)
            goods.push(id.replace('good:', ''))
        }
        await expect(landed(table, 'alchemist')).toHaveCount(3)
        // R-4.6.5
        await expect(lines(table)).toHaveCount(Number(await tabPiece(table, 'lines').textContent()))
        await expect(lines(table)).not.toHaveCount(0)
        await expectFramed(table, [tab(table), lines(table)])
        await shot(table, 'merchant-push')
        expect(await press(table, piece(table, 'good:sulfur'))).toEqual([
            guildAction('merchant', 'push', { goods: [...goods, 'sulfur'] })
        ])
        await expect(boards(table)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'R-4.6.4 an Alchemist pull: the Merchant board beside it, the market lit; Done sends',
    'guild-alchemist-pull',
    async (table) => {
        await open(table, 'alchemist', 'pull')
        await expectTwoBoards(table, 'merchant', 'alchemist')
        await expect(other(table).locator('[data-pair-role="lit"]')).not.toHaveCount(0)
        await expectPressable(table, lit(table))
        // R-4.6.4, R-4.6-H5 As many as fit, up to two.
        const goods: string[] = []
        while (goods.length < 2 && (await lit(table).count()) > 0) {
            const id = String(await lit(table).first().getAttribute('data-pair-piece'))
            expect(id).toMatch(/^good:/)
            expect(await press(table, piece(table, id))).toEqual([])
            goods.push(id.replace('good:', ''))
        }
        await expect(landed(table, 'alchemist')).toHaveCount(goods.length)
        await shot(table, 'alchemist-pull')
        expect(await press(table, done(table))).toEqual([
            guildAction('alchemist', 'pull', { goods })
        ])
    },
    EveryWidth
)

scenario(
    'R-4.6.5, R-4.6-H4 an Alchemist push: inventions lit on the recipe strip, sent in press order',
    'guild-alchemist-push',
    async (table) => {
        await open(table, 'alchemist', 'push')
        await expectTwoBoards(table, 'alchemist', 'knight')
        await expectPressable(table, lit(table))
        const carts = async (good: string) =>
            tableGoods(table, 'alchemist', `cart.${good}-`).count()
        const [wood, food] = [await carts('wood'), await carts('food')]
        expect(await press(table, piece(table, 'invention:ship'))).toEqual([])
        await expect(landed(table, 'alchemist')).toHaveCount(1)
        // R-4.6.5 The table's carts keep State.
        await expect(grownGoods(table, 'alchemist', 'cart.wood-')).toHaveCount(wood - 2)
        await expect(grownGoods(table, 'alchemist', 'cart.food-')).toHaveCount(food - 1)
        expect([await carts('wood'), await carts('food')]).toEqual([wood, food])
        await expect(tabPiece(table, 'invention')).toHaveCount(1)
        await expectFramed(table, [tab(table), lit(table)])
        await expectPressable(table, done(table))
        await shot(table, 'alchemist-push')
        // R-4.6.5 Once the carts can pay for no more, the last invention's press sends.
        expect(await press(table, piece(table, 'invention:krud-barrel'))).toEqual([
            guildAction('alchemist', 'push', { inventions: ['ship', 'krud-barrel'] })
        ])
    },
    EveryWidth
)

scenario(
    'R-4.6.5, R-X.2 a Noble push: the first seal stages on the Monk board, the second flips both at once',
    'seals-noble-push',
    async (table) => {
        await open(table, 'noble', 'push')
        await expectTwoBoards(table, 'noble', 'monk')
        await expectPressable(table, lit(table))
        expect(await press(table, piece(table, 'scroll:guild.noble.scroll.r1c3'))).toEqual([])
        await expect(landed(table, 'monk')).toHaveCount(1)
        await expect(tabPiece(table, 'rosary')).toHaveCount(1)
        await expectFramed(table, [tab(table), lit(table)])
        await shot(table, 'noble-push')
        const sent = await press(table, piece(table, 'scroll:guild.noble.scroll.r2c2'))
        expect(sent).toEqual([
            guildAction('noble', 'push', {
                scrollSpaces: ['guild.noble.scroll.r1c3', 'guild.noble.scroll.r2c2']
            })
        ])
        expect(sent[0]?.revealsInfo).toBe(true)
        await expect(boards(table)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'R-4.6.4 a Noble pull: a Knight row, then its scroll space; the last needed press sends',
    'guild-noble-pull',
    async (table) => {
        await open(table, 'noble', 'pull')
        await expectTwoBoards(table, 'knight', 'noble')
        await expect(
            table.page.locator('[data-pair-piece^="scroll:"][data-pair-role="lit"]')
        ).toHaveCount(0)
        await expectPressable(table, lit(table))
        expect(await press(table, piece(table, 'row:knight-row-1'))).toEqual([])
        await expect(
            table.page.locator('[data-pair-piece^="row:"][data-pair-role="lit"]')
        ).toHaveCount(0)
        await expectPressable(table, lit(table))
        expect(await press(table, piece(table, 'scroll:guild.noble.scroll.r1c2'))).toEqual([])
        expect(await press(table, piece(table, 'row:knight-row-2'))).toEqual([])
        await shot(table, 'noble-pull')
        expect(await press(table, piece(table, 'scroll:guild.noble.scroll.r2c1'))).toEqual([
            guildAction('noble', 'pull', {
                knightRows: ['knight-row-1', 'knight-row-2'],
                scrollSpaces: ['guild.noble.scroll.r1c2', 'guild.noble.scroll.r2c1']
            })
        ])
    },
    EveryWidth
)

scenario(
    'R-1.4 a stored game reopened mid-pull shows both boards afresh from State, nothing staged',
    'guild-merchant-pull',
    async (table) => {
        await open(table, 'merchant', 'pull')
        await press(table, piece(table, 'good:iron'))
        await openFixture(table.page, 'guild-merchant-pull')
        await table.settled()
        await expect(boards(table)).toHaveCount(0)
        const actions = await sentActions(table)
        expect(actions.some(({ type }) => type === ActionType.GuildAction)).toBe(false)
        await table.playCard('Guild')
        await table.pressPick('guild:merchant')
        await table.openOnGrown('pull')
        await expectTwoBoards(table, 'farmer', 'merchant')
        await expect(staged(table)).toHaveCount(0)
    },
    ['desktop']
)

/** R-4.6.1 */
const counts = (table: ScenarioTable) => table.page.locator('[data-pair-count]')
const count = (table: ScenarioTable, way: 'rows' | 'columns') =>
    table.page.locator(`[data-pair-count="${way}"]`)

/** R-4.6.1 */
async function countValues(table: ScenarioTable) {
    const values: { count: string | null; lines: string | null; vp: string | null }[] = []
    for (const chip of await counts(table).all()) {
        values.push({
            count: await chip.getAttribute('data-pair-count'),
            lines: await chip.getAttribute('data-pair-count-lines'),
            vp: await chip.getAttribute('data-pair-count-vp')
        })
    }
    return values
}

/** Done stands on the played card, in its slot, and is proved pressable on its own. */
async function expectPickFramed(table: ScenarioTable): Promise<void> {
    await expectFramed(table, [
        lit(table).or(staged(table)).or(lines(table)).or(counts(table)).or(tab(table)),
        strip(table)
    ])
}

/** R-4.6.1 */
async function expectChipLineRuns(table: ScenarioTable, way: 'rows' | 'columns'): Promise<void> {
    const line = count(table, way).locator('[data-chip-line]')
    const drawn = await boxOf(line)
    const across = drawn.width > drawn.height
    await expect(line).toHaveAttribute('data-chip-line', across ? 'across' : 'down')
    // R-4.6.1
    const counted = Number(await count(table, way).getAttribute('data-pair-count-lines'))
    await expect(lines(table)).toHaveCount(counted)
    const glowing = await lines(table).all()
    for (const one of glowing) {
        const box = await boxOf(one)
        expect(box.width > box.height, `a ${way} line runs ${across ? 'across' : 'down'}`).toBe(
            across
        )
    }
}

/** known-deviations.md: on a phone the chips' words still read at 10 px or more. */
async function expectChipWordsReadable(table: ScenarioTable): Promise<void> {
    const width = table.page.viewportSize()?.width ?? 0
    const height = table.page.viewportSize()?.height ?? 0
    if (Math.min(width, height) > 400) {
        return
    }
    const heights = await counts(table)
        .locator('text')
        .evaluateAll((words) => words.map((word) => word.getBoundingClientRect().height))
    expect(heights.length).toBeGreaterThan(0)
    expect(heights.filter((one) => one < 10)).toEqual([])
}

async function expectChipRuns(table: ScenarioTable, way: 'rows' | 'columns'): Promise<void> {
    expect(await press(table, count(table, way))).toEqual([])
    await expectChipLineRuns(table, way)
    expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
    await expect(count(table, way)).toHaveAttribute('aria-pressed', 'false')
}

/** R-4.6.5 */
async function rowOf(locator: Locator): Promise<string> {
    return String(await locator.getAttribute('data-pair-piece')).replace('row:', '')
}

const R1C1 = 'guild.noble.scroll.r1c1'
const R1C2 = 'guild.noble.scroll.r1c2'
const R2C1 = 'guild.noble.scroll.r2c1'

scenario(
    'R-4.6.5, R-4.6.1 a Farmer push where rows and columns score differently: both lit with their values; the pick sends its count',
    'guild-farmer-push',
    async (table) => {
        await open(table, 'farmer', 'push')
        await expectTwoBoards(table, 'farmer', 'merchant')
        await expect(other(table).locator('[data-pair-role="lit"]')).toHaveCount(0)
        await expectPressable(table, lit(table))
        await expectCountsInTheirPieces(table)
        await expectPickFramed(table)
        for (const id of ['good:iron', 'good:iron']) {
            expect(await press(table, piece(table, id))).toEqual([])
            // R-4.6-H5 Short of every good that fits, the logic refuses the move: no pick yet.
            await expect(counts(table)).toHaveCount(0)
        }
        await shot(table, 'farmer-push-second-good')
        expect(await press(table, piece(table, 'good:wood'))).toEqual([])
        await expect(landed(table, 'merchant')).toHaveCount(3)
        // R-4.6.1 The table's barn keeps State.
        await expect(grownBarn(table)).toHaveAttribute('data-barn', '0')
        await expect(tableBarn(table)).toHaveAttribute('data-barn', '3')
        // R-4.6.1
        await expect(other(table).locator('[data-pair-count]')).toHaveCount(2)
        const ways = [
            { count: 'rows', lines: '1', vp: '4' },
            { count: 'columns', lines: '2', vp: '5' }
        ]
        // The line that lies flat stands first: a row on the print, a column on a board drawn in
        // code.
        expect(await countValues(table)).toEqual(boardsPrinted() ? ways : ways.toReversed())
        await expect(counts(table).and(table.page.locator('[aria-pressed="true"]'))).toHaveCount(0)
        await expect(done(table)).toHaveCount(0)
        await expect(tabPiece(table, 'vp').locator('[data-reward-vp]')).toHaveText('+4–5')
        await expectPressable(table, counts(table))
        // A phone's view frames the print's two ways; a board drawn in code has them elsewhere.
        if (boardsPrinted() || !table.phone) {
            await expectPickFramed(table)
        }
        await expectChipWordsReadable(table)
        await shot(table, 'farmer-push-ask')
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(counts(table)).toHaveCount(0)
        await expect(landed(table, 'merchant')).toHaveCount(2)
        expect(await press(table, piece(table, 'good:wood'))).toEqual([])
        let sent: GameAction[] = []
        const flights = await table.flightsOf(async () => {
            sent = await press(table, count(table, 'columns'))
        })
        expect(sent).toEqual([
            guildAction('farmer', 'push', { goods: ['iron', 'iron', 'wood'], count: 'columns' })
        ])
        // R-4.6.5
        expect(flights.some((flight) => /shilling/i.test(flight))).toBe(true)
        await expect(boards(table)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'R-4.6.1 a Farmer push where rows and columns score alike: no pick; the last good sends, with no count',
    'guild-farmer-push-even',
    async (table) => {
        await open(table, 'farmer', 'push')
        for (const id of ['good:iron', 'good:iron', 'good:iron']) {
            expect(await press(table, piece(table, id))).toEqual([])
        }
        await expect(counts(table)).toHaveCount(0)
        await expect(done(table)).toHaveCount(0)
        const sent = await press(table, piece(table, 'good:wood'))
        expect(sent).toEqual([
            guildAction('farmer', 'push', { goods: ['iron', 'iron', 'iron', 'wood'] })
        ])
        expect(sent[0]).not.toHaveProperty('params.count')
    },
    ['desktop', 'phone', 'sideways']
)

scenario(
    'R-4.6.1 a Farmer push on a lone guild where rows and columns score alike: only the counted bins glow, the tab counts them, and Done sends no count',
    'guild-farmer-push-even-alone',
    async (table) => {
        await table.playCard('Guild')
        await table.boardAtRest(table.grownGuild().first())
        await table.openOnGrown('push')
        await table.grown(picked(table))
        for (const id of ['good:iron', 'good:iron', 'good:iron', 'good:wood']) {
            expect(await press(table, piece(table, id))).toEqual([])
        }
        await expect(counts(table)).toHaveCount(0)
        await expect(lines(table)).toHaveCount(2)
        await expect(tabPiece(table, 'lines')).toHaveText('2')
        await expect(tabPiece(table, 'vp').locator('[data-reward-vp]')).toHaveText('+5')
        await expectPressable(table, done(table))
        const sent = await press(table, done(table))
        expect(sent).toEqual([
            guildAction('farmer', 'push', { goods: ['iron', 'iron', 'iron', 'wood'] })
        ])
        expect(sent[0]).not.toHaveProperty('params.count')
    },
    ['desktop', 'phone', 'sideways']
)

scenario(
    'R-4.6.5, R-4.6-H9 a Knight push: a row’s marker, then an empty scroll space, paired in press order; the last needed press sends',
    'guild-knight-push',
    async (table) => {
        await open(table, 'knight', 'push')
        await expectTwoBoards(table, 'knight', 'noble')
        const rows = table.page.locator('[data-pair-piece^="row:"][data-pair-role="lit"]')
        const scrolls = table.page.locator('[data-pair-piece^="scroll:"][data-pair-role="lit"]')
        await expect(scrolls).toHaveCount(0)
        expect(await rows.count()).toBeGreaterThan(1)
        await expectPressable(table, lit(table))
        await expectPickFramed(table)
        const first = await rowOf(rows.first())
        expect(await press(table, piece(table, `row:${first}`))).toEqual([])
        await expect(rows).toHaveCount(0)
        await expect(scrolls).toHaveCount(2)
        await expectPressable(table, lit(table))
        expect(await press(table, piece(table, `scroll:${R2C1}`))).toEqual([])
        await expect(landed(table, 'noble')).toHaveCount(1)
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(landed(table, 'noble')).toHaveCount(0)
        await expect(scrolls).toHaveCount(2)
        expect(await press(table, piece(table, `scroll:${R2C1}`))).toEqual([])
        await expectPressable(table, done(table))
        const second = await rowOf(rows.first())
        expect(await press(table, piece(table, `row:${second}`))).toEqual([])
        await expectPickFramed(table)
        await shot(table, 'knight-push')
        expect(await press(table, piece(table, `scroll:${R1C2}`))).toEqual([
            guildAction('knight', 'push', {
                knightRows: [first, second],
                scrollSpaces: [R2C1, R1C2]
            })
        ])
        await expect(boards(table)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'R-4.6.1 a Knight push whose rows score and columns do not: both lit on the Noble board; the pick, then Done sends its count',
    'guild-knight-push-lines',
    async (table) => {
        await open(table, 'knight', 'push')
        const rows = table.page.locator('[data-pair-piece^="row:"][data-pair-role="lit"]')
        const first = await rowOf(rows.first())
        expect(await press(table, piece(table, `row:${first}`))).toEqual([])
        expect(await press(table, piece(table, `scroll:${R2C1}`))).toEqual([])
        await expect(other(table).locator('[data-pair-count]')).toHaveCount(2)
        expect(await countValues(table)).toEqual([
            { count: 'columns', lines: '0', vp: '0' },
            { count: 'rows', lines: '1', vp: '4' }
        ])
        await expect(done(table)).toHaveCount(0)
        await expectPressable(table, counts(table))
        // The print's two ways alone are framed on a phone.
        if (boardsPrinted() || !table.phone) {
            await expectPickFramed(table)
        }
        await expectChipWordsReadable(table)
        await shot(table, 'knight-push-ask')
        await expectChipRuns(table, 'rows')
        await expectChipRuns(table, 'columns')
        expect(await press(table, count(table, 'rows'))).toEqual([])
        await expect(tabPiece(table, 'lines')).toHaveText('1')
        await expect(lines(table)).toHaveCount(1)
        await expectPressable(table, done(table))
        expect(await press(table, done(table))).toEqual([
            guildAction('knight', 'push', {
                knightRows: [first],
                scrollSpaces: [R2C1],
                count: 'rows'
            })
        ])
    },
    EveryWidth
)

scenario(
    'R-4.6.4 a Knight pull: the inventions lit on the Alchemist board; one press sends it',
    'guild-knight-pull',
    async (table) => {
        await open(table, 'knight', 'pull')
        await expectTwoBoards(table, 'alchemist', 'knight')
        const inventions = other(table).locator(
            '[data-pair-piece^="invention:"][data-pair-role="lit"]'
        )
        expect(await inventions.count()).toBeGreaterThan(1)
        await expect(picked(table).locator('[data-pair-role="lit"]')).toHaveCount(0)
        await expectPressable(table, lit(table))
        await expectPickFramed(table)
        await shot(table, 'knight-pull')
        expect(await press(table, piece(table, 'invention:ship'))).toEqual([
            guildAction('knight', 'pull', { inventions: ['ship'] })
        ])
        await expect(boards(table)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'R-4.6.4, R-X.2 a Monk pull: the scroll seals lit on the Noble board; a press flips one at once, with no Undo after',
    'guild-monk-pull',
    async (table) => {
        await open(table, 'monk', 'pull')
        await expectTwoBoards(table, 'noble', 'monk')
        const seals = other(table).locator('[data-pair-piece^="scroll:"][data-pair-role="lit"]')
        expect(await seals.count()).toBeGreaterThan(1)
        await expect(tabPiece(table, 'rosary')).toHaveCount(1)
        await expectPressable(table, lit(table))
        await expectPickFramed(table)
        await shot(table, 'monk-pull')
        const sent = await press(table, piece(table, `scroll:${R1C1}`))
        expect(sent).toEqual([guildAction('monk', 'pull', { scrollSpaces: [R1C1] })])
        expect(sent[0]?.revealsInfo).toBe(true)
        await expect(table.undo()).toHaveCount(0)
        await expect(boards(table)).toHaveCount(0)
    },
    EveryWidth
)

/** R-4.6-H2 */
const chickenBeads = (table: ScenarioTable) =>
    table.page.locator('[data-board-surface] [data-guild="farmer"] [data-world^="bead:"]')

scenario(
    'R-4.6.4, R-4.6-H2 a Farmer pull: the rosary’s two beads lit as one on the Monk board; its press draws at once, and every seat sees the bead',
    'guild-farmer-pull',
    async (table) => {
        await open(table, 'farmer', 'pull')
        await expectTwoBoards(table, 'monk', 'farmer')
        await expect(lit(table)).toHaveCount(1)
        await expect(other(table).locator('[data-pair-piece="beads"]')).toHaveCount(1)
        await expect(tabPiece(table, 'vp')).toHaveCount(1)
        await expectPressable(table, lit(table))
        await expectPickFramed(table)
        await shot(table, 'farmer-pull')
        const before = await chickenBeads(table).count()
        let sent: GameAction[] = []
        const flights = await table.flightsOf(async () => {
            sent = await press(table, piece(table, 'beads'))
        })
        expect(sent).toEqual([guildAction('farmer', 'pull', {})])
        expect(sent[0]?.revealsInfo).toBe(true)
        await expect(table.undo()).toHaveCount(0)
        expect(flights.some((flight) => /bead/i.test(flight))).toBe(true)
        await expect(chickenBeads(table)).toHaveCount(before + 1)
        const drawn = await chickenBeads(table).last().getAttribute('data-world')
        // R-4.6-H2
        await table.showSeat('p1')
        await expect(chickenBeads(table)).toHaveCount(before + 1)
        await expect(chickenBeads(table).last()).toHaveAttribute('data-world', String(drawn))
    },
    EveryWidth
)

scenario(
    'R-4.6.5, R-4.6-H2 a Monk push: the beads lit as one on the Monk board; its press draws at once, and the coffer’s shillings fly',
    'guild-monk-push',
    async (table) => {
        await open(table, 'monk', 'push')
        await expectTwoBoards(table, 'monk', 'farmer')
        await expect(picked(table).locator('[data-pair-piece="beads"]')).toHaveCount(1)
        await expectPressable(table, lit(table))
        await expectPickFramed(table)
        await shot(table, 'monk-push')
        const before = await chickenBeads(table).count()
        let sent: GameAction[] = []
        const flights = await table.flightsOf(async () => {
            sent = await press(table, piece(table, 'beads'))
        })
        expect(sent).toEqual([guildAction('monk', 'push', {})])
        expect(sent[0]?.revealsInfo).toBe(true)
        await expect(table.undo()).toHaveCount(0)
        expect(flights.some((flight) => /bead/i.test(flight))).toBe(true)
        expect(flights.some((flight) => /shilling/i.test(flight))).toBe(true)
        await expect(chickenBeads(table)).toHaveCount(before + 1)
        const drawn = await chickenBeads(table).last().getAttribute('data-world')
        // R-4.6-H2
        await table.showSeat('p1')
        await expect(chickenBeads(table)).toHaveCount(before + 1)
        await expect(chickenBeads(table).last()).toHaveAttribute('data-world', String(drawn))
    },
    EveryWidth
)

scenario(
    'R-1.4 a stored game reopened mid-push shows both boards afresh from State, no count picked',
    'guild-farmer-push',
    async (table) => {
        await open(table, 'farmer', 'push')
        for (const id of ['good:iron', 'good:iron', 'good:wood']) {
            await press(table, piece(table, id))
        }
        await expect(counts(table)).toHaveCount(2)
        await openFixture(table.page, 'guild-farmer-push')
        await table.settled()
        await expect(boards(table)).toHaveCount(0)
        const actions = await sentActions(table)
        expect(actions.some(({ type }) => type === ActionType.GuildAction)).toBe(false)
        await open(table, 'farmer', 'push')
        await expectTwoBoards(table, 'farmer', 'merchant')
        await expect(staged(table)).toHaveCount(0)
        await expect(counts(table)).toHaveCount(0)
        for (const id of ['good:iron', 'good:iron', 'good:wood']) {
            await press(table, piece(table, id))
        }
        expect(await press(table, count(table, 'rows'))).toEqual([
            guildAction('farmer', 'push', { goods: ['iron', 'iron', 'wood'], count: 'rows' })
        ])
    },
    ['desktop']
)

/** R-4.7 A reeve offer after the send frames its own pick: the replay waits for it to go. */
async function replayWatched(table: ScenarioTable, guild: string): Promise<void> {
    await table.keepTheDiscIfAsked()
    await table.watchBoard(guild)
}

scenario(
    'S64 R-4.6.5 Replay a Knight push: each seal lands where its scroll space draws it',
    'guild-knight-push',
    async (table) => {
        await open(table, 'knight', 'push')
        const rows = table.page.locator('[data-pair-piece^="row:"][data-pair-role="lit"]')
        await press(table, rows.first())
        await press(table, piece(table, `scroll:${R2C1}`))
        await press(table, rows.first())
        await press(table, piece(table, `scroll:${R1C2}`))
        await replayWatched(table, 'noble')
        expectReplayLands(await replayLast(table, '[data-world^="seal:guild.noble.scroll"]'))
    }
)

scenario(
    'S64 R-4.6.5 Replay a Farmer push sent with its count: each good lands in its bin',
    'guild-farmer-push',
    async (table) => {
        await open(table, 'farmer', 'push')
        for (const id of ['good:iron', 'good:iron', 'good:wood']) {
            await press(table, piece(table, id))
        }
        await press(table, count(table, 'columns'))
        await replayWatched(table, 'merchant')
        expectReplayLands(await replayLast(table, '[data-world^="good:guild.merchant"]'))
    }
)

test.describe('on a short phone', () => {
    test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true })

    for (const [fixture, guild, fn] of [
        ['guild-merchant-pull', 'merchant', 'pull'],
        ['guild-farmer-push', 'farmer', 'push']
    ] as const) {
        test(`Contract, Guild and Feast: each lit pile's count inside its own piece, ${fixture}`, async ({
            page
        }) => {
            await openFixture(page, fixture)
            const table = new ScenarioTable(page, true)
            await open(table, guild, fn)
            await expectPressable(table, lit(table))
            await expectCountsInTheirPieces(table)
        })
    }
})
