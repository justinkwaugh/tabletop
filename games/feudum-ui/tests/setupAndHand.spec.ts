import type { Locator, Page } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { boxOf, settled } from './helpers.js'
import { expect, test } from './errorWatch.js'
import { cornerControls } from './pressable.js'
import { markupProblems, openFixture, ScenarioTable } from './scenarioTable.js'

const Sizes = {
    desk: { viewport: { width: 1440, height: 900 } },
    laptop: { viewport: { width: 1280, height: 800 } },
    tablet: { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true },
    phone: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true },
    wide: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    side: { viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true },
    narrow: { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true }
} as const

type Size = keyof typeof Sizes
const DeskAndUpright = ['desk', 'phone', 'wide'] as const
const AllThree = ['desk', 'phone', 'wide', 'side', 'narrow'] as const
const EveryRoom = ['desk', 'laptop', 'tablet', 'phone', 'wide', 'side', 'narrow'] as const
const CornerClear = 4

function upright(size: Size): boolean {
    return size === 'phone' || size === 'wide'
}

function sideways(size: Size): boolean {
    return size === 'side' || size === 'narrow'
}

async function shoot(page: Page, size: Size, name: string): Promise<void> {
    await page.screenshot({ path: test.info().outputPath(`${size}-${name}.png`) })
}

function onSizes(
    title: string,
    fixture: string,
    body: (table: ScenarioTable, size: Size) => Promise<void>,
    sizes: readonly Size[] = DeskAndUpright
): void {
    for (const size of sizes) {
        test.describe(size, () => {
            test.use(Sizes[size])
            test(title, async ({ page }) => {
                const problems: string[] = []
                page.on('console', (message) => {
                    if (/Error (applying|handling)/.test(message.text())) {
                        problems.push(message.text())
                    }
                })
                await openFixture(page, fixture)
                await body(new ScenarioTable(page, 'hasTouch' in Sizes[size]), size)
                expect(problems).toEqual([])
                expect(await markupProblems(page)).toEqual([])
            })
        })
    }
}

const goodsCard = (page: Page) => page.locator('[data-goods-card]')
const goodChoice = (page: Page, good: string) => page.locator(`[data-goods-choice="${good}"]`)

async function below(upper: Locator, lower: Locator): Promise<boolean> {
    const a = await boxOf(upper)
    const b = await boxOf(lower)
    return a.y + a.height <= b.y + 1
}

test.describe('starting goods: a card over the dimmed board', () => {
    onSizes(
        'R-1.4.8 pick three, the rest fade, sulfur to the supply or the barrel, fold, Take',
        'setup-goods',
        async (table, size) => {
            const { page } = table
            const card = goodsCard(page)
            await expect(card).toBeVisible()
            await expect(page.locator('[data-board-dim]')).toBeVisible()
            await expect(table.panel().locator('[data-rows="goods"]')).toHaveCount(0)
            await expect(card.locator('[data-goods-choice]')).toHaveCount(5)
            // R-1.4.8 No supply counts anywhere.
            expect(await card.innerText()).not.toMatch(/\d/)
            await expect(goodChoice(page, 'iron').locator('svg[aria-label="iron"]')).toBeVisible()
            await expect(card.locator('[data-goods-pips] [data-pip="on"]')).toHaveCount(0)
            if (upright(size)) {
                const view = await boxOf(page.locator('[data-board-view]'))
                const drawn = await boxOf(card)
                expect(view.y + view.height - (drawn.y + drawn.height)).toBeCloseTo(6, 0)
                expect(view.width - drawn.width).toBeCloseTo(8, 0)
            }
            await shoot(page, size, 'goods-open')

            await table.press(goodChoice(page, 'saltpeter'))
            await expect(goodChoice(page, 'saltpeter')).toHaveAttribute('data-picked', '')
            await expect(goodChoice(page, 'saltpeter').locator('[data-tick]')).toBeVisible()
            await table.press(goodChoice(page, 'sulfur'))
            const supply = page.locator('[data-sulfur-place="supply"]')
            const barrel = page.locator('[data-sulfur-place="barrel"]')
            await expect(supply).toHaveAttribute('aria-pressed', 'true')
            await expect(supply).toHaveText('Supply')
            await expect(barrel).toHaveText('Barrel')
            await table.press(goodChoice(page, 'food'))
            await expect(card.locator('[data-goods-pips] [data-pip="on"]')).toHaveCount(3)
            for (const good of ['iron', 'wood']) {
                await expect(goodChoice(page, good)).toHaveAttribute('data-spent', '')
                await expect(goodChoice(page, good)).toHaveAttribute('aria-disabled', 'true')
            }
            await table.press(barrel)
            await expect(barrel).toHaveAttribute('aria-pressed', 'true')
            const take = page.locator('[data-goods-take]')
            await expect(take).toHaveAccessibleName('Take saltpeter, sulfur (barrel), food')
            await expect(take.locator('[data-taken]')).toHaveCount(3)
            await expect(take.locator('[data-taken="sulfur"] [data-barrel-badge]')).toHaveCount(1)
            await expect(take.locator('[data-taken="food"] [data-barrel-badge]')).toHaveCount(0)
            await shoot(page, size, 'goods-three-barrel')

            await table.press(page.locator('[data-goods-fold]'))
            await expect(card).toHaveCount(0)
            await expect(page.locator('[data-board-dim]')).toHaveCount(0)
            const tab = page.locator('[data-goods-tab]')
            await expect(tab).toBeVisible()
            await expect(tab.locator('[data-pip="on"]')).toHaveCount(3)
            if (size === 'desk') {
                await expect(page.locator('[data-table-header] [data-goods-tab]')).toHaveCount(1)
                const [drawn, plate] = [
                    await boxOf(tab),
                    await boxOf(page.locator('[data-own-plate]'))
                ]
                expect(drawn.x + drawn.width).toBeLessThanOrEqual(plate.x)
                expect(await below(tab, page.locator('[data-board-view]'))).toBe(true)
            } else {
                const zoom = page.getByRole('button', { name: 'Zoom in' })
                expect(await below(tab, zoom)).toBe(true)
                const view = await boxOf(page.locator('[data-board-view]'))
                expect((await boxOf(tab)).y).toBeGreaterThan(view.y)
            }
            await shoot(page, size, 'goods-folded')
            await table.press(tab)
            await expect(card).toBeVisible()
            await expect(card.locator('[data-goods-pips] [data-pip="on"]')).toHaveCount(3)
            await expect(barrel).toHaveAttribute('aria-pressed', 'true')

            await table.press(goodChoice(page, 'food'))
            await expect(goodChoice(page, 'iron')).not.toHaveAttribute('data-spent', '')
            await expect(take).toBeDisabled()
            await expect(take.locator('[data-taken]')).toHaveCount(0)
            await table.press(goodChoice(page, 'food'))
            const flights = await table.flightsOf(() => table.press(take))
            expect(flights).toEqual(['goods: food', 'goods: saltpeter', 'goods: sulfur'])
            await expect(card).toHaveCount(0)
            await expect(table.headerWaiting()).toHaveText('Waiting on Bram')
        }
    )
})

