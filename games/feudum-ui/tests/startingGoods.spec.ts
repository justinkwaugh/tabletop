import type { Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect } from './errorWatch.js'
import { boxOf, cardStill } from './helpers.js'
import { EveryWidth, expectTargetSize, meets } from './pressable.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

const CardGoods = ['food', 'wood', 'iron', 'saltpeter', 'sulfur'] as const
type CardGood = (typeof CardGoods)[number]
const Picks = CardGoods.flatMap((one, first) =>
    CardGoods.slice(first + 1).flatMap((two, second) =>
        CardGoods.slice(first + second + 2).map((three): CardGood[] => [one, two, three])
    )
)

const UprightHeights = { without: 184, with: 231 } as const
const SidewaysHeight = 121
const FliesMs = 700
const FrameSlackMs = 120
const LeastWord = 11
const DeskTarget = 32
/** In px. */
const NearPx = 14

const card = (table: ScenarioTable) => table.page.locator('[data-goods-card]')
const good = (table: ScenarioTable, name: CardGood) =>
    card(table).locator(`[data-goods-choice="${name}"]`)
const place = (table: ScenarioTable, to: 'supply' | 'barrel') =>
    card(table).locator(`[data-sulfur-place="${to}"]`)
const take = (table: ScenarioTable) => card(table).locator('[data-goods-take]')
const fold = (table: ScenarioTable) => card(table).locator('[data-goods-fold]')
const tab = (table: ScenarioTable) => table.page.locator('[data-goods-tab]')
const title = (table: ScenarioTable) => card(table).getByRole('heading')

type Held = 'desk' | 'upright' | 'sideways'

function heldAs({ page }: ScenarioTable): Held {
    const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
    if (width < 640) {
        return 'upright'
    }
    return height <= 520 ? 'sideways' : 'desk'
}

async function pick(table: ScenarioTable, ...goods: readonly CardGood[]): Promise<void> {
    for (const one of goods) {
        await table.press(good(table, one))
    }
    await cardStill(card(table))
}

const rounded = ({ x, y, width, height }: BoundingBox) =>
    [x, y, width, height].map((side) => Math.round(side * 2) / 2)

const roundBox = async (part: Locator) => rounded(await boxOf(part))

/** The title stands in a stand-in font, of another width, until its own has loaded. */
async function titleFontLoaded(table: ScenarioTable): Promise<void> {
    const faces = await title(table).evaluate(async (heading) => {
        const { fontFamily, fontSize } = getComputedStyle(heading)
        return (await document.fonts.load(`${fontSize} ${fontFamily}`)).length
    })
    expect(faces).toBeGreaterThan(0)
}

const boxesOf = (parts: Locator) =>
    parts.evaluateAll((all) =>
        all.map((one) => {
            const { x, y, width, height } = one.getBoundingClientRect()
            return [x, y, width, height].map((side) => Math.round(side * 2) / 2)
        })
    )

async function cardAsDrawn(table: ScenarioTable): Promise<number[]> {
    const { x, y, width, height } = await boxOf(card(table))
    const head =
        heldAs(table) === 'upright' ? (await boxOf(card(table).locator('[data-goods-top]'))).y : y
    return rounded({ x, y: head, width, height: y + height - head })
}

const foot = ([, y, , height]: readonly number[]) => y + height

scenario(
    'S1 R-1.4.8 the card: its goods in order, each named, its pips, and Take grey until three are picked',
    'setup-goods',
    async (table) => {
        await expect(card(table).locator('[data-goods-choice] .name')).toHaveText([
            'Food',
            'Wood',
            'Iron',
            'Saltpeter',
            'Sulfur'
        ])
        const picture = await boxOf(good(table, 'food').locator('svg'))
        expect(picture.height).toBeCloseTo(heldAs(table) === 'desk' ? 76 : 40, 0)
        await expect(take(table)).toBeDisabled()
        await expect(take(table)).toHaveText('Take')
        await expect(take(table).locator('[data-taken]')).toHaveCount(0)
        await pick(table, 'iron', 'saltpeter')
        await expect(take(table)).toBeDisabled()
        await pick(table, 'sulfur')
        await expect(take(table)).toBeEnabled()
        await expect(take(table).locator('[data-taken]')).toHaveCount(3)
        await expect(place(table, 'supply')).toHaveText('Supply')
        await expect(place(table, 'barrel')).toHaveText('Barrel')
        await expect(card(table)).not.toContainText('Sack')
        await expect(take(table).locator('[data-barrel-badge]')).toHaveCount(0)
        await table.press(place(table, 'barrel'))
        await expect(take(table).locator('[data-taken="sulfur"] [data-barrel-badge]')).toHaveCount(
            1
        )
        await expect(take(table).locator('[data-barrel-badge]')).toHaveCount(1)
        await expect(good(table, 'food')).toHaveAttribute('data-spent', '')
    },
    EveryWidth
)

