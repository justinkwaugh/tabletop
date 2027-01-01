import { expect, type Locator } from '@playwright/test'
import type { GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { boxOf, shot as shotOf } from './helpers.js'
import { EveryWidth, expectFramed, expectPressable, meets, OuterEdge } from './pressable.js'
import { ZoomRow } from './locators.js'
import { openFixture, scenario, type ScenarioTable } from './scenarioTable.js'

const grown = (table: ScenarioTable, guild?: string) =>
    table.page.locator(guild ? `[data-guild-grown="${guild}"]` : '[data-guild-grown]')
const litPieces = (table: ScenarioTable) =>
    grown(table).locator('[data-trade-piece][data-trade-role="lit"]')
/** R-4.6.3 */
const shelf = (table: ScenarioTable) =>
    grown(table).locator('[data-guild-grown-surface] [data-world^="good:"]')
const tabs = (table: ScenarioTable) => grown(table).locator('[data-trade-tab]')
/** R-4.6.3 */
const litGood = (table: ScenarioTable, name: string) =>
    grown(table).locator(`[data-trade-piece][data-trade-role="lit"][aria-label^="${name},"]`)
const wineChip = (table: ScenarioTable, to: 'barrel' | 'supply', of = 0) =>
    grown(table).locator(`[data-wine-chip="${to}"][data-wine-of="${of}"]`)
const wineChips = (table: ScenarioTable) => grown(table).locator('[data-wine-chip]')
const done = (table: ScenarioTable) => table.page.locator('[data-played-done]')
const forfeit = (table: ScenarioTable) => table.page.locator('[data-played-forfeit]')
const pips = (table: ScenarioTable) => table.page.locator('[data-trade-pips]')

type Box = { x: number; y: number; width: number; height: number }

declare global {
    interface Window {
        feudumGrowStart?: Box
        feudumGrowSlot?: Box
        feudumGrowEnd?: Box
    }
}

/** R-3.16 */
async function litBoards(table: ScenarioTable): Promise<{ name: string; box: Box }[]> {
    const lit = table.page.locator(
        '[data-board-surface] [data-pick^="guild:"][data-pick-role="lit"]'
    )
    const guilds = await lit.evaluateAll((all) =>
        all.map((one) => (one.getAttribute('data-pick') ?? '').slice('guild:'.length))
    )
    const boxes: { name: string; box: Box }[] = []
    for (const guild of guilds) {
        boxes.push({
            name: `${guild} board`,
            box: await boxOf(
                table.page.locator(`[data-board-surface] [data-guild-board="${guild}"]`)
            )
        })
        const lens = table.page.locator(`[data-guild-lens="${guild}"]`)
        if ((await lens.count()) > 0) {
            boxes.push({ name: `${guild} lens`, box: await boxOf(lens) })
        }
    }
    return boxes
}

async function pickParts(table: ScenarioTable): Promise<{ name: string; box: Box }[]> {
    const parts: { name: string; box: Box }[] = []
    for (const [name, selector] of [
        ['the pick card', '[data-pick-card]'],
        ['the grown board', '[data-guild-grown]']
    ] as const) {
        const part = table.page.locator(selector)
        if ((await part.count()) > 0) {
            parts.push({ name, box: await boxOf(part.first()) })
        }
    }
    return parts
}

async function expectClearOfLitBoards(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    // Held sideways the map runs past the view on every side.
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const lit = await litBoards(table)
    const wrong: string[] = []
    for (const part of await pickParts(table)) {
        const inside =
            part.box.x >= view.x - 1 &&
            part.box.y >= view.y - 1 &&
            part.box.x + part.box.width <= view.x + view.width + 1 &&
            part.box.y + part.box.height <= view.y + view.height + 1
        if (!inside) {
            wrong.push(`${part.name} outside the view`)
        }
        const met = lit.filter(({ box }) => meets(part.box, box)).map(({ name }) => name)
        wrong.push(...met.map((name) => `${part.name} over the ${name}`))
    }
    expect(wrong).toEqual([])
}

/** R-1.2.3 */
async function expectLensesClear(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    const lenses = table.page.locator('[data-board-surface] [data-guild-lens]')
    await expect(lenses).toHaveCount((await litBoards(table)).length / 2)
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const wrong: string[] = []
    for (const lens of await lenses.all()) {
        const name = `the ${(await lens.getAttribute('data-guild-lens')) ?? ''} lens`
        const box = await boxOf(lens)
        const inView =
            box.x >= view.x - 1 &&
            box.y >= view.y - 1 &&
            box.x + box.width <= view.x + view.width + 1 &&
            box.y + box.height <= view.y + view.height + 1
        if (!inView) {
            wrong.push(`${name} out of the board's view`)
        }
        const over = (await pickParts(table)).filter((one) => meets(one.box, box))
        wrong.push(...over.map((part) => `${part.name} over ${name}`))
        await expectPressable(table, lens)
    }
    expect(wrong).toEqual([])
}

/**
 * R-1.2.3 The Knight's, or held sideways, where the card lies over that one, a dark one at the
 * view's left.
 */
async function unlitBoard(
    table: ScenarioTable
): Promise<{ guild: string; at: { x: number; y: number } }> {
    const board = (guild: string) =>
        boxOf(table.page.locator(`[data-board-surface] [data-guild-board="${guild}"]`))
    const hold = await table.page.locator('.feudum-table').getAttribute('data-phone')
    if (hold !== 'sideways') {
        const { x, y, width, height } = await board('knight')
        return { guild: 'knight', at: { x: x + width - OuterEdge / 2, y: y + height / 2 } }
    }
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const row = await boxOf(table.page.locator(ZoomRow))
    const dark = await table.page
        .locator('[data-board-surface] [data-pick^="guild:"][data-pick-role="dimmed"]')
        .evaluateAll((all) =>
            all.map((one) => (one.getAttribute('data-pick') ?? '').slice('guild:'.length))
        )
    for (const guild of dark) {
        const box = await board(guild)
        if (box.x + box.width < view.x + view.width / 2 && !meets(box, row)) {
            return { guild, at: { x: box.x + OuterEdge / 2, y: box.y + box.height / 2 } }
        }
    }
    throw new Error('No dark board stands clear at the view’s left')
}

const isUpright = (table: ScenarioTable) => {
    const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
    return width < height && width < 768
}

/** An upright phone's grown board is as wide as the view, so there after Undo. */
async function swapTo(table: ScenarioTable, guild: string): Promise<void> {
    if (isUpright(table)) {
        await table.press(table.undo())
        await expect(grown(table)).toHaveCount(0)
    }
    await table.pressPick(`guild:${guild}`)
}

async function tableBoxes(table: ScenarioTable, guild: string): Promise<{ map: Box; slot: Box }> {
    const map = table.page.locator('[data-board-surface] [data-map-box]')
    await table.grown(map)
    return {
        map: await boxOf(map),
        slot: await boxOf(table.page.locator(`[data-board-surface] [data-guild-board="${guild}"]`))
    }
}

function expectSameBox(before: Box, after: Box, name: string): void {
    for (const side of ['x', 'y', 'width', 'height'] as const) {
        expect(Math.abs(after[side] - before[side]), `${name} ${side}`).toBeLessThanOrEqual(1)
    }
}

/** R-4.6.2 */
async function tabNumbers(table: ScenarioTable): Promise<Box[]> {
    return grown(table)
        .locator('[data-trade-tab] > span:last-child')
        .evaluateAll((all) =>
            all.map((one) => {
                const { x, y, width, height } = one.getBoundingClientRect()
                return { x, y, width, height }
            })
        )
}

/** R-4.6.2 */
async function expectReadableTabs(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    const numbers = await tabNumbers(table)
    expect(numbers.length).toBeGreaterThan(0)
    const short = numbers.filter(({ height }) => height < 9).map(({ height }) => height.toFixed(1))
    expect(short).toEqual([])
    const pieces = await litPieces(table).all()
    const wrong: string[] = []
    const tabBoxes = await Promise.all(
        pieces.map(async (piece) => ({
            id: (await piece.getAttribute('data-trade-piece')) ?? '',
            piece: await boxOf(piece),
            tab: await boxOf(piece.locator('[data-trade-tab]'))
        }))
    )
    for (const one of tabBoxes) {
        for (const other of tabBoxes.filter(({ id }) => id !== one.id)) {
            if (meets(one.tab, other.tab)) {
                wrong.push(`${one.id}'s tab meets ${other.id}'s tab`)
            }
            if (meets(one.tab, other.piece)) {
                wrong.push(`${one.id}'s tab over ${other.id}`)
            }
        }
    }
    expect(wrong).toEqual([])
}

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
    await shotOf(table.page, `guild-pick-${name}-${size?.width ?? 0}x${size?.height ?? 0}`)
}