async function rollSeen(page: Page, press: () => Promise<void>) {
    await page.evaluate(() => {
        const seen: { x: number; y: number; face: string | null }[] = []
        Object.assign(window, { feudumRollSeen: seen })
        const sample = () => {
            const copy = document.querySelector('[data-flight-row="pawns"]')
            const side = copy?.querySelector('[data-flight-side]:not([hidden])')
            if (copy instanceof HTMLElement && side && copy.style.visibility === 'visible') {
                const box = side.getBoundingClientRect()
                seen.push({
                    x: box.x + box.width / 2,
                    y: box.y + box.height / 2,
                    face: side.querySelector('[aria-label]')?.getAttribute('aria-label') ?? null
                })
            }
            if (Reflect.get(window, 'feudumRollSeen') === seen) {
                requestAnimationFrame(sample)
            }
        }
        requestAnimationFrame(sample)
    })
    await press()
    return page.evaluate(() => {
        const seen: unknown = Reflect.get(window, 'feudumRollSeen')
        Reflect.deleteProperty(window, 'feudumRollSeen')
        return Array.isArray(seen)
            ? seen.filter(
                  (one): one is { x: number; y: number; face: string | null } =>
                      typeof one === 'object' && one !== null && 'x' in one
              )
            : []
    })
}

test.describe('starting pawn: the popup beside its space, the die rolling from it', () => {
    onSizes(
        'R-1.4.9 press a space, then a die: the pawn rolls from the die to the space',
        'setup-pawn',
        async (table, size) => {
            const { page } = table
            await expect(table.panel().locator('[data-rows="characters"]')).toHaveCount(0)
            await shoot(page, size, 'pawn-lit')
            await table.pressPick('space:space.desert.3')
            await expect(table.popup()).toBeVisible()
            await shoot(page, size, 'pawn-popup')
            await table.boardAtRest(table.popup())
            const die = await boxOf(table.popup().locator('[data-row="Knight, master"] [data-die]'))
            const space = await boxOf(page.locator('[data-pick="space:space.desert.3"]'))
            await expect(page.locator('[data-board-surface] [data-motion^="pawn:"]')).toHaveCount(0)
            const seen = await rollSeen(page, () => table.press(table.popupRow('Knight, master')))
            expect(seen.length).toBeGreaterThan(3)
            const [first] = seen
            const last = seen[seen.length - 1]
            expect(first.x).toBeGreaterThanOrEqual(die.x - 8)
            expect(first.x).toBeLessThanOrEqual(die.x + die.width + 8)
            expect(first.y).toBeGreaterThanOrEqual(die.y - 8)
            expect(first.y).toBeLessThanOrEqual(die.y + die.height + 8)
            const pawns = await page
                .locator('[data-board-surface] [data-motion^="pawn:"]')
                .evaluateAll((pieces) =>
                    pieces.map((piece) => {
                        const box = piece.getBoundingClientRect()
                        return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
                    })
                )
            const nearest = Math.min(...pawns.map(({ x, y }) => Math.hypot(x - last.x, y - last.y)))
            expect(nearest).toBeLessThan(Math.max(8, space.width / 3))
            expect(new Set(seen.map(({ face }) => face)).size).toBeGreaterThan(2)
            expect(last.face).toMatch(/knight/)
            await expect(table.popup()).toHaveCount(0)
            await shoot(page, size, 'pawn-placed')
        }
    )
})

const bottomHand = (page: Page) => page.locator('[data-bottom-hand]')
const handCard = (page: Page, kind: string) => page.locator(`[data-hand-card="${kind}"]`)
const handFace = (page: Page, kind: string) => handCard(page, kind).locator('button.face')

const pick = (table: ScenarioTable, kind: string) => table.pickHand(kind)

async function boxesClear(page: Page, a: Locator, b: Locator): Promise<boolean> {
    const one = await boxOf(a)
    const two = await boxOf(b)
    return (
        one.x + one.width <= two.x + 1 ||
        two.x + two.width <= one.x + 1 ||
        one.y + one.height <= two.y + 1 ||
        two.y + two.height <= one.y + 1
    )
}

/**
 * A carousel cuts its side cards at the hand's edges, and a cut part neither shows nor takes a
 * press.
 */
async function shownClear(a: Locator, b: Locator): Promise<boolean> {
    const shown = (element: Element) => {
        let { left, top, right, bottom } = element.getBoundingClientRect()
        for (let up = element.parentElement; up; up = up.parentElement) {
            if (getComputedStyle(up).overflow !== 'visible') {
                const clip = up.getBoundingClientRect()
                left = Math.max(left, clip.left)
                top = Math.max(top, clip.top)
                right = Math.min(right, clip.right)
                bottom = Math.min(bottom, clip.bottom)
            }
        }
        return { left, top, right, bottom }
    }
    const [one, two] = await Promise.all([a.evaluate(shown), b.evaluate(shown)])
    return (
        one.right <= two.left + 1 ||
        two.right <= one.left + 1 ||
        one.bottom <= two.top + 1 ||
        two.bottom <= one.top + 1 ||
        two.right <= two.left ||
        two.bottom <= two.top
    )
}

async function handStill(page: Page): Promise<void> {
    await bottomHand(page).evaluate((hand) =>
        Promise.all(
            hand
                .getAnimations({ subtree: true })
                .map(({ finished }) => finished.catch(() => undefined))
        )
    )
}

/**
 * His pressable shapes are his round seal and his note. A piece meets him where a point would take
 * a press on both, whichever stands on top.
 */
