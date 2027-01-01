import { expect, type Locator } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import { boxOf } from './helpers.js'
import { chipSizeOn, EveryWidth, expectFramed, meets, shapeOf } from './pressable.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

const AllWidths = [...EveryWidth, 'slim', 'tall', 'upright', 'narrow'] as const
const Watchers = ['p2', 'spectator'] as const

const grown = ({ page }: ScenarioTable) => page.locator('[data-guild-grown]')
const tradePieces = (table: ScenarioTable) => grown(table).locator('[data-trade-piece]')
const pieceOf = (table: ScenarioTable, id: string) =>
    grown(table).locator(`[data-trade-piece="${id}"]`)
const lit = (table: ScenarioTable, name: string) =>
    grown(table).locator(`[data-trade-piece][data-trade-role="lit"][aria-label^="${name}"]`).first()
const plate = ({ page }: ScenarioTable) => page.locator('[data-own-plate]')
const tags = (table: ScenarioTable) => plate(table).locator('[data-plate-tag]')
const done = ({ page }: ScenarioTable) => page.locator('[data-played-done]')
const tameChip = (table: ScenarioTable, monster: string) =>
    grown(table).locator(`[data-tame-chip="${monster}"]`)
const goodAt = (table: ScenarioTable, space: string) =>
    grown(table).locator(`[data-guild-grown-surface] [data-world="${space}"]`)

async function pick(table: ScenarioTable, guild: string): Promise<void> {
    await table.playCard('Guild')
    await table.settled()
    await table.pressPick(`guild:${guild}`)
    await table.openOnGrown('trade')
    await expect(tags(table)).toHaveCount(0)
}

async function press(table: ScenarioTable, target: Locator): Promise<void> {
    await table.boardAtRest(target)
    await table.press(target)
    await table.settled()
}

/** R-4.6.3 Returns the space it stood on. */
async function buy(table: ScenarioTable, name: string): Promise<string> {
    const space = await lit(table, name).getAttribute('data-trade-piece')
    await press(table, lit(table, name))
    return space ?? ''
}

const countsOf = (table: ScenarioTable): Promise<Record<string, number>> =>
    plate(table)
        .locator('[data-plate-cell]')
        .evaluateAll((cells) =>
            Object.fromEntries(
                cells.map((cell) => [
                    cell.getAttribute('data-plate-cell') ?? '',
                    Number(cell.getAttribute('data-plate-count'))
                ])
            )
        )

const tagsOf = (table: ScenarioTable): Promise<Record<string, string>> =>
    plate(table)
        .locator('[data-plate-cell]:has([data-plate-tag])')
        .evaluateAll((cells) =>
            Object.fromEntries(
                cells.map((cell) => [
                    cell.getAttribute('data-plate-cell') ?? '',
                    cell.querySelector('[data-plate-tag]')?.textContent?.trim() ?? ''
                ])
            )
        )

const actionsOf = ({ page }: ScenarioTable): Promise<string[]> =>
    page.evaluate(() => window.feudumFixture.host.actions.map(({ type }) => type))

async function expectTagsInARow(table: ScenarioTable, many: number): Promise<void> {
    await expect(tags(table)).toHaveCount(many)
    const boxes = await Promise.all((await tags(table).all()).map((one) => boxOf(one)))
    await expect(tags(table).first()).toHaveCSS('pointer-events', 'none')
    const tops = boxes.map(({ y }) => y)
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(1)
    const others = [
        ...(await plate(table).locator('[data-plate-number]').all()),
        // The small boards behind read by a press anywhere on them, which a tag lets through.
        ...(await table.page.locator('button:visible').all())
    ]
    const covered: string[] = []
    for (const other of others) {
        const box = await boxOf(other)
        if (boxes.some((one) => meets(one, box))) {
            covered.push(await other.evaluate((one) => one.outerHTML.slice(0, 160)))
        }
    }
    expect(covered).toEqual([])
    const view = await boxOf(table.page.locator('[data-board-view]'))
    for (const { x, width } of [await boxOf(plate(table)), ...boxes]) {
        expect(x).toBeGreaterThanOrEqual(view.x)
        expect(x + width).toBeLessThanOrEqual(view.x + view.width)
    }
    const board = await boxOf(grown(table))
    const foot = Math.max(...boxes.map(({ y, height }) => y + height))
    expect(foot).toBeLessThanOrEqual(board.y + 0.5)
    boxes.forEach((one, at) =>
        expect(boxes.slice(at + 1).filter((other) => meets(one, other))).toEqual([])
    )
}