/** R-3.16 */
async function pick(
    table: ScenarioTable,
    guild: string,
    lit: () => Promise<void> = async () => {}
): Promise<void> {
    await table.playCard('Guild')
    await table.settled()
    const mode = table.panel().getByRole('button', { name: /^Guild/ })
    if ((await mode.count()) > 0) {
        await table.press(mode.first())
    }
    await lit()
    await table.pressPick(`guild:${guild}`)
    await expect(grown(table, guild)).toBeVisible()
    await table.grown(grown(table, guild))
    await table.settled()
}

/** The grow is caught and held as it is made, so a slow frame cannot let it finish unseen. */
async function watchGrow(table: ScenarioTable, guild: string): Promise<void> {
    await table.page.evaluate((guild) => {
        window.feudumGrowStart = undefined
        window.feudumGrowSlot = undefined
        window.feudumGrowEnd = undefined
        const measure = (node: Element): Box => {
            const { x, y, width, height } = node.getBoundingClientRect()
            return { x, y, width, height }
        }
        const animate = Element.prototype.animate
        Element.prototype.animate = function (
            this: Element,
            ...args: Parameters<Element['animate']>
        ): Animation {
            const animation = animate.apply(this, args)
            // The grow itself, not the instant one that holds its first frame before it runs.
            const effect = animation.effect
            const moves =
                effect instanceof KeyframeEffect &&
                Number(effect.getComputedTiming().duration) > 0 &&
                effect.getKeyframes().some((frame) => 'transform' in frame)
            if (moves && this.matches(`[data-guild-grown="${guild}"]`)) {
                Element.prototype.animate = animate
                // Held at its start until the board is drawn in place, however late that frame.
                animation.pause()
                animation.currentTime = 0
                requestAnimationFrame(() => {
                    window.feudumGrowStart = measure(this)
                    const slot = document.querySelector(
                        `[data-board-surface] [data-guild-board="${guild}"]`
                    )
                    window.feudumGrowSlot = slot ? measure(slot) : undefined
                    const end = Number(animation.effect?.getComputedTiming().endTime ?? 0)
                    animation.currentTime = Math.max(0, end - 1)
                    window.feudumGrowEnd = measure(this)
                    animation.currentTime = 0
                    animation.play()
                })
            }
            return animation
        }
    }, guild)
}

