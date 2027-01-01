import { expect, type Locator } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { boxOf } from './helpers.js'
import { EveryWidth } from './pressable.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

interface Box {
    readonly left: number
    readonly right: number
    readonly top: number
    readonly bottom: number
}

interface Stood {
    readonly places: Readonly<Record<string, readonly Box[]>>
    readonly cells: Readonly<Record<string, Box>>
}

interface SeenCopy {
    readonly row: string
    readonly from: Box
    readonly to: Box
    readonly firstAt: number
    readonly lastAt: number
    /** A copy that lands on the board lies there until the State draws it. */
    readonly movedAt: number
    readonly left: Stood
    readonly landed: Stood
    readonly shadows: boolean
    readonly onCream: boolean
}

interface SeenTag {
    readonly cell: string
    readonly text: string
    readonly at: number
    readonly box: Box
    readonly home: Box
    readonly numbers: readonly Box[]
    readonly hidden: boolean
}

interface SeenPoints {
    readonly text: string
    readonly at: number
    readonly box: Box
}

interface SeenCount {
    readonly cell: string
    readonly count: number
    readonly at: number
}

interface Watched {
    readonly copies: readonly SeenCopy[]
    readonly tags: readonly SeenTag[]
    /** R-3.9.3 */
    readonly told: readonly SeenPoints[]
    readonly counts: readonly SeenCount[]
}

interface Watch extends Watched {
    stop(): void
}

declare global {
    interface Window {
        feudumSupplyWatch?: Watch
    }
}

const Middle = { x: 0.5, y: 0.5 }
const FliesMs = 700
const NearPx = 14
const FrameSlackMs = 120

async function watched(
    table: ScenarioTable,
    places: Readonly<Record<string, string>>,
    act: () => Promise<void>
): Promise<Watched> {
    await table.page.evaluate((named) => {
        const boxOf = (element: Element) => {
            const { left, right, top, bottom } = element.getBoundingClientRect()
            return { left, right, top, bottom }
        }
        const isSame = (one: Box, other: Box) =>
            Math.abs(one.left - other.left) < 0.5 && Math.abs(one.top - other.top) < 0.5
        const copies = new Map<string, SeenCopy>()
        const tags = new Map<string, SeenTag>()
        const told: SeenPoints[] = []
        const counts: SeenCount[] = []
        const last = new Map<string, number>()
        const watch: Watch = {
            get copies() {
                return [...copies.values()]
            },
            get tags() {
                return [...tags.values()]
            },
            told,
            counts,
            stop: () => {
                running = false
            }
        }
        let running = true
        const standing = (): Stood => ({
            places: Object.fromEntries(
                Object.entries(named).map(([name, selector]) => [
                    name,
                    [...document.querySelectorAll(selector)].map(boxOf)
                ])
            ),
            cells: Object.fromEntries(
                [...document.querySelectorAll('[data-plate-cell]')].map((cell) => [
                    cell.getAttribute('data-plate-cell') ?? '',
                    boxOf(cell)
                ])
            )
        })
        const sample = () => {
            if (!running) {
                return
            }
            const at = performance.now()
            const stood = standing()
            for (const copy of document.querySelectorAll('[data-flight]')) {
                const id = copy.getAttribute('data-flight') ?? ''
                const side = copy.querySelector('[data-flight-side]:not([hidden])')
                if (!side || getComputedStyle(copy).visibility === 'hidden') {
                    continue
                }
                const box = boxOf(side)
                const known = copies.get(id)
                copies.set(id, {
                    row: copy.getAttribute('data-flight-row') ?? '',
                    from: known?.from ?? box,
                    to: box,
                    firstAt: known?.firstAt ?? at,
                    lastAt: at,
                    movedAt: known && isSame(known.to, box) ? known.movedAt : at,
                    left: known?.left ?? stood,
                    landed: stood,
                    shadows: [copy, ...copy.querySelectorAll('*')].some((part) => {
                        const { filter, boxShadow } = getComputedStyle(part)
                        return filter !== 'none' || boxShadow !== 'none'
                    }),
                    onCream: side.querySelector('[data-cream-plate]') !== null
                })
            }
            for (const cell of document.querySelectorAll('[data-plate-cell]')) {
                const key = cell.getAttribute('data-plate-cell') ?? ''
                const count = Number(cell.getAttribute('data-plate-count'))
                if (last.get(key) !== count) {
                    if (last.has(key)) {
                        counts.push({ cell: key, count, at })
                    }
                    last.set(key, count)
                }
                const tag = cell.querySelector('[data-plate-tag="landed"]')
                if (tag && !tags.has(key)) {
                    tags.set(key, {
                        cell: key,
                        text: tag.textContent?.trim() ?? '',
                        at,
                        box: boxOf(tag),
                        home: boxOf(cell),
                        numbers: [...document.querySelectorAll('[data-plate-number]')]
                            .filter((number) => !cell.contains(number))
                            .map(boxOf),
                        hidden: tag.getAttribute('aria-hidden') === 'true'
                    })
                }
            }
            const points = document.querySelector('[data-landscape-tag] [data-plate-tag]')
            if (points && told.length === 0) {
                told.push({ text: points.textContent?.trim() ?? '', at, box: boxOf(points) })
            }
            requestAnimationFrame(sample)
        }
        window.feudumSupplyWatch = watch
        sample()
    }, places)
    await act()
    await table.settled()
    return table.page.evaluate(async () => {
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        const watch = window.feudumSupplyWatch
        if (!watch) {
            throw new Error('The flights were watched')
        }
        watch.stop()
        const { copies, tags, told, counts } = watch
        return { copies, tags, told, counts }
    })
}