scenario(
    'S1 Contract, Setup: the card keeps its box as goods are picked; upright it stands taller while sulfur is, its foot and Take unmoved',
    'setup-goods',
    async (table) => {
        const held = heldAs(table)
        const heads = async () => ({
            card: await cardAsDrawn(table),
            take: await roundBox(take(table)),
            title: await roundBox(title(table)),
            goods: await boxesOf(card(table).locator('[data-goods-choice]'))
        })
        await titleFontLoaded(table)
        const none = await heads()
        await pick(table, 'saltpeter')
        const one = await heads()
        await pick(table, 'sulfur')
        const two = await heads()
        await pick(table, 'iron')
        const three = await heads()
        await table.press(place(table, 'barrel'))
        await cardStill(card(table))
        const barrel = await heads()
        await pick(table, 'sulfur')
        const dropped = await heads()
        const bare = await card(table).evaluate((element) => {
            const { x, y, width } = element.getBoundingClientRect()
            return element.contains(document.elementFromPoint(x + width / 2, y + 20))
        })

        expect(one).toEqual(none)
        expect(dropped).toEqual(none)
        expect(barrel.card).toEqual(three.card)
        expect(barrel.goods).toEqual(three.goods)
        expect(three.card).toEqual(two.card)
        expect(three.goods).toEqual(two.goods)
        expect(three.take[1]).toBe(none.take[1])
        expect(three.take[3]).toBe(none.take[3])
        expect(two.take).toEqual(none.take)
        if (held !== 'upright') {
            expect(two).toEqual(none)
            if (held === 'sideways') {
                expect(none.card[3]).toBeCloseTo(SidewaysHeight, 0)
            }
            return
        }
        expect(bare, 'a press over the lower sheet is the board’s').toBe(false)
        expect(none.card[3]).toBeCloseTo(UprightHeights.without, 0)
        expect(two.card[3]).toBeCloseTo(UprightHeights.with, 0)
        expect(foot(two.card)).toBe(foot(none.card))
        const rise = UprightHeights.with - UprightHeights.without
        expect(none.title[1] - two.title[1]).toBeCloseTo(rise, 0)
        none.goods.forEach(([, y], at) => expect(y - two.goods[at][1]).toBeCloseTo(rise, 0))
    },
    EveryWidth
)

scenario(
    'S1 Contract, Setup: held sideways Supply and Barrel stand faded beside the goods until sulfur is picked',
    'setup-goods',
    async (table) => {
        const places = card(table).locator('[data-sulfur-place]')
        // docs/phone-rendering.md: each place fades by itself, never the two as one group.
        const fades = () =>
            card(table)
                .locator('[data-sulfur-to], [data-sulfur-place]')
                .evaluateAll((parts) => parts.map((part) => getComputedStyle(part).opacity))
        await expect(places).toHaveCount(2)
        await expect(place(table, 'supply')).toBeDisabled()
        await expect(place(table, 'barrel')).toBeDisabled()
        expect(await fades()).toEqual(['1', '0.35', '0.35'])
        await pick(table, 'sulfur')
        await expect(place(table, 'barrel')).toBeEnabled()
        expect(await fades()).toEqual(['1', '1', '1'])
        const [takes, folds] = [await boxOf(take(table)), await boxOf(fold(table))]
        expect(Math.abs(takes.y - folds.y)).toBeLessThan(2)
    },
    ['sideways']
)

scenario(
    'S1 Contract, Keyboard and touch: nothing pressed on the card or its tab is under a finger’s size on a phone',
    'setup-goods',
    async (table) => {
        await pick(table, 'saltpeter', 'sulfur', 'iron')
        await expectTargetSize(table, card(table).locator('button'))
        const drawn = await boxesOf(card(table).locator('button'))
        expect(drawn.filter(([, , width, height]) => Math.min(width, height) < 44)).toEqual([])
        await table.press(fold(table))
        await expectTargetSize(table, tab(table))
    },
    ['phone', 'sideways']
)