async function underTheKing(page: Page): Promise<string[]> {
    return page.locator('[data-king]').evaluate((king) => {
        const seal = king.getBoundingClientRect()
        const root = king.getRootNode()
        if (!(root instanceof Document || root instanceof ShadowRoot)) {
            return ['no root']
        }
        const bothTake = (piece: Element, x: number, y: number) => {
            const found = document.elementsFromPoint(x, y)
            return (
                found.some((one) => king.contains(one)) && found.some((one) => piece.contains(one))
            )
        }
        const meets = (piece: Element) => {
            const box = piece.getBoundingClientRect()
            for (
                let x = Math.max(box.x, seal.x) + 0.5;
                x < Math.min(box.right, seal.right);
                x += 1
            ) {
                for (
                    let y = Math.max(box.y, seal.y) + 0.5;
                    y < Math.min(box.bottom, seal.bottom);
                    y += 1
                ) {
                    if (bothTake(piece, x, y)) {
                        return true
                    }
                }
            }
            return false
        }
        // A disc over a card takes no press: while the king is held against it, it does.
        const discs = [
            ...root.querySelectorAll<HTMLElement>('[data-hand-pouch], [data-refused-saltpeter]')
        ]
        for (const disc of discs) {
            disc.style.pointerEvents = 'auto'
        }
        const pieces = [
            ...root.querySelectorAll(
                'button, [role="button"], [data-hand-pouch], [data-refused-saltpeter]'
            )
        ].filter((piece) => !king.contains(piece) && piece.checkVisibility())
        const met = pieces.filter(meets)
        for (const disc of discs) {
            disc.style.pointerEvents = ''
        }
        return met
            .map(
                (piece) =>
                    piece.getAttribute('aria-label') ??
                    piece.getAttribute('data-hand-pouch') ??
                    piece.textContent ??
                    ''
            )
            .toSorted()
    })
}

/** Topmost there and 2 px round it. Undefined where there is none. */
async function pressableOutsideTheKing(
    control: Locator
): Promise<{ x: number; y: number } | undefined> {
    return control.evaluate((piece) => {
        const box = piece.getBoundingClientRect()
        const topmost = (x: number, y: number) => {
            const top = document.elementFromPoint(x, y)
            return top !== null && piece.contains(top)
        }
        const round = [
            [0, 0],
            [-2, 0],
            [2, 0],
            [0, -2],
            [0, 2]
        ]
        for (let y = Math.ceil(box.y) + 2; y < box.bottom - 2; y += 1) {
            for (let x = Math.ceil(box.x) + 2; x < box.right - 2; x += 1) {
                if (round.every(([dx, dy]) => topmost(x + dx, y + dy))) {
                    return { x, y }
                }
            }
        }
        return undefined
    })
}

/** He stands higher over a fifth card's saltpeter on a desk and on an upright phone. */
type KingSize = (typeof AllThree)[number]

function kingSize(size: Size): KingSize {
    const found = AllThree.find((one) => one === size)
    if (!found) {
        throw new Error(`the king is not checked at ${size}`)
    }
    return found
}

interface UnderTheKing {
    readonly four: readonly string[]
    readonly fifth: readonly string[]
}
const KingStandsOver: Record<KingSize, UnderTheKing> = {
    desk: {
        four: [
            'Open the desert stack',
            'Open the forest stack',
            'Open the island stack',
            'What is at the third desert from the left'
        ],
        fifth: ['What is at the third desert from the left']
    },
    phone: {
        four: ['Open the desert stack', 'Open the forest stack', 'Open the island stack'],
        fifth: [
            'Open the desert stack',
            'Open the forest stack',
            'Open the island stack',
            'What is at the third desert from the left'
        ]
    },
    wide: {
        four: ['Open the desert stack', 'Open the forest stack'],
        fifth: ['Open the desert stack', 'Open the forest stack']
    },
    side: { four: [], fifth: [] },
    narrow: { four: [], fifth: [] }
}
const KingCoversWhole: Record<KingSize, UnderTheKing> = {
    desk: { four: [], fifth: ['What is at the third desert from the left'] },
    phone: { four: [], fifth: ['Open the forest stack'] },
    wide: { four: [], fifth: ['Open the desert stack', 'Open the forest stack'] },
    side: { four: [], fifth: [] },
    narrow: { four: [], fifth: [] }
}

async function stillPressed(
    table: ScenarioTable,
    size: Size,
    picks: keyof UnderTheKing
): Promise<void> {
    const whole = KingCoversWhole[kingSize(size)][picks]
    for (const name of whole) {
        const control = table.page.locator(`[aria-label="${name}"]`)
        expect(await pressableOutsideTheKing(control), `${name} whole under him`).toBeUndefined()
    }
    await eachOpens(
        table,
        KingStandsOver[kingSize(size)][picks].filter((name) => !whole.includes(name))
    )
    await expect(table.page.locator('[data-king]')).toBeVisible()
}

async function eachOpens(table: ScenarioTable, names: readonly string[]): Promise<void> {
    const { page } = table
    for (const name of names) {
        const control = page.locator(`[aria-label="${name}"]`)
        const point = await pressableOutsideTheKing(control)
        assertExists(point, `${name} keeps a part outside the king's shapes`)
        await control.evaluate((piece) => {
            piece.addEventListener('click', () => piece.setAttribute('data-reached', ''), {
                once: true
            })
        })
        await (table.phone
            ? page.touchscreen.tap(point.x, point.y)
            : page.mouse.click(point.x, point.y))
        await expect(control).toHaveAttribute('data-reached', '')
        const region = /^Open the (\w+) stack$/.exec(name)?.[1]
        if (region) {
            await expect(page.locator(`[data-fan-of="${region}"]`)).toBeVisible()
        }
        await page.keyboard.press('Escape')
        await expect(page.locator('[data-table-layer]')).toHaveCount(0)
        await control.evaluate((piece) => piece.removeAttribute('data-reached'))
    }
}