const inRow = ({ copies }: Watched, row: string) => copies.filter((copy) => copy.row === row)

const middleOf = ({ left, right, top, bottom }: Box) => ({
    x: left + (right - left) * Middle.x,
    y: top + (bottom - top) * Middle.y
})

const meets = (one: Box, other: Box) =>
    one.left < other.right &&
    other.left < one.right &&
    one.top < other.bottom &&
    other.top < one.bottom

function nearAny(box: Box, places: readonly Box[], slack = NearPx): boolean {
    const { x, y } = middleOf(box)
    return places.some(
        ({ left, right, top, bottom }) =>
            x > left - slack && x < right + slack && y > top - slack && y < bottom + slack
    )
}

function nearestCell(box: Box, cells: Readonly<Record<string, Box>>): string | undefined {
    const at = middleOf(box)
    return Object.entries(cells)
        .filter(([, cell]) => nearAny(box, [cell]))
        .map(([key, cell]) => {
            const to = middleOf(cell)
            return { key, far: Math.hypot(to.x - at.x, to.y - at.y) }
        })
        .toSorted((one, other) => one.far - other.far)
        .at(0)?.key
}

function isInView(table: ScenarioTable, { left, right, top, bottom }: Box): boolean {
    const size = table.page.viewportSize()
    assertExists(size, 'The table has a size')
    return left >= 0 && top >= 0 && right <= size.width && bottom <= size.height
}

/**
 * `paidToSeats` is how many end at another seat in the players list: on an upright phone, at the
 * strip of its panel left in sight.
 */
async function expectInView(table: ScenarioTable, seen: Watched, paidToSeats = 0): Promise<void> {
    const pieces = ['goods', 'shillings', 'markers'].flatMap((row) => inRow(seen, row))
    const isPointInView = ({ x, y }: { x: number; y: number }) =>
        isInView(table, { left: x, right: x, top: y, bottom: y })
    const ends = pieces.map(({ to }) => middleOf(to))
    expect(pieces.filter(({ from }) => !isPointInView(middleOf(from)))).toEqual([])
    expect(ends.filter((end) => !isPointInView(end))).toEqual([])
    const list = await boxOf(table.page.locator('[data-seat-column]'))
    const paid = ends.filter(
        ({ x, y }) =>
            x < list.x + list.width && x > list.x && y > list.y && y < list.y + list.height
    )
    expect(paid).toHaveLength(paidToSeats)
}

function expectPace(copies: readonly SeenCopy[]) {
    for (const { firstAt, lastAt } of copies) {
        expect(lastAt - firstAt).toBeGreaterThan(FliesMs - FrameSlackMs)
    }
    const leaves = copies.map(({ firstAt }) => firstAt)
    expect(Math.max(...leaves) - Math.min(...leaves)).toBeLessThan(500 + FrameSlackMs)
}