scenario(
    'S1 Contract, Setup: in a view too narrow for a desk’s card or the low one, all of an upright phone’s stands in sight',
    'setup-goods',
    async (table) => {
        if (heldAs(table) === 'sideways') {
            await table.page.setViewportSize({ width: 667, height: 375 })
        }
        await pick(table, 'saltpeter', 'sulfur', 'iron')
        const view = await boxOf(table.page.locator('[data-board-view]'))
        const shown = await boxOf(card(table))
        const pressed = await Promise.all((await card(table).locator('button').all()).map(boxOf))
        expect(shown.height).toBeCloseTo(UprightHeights.with, 0)
        expect(shown.y).toBeGreaterThanOrEqual(view.y)
        for (const [index, box] of pressed.entries()) {
            expect(box.x).toBeGreaterThanOrEqual(shown.x)
            expect(box.x + box.width).toBeLessThanOrEqual(shown.x + shown.width)
            expect(pressed.slice(index + 1).filter((other) => meets(box, other))).toEqual([])
        }
    },
    ['tall', 'sideways']
)

scenario(
    'S1 Contract, Setup: folded, the tab stands inside the turn band and moves neither the plate nor the map',
    'setup-goods',
    async (table) => {
        await pick(table, 'saltpeter', 'sulfur', 'iron')
        const standing = async () => ({
            view: await roundBox(table.page.locator('[data-board-view]')),
            band: await roundBox(table.page.locator('[data-table-header]')),
            title: await roundBox(table.page.locator('[data-table-header] > .title')),
            plate: await roundBox(table.page.locator('[data-own-plate]')),
            cells: await boxesOf(table.page.locator('[data-plate-cell]')),
            pictures: await boxesOf(table.page.locator('[data-plate-piece]')),
            undo: await roundBox(table.undo())
        })
        const open = await standing()
        await expect(table.page.locator('[data-board-dim]')).toHaveCount(1)
        await table.press(fold(table))
        await expect(table.page.locator('[data-board-dim]')).toHaveCount(0)
        await expect(tab(table)).toBeVisible()
        await expect(tab(table).locator('[data-pip="on"]')).toHaveCount(3)
        await expect(tab(table)).toHaveAccessibleName('Open the starting goods')
        expect(await standing()).toEqual(open)

        const box = await boxOf(tab(table))
        if (heldAs(table) === 'desk') {
            const band = await boxOf(table.page.locator('[data-table-header]'))
            expect(box.y).toBeGreaterThanOrEqual(band.y)
            expect(box.y + box.height).toBeLessThanOrEqual(band.y + band.height + 0.5)
            expect(box.x).toBeGreaterThanOrEqual(band.x)
            expect(meets(box, await boxOf(table.page.locator('[data-own-plate]')))).toBe(false)
            expect(meets(box, await boxOf(table.undo()))).toBe(false)
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(DeskTarget)
            const words = await wordsOf(table.page.locator('[data-table-header] > .title'))
            expect(meets(box, words)).toBe(false)
        } else {
            const view = await boxOf(table.page.locator('[data-board-view]'))
            const zoom = await boxOf(table.page.getByRole('button', { name: 'Zoom in' }))
            expect(box.y).toBeGreaterThan(view.y)
            expect(box.y + box.height).toBeLessThanOrEqual(zoom.y)
        }
        const small = await tab(table)
            .locator('span')
            .evaluateAll(
                (words, least) =>
                    words.filter(
                        (word) =>
                            word.textContent.trim() !== '' &&
                            parseFloat(getComputedStyle(word).fontSize) < least
                    ).length,
                LeastWord
            )
        expect(small).toBe(0)
        await table.press(tab(table))
        expect(await standing()).toEqual(open)
    },
    [...EveryWidth, 'tall']
)

async function wordsOf(line: Locator): Promise<BoundingBox> {
    return line.evaluate((element) => {
        const range = document.createRange()
        range.selectNodeContents(element)
        const { x, y, width, height } = range.getBoundingClientRect()
        return { x, y, width, height }
    })
}