test.describe('the hand draft: a fan on a desk, a carousel on a phone', () => {
    onSizes(
        'R-3.1 the eleven at the bottom, a press picks, the king when complete; no slots, numbers or warning',
        'hands-first-saltpeter',
        async (table, size) => {
            const { page } = table
            const hand = bottomHand(page)
            await expect(hand).toHaveAttribute(
                'data-bottom-hand',
                upright(size) ? 'carousel' : 'fan'
            )
            await expect(hand).toHaveAttribute('data-hand-mode', 'drafting')
            const panel = table.panel()
            await expect(
                panel.locator('[data-cards="draft"], [data-slots], [data-finalise-seat]')
            ).toHaveCount(0)
            await expect(panel.getByText(/of 4|Conquer last/)).toHaveCount(0)
            await expect(page.locator('[data-slot-badge]')).toHaveCount(0)
            if (upright(size)) {
                const column = await boxOf(page.locator('.game-stack'))
                const bottom = await boxOf(hand)
                expect(bottom.y + bottom.height).toBeCloseTo(column.y + column.height, 0)
                await expect(page.locator('[data-hand-dots] [data-dot]')).toHaveCount(11)
                // Only the cards near the focus are drawn; the focus is the middle card.
                await expect(page.locator('[data-hand-card][data-focus]')).toHaveCount(1)
            } else {
                await expect(page.locator('[data-hand-card]')).toHaveCount(11)
                // R-3.1
                const xs = await page
                    .locator('[data-hand-card]')
                    .evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().x))
                expect(xs).toEqual([...xs].sort((a, b) => a - b))
            }
            await shoot(page, size, 'hand-none')

            for (const kind of ['tax', 'harvest', 'conquer']) {
                await pick(table, kind)
                await expect(handCard(page, kind)).toHaveAttribute('data-picked', '')
            }
            await expect(page.locator('[data-king]')).toHaveCount(0)
            await pick(table, 'move')
            await expect(page.locator('[data-glow]')).toHaveCount(upright(size) ? 1 : 4)
            const king = page.locator('[data-king]')
            await expect(king).toBeVisible()
            await expect(king).toHaveAccessibleName("Long live the king · can't be undone")
            // R-X.2 Only his name says it.
            await expect(page.getByText("can't be undone")).toHaveCount(0)
            await expect(panel.getByText('Conquer last is forfeited.')).toHaveCount(0)
            await handStill(page)
            await shoot(page, size, 'hand-four-picked-king')

            await pick(table, 'move')
            await expect(handCard(page, 'move')).not.toHaveAttribute('data-picked', '')
            await expect(king).toHaveCount(0)

            // R-3.3
            await pick(table, 'move')
            await pick(table, 'guild')
            await expect(handCard(page, 'guild').locator('[data-hand-pouch="above"]')).toHaveCount(
                1
            )
            await expect(page.locator('[data-hand-side] [data-hand-pouch]')).toHaveCount(0)
            await expect(king).toBeVisible()
            await handStill(page)
            await shoot(page, size, 'hand-last-fifth-saltpeter-king')
            await pick(table, 'guild')
            await expect(page.locator('[data-hand-side] [data-pouch-disc="empty"]')).toHaveCount(1)
        }
    )

    onSizes(
        'R-3.3 without a saltpeter a fifth card is refused: a shake, a red ring and a crossed saltpeter',
        'hands-first-sulfur',
        async (table, size) => {
            const { page } = table
            for (const kind of ['tax', 'harvest', 'conquer', 'move']) {
                await pick(table, kind)
            }
            await pick(table, 'guild')
            await expect(handFace(page, 'guild')).toHaveClass(/refused/)
            await expect(handCard(page, 'guild').locator('[data-refused-saltpeter]')).toHaveCount(1)
            await expect(handCard(page, 'guild')).not.toHaveAttribute('data-picked', '')
            await shoot(page, size, 'hand-refused')
            await expect(handFace(page, 'guild')).not.toHaveClass(/refused/)

            // R-3.3
            const sulfur = page.locator('[data-sulfur-token]')
            await expect(sulfur).toHaveAttribute('data-sulfur-token', 'off')
            await table.press(sulfur)
            await expect(sulfur).toHaveAttribute('data-sulfur-token', 'on')
            await expect(sulfur.locator('[data-tick]')).toHaveCount(1)
            // R-3.3
            const pouch = page.locator('[data-hand-side] [data-pouch-disc="sulfur"]')
            await expect(pouch).toHaveCount(1)
            await expect(pouch.locator('[data-two-cards]')).toBeVisible()
            await shoot(page, size, 'hand-sulfur')
            await table.press(sulfur)
            await expect(sulfur).toHaveAttribute('data-sulfur-token', 'off')
        }
    )

    onSizes(
        'R-3.3 never both: with the sulfur on, a fifth card is refused; with five, the sulfur greys',
        'hands-both',
        async (table, size) => {
            const { page } = table
            const sulfur = page.locator('[data-sulfur-token]')
            for (const kind of ['tax', 'harvest', 'conquer', 'move']) {
                await pick(table, kind)
            }
            await table.press(sulfur)
            await pick(table, 'guild')
            await expect(handFace(page, 'guild')).toHaveClass(/refused/)
            await expect(sulfur).toHaveClass(/flash/)
            await table.press(sulfur)
            await pick(table, 'guild')
            await expect(handCard(page, 'guild')).toHaveAttribute('data-picked', '')
            await expect(sulfur).toHaveAttribute('data-sulfur-token', 'greyed')
            await shoot(page, size, 'hand-both-greyed')
        }
    )

    onSizes(
        'Contract, The hand: the magnifier reads a card large; a press puts it back',
        'hands-first-saltpeter',
        async (table, size) => {
            const { page } = table
            const magnifier = page.locator('[data-hand-card] [data-enlarge]').first()
            // Its own size, before the card it rides on scales it: a phone's small cards carry a
            // smaller one.
            const width = await magnifier.evaluate((button) =>
                button instanceof HTMLElement ? button.offsetWidth : 0
            )
            expect(Math.round(width)).toBe(upright(size) || sideways(size) ? 26 : 24)
            await table.press(magnifier)
            await expect(page.locator('[data-table-layer="enlarged"]')).toBeVisible()
            await shoot(page, size, 'hand-read')
            await table.press(page.locator('[data-enlarged]'))
            await expect(page.locator('[data-table-layer="enlarged"]')).toHaveCount(0)
        }
    )

    onSizes(
        'Contract, The hand: the board keeps its room above the hand; the king stands whole in view and meets no card, no pouch disc and no control but the region stacks and the Desert rings he stands over, which still open',
        'hands-first-saltpeter',
        async (table, size) => {
            const { page } = table
            const view = page.locator('[data-board-view]')
            const hand = bottomHand(page)
            expect(await boxesClear(page, view, page.locator('.hand-place'))).toBe(true)
            const king = page.locator('[data-king]')
            // Harvest is the middle card.
            await table.pickHand('tax', 'harvest', 'conquer', 'move')
            await expect(king).toBeVisible()
            await handStill(page)
            if (sideways(size)) {
                // A phone held sideways has no room over the board: he stands beside the carousel,
                // which keeps his room.
                for (const card of await page.locator('[data-hand-card]').all()) {
                    expect(await shownClear(king, card)).toBe(true)
                }
            } else {
                expect((await boxOf(king)).y).toBeLessThan((await boxOf(hand)).y)
            }
            expect(await inTheViewport(king)).toBe(true)
            expect(await underTheKing(page)).toEqual(KingStandsOver[kingSize(size)].four)
            await stillPressed(table, size, 'four')
            await table.pickHand('harvest', 'explore')
            await expect(king).toBeVisible()
            await table.pickHand('harvest')
            await expect(fifthsSaltpeter(page, size, 'harvest')).toHaveCount(1)
            await expect(king).toBeVisible()
            await handStill(page)
            expect(await underTheKing(page)).toEqual(KingStandsOver[kingSize(size)].fifth)
            await shoot(page, size, 'hand-middle-fifth-saltpeter-king')
            await stillPressed(table, size, 'fifth')
            await table.pickHand('conquer', 'move')
            await expect(king).toHaveCount(0)
            await handStill(page)
            const { four, fifth } = KingCoversWhole[kingSize(size)]
            await eachOpens(table, [...new Set([...four, ...fifth])])
        },
        AllThree
    )

    onSizes(
        'R-3.3 the saltpeter of a middle fifth card stands whole in view, over its card or on the pouch, covers no control and clears the king',
        'hands-first-saltpeter',
        async (table, size) => {
            const { page } = table
            await table.pickHand('tax', 'conquer', 'move', 'explore', 'harvest')
            await handStill(page)
            const disc = fifthsSaltpeter(page, size, 'harvest')
            await expect(disc).toHaveCount(1)
            expect(await wholeInView(disc, size, await cornerControls(table))).toEqual([])
            await shoot(page, size, 'hand-middle-fifth-saltpeter')
        },
        EveryRoom
    )

    onSizes(
        'R-3.3 the crossed saltpeter of a refused middle card stands whole in view, over its card or on the pouch, covers no control and clears the king',
        'hands-first-sulfur',
        async (table, size) => {
            const { page } = table
            const controls = await cornerControls(table)
            await table.pickHand('tax', 'conquer', 'move', 'explore', 'harvest')
            const disc = refusedSaltpeter(page, size, 'harvest')
            await expect(disc).toHaveCount(1)
            expect(await wholeInView(disc, size, controls)).toEqual([])
            await shoot(page, size, 'hand-middle-refused')
        },
        EveryRoom
    )
})