function expectTally(
    seen: Watched,
    { cell, row, text, count }: { cell: string; row: string; text: string; count: number }
) {
    const changes = seen.counts.filter((change) => change.cell === cell)
    expect(changes.map((change) => change.count)).toEqual([count])
    const gain = text.startsWith('+')
    const copies = inRow(seen, row).filter(
        ({ from, to, left, landed }) =>
            (gain ? nearestCell(to, landed.cells) : nearestCell(from, left.cells)) === cell
    )
    if (gain) {
        expect(changes[0].at).toBeGreaterThanOrEqual(Math.max(...copies.map((one) => one.lastAt)))
    } else {
        expect(changes[0].at).toBeLessThan(
            Math.min(...copies.map((one) => one.firstAt)) + FrameSlackMs
        )
    }
    const tag = seen.tags.find((one) => one.cell === cell)
    assertExists(tag, `The cell ${cell} has a tag`)
    expect(tag.text).toBe(text)
    expect(tag.hidden).toBe(true)
    const { box, home } = tag
    expect(Math.abs(middleOf(box).x - middleOf(home).x)).toBeLessThan(2)
    expect(box.top).toBeGreaterThanOrEqual(0)
    expect(box.top >= home.bottom || box.bottom <= home.top || box.top < 1).toBe(true)
    for (const number of tag.numbers) {
        expect(meets(tag.box, number)).toBe(false)
    }
}

function expectPlainCopies({ copies }: Watched) {
    for (const copy of copies) {
        expect(copy.shadows).toBe(false)
        expect(copy.onCream).toBe(copy.row === 'goods')
    }
}

async function expectNothingLeft(table: ScenarioTable) {
    await expect(table.page.locator('[data-flight]')).toHaveCount(0)
    await expect(table.page.locator('[data-plate-tag]')).toHaveCount(0)
}

async function countOf(table: ScenarioTable, cell: string): Promise<number> {
    const shown = await table.page
        .locator(`[data-plate-cell="${cell}"]`)
        .getAttribute('data-plate-count')
    return Number(shown)
}

/**
 * A locator's own tap first brings its piece to the middle of the screen, which slides a phone's
 * table aside while the pieces fly.
 */
async function pressInPlace(table: ScenarioTable, piece: Locator): Promise<void> {
    if (!table.phone) {
        await table.press(piece)
        return
    }
    const { x, y, width, height } = await boxOf(piece)
    await table.page.touchscreen.tap(x + width / 2, y + height / 2)
    await table.settled()
}

const TaxLines = { lines: '[data-tax-place] > svg:last-child', board: '[data-board-view]' }

/** R-3.12.1 */
function coinsByLine(coins: readonly SeenCopy[]): number[] {
    const [first] = coins
    // On a small scroll a coin is near two lines: it leaves the nearer.
    const leaves = coins.map(({ from, left }) => {
        const at = middleOf(from)
        const far = left.places.lines.map((line) => {
            const to = middleOf(line)
            return nearAny(from, [line]) ? Math.hypot(to.x - at.x, to.y - at.y) : Infinity
        })
        const nearest = Math.min(...far)
        return nearest < Infinity ? far.indexOf(nearest) : undefined
    })
    return first.left.places.lines.map((_, line) => leaves.filter((from) => from === line).length)
}

async function knightOf(table: ScenarioTable): Promise<string> {
    const pick = await table.page
        .locator('[data-board-surface] [data-pick^="pawn:"][data-pick-role="lit"]')
        .first()
        .getAttribute('data-pick')
    assertExists(pick, 'R-3.12-H1 The Knight is lit')
    return pick
}

const cellNear = (box: Box, cells: Readonly<Record<string, Box>>, key: string) =>
    [key, 'held'].includes(nearestCell(box, cells) ?? '')

async function tileOf(table: ScenarioTable): Promise<string> {
    const tile = await table.page.evaluate(
        () =>
            window.feudumFixture.host.state.players.find(
                ({ playerId }) => playerId === window.feudumFixture.seat
            )?.regionTiles[0]
    )
    assertExists(tile, 'The seat holds a tile')
    return `tile:${tile}`
}

scenario(
    'R-4.3.3 a tile spent from the plate: its good goes to its cell, "+1", and nothing meets the seat’s panel',
    'writs-mat',
    async (table) => {
        const tile = await tileOf(table)
        await table.pressOwn(tile)
        const iron = await countOf(table, 'good:iron')
        const seen = await watched(table, { panel: '[data-seat-panel]' }, () =>
            pressInPlace(table, table.plateGood('iron'))
        )
        const [good, ...others] = inRow(seen, 'goods')
        expect(others).toEqual([])
        expect(nearestCell(good.to, good.landed.cells)).toBe('good:iron')
        const [spent] = inRow(seen, 'tiles')
        expect(cellNear(spent.from, spent.left.cells, tile)).toBe(true)
        for (const { from, to, left } of seen.copies) {
            expect(nearAny(from, left.places.panel) || nearAny(to, left.places.panel)).toBe(false)
        }
        expectTally(seen, { cell: 'good:iron', row: 'goods', text: '+1', count: iron + 1 })
        await expectNothingLeft(table)
    },
    EveryWidth
)