async function expectNumbersClear(table: ScenarioTable): Promise<void> {
    const boxesOf = async (part: string) =>
        Promise.all((await plate(table).locator(part).all()).map((one) => boxOf(one)))
    const pieces = await boxesOf('[data-plate-piece]')
    const lapping = (await boxesOf('[data-plate-number]')).filter((number) =>
        pieces.some((piece) => meets(number, piece))
    )
    expect(lapping).toEqual([])
}

scenario(
    'S40a R-4.6.3 iron, then sulfur: their places stand bare, the next of each lit with its price; Undo gives every good back',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        const shelf = grown(table).locator('[data-guild-grown-surface] [data-world^="good:"]')
        const goods = await shelf.count()
        const litBefore = await tradePieces(table).count()
        const before = await countsOf(table)
        const bought = [await buy(table, 'Iron'), await buy(table, 'Sulfur')]
        await expect(shelf).toHaveCount(goods - 2)
        for (const space of bought) {
            await expect(goodAt(table, space)).toHaveCount(0)
            await expect(pieceOf(table, space)).toHaveCount(0)
        }
        for (const name of ['Iron', 'Sulfur']) {
            const next = lit(table, name)
            expect(bought).not.toContain(await next.getAttribute('data-trade-piece'))
            await expect(next.locator('[data-trade-tab]')).toBeVisible()
        }
        await table.press(table.undo())
        await table.settled()
        await expect(shelf).toHaveCount(goods)
        await expect(tradePieces(table)).toHaveCount(litBefore)
        await expect(tags(table)).toHaveCount(0)
        expect(await countsOf(table)).toEqual(before)
    },
    EveryWidth
)

scenario(
    'S40a R-4.6.2 Contract, The own plate: three tags at once stand in one row, over no number, press or board',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        const before = await countsOf(table)
        await buy(table, 'Sulfur')
        // R-4.10.2 Where the sulfur goes is not said yet.
        expect(Object.keys(await tagsOf(table))).toEqual(['shillings'])
        await buy(table, 'Iron')
        const told = await tagsOf(table)
        expect(told).toEqual({
            'good:sulfur': '+1',
            'good:iron': '+1',
            shillings: expect.stringMatching(/^−\d$/)
        })
        const paid = Number((told.shillings ?? '').replace('−', ''))
        expect(await countsOf(table)).toEqual({
            ...before,
            'good:sulfur': before['good:sulfur'] + 1,
            'good:iron': before['good:iron'] + 1,
            shillings: before.shillings - paid
        })
        await expectTagsInARow(table, 3)
        await table.page.waitForTimeout(1500)
        expect(await tagsOf(table)).toEqual(told)
        await expect(tags(table).first()).toHaveCSS('opacity', '1')
    },
    AllWidths
)

interface Told {
    readonly counts: Record<string, number[]>
    readonly tags: readonly string[]
}

declare global {
    interface Window {
        feudumPlateTold?: () => Told
    }
}