/**
 * R-3.3 On a phone held sideways, whose carousel keeps no room over its cards, on the pouch disc at
 * the dots' end.
 */
function fifthsSaltpeter(page: Page, size: Size, kind: string): Locator {
    return sideways(size)
        ? page.locator('[data-hand-side] [data-hand-pouch]:has([data-pouch-disc="saltpeter"])')
        : handCard(page, kind).locator('[data-hand-pouch="above"]')
}

/** R-3.3 */
function refusedSaltpeter(page: Page, size: Size, kind: string): Locator {
    return sideways(size)
        ? page.locator('[data-hand-side] [data-refused-saltpeter]')
        : handCard(page, kind).locator('[data-refused-saltpeter]')
}

async function inTheViewport(piece: Locator): Promise<boolean> {
    return piece.evaluate((one) => {
        const box = one.getBoundingClientRect()
        return box.x >= 0 && box.y >= 0 && box.right <= innerWidth && box.bottom <= innerHeight
    })
}

/** Lists what fails, `CornerClear` px from each of `corner` by its press area. */
async function wholeInView(
    disc: Locator,
    size: Size,
    corner: readonly { name: string; box: BoundingBox }[] = []
): Promise<string[]> {
    return disc.evaluate(
        (piece, { onThePouch, corner, clear }) => {
            const problems: string[] = []
            const box = piece.getBoundingClientRect()
            const card = piece.closest('[data-hand-card]')?.querySelector('button.face')
            const face = card?.getBoundingClientRect()
            if (box.x < 0 || box.y < 0 || box.right > innerWidth || box.bottom > innerHeight) {
                problems.push('out of the viewport')
            }
            const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
            const reach = (box.width / 2) * 0.8
            // A disc over a card takes no press: while it is looked for, it does.
            if (piece instanceof HTMLElement) {
                piece.style.pointerEvents = 'auto'
            }
            for (const [name, x, y] of [
                ['top', middle.x, middle.y - reach],
                ['foot', middle.x, middle.y + reach],
                ['left', middle.x - reach, middle.y],
                ['right', middle.x + reach, middle.y]
            ] as const) {
                if (!document.elementsFromPoint(x, y).some((found) => piece.contains(found))) {
                    problems.push(`hidden at its ${name}`)
                }
            }
            if (piece instanceof HTMLElement) {
                piece.style.pointerEvents = ''
            }
            if (onThePouch) {
                if (!piece.closest('[data-hand-side]')) {
                    problems.push('not on the pouch')
                }
                if (
                    document.querySelector(
                        '[data-hand-card] [data-hand-pouch], [data-hand-card] [data-refused-saltpeter]'
                    )
                ) {
                    problems.push('a disc over a card')
                }
            } else if (!face) {
                problems.push('no card')
            } else {
                // A refused card's face shakes sideways under its disc: measure where the face
                // rests.
                const transform = card?.matches('.refused')
                    ? getComputedStyle(card).transform
                    : 'none'
                const shake = transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m41
                if (Math.abs(middle.x - (face.x - shake + face.width / 2)) > 2) {
                    problems.push('not over the middle of its card')
                }
                if (box.bottom > face.y + 1) {
                    problems.push('not above its card')
                }
            }
            // Its box cut to the boxes that clip it (a carousel's side cards).
            const shown = (element: Element) => {
                let { left, top, right, bottom } = element.getBoundingClientRect()
                for (let up = element.parentElement; up; up = up.parentElement) {
                    if (getComputedStyle(up).overflow !== 'visible') {
                        const clip = up.getBoundingClientRect()
                        left = Math.max(left, clip.left)
                        top = Math.max(top, clip.top)
                        right = Math.min(right, clip.right)
                        bottom = Math.min(bottom, clip.bottom)
                    }
                }
                return { left, top, right, bottom }
            }
            const meets = (other: { left: number; top: number; right: number; bottom: number }) =>
                other.right > other.left &&
                other.left < box.right - 1 &&
                box.x < other.right - 1 &&
                other.top < box.bottom - 1 &&
                box.y < other.bottom - 1
            for (const control of document.querySelectorAll('button, [role="button"]')) {
                if (!control.checkVisibility() || !meets(shown(control))) {
                    continue
                }
                // A region stack at the board's foot takes the press through a disc over a card.
                const at = control.getBoundingClientRect()
                const x = (Math.max(at.left, box.left) + Math.min(at.right, box.right)) / 2
                const y = (Math.max(at.top, box.top) + Math.min(at.bottom, box.bottom)) / 2
                const through =
                    control.matches('[data-open-stack]') &&
                    control.contains(document.elementFromPoint(x, y))
                if (onThePouch || !through) {
                    problems.push(
                        `meets ${control.getAttribute('aria-label') ?? control.textContent}`
                    )
                }
            }
            for (const { name, box: at } of corner) {
                const gap = Math.max(
                    at.x - box.right,
                    box.x - (at.x + at.width),
                    at.y - box.bottom,
                    box.y - (at.y + at.height)
                )
                if (gap < clear) {
                    problems.push(`${Math.round(gap * 10) / 10} px from ${name}`)
                }
            }
            return problems
        },
        { onThePouch: sideways(size), corner, clear: CornerClear }
    )
}