scenario(
    'R-4.10.2 a tile’s sulfur for the barrel goes to the seat’s own barrel on the map',
    'writs-mat',
    async (table) => {
        await table.pressOwn(await tileOf(table))
        const seat = await table.page.evaluate(() => window.feudumFixture.seat)
        const seen = await watched(
            table,
            { barrel: `[data-board-surface] [data-barrel="${seat}"]`, view: '[data-board-view]' },
            () => pressInPlace(table, table.plateGood('barrel'))
        )
        const [sulfur, ...others] = inRow(seen, 'goods')
        expect(others).toEqual([])
        expect(nearAny(sulfur.to, sulfur.landed.places.barrel)).toBe(true)
        await expectNothingLeft(table)
    },
    ['desk']
)

scenario(
    'R-4.2.2 a vessel goes from the plate to the pawn pressed, and an Undo brings it back to the plate',
    'writs-mat',
    async (table) => {
        const pawn = 'pawn:p1:1'
        await table.pressOwn('vessel:ship')
        await table.boardAtRest()
        const places = {
            pawn: `[data-board-surface] [data-motion="${pawn}"]`,
            plate: '[data-own-plate]'
        }
        const seen = await watched(table, places, () =>
            pressInPlace(table, table.pick(pawn).locator('[role="button"]').first())
        )
        const [ship, ...others] = seen.copies
        expect(others).toEqual([])
        expect(cellNear(ship.from, ship.left.cells, 'vessel:ship')).toBe(true)
        expect(nearAny(ship.to, ship.landed.places.pawn)).toBe(true)
        await expectNothingLeft(table)
        const back = await watched(table, places, () => pressInPlace(table, table.undo()))
        const [home, ...more] = back.copies
        expect(more).toEqual([])
        expect(
            Math.abs(middleOf(home.to).y - middleOf(home.landed.places.plate[0]).y)
        ).toBeLessThan(NearPx)
        await expect(table.ownCell('vessel:ship')).toHaveCount(1)
    },
    ['desk', 'tablet', 'phone']
)

scenario(
    'S22 R-3.12 a Tax of 4 with Reinforcements: four coins out of their lines, the marker out of the Knight',
    'cards-tax-knight',
    async (table) => {
        const [coins, markers] = [
            await countOf(table, 'shillings'),
            await countOf(table, 'markers')
        ]
        await table.playCard('Tax')
        const knight = await knightOf(table)
        const seen = await watched(
            table,
            { ...TaxLines, knight: `[data-board-surface] [data-world="${knight}"]` },
            () => table.pressPick(knight)
        )
        const flown = inRow(seen, 'shillings')
        expect(flown).toHaveLength(4)
        expect(inRow(seen, 'markers')).toHaveLength(1)
        expect(coinsByLine(flown)).toEqual([2, 1, 1])
        for (const coin of flown) {
            expect(nearAny(coin.to, [coin.landed.cells.shillings])).toBe(true)
        }
        const [marker] = inRow(seen, 'markers')
        expect(nearAny(marker.from, marker.left.places.knight)).toBe(true)
        expect(nearAny(marker.to, [marker.landed.cells.markers])).toBe(true)
        expectPace(seen.copies)
        await expectInView(table, seen)
        expectPlainCopies(seen)
        expectTally(seen, { cell: 'shillings', row: 'shillings', text: '+4', count: coins + 4 })
        expectTally(seen, { cell: 'markers', row: 'markers', text: '+1', count: markers + 1 })
        await expectNothingLeft(table)
    },
    EveryWidth
)

scenario(
    'R-3.12 a Tax of 8: eight coins, the last leaving within half a second, one tag',
    'cards-tax-eight',
    async (table) => {
        const coins = await countOf(table, 'shillings')
        await table.playCard('Tax')
        const decline = table.page.locator('[data-board-surface] [data-decline] [role="button"]')
        const seen = await watched(table, TaxLines, () => table.press(decline))
        const flown = inRow(seen, 'shillings')
        expect(flown).toHaveLength(8)
        expect(coinsByLine(flown)).toEqual([2, 1, 1, 1, 1, 1, 1])
        for (const coin of flown) {
            expect(nearAny(coin.to, [coin.landed.cells.shillings])).toBe(true)
        }
        expectPace(flown)
        await expectInView(table, seen)
        expectTally(seen, { cell: 'shillings', row: 'shillings', text: '+8', count: coins + 8 })
        await expectNothingLeft(table)
    },
    EveryWidth
)