scenario(
    'S1 R-1.4.8 Take sends one Action with its three goods, for every three and both places for sulfur',
    'setup-goods',
    async (table) => {
        await table.page.emulateMedia({ reducedMotion: 'reduce' })
        const played = () =>
            table.page.evaluate(() =>
                window.feudumFixture.host.actions.map((action) => ({
                    type: action.type,
                    goods: Reflect.get(action, 'goods'),
                    sulfurToBarrel: Reflect.get(action, 'sulfurToBarrel')
                }))
            )
        const before = (await played()).length
        expect(Picks).toHaveLength(10)
        for (const goods of Picks) {
            for (const to of goods.includes('sulfur') ? ['supply', 'barrel'] : ['none']) {
                await pick(table, ...goods)
                if (to === 'barrel') {
                    await table.press(place(table, 'barrel'))
                }
                await table.press(take(table))
                await expect(card(table)).toHaveCount(0)
                expect((await played()).slice(before)).toEqual([
                    {
                        type: ActionType.ChooseStartingGoods,
                        goods,
                        sulfurToBarrel: to === 'barrel' ? true : undefined
                    }
                ])
                await table.press(table.undo())
                await expect(card(table)).toBeVisible()
            }
        }
    },
    ['desk']
)

interface Frame {
    readonly at: number
    readonly copies: Readonly<Record<string, readonly [number, number]>>
    readonly cells: Readonly<Record<string, readonly number[]>>
    readonly counts: Readonly<Record<string, number>>
    readonly tags: Readonly<Record<string, readonly number[]>>
    readonly card: number
    readonly cardHead?: number
    readonly cardBarrel?: readonly number[]
    readonly barrels: readonly (readonly number[])[]
    readonly dimmed: boolean
}

declare global {
    interface Window {
        feudumGoodsFrames?: Frame[] | undefined
    }
}

async function ownBarrelsOf({ page }: ScenarioTable): Promise<string> {
    const seat = await page.evaluate(() => window.feudumFixture.seat)
    return `[data-board-surface] [data-barrel="${seat}"], [data-seat-panel="${seat}"] [data-barrel]`
}

async function framesOf(table: ScenarioTable, act: () => Promise<void>): Promise<Frame[]> {
    await table.page.evaluate(
        (ownBarrels) => {
            const frames: Frame[] = []
            window.feudumGoodsFrames = frames
            const box = (element: Element) => {
                const { left, top, right, bottom } = element.getBoundingClientRect()
                return [left, top, right, bottom] as const
            }
            const byName = (selector: string, name: string) =>
                [...document.querySelectorAll(selector)].map(
                    (element) => [element.getAttribute(name) ?? '', element] as const
                )
            const shownAt = (element: Element | null) => {
                if (!element) {
                    return 0
                }
                const { visibility, opacity } = getComputedStyle(element)
                return visibility === 'hidden' ? 0 : Number(opacity)
            }
            const sample = () => {
                const copies = [...document.querySelectorAll('[data-flight-row="goods"]')].flatMap(
                    (copy) => {
                        const side = copy.querySelector('[data-flight-side]:not([hidden])')
                        const name = side?.querySelector('[aria-label]')?.getAttribute('aria-label')
                        if (!side || !name || shownAt(copy) === 0) {
                            return []
                        }
                        const [left, top, right, bottom] = box(side)
                        return [[name, [(left + right) / 2, (top + bottom) / 2]] as const]
                    }
                )
                const barrel = document.querySelector('[data-goods-card] [data-card-barrel]')
                const dim = document.querySelector('[data-board-dim]')
                frames.push({
                    at: performance.now(),
                    copies: Object.fromEntries(copies),
                    cells: Object.fromEntries(
                        byName('[data-plate-cell]', 'data-plate-cell').map(([key, cell]) => [
                            key,
                            box(cell)
                        ])
                    ),
                    counts: Object.fromEntries(
                        byName('[data-plate-cell]', 'data-plate-cell').map(([key, cell]) => [
                            key,
                            Number(cell.getAttribute('data-plate-count'))
                        ])
                    ),
                    tags: Object.fromEntries([
                        ...byName('[data-plate-cell]:has([data-plate-tag])', 'data-plate-cell').map(
                            ([key, cell]) => [
                                key,
                                box(cell.querySelector('[data-plate-tag]') ?? cell)
                            ]
                        ),
                        ...byName('[data-barrel-tag]', 'data-barrel-tag').map(() => [
                            'barrel',
                            box(document.querySelector('[data-barrel-tag]') ?? document.body)
                        ])
                    ]),
                    card: shownAt(document.querySelector('[data-goods-card]')),
                    cardHead: document
                        .querySelector('[data-goods-card] h2')
                        ?.getBoundingClientRect().top,
                    ...(barrel ? { cardBarrel: box(barrel) } : {}),
                    barrels: [...document.querySelectorAll(ownBarrels)].map(box),
                    dimmed: shownAt(dim) > 0
                })
                if (window.feudumGoodsFrames === frames) {
                    requestAnimationFrame(sample)
                }
            }
            requestAnimationFrame(sample)
        },
        await ownBarrelsOf(table)
    )
    await act()
    await table.settled()
    return table.page.evaluate(async () => {
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        const frames = window.feudumGoodsFrames ?? []
        window.feudumGoodsFrames = undefined
        return frames
    })
}

