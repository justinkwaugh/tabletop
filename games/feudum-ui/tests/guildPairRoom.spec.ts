import type { Locator } from '@playwright/test'
import type { BoundingBox, GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { chipSizeOn, EveryWidth, expectPressable, meets, shapeOf } from './pressable.js'
import { boardsPrinted, NoPrint } from './printedBoards.js'
import { openFixture, scenario, ScenarioTable } from './scenarioTable.js'

const Phones = [
    { width: 375, height: 812, least: 195 },
    { width: 390, height: 844, least: 195 },
    { width: 812, height: 375, least: 170 },
    { width: 667, height: 375, least: 115 }
] as const

const Finger = { hasTouch: true, isMobile: true } as const

const endOf = ({ x, width }: BoundingBox) => x + width
const footOf = ({ y, height }: BoundingBox) => y + height

type Pull = 'pull' | 'push'

/** R-4.6.4, R-4.6.5 */
const Functions = [
    ['farmer', 'pull', 'guild-farmer-pull'],
    ['farmer', 'push', 'guild-farmer-push'],
    ['merchant', 'pull', 'guild-merchant-pull'],
    ['merchant', 'push', 'reeve-offer'],
    ['alchemist', 'pull', 'guild-alchemist-pull'],
    ['alchemist', 'push', 'guild-alchemist-push'],
    ['knight', 'pull', 'guild-knight-pull'],
    ['knight', 'push', 'guild-knight-push'],
    ['noble', 'pull', 'guild-noble-pull'],
    ['noble', 'push', 'seals-noble-push'],
    ['monk', 'pull', 'guild-monk-pull'],
    ['monk', 'push', 'guild-monk-push']
] as const

const boards = ({ page }: ScenarioTable) => page.locator('[data-guild-pair]')
const lit = ({ page }: ScenarioTable) => page.locator('[data-pair-piece][data-pair-role="lit"]')
const tab = ({ page }: ScenarioTable) => page.locator('[data-pair-reward]')
const counts = ({ page }: ScenarioTable) => page.locator('[data-pair-count]')
const count = ({ page }: ScenarioTable, way: 'rows' | 'columns') =>
    page.locator(`[data-pair-count="${way}"]`)
const done = ({ page }: ScenarioTable) => page.locator('[data-played-done]')
const forfeit = ({ page }: ScenarioTable) => page.locator('[data-played-forfeit]')

async function open(table: ScenarioTable, guild: string, fn: Pull): Promise<void> {
    await table.playCard('Guild')
    await table.pressPick(`guild:${guild}`)
    await table.openOnGrown(fn)
    await table.grown(table.page.locator('[data-guild-pair="picked"]'))
    await table.boardAtRest(boards(table).first())
}

async function boxesOf(all: Locator): Promise<BoundingBox[]> {
    return Promise.all((await all.all()).map(boxOf))
}

interface Named {
    readonly name: string
    readonly box: BoundingBox
}

const named = async (name: string, all: Locator): Promise<Named[]> =>
    (await boxesOf(all)).map((box) => ({ name, box }))

const cutBy = (frame: BoundingBox, parts: readonly Named[]) =>
    parts.flatMap(({ name, box }) =>
        box.x >= frame.x - 1 &&
        box.y >= frame.y - 1 &&
        endOf(box) <= endOf(frame) + 1 &&
        footOf(box) <= footOf(frame) + 1
            ? []
            : [`${name} is cut`]
    )

const over = (these: readonly Named[], those: readonly Named[]) =>
    these.flatMap((one) =>
        those
            .filter((other) => meets(one.box, other.box))
            .map((other) => `${one.name} over ${other.name}`)
    )

async function frameOf(table: ScenarioTable): Promise<BoundingBox> {
    const { page } = table
    const view = await boxOf(page.locator('[data-board-view]'))
    const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
    const stack = page.locator('[data-game-stack]')
    return width > height ? view : { ...view, height: footOf(await boxOf(stack)) - view.y }
}

async function cardParts(table: ScenarioTable, sideways: boolean): Promise<Named[]> {
    const { page } = table
    return [
        ...(await named('Forfeit', forfeit(table))),
        ...(await named('Done', done(table))),
        ...(await named('the pips', page.locator('[data-trade-pips]'))),
        ...(sideways ? await named('the card', page.locator('[data-played-place="guild"]')) : [])
    ]
}

async function pressesOf(table: ScenarioTable) {
    return Promise.all(
        (await lit(table).all()).map(async (piece) => ({
            name: (await piece.getAttribute('data-pair-piece')) ?? '',
            piece: await boxOf(piece),
            press: await boxOf(piece.locator('[data-grown-press]'))
        }))
    )
}

const pieceAt = ({ page }: ScenarioTable, x: number, y: number) =>
    page.evaluate(
        (at) =>
            document
                .elementFromPoint(at.x, at.y)
                ?.closest('[data-pair-piece]')
                ?.getAttribute('data-pair-piece') ?? 'no piece',
        { x, y }
    )

/** In px: past what the browser rounds two turned boxes by. */
const Inside = 2

async function expectWidePresses(table: ScenarioTable, clear: readonly Named[]): Promise<void> {
    await table.boardAtRest(lit(table).first())
    const presses = await pressesOf(table)
    expect(presses.length).toBeGreaterThan(0)
    const wrong: string[] = []
    const standing = await boxesOf(boards(table))
    presses.forEach(({ name, piece, press }, index) => {
        const alone = presses.every((other) => other.name === name || !meets(other.piece, piece))
        if (alone && (press.width < piece.width - 0.5 || press.height < piece.height - 0.5)) {
            wrong.push(`${name}'s press is smaller than it`)
        }
        if (
            press.width > Math.max(44, piece.width) + 0.5 ||
            press.height > Math.max(44, piece.height) + 0.5
        ) {
            wrong.push(`${name}'s press is over 44 px`)
        }
        if (standing.every((board) => cutBy(board, [{ name, box: press }]).length > 0)) {
            wrong.push(`${name}'s press passes its board`)
        }
        const others = presses.slice(index + 1)
        wrong.push(
            ...over(
                [{ name, box: press }],
                [...others.map((other) => ({ name: other.name, box: other.press })), ...clear]
            )
        )
    })
    for (const { name, press } of presses) {
        const [middleX, middleY] = [press.x + press.width / 2, press.y + press.height / 2]
        for (const [x, y] of [
            [middleX, middleY],
            [press.x + Inside, middleY],
            [endOf(press) - Inside, middleY],
            [middleX, press.y + Inside],
            [middleX, footOf(press) - Inside]
        ]) {
            const taker = await pieceAt(table, x, y)
            if (taker !== name) {
                wrong.push(`${name}'s press goes to ${taker}`)
            }
        }
    }
    expect(wrong).toEqual([])
}

for (const { least, ...viewport } of Phones) {
    const sideways = viewport.width > viewport.height
    test.describe(`two boards at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, ...Finger })

        for (const [guild, fn, fixture] of Functions) {
            test(`R-4.6.4, R-4.6.5 Contract, Phone layout: a ${guild} ${fn}’s stand whole and as large as the view lets them, clear of the plate, the card’s chips and each other, each lit piece’s press as wide as it may be`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await open(table, guild, fn)
                const pair = await named('a board', boards(table))
                expect(pair).toHaveLength(2)
                const reward = await named('the reward tab', tab(table))
                expect(reward).toHaveLength(1)
                const pips = await named('the pips', page.locator('[data-trade-pips]'))
                const seen = [...pair, ...reward, ...(sideways ? pips : [])]
                expect(cutBy(await frameOf(table), seen)).toEqual([])
                const [first, second] = pair
                expect(meets(first.box, second.box)).toBe(false)
                expect(first.box.width).toBeCloseTo(second.box.width, 0)
                expect(first.box.width).toBeGreaterThanOrEqual(least)
                const card = await cardParts(table, sideways)
                expect(card.length).toBeGreaterThan(sideways ? 1 : 0)
                const plate = await named('the plate', page.locator('[data-own-plate]'))
                expect(over([...pair, ...reward], [...plate, ...card])).toEqual([])
                const row = await named('the zoom row', page.locator(ZoomRow))
                expect(over(sideways ? [...pair, ...reward] : [], row)).toEqual([])
                expect(over(reward, pair)).toEqual([])
                await expectPressable(table, forfeit(table))
                await expectWidePresses(table, reward)
            })
        }
    })
}

/** R-4.6.1 */
const Counted = [
    ['knight', 'guild-knight-push-lines', ['row:knight-row-1', 'scroll:guild.noble.scroll.r2c1']],
    ['farmer', 'guild-farmer-push', ['good:iron', 'good:iron', 'good:wood']]
] as const

async function countedPieces(table: ScenarioTable): Promise<Named[]> {
    const { page } = table
    return [
        ...(await named('a piece', page.locator('[data-pair-piece]'))),
        ...(await named('a staged piece', page.locator('[data-pair-landed]'))),
        ...(await named('a line', page.locator('[data-pair-line]')))
    ]
}

const goodsOnBoards = async ({ page }: ScenarioTable): Promise<Named[]> =>
    named('a good', page.locator('[data-guild-pair] [data-world^="good:"]'))

async function expectCountChips(table: ScenarioTable, frame?: BoundingBox): Promise<void> {
    await expect(counts(table)).toHaveCount(2)
    await table.boardAtRest(counts(table).first())
    const shapes = await Promise.all(
        (await counts(table).all()).map((chip) =>
            shapeOf(chip.locator('[data-chip] > rect').first())
        )
    )
    const chips = shapes.map((box) => ({ name: 'a chip', box }))
    expect(over(chips, await countedPieces(table))).toEqual([])
    expect(over(chips, await named('the reward tab', tab(table)))).toEqual([])
    for (const { height } of shapes) {
        expect(height).toBeCloseTo(chipSizeOn(table).chip, 0)
    }
    for (const [at, chip] of (await counts(table).all()).entries()) {
        const number = await boxOf(chip.locator('text').last())
        expect(endOf(shapes[at]) - endOf(number)).toBeGreaterThanOrEqual(4)
    }
    const [left, right] = await Promise.all(
        (await counts(table).all())
            .map((chip) => chip.locator('[data-chip-line]'))
            .map((line) => line.getAttribute('data-chip-line'))
    )
    expect([left, right]).toEqual(['across', 'down'])
    expect(shapes[0].x).toBeLessThan(shapes[1].x)
    for (const chip of await counts(table).all()) {
        await expect(chip.locator('[data-chip]')).toHaveAttribute('data-chip', 'amber')
    }
    await expectPressable(table, counts(table))
    const view = frame ?? (await frameOf(table))
    expect(cutBy(table.phone ? view : await boxOf(boards(table).last()), chips)).toEqual([])
}

for (const [guild, fixture, picks] of Counted) {
    scenario(
        `R-4.6.1 a ${guild} push’s Rows and Columns: the flat line left, over no piece and no line that glows`,
        fixture,
        async (table) => {
            test.skip(!boardsPrinted(), NoPrint)
            await open(table, guild, 'push')
            await table.pressPair(...picks)
            await expectCountChips(table)
            await expectPressable(table, lit(table))
        },
        EveryWidth
    )
}

for (const { width, height } of Phones) {
    test.describe(`Rows and Columns at ${width}x${height}`, () => {
        test.use({ viewport: { width, height }, ...Finger })

        for (const [guild, fixture, picks] of Counted) {
            test(`R-4.6.1 a ${guild} push’s stand 44 px tall over no good, no piece and no line, the reward tab whole and clear of the zoom row`, async ({
                page
            }) => {
                test.skip(!boardsPrinted(), NoPrint)
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await open(table, guild, 'push')
                await table.pressPair(...picks)
                await expectCountChips(table)
                const chips = await named(
                    'a chip',
                    page.locator('[data-pair-count] [data-chip] > rect:first-of-type')
                )
                const reward = await named('the reward tab', tab(table))
                expect(over([...chips, ...reward], await goodsOnBoards(table))).toEqual([])
                const sideways = width > height
                const row = await named('the zoom row', page.locator(ZoomRow))
                expect(over(sideways ? [...chips, ...reward] : [], row)).toEqual([])
                expect(cutBy(await frameOf(table), [...chips, ...reward])).toEqual([])
                expect(over([...chips, ...reward], await cardParts(table, sideways))).toEqual([])
                if ((await lit(table).count()) > 0) {
                    await expectWidePresses(table, [...chips, ...reward])
                }
            })
        }
    })
}

/** The first press may take the piece away, so it is held. */
const pressTwiceAtOnce = (target: Locator): Promise<number> =>
    target.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        const met = document.elementFromPoint(x + width / 2, y + height / 2)
        if (!met || !element.contains(met)) {
            return 0
        }
        let taken = 0
        met.addEventListener('click', () => (taken += 1))
        for (let time = 0; time < 2; time += 1) {
            met.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
        }
        return taken
    })

const guildActions = ({ page }: ScenarioTable): Promise<GameAction[]> =>
    page.evaluate(
        (type) => window.feudumFixture.host.actions.filter((action) => action.type === type),
        ActionType.GuildAction
    )

scenario(
    'R-4.6.5 a Merchant push ends at its last good: no Done, nothing sent before it, and two quick presses send once',
    'reeve-offer',
    async (table) => {
        await open(table, 'merchant', 'push')
        const goods = ['food', 'food', 'sulfur', 'sulfur']
        for (const good of goods.slice(0, -1)) {
            await table.pressPair(`good:${good}`)
            await expect(done(table)).toHaveCount(0)
            expect(await guildActions(table)).toEqual([])
        }
        await table.press(table.undo())
        await expect(table.page.locator('[data-pair-landed]')).toHaveCount(2)
        await table.pressPair('good:sulfur')
        await table.boardAtRest(table.pairPiece('good:sulfur'))
        expect(await pressTwiceAtOnce(table.pairPiece('good:sulfur'))).toBe(2)
        await table.settled()
        const sent = await guildActions(table)
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({ guildId: 'merchant', fn: 'push', params: { goods } })
        await expect(boards(table)).toHaveCount(0)
        await expect(done(table)).toHaveCount(0)
    },
    ['desktop', 'phone', 'sideways']
)

scenario(
    'R-4.6.5, R-4.6.1 a Farmer push waits at its last good for Rows or Columns, whose press sends once, with no Done',
    'guild-farmer-push',
    async (table) => {
        await open(table, 'farmer', 'push')
        const goods = ['iron', 'iron', 'wood']
        await table.pressPair(...goods.map((good) => `good:${good}`))
        await expect(counts(table)).toHaveCount(2)
        await expect(done(table)).toHaveCount(0)
        expect(await guildActions(table)).toEqual([])
        await table.boardAtRest(count(table, 'columns'))
        expect(await pressTwiceAtOnce(count(table, 'columns'))).toBe(2)
        await table.settled()
        const sent = await guildActions(table)
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({
            guildId: 'farmer',
            fn: 'push',
            params: { goods, count: 'columns' }
        })
        await expect(boards(table)).toHaveCount(0)
    },
    ['desktop', 'phone', 'sideways']
)

/** In px. */
const TabRoom = 38

const handUnder = ({ page }: ScenarioTable, board: BoundingBox, foot: number): Promise<string[]> =>
    page.evaluate(
        ({ xs, ys }) =>
            ys.flatMap((y) =>
                xs
                    .filter((x) => document.elementFromPoint(x, y)?.closest('[data-bottom-hand]'))
                    .map((x) => `the hand at ${Math.round(x)}, ${Math.round(y)}`)
            ),
        {
            xs: [0.1, 0.5, 0.9].map((share) => board.x + share * board.width),
            ys: [footOf(board) + 5, (footOf(board) + foot) / 2, foot - 2]
        }
    )

for (const viewport of [
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const) {
    test.describe(`two boards in full screen at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, ...Finger })

        test('R-4.6.5 with no strip under them they stand as tall as the view, clear of the card, its chips and the zoom row', async ({
            page
        }) => {
            await openFixture(page, 'guild-farmer-push')
            const table = new ScenarioTable(page, true)
            await table.press(page.getByRole('button', { name: 'Enter full screen' }))
            await table.boardAtRest()
            await table.playCard('Guild')
            await table.boardAtRest()
            // The hand's strip lies over the foot of the guild's place.
            const guild = table.pick('guild:farmer').locator('[role="button"]').first()
            const { width } = await boxOf(guild)
            await guild.tap({ position: { x: width / 2, y: 8 } })
            await table.openOnGrown('push')
            await table.grown(page.locator('[data-guild-pair="picked"]'))
            await table.boardAtRest(boards(table).first())
            const pair = await named('a board', boards(table))
            const view = await boxOf(page.locator('dialog:modal .scaling-surface'))
            const [row] = await named('the zoom row', page.locator(ZoomRow))
            const foot = Math.min(footOf(view) - TabRoom, row.box.y)
            for (const { box } of pair) {
                expect(foot - footOf(box)).toBeLessThanOrEqual(1)
                expect(await handUnder(table, box, footOf(view))).toEqual([])
            }
            await table.pressPair('good:iron', 'good:iron', 'good:wood')
            await expectCountChips(table, view)
            const reward = await named('the reward tab', tab(table))
            expect(cutBy(view, [...pair, ...reward])).toEqual([])
            const card = await cardParts(table, true)
            const plate = await named('the plate', page.locator('[data-own-plate]'))
            expect(over([...pair, ...reward], [row, ...card, ...plate])).toEqual([])
        })
    })
}