scenario(
    'S17 R-3.9.1 an Improve: its iron goes from its cell to the farm, "−1" as it leaves',
    'cards-improve-farm',
    async (table) => {
        const iron = await countOf(table, 'good:iron')
        await table.playCard('Improve')
        const [farm] = Object.keys(await table.litChips())
        const space = `[data-board-surface] [data-pick="${farm}"]`
        await table.pressPick(farm)
        const seen = await watched(table, { space }, () =>
            table.press(table.popupRow('Town disc, back: outpost'))
        )
        const paid = inRow(seen, 'goods').filter((good) =>
            nearAny(good.from, [good.left.cells['good:iron']])
        )
        expect(paid).toHaveLength(1)
        expect(nearAny(paid[0].to, paid[0].landed.places.space)).toBe(true)
        expectPace(paid)
        await expectInView(table, seen)
        expectPlainCopies(seen)
        expectTally(seen, { cell: 'good:iron', row: 'goods', text: '−1', count: iron - 1 })
        await expectNothingLeft(table)
    },
    EveryWidth
)

scenario(
    'S15 R-4.3.1 an Improve: the tile lands on the plate where its cell comes, "+3" under it',
    'cards-improve-farm',
    async (table) => {
        await table.playCard('Improve')
        const [farm] = Object.keys(await table.litChips())
        await table.pressPick(farm)
        const seen = await watched(table, {}, () =>
            table.press(table.popupRow('Town disc, back: outpost'))
        )
        const tiles = inRow(seen, 'tiles')
        expect(tiles).toHaveLength(1)
        const [tile] = tiles
        const [tag, ...others] = seen.tags.filter(({ cell }) => cell.startsWith('tile:'))
        expect(others).toEqual([])
        assertExists(tag, 'R-4.3.1 The new tile has its points')
        expect(tag.text).toBe('+3')
        expect(tag.at).toBeGreaterThanOrEqual(tile.lastAt)
        expect(Math.abs(middleOf(tile.to).x - middleOf(tag.home).x)).toBeLessThan(NearPx)
        expect(Math.abs(middleOf(tile.to).y - middleOf(tag.home).y)).toBeLessThan(NearPx)
        expect(isInView(table, tag.home)).toBe(true)
        for (const number of tag.numbers) {
            expect(meets(tag.box, number)).toBe(false)
        }
        await expect(table.page.locator('[data-plate-cell^="tile:"]')).toHaveCount(1)
        await expectNothingLeft(table)
    },
    EveryWidth
)

const Tended = 'space:space.forest.2'
const TileCells = '[data-plate-cell^="tile:"], [data-plate-cell="held"]'

/** Its cross leaves the food, its chip collects. */
async function tended(table: ScenarioTable, act: () => Promise<void>) {
    await table.playCard('Improve')
    await table.pressPick(Tended)
    await table.press(table.popupRowStarting('Orchard'))
    await expect(table.page.locator('[data-landscape-preview]')).toHaveCount(1)
    const seen = await watched(
        table,
        {
            space: `[data-board-surface] [data-pick="${Tended}"]`,
            slot: '[data-landscape-preview], [data-world="landscape:space.forest.2"]'
        },
        act
    )
    const [wood, ...food] = inRow(seen, 'goods').toSorted((a, b) => a.firstAt - b.firstAt)
    const [tile, ...others] = inRow(seen, 'tiles')
    expect(others).toEqual([])
    return { seen, wood, food, tile }
}

/** R-3.9.3 The wood to the space, then the tile, then its food. */
function expectTendOrder(
    { seen, wood, food, tile }: Awaited<ReturnType<typeof tended>>,
    space: readonly Box[]
) {
    expect(nearestCell(wood.from, wood.left.cells)).toBe('good:wood')
    expect(nearAny(wood.to, space)).toBe(true)
    expect(tile.firstAt).toBeGreaterThanOrEqual(wood.lastAt - FrameSlackMs)
    expect(food).toHaveLength(3)
    const [points] = seen.told
    assertExists(points, 'R-3.9.3 The points are told at the tile')
    expect(points.text).toBe('+2')
    // Its last frames may move it less than half a pixel.
    expect(points.at).toBeGreaterThanOrEqual(tile.movedAt)
    expect(Math.abs(middleOf(points.box).x - tile.to.right)).toBeLessThan(NearPx)
    expect(Math.abs(middleOf(points.box).y - tile.to.top)).toBeLessThan(NearPx)
    const leaves = food.map(({ firstAt }) => firstAt)
    expect(Math.min(...leaves)).toBeGreaterThanOrEqual(tile.movedAt - FrameSlackMs)
    leaves.slice(1).forEach((at, index) => expect(at).toBeGreaterThan(leaves[index]))
}