test.describe('the carousel on a phone', () => {
    test.use(Sizes.phone)
    test('Contract, The hand: a swipe moves the focus and snaps; a side card pressed comes to the middle', async ({
        page
    }) => {
        await openFixture(page, 'hands-first-saltpeter')
        const table = new ScenarioTable(page, true)
        const focused = () =>
            page.locator('[data-hand-card][data-focus]').getAttribute('data-hand-card')
        const start = await focused()
        const row = await boxOf(page.locator('[data-hand-row]'))
        const y = row.y + row.height / 2
        await page.mouse.move(row.x + row.width * 0.75, y)
        await page.mouse.down()
        await page.mouse.move(row.x + row.width * 0.5, y, { steps: 6 })
        await page.mouse.move(row.x + row.width * 0.25, y, { steps: 6 })
        await page.mouse.up()
        await expect.poll(focused).not.toBe(start)
        const after = await focused()
        await expect(page.locator(`[data-dot="${after}"]`)).toHaveClass(/focus/)
        const order = await page
            .locator('[data-hand-dots] [data-dot]')
            .evaluateAll((dots) => dots.map((dot) => dot.getAttribute('data-dot')))
        const kind = order[order.indexOf(after) + 1] ?? order[order.indexOf(after) - 1]
        assertExists(kind, 'A card stands next to the middle one')
        await table.pressSideCard(kind)
        await expect.poll(focused).toBe(kind)
        await expect(page.locator(`[data-hand-card="${kind}"]`)).not.toHaveAttribute(
            'data-picked',
            ''
        )
        await shoot(page, 'phone', 'hand-swiped')
    })

    test('Contract, The hand: the first press by a key after a swipe picks the card in the middle', async ({
        page
    }) => {
        await openFixture(page, 'hands-first-saltpeter')
        await settled(page)
        const row = await boxOf(page.locator('[data-hand-row]'))
        const y = row.y + row.height / 2
        await page.mouse.move(row.x + row.width * 0.75, y)
        await page.mouse.down()
        await page.mouse.move(row.x + row.width * 0.25, y, { steps: 12 })
        // Let go over the map, the swipe is followed by no click on the hand.
        await page.mouse.move(row.x + row.width * 0.25, row.y - 60)
        await page.mouse.up()
        await settled(page)
        const card = page.locator('[data-hand-card][data-focus]')
        await expect(card).not.toHaveAttribute('data-picked', '')
        await card.locator('button.face').press('Enter')
        await expect(card).toHaveAttribute('data-picked', '')
    })

    test('Contract, The hand: a mouse pressed on it and let go off it leaves no swipe behind', async ({
        page
    }) => {
        await openFixture(page, 'hands-first-saltpeter')
        await settled(page)
        const hand = page.locator('[data-hand-row]')
        const card = page.locator('[data-hand-card][data-focus]')
        const start = await card.getAttribute('data-hand-card')
        const row = await boxOf(hand)
        const [x, y] = [row.x + row.width / 2, row.y + row.height / 2]
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x, row.y - 40)
        await page.mouse.up()
        await page.mouse.move(x + 60, y, { steps: 6 })
        await expect(hand).not.toHaveClass(/dragging/)
        await settled(page)
        expect(await card.getAttribute('data-hand-card')).toBe(start)

        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x, row.y - 40)
        await page.mouse.up()
        await page.mouse.down()
        await page.mouse.move(x + 60, y, { steps: 6 })
        await expect(hand).not.toHaveClass(/dragging/)
        await page.mouse.move(x + 60, row.y - 40)
        await page.mouse.up()
        await settled(page)
        expect(await card.getAttribute('data-hand-card')).toBe(start)
    })

    test('Contract, The hand: a swipe and an arrow go one card each, and again once the hand has been away', async ({
        page
    }) => {
        await openFixture(page, 'log-turn')
        const hand = page.locator('[data-hand-row]')
        const middle = page.locator('[data-hand-card][data-focus]')
        const centreOf = async (card: Locator) => {
            const box = await boxOf(card)
            return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        }
        const oneCardEach = async () => {
            await settled(page)
            const order = await page
                .locator('[data-hand-dots] [data-dot]')
                .evaluateAll((dots) => dots.map((dot) => dot.getAttribute('data-dot')))
            const at = async () => order.indexOf(await middle.getAttribute('data-hand-card'))
            const start = await at()
            const way = start > 0 ? -1 : 1
            const from = await centreOf(middle)
            const beside = await centreOf(page.locator(`[data-hand-card="${order[start + way]}"]`))
            await page.mouse.move(from.x, from.y)
            await page.mouse.down()
            await page.mouse.move(from.x + from.x - beside.x, from.y, { steps: 8 })
            await page.mouse.up()
            await expect.poll(at).toBe(start + way)
            await settled(page)
            expect(await at()).toBe(start + way)

            const arrows = way > 0 ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight']
            for (const button of ['button.face', '[data-enlarge]']) {
                await middle.locator(button).press(arrows[1])
                await expect.poll(at).toBe(start)
                await settled(page)
                expect(await at()).toBe(start)
                await middle.locator(button).press(arrows[0])
                await expect.poll(at).toBe(start + way)
                await settled(page)
                expect(await at()).toBe(start + way)
            }
        }
        const forfeitUntil = (whose: 'another' | 'own') =>
            page.evaluate(
                async ({ whose, forfeit }) => {
                    const { host, settled } = window.feudumFixture
                    const own = window.feudumSession.myPlayerId
                    do {
                        const [seat] = host.state.activePlayerIds
                        const player = host.state.players.find(({ playerId }) => playerId === seat)
                        await host.send(seat, { type: forfeit, kind: player?.hand[0] })
                        await settled()
                    } while ((host.state.activePlayerIds[0] === own) !== (whose === 'own'))
                },
                { whose, forfeit: ActionType.ForfeitCard } as const
            )

        await oneCardEach()
        await forfeitUntil('another')
        await expect(hand).toHaveCount(0)
        await forfeitUntil('own')
        await expect(hand).toBeVisible()
        await oneCardEach()
    })

    test('Contract, The hand: a touch the browser takes back in a swipe moves nothing', async ({
        page
    }) => {
        await openFixture(page, 'hands-first-saltpeter')
        await settled(page)
        const middle = page.locator('[data-hand-card][data-focus]')
        const kind = await middle.getAttribute('data-hand-card')
        const box = await boxOf(middle)
        const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        const touch = await page.context().newCDPSession(page)
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
        for (const dx of [20, 50, 90]) {
            await touch.send('Input.dispatchTouchEvent', {
                type: 'touchMove',
                touchPoints: [{ x: from.x - dx, y: from.y }]
            })
        }
        const card = page.locator(`[data-hand-card="${kind}"]`)
        await expect.poll(async () => (await boxOf(card)).x).toBeLessThan(box.x - 20)
        await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
        await expect.poll(async () => Math.abs((await boxOf(card)).x - box.x)).toBeLessThan(1)
        await expect(middle).toHaveAttribute('data-hand-card', `${kind}`)
    })

    test('Contract, The hand: a finger’s swipe that starts a little downwards still belongs to the carousel', async ({
        page
    }) => {
        await openFixture(page, 'hands-first-saltpeter')
        const focused = () =>
            page.locator('[data-hand-card][data-focus]').getAttribute('data-hand-card')
        const start = await focused()
        const hand = page.locator('[data-hand-row]')
        await hand.evaluate((row) => {
            // Safari on a phone always has a page to pull and bounce, even when nothing in it
            // scrolls. Room below the table gives Chromium the same, so a finger the browser may
            // take for a scroll is one it does take.
            const room = row.ownerDocument.createElement('div')
            room.style.height = '100vh'
            row.ownerDocument.body.append(room)
            row.dataset.cancels = '0'
            row.addEventListener('pointercancel', () => {
                row.dataset.cancels = String(Number(row.dataset.cancels) + 1)
            })
        })
        const row = await boxOf(hand)
        const from = { x: row.x + row.width * 0.75, y: row.y + row.height / 2 }
        const touch = await page.context().newCDPSession(page)
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
        // A thumb's swipe seldom starts level: its first pixels can drift down before it turns.
        for (const [dx, dy] of [
            [-1, 8],
            [-3, 20]
        ]) {
            await touch.send('Input.dispatchTouchEvent', {
                type: 'touchMove',
                touchPoints: [{ x: from.x + dx, y: from.y + dy }]
            })
        }
        for (let step = 1; step <= 6; step += 1) {
            await touch.send('Input.dispatchTouchEvent', {
                type: 'touchMove',
                touchPoints: [{ x: from.x - 3 - (row.width * 0.6 * step) / 6, y: from.y + 20 }]
            })
        }
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await touch.detach()
        await expect(hand).toHaveAttribute('data-cancels', '0')
        await expect.poll(focused).not.toBe(start)
    })

    test('Contract, The hand: the last dot’s focus ring stands clear of the pouch disc and the sulfur', async ({
        page
    }) => {
        await openFixture(page, 'hands-both')
        const table = new ScenarioTable(page, true)
        await table.bringToFocus('guild')
        await table.handAtRest()
        await expect(page.locator('[data-dot="guild"]')).toHaveClass(/focus/)
        const dot = await boxOf(page.locator('[data-dot="guild"]'))
        // A 2 px outline 2 px out from the dot.
        const ring = dot.x + dot.width + 4
        const side = await boxOf(page.locator('[data-hand-dots] ~ [data-hand-side]'))
        expect(side.x - ring).toBeGreaterThanOrEqual(4)
    })
})