async function expectGrewFrom(table: ScenarioTable): Promise<void> {
    // Measured on the frame after the grow was made.
    await expect.poll(() => table.page.evaluate(() => window.feudumGrowStart)).toBeDefined()
    const [start, slot] = await table.page.evaluate(() => [
        window.feudumGrowStart,
        window.feudumGrowSlot
    ])
    if (!slot) {
        throw new Error('the guild has its board on the table')
    }
    const centre = {
        x: (start?.x ?? 0) + (start?.width ?? 0) / 2,
        y: (start?.y ?? 0) + (start?.height ?? 0) / 2
    }
    expect(centre.x).toBeGreaterThanOrEqual(slot.x)
    expect(centre.x).toBeLessThanOrEqual(slot.x + slot.width)
    expect(centre.y).toBeGreaterThanOrEqual(slot.y)
    expect(centre.y).toBeLessThanOrEqual(slot.y + slot.height)
}

async function expectGrewTo(table: ScenarioTable, board: Locator): Promise<void> {
    await table.grown(board)
    const end = await table.page.evaluate(() => window.feudumGrowEnd)
    expect(end).toBeDefined()
    const rest = await boxOf(board)
    for (const side of ['x', 'y', 'width', 'height'] as const) {
        expect(Math.abs((end?.[side] ?? 0) - rest[side]), side).toBeLessThanOrEqual(1)
    }
}