interface Crossing {
    readonly from: readonly [number, number]
    readonly to: readonly [number, number]
    readonly first: Frame
    readonly last: Frame
}

function crossingOf(frames: readonly Frame[], name: string): Crossing {
    const flown = frames.filter(({ copies }) => name in copies)
    expect(flown.length, `${name} flies`).toBeGreaterThan(2)
    const [first, last] = [flown[0], flown[flown.length - 1]]
    return { from: first.copies[name], to: last.copies[name], first, last }
}

function isNear([x, y]: readonly [number, number], box: readonly number[]): boolean {
    const [left, top, right, bottom] = box
    return x > left - NearPx && x < right + NearPx && y > top - NearPx && y < bottom + NearPx
}

function expectInView(table: ScenarioTable, { from, to }: Crossing) {
    const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
    for (const [x, y] of [from, to]) {
        expect(x).toBeGreaterThanOrEqual(0)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(x).toBeLessThanOrEqual(width)
        expect(y).toBeLessThanOrEqual(height)
    }
}

/** A locator's own tap would first scroll its piece to the middle. */
async function pressStanding(table: ScenarioTable, target: Locator): Promise<void> {
    const { x, y, width, height } = await boxOf(target)
    await (table.phone
        ? table.page.touchscreen.tap(x + width / 2, y + height / 2)
        : table.page.mouse.click(x + width / 2, y + height / 2))
    await table.settled()
}

const edges = ({ x, y, width, height }: BoundingBox) => [x, y, x + width, y + height]