interface CardBox {
    readonly x: number
    readonly y: number
    readonly width: number
}

interface FinaliseFrame {
    readonly mode: string | null
    readonly king?: number
    readonly dropped?: number
    readonly kept: Readonly<Record<string, CardBox>>
    readonly running: number
}

async function finaliseSeen(
    page: Page,
    dropped: string,
    kept: readonly string[],
    press: () => Promise<void>
) {
    await page.evaluate(
        ({ dropped, kept }) => {
            const seen: FinaliseFrame[] = []
            Object.assign(window, { feudumFinaliseSeen: seen })
            const card = (kind: string) => document.querySelector(`[data-hand-card="${kind}"]`)
            const sample = () => {
                const king = document.querySelector('[data-king]')
                const top = card(dropped)?.getBoundingClientRect().y
                const boxes: Record<string, CardBox> = {}
                for (const kind of kept) {
                    const box = card(kind)?.getBoundingClientRect()
                    if (box) {
                        boxes[kind] = { x: box.x, y: box.y, width: box.width }
                    }
                }
                const row = document.querySelector('[data-hand-row]')
                seen.push({
                    mode:
                        document
                            .querySelector('[data-bottom-hand]')
                            ?.getAttribute('data-hand-mode') ?? null,
                    ...(king ? { king: Number(getComputedStyle(king).opacity) } : {}),
                    ...(top !== undefined ? { dropped: top } : {}),
                    kept: boxes,
                    running:
                        row
                            ?.getAnimations({ subtree: true })
                            .filter(({ playState }) => playState === 'running').length ?? 0
                })
                if (Reflect.get(window, 'feudumFinaliseSeen') === seen) {
                    requestAnimationFrame(sample)
                }
            }
            requestAnimationFrame(sample)
        },
        { dropped, kept }
    )
    await press()
    await expect(page.locator('[data-bottom-hand]')).toHaveAttribute('data-hand-mode', 'set')
    await page.evaluate(
        () =>
            new Promise((done) =>
                requestAnimationFrame(() =>
                    requestAnimationFrame(() => requestAnimationFrame(done))
                )
            )
    )
    return page.evaluate(() => {
        const seen: unknown = Reflect.get(window, 'feudumFinaliseSeen')
        Reflect.deleteProperty(window, 'feudumFinaliseSeen')
        return Array.isArray(seen)
            ? seen.filter((one): one is FinaliseFrame => typeof one === 'object' && one !== null)
            : []
    })
}