async function press(table: ScenarioTable, target: Locator): Promise<void> {
    await table.boardAtRest(target)
    await table.press(target)
    await table.settled()
}

const trade = (guildId: string, params: Record<string, unknown>) => ({
    type: ActionType.GuildAction,
    guildId,
    fn: 'trade',
    params
})

scenario(
    'S40a R-3.16 the board grows upright and lit; its goods, tabs, Wine chips and Done take their presses',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant', () => shot(table, 'lit'))
        await expect(grown(table).locator('[data-trade-medallion]')).toHaveCount(1)
        await expect(litPieces(table)).not.toHaveCount(0)
        await expect(tabs(table)).toHaveCount(await litPieces(table).count())
        await expectFramed(table, [grown(table), tabs(table)])
        await expectPressable(table, litPieces(table))
        await shot(table, 'merchant')
        await press(table, litGood(table, 'Sulfur'))
        await expect(wineChips(table)).toHaveCount(2)
        await expectFramed(table, [wineChips(table)])
        await expectPressable(table, wineChips(table))
        await expectPressable(table, done(table))
        await shot(table, 'wine')
    },
    EveryWidth
)

scenario(
    'S40a R-4.6.3 a Merchant good staged sends nothing; Done sends one trade',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        await expect(forfeit(table)).toBeVisible()
        await expect(pips(table)).toHaveAttribute('data-trade-pips', '0')
        const goods = await shelf(table).count()
        expect(await sentBy(table, () => press(table, litGood(table, 'Iron')))).toEqual([])
        await expect(shelf(table)).toHaveCount(goods - 1)
        await expect(pips(table)).toHaveAttribute('data-trade-pips', '1')
        await expect(forfeit(table)).toHaveCount(0)
        await expect(litGood(table, 'Iron')).toHaveCount(1)
        const sent = await sentBy(table, () => press(table, done(table)))
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject(trade('merchant', { goods: ['iron'] }))
        await expect(grown(table)).toHaveCount(0)
    }
)

scenario('S40a R-4.6.3 the third good sends the trade', 'guild-pick', async (table) => {
    await pick(table, 'merchant')
    expect(await sentBy(table, () => press(table, litGood(table, 'Iron')))).toEqual([])
    expect(await sentBy(table, () => press(table, litGood(table, 'Wood')))).toEqual([])
    const sent = await sentBy(table, () => press(table, litGood(table, 'Food')))
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject(trade('merchant', { goods: ['iron', 'wood', 'food'] }))
})

scenario('S62 R-4.6.3 Undo before the send returns every good', 'guild-pick', async (table) => {
    await pick(table, 'merchant')
    const goods = await shelf(table).count()
    await press(table, litGood(table, 'Iron'))
    await press(table, litGood(table, 'Wood'))
    await expect(shelf(table)).toHaveCount(goods - 2)
    expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
    await expect(shelf(table)).toHaveCount(goods)
    await expect(done(table)).toHaveCount(0)
    await expect(forfeit(table)).toBeVisible()
    await expect(pips(table)).toHaveAttribute('data-trade-pips', '0')
    await expect(grown(table, 'merchant')).toBeVisible()
})

scenario(
    'S40a R-4.10.2 a sulfur shows its two chips with no default; the barrel chip sends it there',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        await press(table, litGood(table, 'Sulfur'))
        await expect(wineChip(table, 'barrel')).toHaveAttribute('aria-pressed', 'false')
        await expect(wineChip(table, 'supply')).toHaveAttribute('aria-pressed', 'false')
        expect(await sentBy(table, () => press(table, wineChip(table, 'barrel')))).toEqual([])
        await expect(wineChip(table, 'barrel')).toHaveAttribute('aria-pressed', 'true')
        const sent = await sentBy(table, () => press(table, done(table)))
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject(trade('merchant', { goods: ['sulfur'], sulfurToBarrel: 1 }))
    }
)