async function toldBy(table: ScenarioTable, act: () => Promise<void>): Promise<Told> {
    await table.page.evaluate(() => {
        const counts: Record<string, number[]> = {}
        const seen = new Set<Element>()
        const told: string[] = []
        let running = true
        const sample = () => {
            for (const cell of document.querySelectorAll('[data-own-plate] [data-plate-cell]')) {
                const key = cell.getAttribute('data-plate-cell') ?? ''
                const count = Number(cell.getAttribute('data-plate-count'))
                const all = (counts[key] ??= [])
                if (all.at(-1) !== count) {
                    all.push(count)
                }
                const tag = cell.querySelector('[data-plate-tag="landed"]')
                if (tag && !seen.has(tag)) {
                    seen.add(tag)
                    told.push(`${key} ${tag.textContent?.trim()}`)
                }
            }
            if (running) {
                requestAnimationFrame(sample)
            }
        }
        sample()
        window.feudumPlateTold = () => {
            running = false
            return { counts, tags: told }
        }
    })
    await act()
    await table.settled()
    await expect(tags(table)).toHaveCount(0)
    return table.page.evaluate(() => {
        const told = window.feudumPlateTold?.()
        if (!told) {
            throw new Error('The plate was watched')
        }
        return told
    })
}

scenario(
    'S40a R-4.6.3 Contract, The own plate: at Done the counts stand as staged, and no tag is told again',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        await buy(table, 'Sulfur')
        await buy(table, 'Iron')
        const staged = await countsOf(table)
        const { counts, tags: told } = await toldBy(table, () => press(table, done(table)))
        expect(await actionsOf(table)).toContain(ActionType.GuildAction)
        expect(told).toEqual([])
        expect(counts).toEqual(
            Object.fromEntries(Object.entries(staged).map(([key, count]) => [key, [count]]))
        )
    }
)

scenario(
    'S40a R-4.6.3 Contract, The own plate: the good that sends the trade is told once, as it lands',
    'guild-pick',
    async (table) => {
        await pick(table, 'merchant')
        await buy(table, 'Iron')
        await buy(table, 'Wood')
        const staged = await countsOf(table)
        const { counts, tags: told } = await toldBy(table, () => press(table, lit(table, 'Food')))
        expect(told.filter((one) => one.startsWith('good:'))).toEqual(['good:food +1'])
        expect(told.filter((one) => one.startsWith('shillings'))).toHaveLength(1)
        expect(told).toHaveLength(2)
        expect(counts['good:iron']).toEqual([staged['good:iron']])
        expect(counts['good:wood']).toEqual([staged['good:wood']])
        expect(counts['good:food']).toEqual([staged['good:food'], staged['good:food'] + 1])
        expect(counts.shillings).toHaveLength(2)
    }
)

scenario(
    'S44 R-4.6.3 Contract, The own plate: a Knight’s row counts whole till a monster is pressed, then three fewer, its space picked or not',
    'guild-knight-tame-one',
    async (table) => {
        await pick(table, 'knight')
        const before = await countsOf(table)
        await press(table, table.tradePiece('row:seat'))
        expect(await tagsOf(table)).toEqual({
            markers: '+4',
            shillings: expect.stringMatching(/^−\d$/)
        })
        expect((await countsOf(table)).markers).toBe(before.markers + 4)
        await expectTagsInARow(table, 2)
        await expectNumbersClear(table)
        await press(table, tameChip(table, 'behemoth'))
        await expect(grown(table)).toHaveCount(0)
        expect((await tagsOf(table)).markers).toBe('+1')
        const staged = await countsOf(table)
        expect(staged.markers).toBe(before.markers + 1)
        const { counts, tags: told } = await toldBy(table, () =>
            table.pressPick('space:space.forest.2')
        )
        expect(told).toEqual([])
        expect(counts.markers).toEqual([staged.markers])
        expect(counts.shillings).toEqual([staged.shillings])
    },
    AllWidths
)