scenario(
    'S1 R-1.4.8 Take closes the card, and each good flies from it to its cell on the plate',
    'setup-goods',
    async (table) => {
        await pick(table, 'iron', 'saltpeter', 'sulfur')
        const stood: Record<string, number[]> = {}
        for (const name of ['iron', 'saltpeter', 'sulfur']) {
            stood[name] = edges(await boxOf(take(table).locator(`[data-taken="${name}"]`)))
        }
        const frames = await framesOf(table, () => pressStanding(table, take(table)))
        const leaves: number[] = []
        for (const name of ['iron', 'saltpeter', 'sulfur']) {
            const crossing = crossingOf(frames, name)
            const { from, to, first, last } = crossing
            expect(isNear(from, stood[name]), `${name} leaves the card`).toBe(true)
            expect(isNear(to, last.cells[`good:${name}`]), `${name} lands in its cell`).toBe(true)
            expect(last.at - first.at).toBeGreaterThan(FliesMs - FrameSlackMs)
            expectInView(table, crossing)
            leaves.push(first.at)
            const counted = frames.filter(({ counts }) => counts[`good:${name}`] === 1)
            expect(counted[0].at).toBeGreaterThanOrEqual(last.at)
            expect(frames.some(({ tags }) => `good:${name}` in tags)).toBe(true)
        }
        expect(Math.max(...leaves) - Math.min(...leaves)).toBeLessThan(500)
        const flying = frames.filter(({ copies }) => Object.keys(copies).length > 0)
        expect(flying.filter((frame) => frame.card > 0 || frame.dimmed)).toEqual([])
        await expect(card(table)).toHaveCount(0)
        await expect(table.page.locator('[data-flight]')).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S1 R-4.10.2 sulfur for the barrel flies into the seat’s barrel in view, else into the one on the card, which slides away with it',
    'setup-goods',
    async (table) => {
        await pick(table, 'iron', 'saltpeter', 'sulfur')
        await table.press(place(table, 'barrel'))
        await cardStill(card(table))
        const barrels = table.page.locator(await ownBarrelsOf(table))
        const stood = await Promise.all(
            (await barrels.all()).map(async (barrel) => edges(await boxOf(barrel)))
        )
        const frames = await framesOf(table, () => pressStanding(table, take(table)))
        const crossing = crossingOf(frames, 'sulfur')
        expectInView(table, crossing)
        const { to, last } = crossing
        const flying = frames.filter(({ copies }) => Object.keys(copies).length > 0)
        expect(flying.filter(({ dimmed }) => dimmed)).toEqual([])
        expect(frames.some(({ tags }) => 'good:sulfur' in tags)).toBe(false)
        expect(frames.some(({ counts }) => counts['good:sulfur'] > 0)).toBe(false)
        expect(frames.some(({ tags }) => 'barrel' in tags)).toBe(true)
        // Held sideways the seat's line draws no barrel, and the map stands away from the board's.
        if (heldAs(table) !== 'desk') {
            expect(last.cardBarrel, 'the card still shows its barrel').toBeDefined()
            expect(isNear(to, last.cardBarrel ?? [])).toBe(true)
            const head = last.cardHead ?? NaN
            const isWhole = (frame: Frame) => frame.card === 1 && frame.cardHead === head
            expect(flying.filter((frame) => frame.at <= last.at && !isWhole(frame))).toEqual([])
            const after = frames.filter((frame) => frame.at > last.at)
            const shown = after.filter((frame) => frame.card > 0)
            expect(shown.filter((frame) => frame.card < 1)).toEqual([])
            expect(shown.some((frame) => (frame.cardHead ?? head) > head + 1)).toBe(true)
            const gone = after.filter((frame) => frame.cardBarrel === undefined)
            expect(gone.length).toBeGreaterThan(0)
            expect(gone.filter((frame) => 'barrel' in frame.tags)).toEqual([])
        } else {
            expect(stood.some((box) => isNear(to, box))).toBe(true)
            expect(flying.filter((frame) => frame.card > 0)).toEqual([])
        }
        for (const name of ['iron', 'saltpeter']) {
            const other = crossingOf(frames, name)
            expect(isNear(other.to, other.last.cells[`good:${name}`])).toBe(true)
        }
        await expect(card(table)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'S1 R-4.10.2 the barrel’s tag keeps over the barrel as the turn passes, and as the window’s height changes',
    'setup-goods',
    async (table) => {
        if (heldAs(table) === 'sideways') {
            const seat = await table.page.evaluate(() => window.feudumFixture.seat)
            await table.panTo(table.page.locator(`[data-board-surface] [data-barrel="${seat}"]`))
        }
        await pick(table, 'iron', 'saltpeter', 'sulfur')
        await table.press(place(table, 'barrel'))
        const frames = await framesOf(table, async () => {
            const standing = pressStanding(table, take(table))
            const window = table.page.viewportSize()
            if (heldAs(table) === 'sideways' && window) {
                await table.page.locator('[data-barrel-tag]').waitFor({ state: 'attached' })
                await table.page.setViewportSize({ ...window, height: window.height - 40 })
            }
            await standing
            await expect(table.page.locator('[data-barrel-tag]')).toHaveCount(0)
        })
        const { to, last } = crossingOf(frames, 'sulfur')
        const landed = last.barrels.findIndex((box) => isNear(to, box))
        expect(landed, 'it lands in a barrel in view').toBeGreaterThanOrEqual(0)
        const middle = ([left, top, right, bottom]: readonly number[]) =>
            [(left + right) / 2, (top + bottom) / 2] as const
        const told = frames
            .filter(({ tags }) => 'barrel' in tags)
            .map(({ tags, barrels }) => ({
                tag: middle(tags.barrel),
                barrel: middle(barrels[landed])
            }))
        expect(told.length).toBeGreaterThan(2)
        const [first] = told
        const strays = told.filter(({ tag, barrel }) =>
            [0, 1].some(
                (axis) =>
                    Math.abs(tag[axis] - barrel[axis] - (first.tag[axis] - first.barrel[axis])) > 2
            )
        )
        expect(strays.length, 'but for the frame the map moves in').toBeLessThanOrEqual(2)
    },
    ['desk', 'laptop', 'tablet', 'sideways']
)

scenario(
    'S65 R-1.4.8 reduced motion places the goods, and the upright card takes its height at once',
    'setup-goods',
    async (table) => {
        await table.page.emulateMedia({ reducedMotion: 'reduce' })
        await table.press(good(table, 'iron'))
        await table.press(good(table, 'saltpeter'))
        const { sulfur, moving } = await good(table, 'sulfur').evaluate(async (button) => {
            const shown = button.closest('[data-goods-card]')
            if (!(button instanceof HTMLElement) || !shown) {
                throw new Error('The card shows the sulfur')
            }
            button.click()
            await new Promise(requestAnimationFrame)
            return {
                sulfur: Math.round(shown.getBoundingClientRect().height),
                moving: shown.getAnimations({ subtree: true }).length
            }
        })
        expect(moving).toBe(0)
        if (heldAs(table) === 'upright') {
            expect(sulfur).toBe(UprightHeights.with)
        }
        await table.press(place(table, 'barrel'))
        const started = await table.page.evaluate(() => performance.now())
        const frames = await framesOf(table, () => table.press(take(table)))
        const placed = frames.find(({ counts }) => counts['good:iron'] === 1)
        expect((placed?.at ?? Infinity) - started).toBeLessThan(FliesMs)
        expect(placed?.counts['good:saltpeter']).toBe(1)
        expect(frames.filter(({ card }) => card > 0 && card < 1)).toEqual([])
        await expect(card(table)).toHaveCount(0)
        await expect(table.page.locator('[data-flight]')).toHaveCount(0)
    },
    ['desk', 'phone']
)

scenario(
    'S66 R-1.4.8 the next seat’s choice mid-flight: nothing is left in the air, and the latest state shows',
    'setup-goods',
    async (table) => {
        await pick(table, 'iron', 'saltpeter', 'sulfur')
        await table.press(place(table, 'barrel'))
        await take(table).evaluate((button: HTMLElement) => button.click())
        await expect(table.page.locator('[data-flight]')).not.toHaveCount(0)
        const next = await table.page.evaluate(() => window.feudumFixture.host.setupSeat)
        await table.another(next, {
            type: ActionType.ChooseStartingGoods,
            goods: ['food', 'wood', 'iron']
        })
        await expect(table.page.locator('[data-flight]')).toHaveCount(0)
        await expect(card(table)).toHaveCount(0)
        await expect(table.ownCell('good:iron')).toHaveAttribute('data-plate-count', '1')
        await expect(table.ownCell('good:sulfur')).toHaveAttribute('data-plate-count', '0')
        await expect(table.headerWaiting()).toHaveText('Waiting on Cleo')
    },
    ['desk', 'phone']
)

scenario(
    'S1 Contract, Setup: a finger put down as the card grows presses what was under it then',
    'setup-goods',
    async (table) => {
        await pick(table, 'saltpeter')
        // The card's motion is held half way, as a finger may catch it.
        const held = await good(table, 'sulfur').evaluate(async (button: HTMLElement) => {
            button.click()
            await new Promise(requestAnimationFrame)
            const motions = button
                .closest('[data-goods-card]')
                ?.getAnimations({ subtree: true })
                .filter((motion) => motion instanceof CSSTransition)
            for (const motion of motions ?? []) {
                motion.pause()
                motion.currentTime = 90
            }
            return motions?.length ?? 0
        })
        expect(held).toBeGreaterThan(0)
        const wood = await boxOf(good(table, 'wood'))
        const at = { x: wood.x + wood.width / 2, y: wood.y + wood.height - 6 }
        const touch = await table.page.context().newCDPSession(table.page)
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] })
        await card(table).evaluate((shown) => {
            for (const motion of shown.getAnimations({ subtree: true })) {
                motion.finish()
            }
        })
        const after = await boxOf(good(table, 'wood'))
        expect(after.y + after.height, 'the good has gone from under the finger').toBeLessThan(at.y)
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await expect(good(table, 'wood')).toHaveAttribute('data-picked', '')
        await expect(place(table, 'supply')).toHaveAttribute('aria-pressed', 'true')
        await expect(card(table).locator('[data-picked]')).toHaveCount(3)
    },
    ['phone']
)