scenario(
    'S40a R-4.10.2 another good sends an undecided sulfur to the supply',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        await press(table, litGood(table, 'Sulfur'))
        await press(table, litGood(table, 'Iron'))
        await expect(wineChip(table, 'supply')).toHaveAttribute('aria-pressed', 'true')
        const sent = await sentBy(table, () => press(table, done(table)))
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject(trade('merchant', { goods: ['sulfur', 'iron'] }))
        expect(sent[0]).not.toHaveProperty('params.sulfurToBarrel')
    }
)

scenario('S40a R-4.10.2 two sulfurs get a pair each', 'guild-pick', async (table) => {
    await pick(table, 'merchant')
    await press(table, litGood(table, 'Sulfur'))
    await press(table, litGood(table, 'Sulfur'))
    await expect(wineChips(table)).toHaveCount(4)
    await press(table, wineChip(table, 'barrel', 0))
    await press(table, wineChip(table, 'barrel', 1))
    const sent = await sentBy(table, () => press(table, done(table)))
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject(
        trade('merchant', { goods: ['sulfur', 'sulfur'], sulfurToBarrel: 2 })
    )
})

scenario(
    'S40a R-4.10.2 a full barrel shows no chips, and the sulfur goes to the supply',
    'guild-pick-full-barrel',
    async (table) => {
        await pick(table, 'merchant')
        const goods = await shelf(table).count()
        await press(table, litGood(table, 'Sulfur'))
        await expect(shelf(table)).toHaveCount(goods - 1)
        await expect(wineChips(table)).toHaveCount(0)
        const sent = await sentBy(table, () => press(table, done(table)))
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject(trade('merchant', { goods: ['sulfur'] }))
        expect(sent[0]).not.toHaveProperty('params.sulfurToBarrel')
    }
)

scenario(
    'S40 R-3.16 another lit board swaps the pick until a good is staged, and not after',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        await expect(table.pick('guild:alchemist')).toHaveAttribute('data-pick-role', 'lit')
        await watchGrow(table, 'alchemist')
        await swapTo(table, 'alchemist')
        await expect(grown(table, 'alchemist')).toBeVisible()
        await expectGrewFrom(table)
        await swapTo(table, 'merchant')
        await expect(grown(table, 'merchant')).toBeVisible()
        await press(table, litGood(table, 'Iron'))
        await expect(table.pick('guild:alchemist')).not.toHaveAttribute('data-pick-role', 'lit')
        await expect(table.pick('guild:alchemist').locator('[role="button"]')).toHaveCount(0)
        await expect(grown(table, 'merchant')).toBeVisible()
        await expect(pips(table)).toHaveAttribute('data-trade-pips', '1')
    }
)

scenario(
    'S40 R-3.16 sideways, the pick card and the grown board stand in the view, the board clear of every lit one',
    'guild-pick',
    async (table) => {
        await table.playCard('Guild')
        await table.settled()
        await expectClearOfLitBoards(table)
        await watchGrow(table, 'merchant')
        await table.pressPick('guild:merchant')
        await expect(grown(table, 'merchant')).toBeVisible()
        await expectGrewFrom(table)
        await expectGrewTo(table, grown(table, 'merchant'))
        await table.settled()
        await expect(table.page.locator('[data-pick-card]')).toBeVisible()
        await expectClearOfLitBoards(table)
        await table.pressPick('guild:alchemist')
        await expect(grown(table, 'alchemist')).toBeVisible()
    },
    ['sideways']
)

scenario(
    'S40 R-3.16 upright, the grown board is as wide as the view; Undo shows the six again, and another is picked',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        await table.boardAtRest(grown(table))
        const view = await boxOf(table.page.locator('[data-board-view]'))
        const board = await boxOf(grown(table))
        expect(Math.abs(board.width - (view.width - 16))).toBeLessThanOrEqual(4)
        const sent = await sentBy(table, () => swapTo(table, 'alchemist'))
        expect(sent).toEqual([])
        await expect(grown(table, 'alchemist')).toBeVisible()
    },
    ['phone']
)