scenario(
    'S44 R-4.6.3 Contract, The own plate: Done on the map before a space is picked sends the row alone, three more markers told once',
    'guild-knight-tame-one',
    async (table) => {
        await pick(table, 'knight')
        const before = await countsOf(table)
        await press(table, table.tradePiece('row:seat'))
        await press(table, tameChip(table, 'behemoth'))
        await expect(grown(table)).toHaveCount(0)
        expect((await tagsOf(table)).markers).toBe('+1')
        const staged = await countsOf(table)
        const { counts, tags: told } = await toldBy(table, () => press(table, done(table)))
        expect(await actionsOf(table)).toContain(ActionType.GuildAction)
        expect(told).toEqual(['markers +3'])
        expect(counts.markers).toEqual([before.markers + 1, before.markers + 4])
        expect(counts.shillings).toEqual([staged.shillings])
    }
)

scenario(
    'S45 R-4.6-H1 Contract, The own plate: a Noble’s second seal sends, its own price alone told',
    'guild-noble-trade',
    async (table) => {
        await pick(table, 'noble')
        const before = await countsOf(table)
        await press(table, lit(table, 'Seal'))
        const staged = await countsOf(table)
        const first = before.shillings - staged.shillings
        expect(first).toBeGreaterThan(0)
        const { counts, tags: told } = await toldBy(table, () => press(table, lit(table, 'Seal')))
        expect(await actionsOf(table)).toContain(ActionType.GuildAction)
        expect(counts.shillings).toEqual([staged.shillings, expect.any(Number)])
        const second = staged.shillings - (counts.shillings.at(-1) ?? 0)
        expect(second).toBeGreaterThan(0)
        expect(told).toEqual([`shillings −${second}`])
    }
)

for (const { to, told, more } of [
    { to: 'barrel', told: [], more: [] },
    { to: 'supply', told: ['good:sulfur +1'], more: [1] }
]) {
    scenario(
        `S40a R-4.10.2 Contract, The own plate: a third good’s ${to} chip sends; its price, counted as it was bought, is not told again`,
        'guild-pick',
        async (table) => {
            await pick(table, 'merchant')
            await buy(table, 'Iron')
            await buy(table, 'Wood')
            await buy(table, 'Sulfur')
            expect(await actionsOf(table)).not.toContain(ActionType.GuildAction)
            const staged = await countsOf(table)
            const chip = grown(table).locator(`[data-wine-chip="${to}"]`)
            const seen = await toldBy(table, () => press(table, chip))
            expect(await actionsOf(table)).toContain(ActionType.GuildAction)
            expect(seen.tags).toEqual(told)
            expect(seen.counts).toEqual({
                ...Object.fromEntries(Object.entries(staged).map(([key, count]) => [key, [count]])),
                'good:sulfur': [0, ...more].map((by) => staged['good:sulfur'] + by)
            })
        }
    )
}

scenario(
    'S45 R-4.6-H1 a Noble’s bought seal keeps its place, ringed in the seat’s colour, with no price',
    'guild-noble-trade',
    async (table) => {
        await pick(table, 'noble')
        const first = await lit(table, 'Seal').getAttribute('data-trade-piece')
        await press(table, lit(table, 'Seal'))
        const seal = pieceOf(table, first ?? '')
        await expect(seal).toHaveAttribute('data-trade-role', 'staged')
        await expect(seal.locator('[data-trade-tab]')).toHaveCount(0)
        expect(Object.keys(await tagsOf(table))).toEqual(['shillings'])
    }
)