scenario(
    'S17 R-3.9.3 Tend Landscape left lying: the wood "−1", the tile "+2", then three food fill it one at a time',
    'cards-tend-landscape',
    async (table) => {
        const wood = await countOf(table, 'good:wood')
        const flown = await tended(table, () =>
            table.press(table.page.locator('[data-board-surface] [data-decline] [role="button"]'))
        )
        expectTendOrder(flown, flown.wood.landed.places.space)
        for (const { to } of flown.food) {
            const at = middleOf(to)
            const { left, right, top, bottom } = flown.tile.to
            expect(at.x > left && at.x < right && at.y > top && at.y < bottom).toBe(true)
        }
        await expectInView(table, flown.seen)
        expectPlainCopies(flown.seen)
        expectTally(flown.seen, {
            cell: 'good:wood',
            row: 'goods',
            text: '−1',
            count: wood - 1
        })
        await expectNothingLeft(table)
    },
    EveryWidth
)

scenario(
    'S17 R-4.3.4 Tend Landscape collected: the food fills the tile, then two fly to the plate and the third does not',
    'cards-tend-landscape',
    async (table) => {
        const food = await countOf(table, 'good:food')
        const flown = await tended(table, () => table.pressPick(Tended))
        expectTendOrder(flown, flown.wood.landed.places.space)
        const kept = flown.food.filter(
            ({ to, landed }) => nearestCell(to, landed.cells) === 'good:food'
        )
        expect(kept).toHaveLength(2)
        await expectInView(table, flown.seen, 1)
        expect(flown.seen.counts.filter(({ cell }) => cell === 'good:food')).toMatchObject([
            { count: food + 2 }
        ])
        expect(flown.seen.tags.find(({ cell }) => cell === 'good:food')?.text).toBe('+2')
        await expectNothingLeft(table)
    },
    EveryWidth
)

scenario(
    'S17 R-X.2 Undo of a Tend: the food leaves the plate, the wood and the tile fly back to it, the tile to its own place',
    'cards-tend-landscape',
    async (table) => {
        const tiles = table.page.locator(`[data-own-plate] :is(${TileCells})`)
        const wood = await countOf(table, 'good:wood')
        const drawn = () =>
            tiles.evaluateAll((all) => all.map((one) => one.getAttribute('data-plate-cell') ?? ''))
        const held = await drawn()
        await tended(table, () => table.pressPick(Tended))
        await expectNothingLeft(table)
        const seen = await watched(table, {}, () => table.press(table.undo()))
        const back = inRow(seen, 'goods').filter(
            ({ to, landed }) => nearestCell(to, landed.cells) === 'good:wood'
        )
        expect(back).toHaveLength(1)
        expect(await countOf(table, 'good:wood')).toBe(wood)
        const [tile, ...others] = inRow(seen, 'tiles')
        expect(others).toEqual([])
        // Where a phone's row draws its tiles as one picture, it lands on that.
        await table.boardAtRest()
        const [own = ''] = held
        const cell = tile.landed.cells[own] ?? tile.landed.cells.held
        expect(Math.abs(middleOf(tile.to).x - middleOf(cell).x)).toBeLessThan(NearPx)
        expect(Math.abs(middleOf(tile.to).y - middleOf(cell).y)).toBeLessThan(NearPx)
        expect(await drawn()).toEqual(held)
        await expectNothingLeft(table)
    },
    EveryWidth
)

scenario(
    'S10 R-3.8 an Influence of two spaces: a marker for each out of the plate, one after another, "−2"',
    'cards-influence-two',
    async (table) => {
        const markers = await countOf(table, 'markers')
        await table.playCard('Influence')
        const [space] = Object.keys(await table.litChips())
        const seen = await watched(table, {}, () => table.pressPick(space))
        const flown = inRow(seen, 'markers')
        expect(flown).toHaveLength(2)
        const [first, second] = flown.map(({ firstAt }) => firstAt).toSorted((a, b) => a - b)
        expect(second).toBeGreaterThan(first)
        for (const marker of flown) {
            expect(nearestCell(marker.from, marker.left.cells)).toBe('markers')
        }
        expectPace(flown)
        await expectInView(table, seen)
        expectTally(seen, { cell: 'markers', row: 'markers', text: '−2', count: markers - 2 })
        await expectNothingLeft(table)
    },
    EveryWidth
)