scenario(
    'S40a R-4.6.2 every price tab reads at 9 px or more, and no tab meets another tab or piece',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        await expectReadableTabs(table)
        await press(table, litGood(table, 'Iron'))
        await expectReadableTabs(table)
        await table.press(table.undo())
        await table.settled()
        await swapTo(table, 'alchemist')
        await expect(grown(table, 'alchemist')).toBeVisible()
        await table.grown(grown(table, 'alchemist'))
        await expectReadableTabs(table)
    },
    ['phone', 'sideways']
)

scenario(
    'S40a R-4.6-H1 every seal tab reads at 9 px or more, and no tab meets another',
    'guild-noble-trade',
    async (table) => {
        await pick(table, 'noble')
        await expectReadableTabs(table)
    },
    ['phone', 'sideways']
)

scenario(
    'S40 R-3.16.1 a board with one open function opens it, asking nothing',
    'guild-knight-trade',
    async (table) => {
        await table.playCard('Guild')
        const sent = await sentBy(table, () => table.pressPick('guild:knight'))
        expect(sent).toEqual([])
        await expect(grown(table, 'knight')).toBeVisible()
        await expect(table.tradePiece('row:seat')).toHaveCount(1)
        await expect(table.page.locator('[data-guild-open]')).toHaveCount(0)
    }
)

scenario(
    'S40b R-3.16.2 an unlit board reads by a press while another is grown, and picks nothing',
    'guild-pick-west',
    async (table) => {
        await pick(table, 'merchant')
        const knight = table.pick('guild:knight')
        await expect(knight).not.toHaveAttribute('data-pick-role', 'lit')
        await expect(knight.locator('[role="button"], [data-refuse-press]')).toHaveCount(0)
        const press = table.page.getByRole('button', { name: 'Read the Knight guild' })
        expect(await sentBy(table, () => table.press(press))).toEqual([])
        const read = table.page.locator('[data-guild-read="knight"]')
        await expect(read).toBeVisible()
        await table.grown(read)
        await table.press(read)
        await expect(read).toHaveCount(0)
        await expect(grown(table, 'merchant')).toBeVisible()
        await expect(litPieces(table)).not.toHaveCount(0)
    },
    ['desktop']
)

scenario(
    'S40b R-1.2.3 with a board grown, every ⌕ stands wholly clear of the pick and takes its press',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        await expectLensesClear(table)
        await press(table, litGood(table, 'Iron'))
        await expect(pips(table)).toHaveAttribute('data-trade-pips', '1')
        await expectLensesClear(table)
    },
    ['desk', 'laptop', 'tablet', 'sideways']
)

scenario(
    'S40 R-3.16 a grown guild holds the board where it grew: staging a good never refits the table',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        const before = await tableBoxes(table, 'merchant')
        await table.press(litGood(table, 'Iron'))
        await table.settled()
        await expect(pips(table)).toHaveAttribute('data-trade-pips', '1')
        const after = await tableBoxes(table, 'merchant')
        expectSameBox(before.map, after.map, 'map')
        expectSameBox(before.slot, after.slot, 'merchant slot')
    },
    ['phone', 'sideways']
)

scenario(
    'S40b R-1.2.3 an unlit board reads by a press on its outer edge while another is grown, and the pick stands',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        await press(table, litGood(table, 'Iron'))
        await expect(pips(table)).toHaveAttribute('data-trade-pips', '1')
        const { guild, at } = await unlitBoard(table)
        const unlit = table.pick(`guild:${guild}`)
        await expect(unlit).toHaveAttribute('data-pick-role', 'dimmed')
        await expect(table.page.locator(`[data-guild-lens="${guild}"]`)).toHaveCount(0)
        const under = await table.page.evaluate(({ x, y }) => {
            const top = document.elementFromPoint(x, y)
            return {
                board: top?.getAttribute('data-guild-board') ?? undefined,
                name: top?.getAttribute('aria-label') ?? undefined
            }
        }, at)
        expect(under).toEqual({
            board: guild,
            name: `Read the ${guild[0].toUpperCase()}${guild.slice(1)} guild`
        })
        const read = table.page.locator(`[data-guild-read="${guild}"]`)
        const sent = await sentBy(table, () =>
            table.phone
                ? table.page.touchscreen.tap(at.x, at.y)
                : table.page.mouse.click(at.x, at.y)
        )
        expect(sent).toEqual([])
        await expect(read).toBeVisible()
        await table.grown(read)
        await expect(unlit).toHaveAttribute('data-pick-role', 'dimmed')
        await table.press(read)
        await expect(read).toHaveCount(0)
        await expect(grown(table, 'merchant')).toBeVisible()
        await expect(pips(table)).toHaveAttribute('data-trade-pips', '1')
        expect(await sentBy(table, () => table.press(table.undo()))).toEqual([])
        await expect(pips(table)).toHaveAttribute('data-trade-pips', '0')
        await expect(grown(table, 'merchant')).toBeVisible()
    },
    ['desk', 'laptop', 'tablet', 'sideways']
)