scenario(
    'S44 R-4.6.3 Contract, Pick conventions: each Tame chip and its cross whole in the view, over no hex of the seat’s row and nothing lit',
    'guild-knight-trade',
    async (table) => {
        await pick(table, 'knight')
        await press(table, table.tradePiece('row:seat'))
        const chips = grown(table).locator('[data-tame-chip]')
        const crosses = grown(table).locator('[data-tame-cross]')
        await expect(chips).toHaveCount(2)
        await expectFramed(table, [chips, crosses])
        const row = await boxOf(pieceOf(table, 'row:seat'))
        const card = await boxOf(done(table))
        const board = await boxOf(grown(table))
        const size = chipSizeOn(table)
        const parts: Awaited<ReturnType<typeof boxOf>>[] = []
        for (const monster of ['behemoth', 'sea-serpent']) {
            const chip = await shapeOf(
                tameChip(table, monster).locator('[data-chip] > rect').first()
            )
            const cross = await shapeOf(
                grown(table).locator(`[data-tame-cross="${monster}"] circle`)
            )
            await expect(tameChip(table, monster).locator('[data-chip]')).toHaveAttribute(
                'data-chip',
                'amber'
            )
            expect(Math.round(chip.height)).toBe(size.chip)
            const middle = ({ x, width }: typeof chip) => x + width / 2
            const { width = 0, height = 0 } = table.page.viewportSize() ?? {}
            if (height === 375) {
                expect(chip.x + chip.width <= board.x).toBe(width > 700)
                expect(cross.x + cross.width).toBeLessThanOrEqual(chip.x)
            } else {
                expect(Math.abs(middle(cross) - middle(chip))).toBeLessThan(1)
                expect(cross.y + cross.height).toBeLessThanOrEqual(chip.y)
                expect(meets(chip, board)).toBe(true)
            }
            for (const part of [chip, cross]) {
                expect(meets(part, row)).toBe(false)
                expect(meets(part, card)).toBe(false)
                expect(parts.filter((other) => meets(part, other))).toEqual([])
                parts.push(part)
            }
        }
    },
    AllWidths
)

/** docs/hidden-information.md: every element's text, attributes and box. */
const wholeTable = ({ page }: ScenarioTable): Promise<string[]> =>
    page.locator('div[data-game-ui]').evaluate((table) =>
        [...table.querySelectorAll('*')].map((element) => {
            const { x, y, width, height } = element.getBoundingClientRect()
            const attributes = [...element.attributes]
                .map(({ name, value }) => `${name}="${value.replace(/\bc\d+(?!\w)/g, 'c')}"`)
                .toSorted()
                .join(' ')
            const text = [...element.childNodes]
                .flatMap((node) => (node instanceof Text ? [node.data.trim()] : []))
                .join('')
            const box = [x, y, width, height].map((side) => side.toFixed(1)).join(' ')
            return `<${element.tagName} ${attributes}> ${text} [${box}]`
        })
    )

for (const { guild, fixture, presses } of [
    {
        guild: 'merchant',
        fixture: 'guild-pick',
        presses: [
            (table: ScenarioTable) => lit(table, 'Sulfur'),
            (table: ScenarioTable) => grown(table).locator('[data-wine-chip="supply"]'),
            (table: ScenarioTable) => lit(table, 'Iron')
        ]
    },
    {
        guild: 'knight',
        fixture: 'guild-knight-trade',
        presses: [
            (table: ScenarioTable) => table.tradePiece('row:seat'),
            (table: ScenarioTable) => tameChip(table, 'behemoth')
        ]
    }
]) {
    scenario(
        `docs/hidden-information.md: another seat’s page and a spectator’s are the same before and after each unsent press of a ${guild} trade`,
        fixture,
        async (table) => {
            const seat = await table.page.evaluate(() => window.feudumFixture.seat)
            const sees = async (watcher: string) => {
                await table.showSeat(watcher)
                await table.settled()
                await table.boardAtRest()
                return wholeTable(table)
            }
            const others = Watchers.filter((watcher) => watcher !== seat)
            const before = new Map<string, string[]>()
            for (const watcher of others) {
                before.set(watcher, await sees(watcher))
            }
            await table.showSeat(seat)
            await table.settled()
            await pick(table, guild)
            for (const target of presses) {
                await press(table, target(table))
                await expect(tags(table)).not.toHaveCount(0)
                for (const watcher of others) {
                    expect(await sees(watcher)).toEqual(before.get(watcher))
                }
                await table.showSeat(seat)
                await table.settled()
            }
        }
    )
}