scenario(
    'S20 R-3.11.2 a Harvest: out of the split shown by the farm, three goods to the seat, then six onto it',
    'cards-harvest-beads',
    async (table) => {
        await table.playCard('Harvest')
        const farm = 'space:space.desert.3'
        await table.pressPick(farm)
        const seen = await watched(
            table,
            {
                farm: '[data-board-surface] [data-motion="disc:space.desert.3"]',
                seat: '[data-split-row="seat"] [data-dealt-good]',
                rest: '[data-split-row="farm"] [data-dealt-good]'
            },
            () =>
                table.press(
                    table.popupRow('Favours: 6 onto the farm, 3 to you, beads turn to seals')
                )
        )
        const goods = inRow(seen, 'goods')
        expect(goods).toHaveLength(9)
        const cellsOf = ({ landed }: SeenCopy) =>
            Object.entries(landed.cells)
                .filter(([key]) => key.startsWith('good:'))
                .map(([, box]) => box)
        const toSeat = goods.filter((good) => nearAny(good.to, cellsOf(good), 2))
        expect(toSeat).toHaveLength(3)
        for (const good of toSeat) {
            expect(nearAny(good.from, good.left.places.seat, 2)).toBe(true)
        }
        const toFarm = goods.filter((one) => !toSeat.includes(one))
        expect(Math.max(...toSeat.map(({ movedAt }) => movedAt))).toBeLessThan(
            Math.max(...toFarm.map(({ movedAt }) => movedAt))
        )
        for (const good of toFarm) {
            expect(nearAny(good.from, good.left.places.rest, 2)).toBe(true)
            const [disc] = good.landed.places.farm
            const round = Math.max(100, 2.2 * (disc.right - disc.left))
            expect(nearAny(good.to, good.landed.places.farm, round)).toBe(true)
        }
        expectPace(goods)
        await expectInView(table, seen)
        expectPlainCopies(seen)
        const tags = seen.tags.filter(({ cell }) => cell.startsWith('good:'))
        expect(tags.reduce((sum, { text }) => sum + Number(text), 0)).toBe(3)
        await expectNothingLeft(table)
    },
    EveryWidth
)

scenario(
    'S40a R-4.6.2 a Merchant trade of three shillings pays two seats and the charity, every coin flown',
    'guild-merchant-trade-members',
    async (table) => {
        const coins = await countOf(table, 'shillings')
        await table.playCard('Guild')
        await table.pressPick('guild:merchant')
        const grown = table.page.locator('[data-guild-grown="merchant"]')
        await expect(grown).toBeVisible()
        await table.settled()
        await table.grown(grown)
        const lit = (name: string): Locator =>
            grown.locator(`[data-trade-piece][data-trade-role="lit"][aria-label^="${name},"]`)
        await pressInPlace(table, lit('Iron').first())
        await pressInPlace(table, lit('Iron').first())
        const staged = await countOf(table, 'shillings')
        const iron = await countOf(table, 'good:iron')
        // The third good is the last the trade may buy: its press sends.
        const seen = await watched(
            table,
            { board: '[data-guild-grown], [data-guild-board="merchant"], [data-board-view]' },
            () => pressInPlace(table, lit('Wood').first())
        )
        const spent = coins - (await countOf(table, 'shillings'))
        const flown = inRow(seen, 'shillings')
        expect(spent).toBe(3)
        expect(flown).toHaveLength(spent)
        for (const coin of flown) {
            // With the grown board in view a phone may hold the plate's end off the screen: such a
            // cell is no start.
            const cell = coin.left.cells.shillings
            expect(nearAny(coin.from, [cell])).toBe(isInView(table, cell))
        }
        // The charity's shilling stays on the board.
        await expectInView(table, seen, 2)
        expectPlainCopies(seen)
        expectTally(seen, {
            cell: 'shillings',
            row: 'shillings',
            text: `−${staged - (coins - spent)}`,
            count: coins - spent
        })
        const bought = inRow(seen, 'goods')
        expect(bought).toHaveLength(3)
        const [goodsLeave, coinsLeave] = [bought, flown].map((copies) =>
            Math.min(...copies.map(({ firstAt }) => firstAt))
        )
        expect(Math.abs(goodsLeave - coinsLeave)).toBeLessThan(FrameSlackMs)
        for (const good of bought) {
            expect(nearAny(good.from, good.left.places.board)).toBe(true)
        }
        // The irons and their price were told as they were bought.
        expect(coins - staged).toBe(2)
        const told = [...seen.counts, ...seen.tags].map(({ cell }) => cell)
        expect(told).not.toContain('good:iron')
        expect(await countOf(table, 'good:iron')).toBe(iron)
        expectTally(seen, {
            cell: 'good:wood',
            row: 'goods',
            text: '+1',
            count: await countOf(table, 'good:wood')
        })
        await expectNothingLeft(table)
    },
    EveryWidth
)