scenario(
    'S40 R-X.1 a stored game reopened mid-pick shows the pick afresh, from State',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        await press(table, litGood(table, 'Iron'))
        await openFixture(table.page, 'guild-pick')
        await table.settled()
        await expect(grown(table)).toHaveCount(0)
        const actions = await sentActions(table)
        expect(actions.some(({ type }) => type === ActionType.GuildAction)).toBe(false)
        await pick(table, 'merchant')
        await expect(pips(table)).toHaveAttribute('data-trade-pips', '0')
        await expect(litGood(table, 'Iron')).toHaveCount(1)
    }
)

scenario(
    'S40a R-4.6.2 an Alchemist vessel, lit with its tab, sends at its press; the coins fly',
    'guild-pick',
    async (table) => {
        await pick(table, 'alchemist')
        await expect(litPieces(table)).not.toHaveCount(0)
        await expect(tabs(table)).toHaveCount(await litPieces(table).count())
        await expectPressable(table, tabs(table))
        await expectFramed(table, [grown(table), tabs(table)])
        await shot(table, 'alchemist')
        const vessel = litPieces(table).first()
        const id = (await vessel.getAttribute('data-trade-piece')) ?? ''
        let sent: GameAction[] = []
        const flights = await table.flightsOf(async () => {
            sent = await sentBy(table, () => press(table, vessel))
        })
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject(
            trade('alchemist', { vesselType: id.replace(/^vessel:/, '') })
        )
        expect(flights.some((flight) => flight.startsWith('shillings'))).toBe(true)
    },
    EveryWidth
)

scenario(
    'S40a R-4.6-H1 a Noble trade: seals lit with tabs, two pips, Done after the first, the second sends',
    'guild-noble-trade',
    async (table) => {
        await pick(table, 'noble')
        await expect(litPieces(table)).toHaveCount(3)
        await expect(tabs(table)).toHaveCount(3)
        await expect(pips(table)).toHaveAttribute('aria-label', '0 of 2 bought')
        await expectPressable(table, litPieces(table))
        await expectFramed(table, [tabs(table)])
        const first = litPieces(table).first()
        const firstId = (await first.getAttribute('data-trade-piece')) ?? ''
        expect(await sentBy(table, () => press(table, first))).toEqual([])
        await expect(done(table)).toBeVisible()
        await expectPressable(table, done(table))
        await shot(table, 'noble')
        const second = litPieces(table).first()
        const secondId = (await second.getAttribute('data-trade-piece')) ?? ''
        const sent = await sentBy(table, () => press(table, second))
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject(
            trade('noble', {
                scrollSpaces: [firstId, secondId].map((id) => id.replace(/^scroll:/, ''))
            })
        )
    },
    EveryWidth
)

scenario(
    'S40a R-4.6-H1 with no seal on the scrolls the Noble stays dark',
    'guild-pick-no-seals',
    async (table) => {
        await table.playCard('Guild')
        await table.settled()
        await expect(table.pick('guild:merchant')).toHaveAttribute('data-pick-role', 'lit')
        await expect(table.pick('guild:noble')).not.toHaveAttribute('data-pick-role', 'lit')
    }
)

scenario(
    'S40a R-4.6.2 the Merchant send flies its goods and its coins',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        await press(table, litGood(table, 'Iron'))
        const flights = await table.flightsOf(() => press(table, done(table)))
        expect(flights.some((flight) => flight.startsWith('goods'))).toBe(true)
        expect(flights.some((flight) => flight.startsWith('shillings'))).toBe(true)
    }
)