test.describe('the hand once set', () => {
    onSizes(
        'R-3.1-H1 the king fades, the rest drop away, the picks stay set; the top bar waits on the others',
        'hands-first-sulfur',
        async (table, size) => {
            const { page } = table
            await table.pickHand('tax', 'harvest', 'conquer', 'move')
            await table.press(table.sulfur())
            await table.handAtRest()
            await shoot(page, size, 'hand-before-king')
            // On a carousel, one next to the middle.
            const order = await page
                .locator('[data-hand-card]')
                .evaluateAll((cards) => cards.map((card) => card.getAttribute('data-hand-card')))
            const dropped = order.find(
                (kind) => kind !== null && !['tax', 'harvest', 'conquer', 'move'].includes(kind)
            )
            assertExists(dropped, 'A card not picked is drawn')
            const before = await boxOf(table.handCard(dropped))
            const fall =
                Number.parseFloat(
                    (await page.locator('[data-hand-row]').getAttribute('style'))?.match(
                        /height:\s*([\d.]+)px/
                    )?.[1] ?? 'NaN'
                ) + 40
            const kept = ['move', 'harvest', 'tax', 'conquer']
            const frames = await finaliseSeen(page, dropped, kept, () => table.press(table.king()))
            expect(frames.some(({ king }) => king !== undefined && king > 0 && king < 1)).toBe(true)
            const drafting = frames.filter(({ mode }) => mode === 'drafting')
            const lastDrop = drafting.findLast(({ dropped }) => dropped !== undefined)?.dropped
            expect(Math.abs((lastDrop ?? Number.NaN) - (before.y + fall))).toBeLessThan(2)
            const first = frames.find(({ mode }) => mode === 'set')
            assertExists(first, 'A frame of the hand as set was seen')
            expect(first.running).toBe(0)
            const rest = await page.locator('[data-hand-card]').evaluateAll((cards) =>
                Object.fromEntries(
                    cards.map((card) => {
                        const { x, y, width } = card.getBoundingClientRect()
                        return [card.getAttribute('data-hand-card') ?? '', { x, y, width }]
                    })
                )
            )
            expect(Object.keys(first.kept).length).toBeGreaterThan(0)
            for (const [kind, box] of Object.entries(first.kept)) {
                const at = rest[kind]
                assertExists(at, `${kind} stands in the hand as set`)
                expect(Math.abs(box.x - at.x), `${kind} x`).toBeLessThan(2)
                expect(Math.abs(box.y - at.y), `${kind} y`).toBeLessThan(2)
                expect(Math.abs(box.width - at.width), `${kind} width`).toBeLessThan(2)
            }

            await expect(table.hand()).toHaveAttribute('data-hand-mode', 'set')
            await expect(table.king()).toHaveCount(0)
            await expect(table.undo()).toHaveCount(0)
            await expect(page.locator('[data-glow]')).toHaveCount(0)
            const set = page.locator(
                '[data-bottom-hand="fan"] [data-hand-card], [data-hand-dots] [data-dot]'
            )
            await expect(set).toHaveCount(4)
            // R-3.1-H1 In card-number order: Move 2, Harvest 6, Tax 7, Conquer 8.
            const kinds = await page
                .locator('[data-hand-dots] [data-dot], [data-bottom-hand="fan"] [data-hand-card]')
                .evaluateAll((cards) =>
                    cards.map(
                        (card) =>
                            card.getAttribute('data-dot') ?? card.getAttribute('data-hand-card')
                    )
                )
            expect(kinds).toEqual(['move', 'harvest', 'tax', 'conquer'])
            // R-3.3
            const setPouch = page.locator('[data-hand-side] [data-pouch-disc="sulfur"]')
            await expect(setPouch).toBeVisible()
            await expect(setPouch.locator('[data-two-cards]')).toBeVisible()
            await expect(table.headerWaiting().locator('[data-waiting-seat]')).toHaveCount(2)
            await expect(page.locator('[data-finalise-seat], [data-finalise-row]')).toHaveCount(0)
            const written = await page
                .locator('[data-hand-card]')
                .evaluateAll((cards) =>
                    cards.map((card) =>
                        card instanceof HTMLElement
                            ? [card.style.opacity, card.style.translate, card.style.transform]
                            : []
                    )
                )
            for (const [opacity, translate, transform] of written) {
                expect([opacity, translate]).toEqual(['', ''])
                expect(transform).toMatch(/^translate\(.+\) rotate\(.+deg\) scale\(.+\)$/)
            }
            await table.handAtRest()
            await shoot(page, size, 'hand-set')

            const magnifier = page.locator('[data-hand-card] [data-enlarge]').first()
            await table.press(magnifier)
            await expect(page.locator('[data-table-layer="enlarged"]')).toBeVisible()
            await shoot(page, size, 'hand-set-read')
            await page.keyboard.press('Escape')

            await table.watchFades({ bram: '[data-waiting-seat="Bram"]' })
            await table.another('p2', {
                type: ActionType.FinaliseHand,
                revealsInfo: true,
                cards: ['tax', 'guild', 'harvest', 'migrate']
            })
            await expect(table.headerWaiting().locator('[data-waiting-seat]')).toHaveCount(1)
            expect((await table.fadesSeen()).bram?.fading).toBe(true)
            await shoot(page, size, 'hand-set-waiting')
        }
    )

    onSizes(
        'R-3.3 once set the pouch disc shows the saltpeter that went on it, or nothing',
        'hands-first-saltpeter',
        async (table, size) => {
            const { page } = table
            await table.pickHand('tax', 'harvest', 'conquer', 'move', 'guild')
            await table.press(table.king())
            await expect(table.hand()).toHaveAttribute('data-hand-mode', 'set')
            await expect(
                page.locator('[data-hand-side] [data-pouch-disc="saltpeter"]')
            ).toBeVisible()
            await expect(
                page.locator(
                    '[data-bottom-hand="fan"] [data-hand-card], [data-hand-dots] [data-dot]'
                )
            ).toHaveCount(5)
            await table.handAtRest()
            await shoot(page, size, 'hand-set-saltpeter')
        }
    )

    test.describe('reduced motion', () => {
        test.use({ ...Sizes.desk, reducedMotion: 'reduce' })
        test('Contract, Animation plan: with reduced motion the hand is set at once', async ({
            page
        }) => {
            await openFixture(page, 'hands-first-sulfur')
            const table = new ScenarioTable(page, false)
            await table.pickHand('tax', 'harvest', 'conquer', 'move')
            const frames = await finaliseSeen(page, 'guild', ['move'], () =>
                table.press(table.king())
            )
            expect(frames.some(({ king }) => king !== undefined && king > 0 && king < 1)).toBe(
                false
            )
            await expect(table.hand()).toHaveAttribute('data-hand-mode', 'set')
        })
    })
})