scenario(
    "R-3.12 another seat's Tax, as watched: every coin flies to it, and the viewer's plate stays as it was",
    'cards-tax-knight',
    async (table) => {
        const seat = await table.page.evaluate(() => window.feudumFixture.seat)
        await table.page.evaluate(async () => {
            const { host, seat: taxing, show } = window.feudumFixture
            const [other] = host.order.filter((playerId) => playerId !== taxing)
            await show(other)
        })
        await table.boardAtRest()
        const seen = await watched(table, {}, () =>
            table.page.evaluate(
                async ([playerId, type]) => {
                    await window.feudumFixture.host.send(playerId, { type, collect: true })
                },
                [seat, ActionType.Tax] as const
            )
        )
        expect(inRow(seen, 'shillings')).toHaveLength(4)
        expect(inRow(seen, 'markers')).toHaveLength(1)
        expectPace(seen.copies)
        expect(seen.counts).toEqual([])
        expect(seen.tags).toEqual([])
        await expectNothingLeft(table)
    },
    EveryWidth
)

scenario(
    'S65 R-3.12 reduced motion: the number and its tag at once, with nothing in the air',
    'cards-tax-knight',
    async (table) => {
        await table.page.emulateMedia({ reducedMotion: 'reduce' })
        const coins = await countOf(table, 'shillings')
        await table.playCard('Tax')
        const decline = table.page.locator('[data-board-surface] [data-decline] [role="button"]')
        const started = await table.page.evaluate(() => performance.now())
        const seen = await watched(table, TaxLines, () => table.press(decline))
        expect(inRow(seen, 'shillings').every(({ firstAt, lastAt }) => lastAt === firstAt)).toBe(
            true
        )
        const [change] = seen.counts.filter(({ cell }) => cell === 'shillings')
        expect(change.count).toBe(coins + 4)
        expect(change.at - started).toBeLessThan(FliesMs)
        expect(seen.tags.find(({ cell }) => cell === 'shillings')?.text).toBe('+4')
        await expectNothingLeft(table)
    }
)

scenario(
    'S66 R-3.12 Undo mid-tag: the tag turns to −4 as the count goes back; no copy or hidden piece is left',
    'cards-tax-knight',
    async (table) => {
        const coins = await countOf(table, 'shillings')
        await table.playCard('Tax')
        await table.press(table.page.locator('[data-board-surface] [data-decline] [role="button"]'))
        await expect(table.page.locator('[data-plate-tag]')).toHaveText('+4')
        await table.press(table.undo())
        await expect(table.page.locator('[data-plate-tag]')).toHaveText('−4', { timeout: 250 })
        await expect(table.page.locator('[data-plate-tag]')).toHaveCount(0)
        expect(await countOf(table, 'shillings')).toBe(coins)
        expect(
            await table.page
                .locator('[style*="visibility: hidden"]')
                .evaluateAll(
                    (all) => all.filter((one) => !one.closest('[data-flight-layer]')).length
                )
        ).toBe(0)
        await expectNothingLeft(table)
    }
)

scenario(
    'S66 Contract, The own plate: an Undo while the tag fades takes it away at once, and only its own tag shows',
    'cards-tax-knight',
    async (table) => {
        await table.playCard('Tax')
        await table.press(table.page.locator('[data-board-surface] [data-decline] [role="button"]'))
        await expect(table.page.locator('[data-plate-tag]')).toHaveText('+4')
        const seen = await table.undo().evaluate(async (undo: HTMLElement) => {
            const frame = () => new Promise((drawn) => requestAnimationFrame(drawn))
            const tags = () => [...document.querySelectorAll('[data-plate-tag]')]
            while (tags().some((tag) => getComputedStyle(tag).opacity === '1')) {
                await frame()
            }
            const faded = tags().length
            undo.click()
            const shown = new Set<string>()
            for (const until = performance.now() + 600; performance.now() < until;) {
                await frame()
                shown.add(
                    tags()
                        .map((tag) => tag.textContent.trim())
                        .join(' ')
                )
            }
            return { faded, shown: [...shown] }
        })
        expect(seen.faded, 'the tag fades as Undo is pressed').toBe(1)
        expect(seen.shown).toContain('−4')
        expect(seen.shown.filter((tags) => tags.includes('+4 '))).toEqual([])
    }
)
