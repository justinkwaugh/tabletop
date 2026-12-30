import type { Locator } from '@playwright/test'
import { assert, assertExists, type BoundingBox } from '@tabletop/common'
import { isFinaliseHand } from '@tabletop/feudum'
import { CardBox } from '../src/lib/utils/cardShape.js'
import { expect, test } from './errorWatch.js'
import { boxOf, reach } from './helpers.js'
import { ZoomRow } from './locators.js'
import { cornerControls, expectPressable, expectTargetSize, meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

const touched = { hasTouch: true, isMobile: true } as const
const Sizes = {
    '1024 desk': { viewport: { width: 1024, height: 768 } },
    '1280 desk': { viewport: { width: 1280, height: 800 } },
    '1440 desk': { viewport: { width: 1440, height: 900 } },
    '1920 desk': { viewport: { width: 1920, height: 1080 } },
    '1024 tablet': { viewport: { width: 1024, height: 768 }, ...touched },
    '375 phone': { viewport: { width: 375, height: 812 }, ...touched },
    '390 phone': { viewport: { width: 390, height: 844 }, ...touched },
    '812 sideways': { viewport: { width: 812, height: 375 }, ...touched }
} as const
type Size = keyof typeof Sizes

const Every = [
    '1024 desk',
    '1280 desk',
    '1440 desk',
    '1920 desk',
    '1024 tablet',
    '375 phone',
    '390 phone',
    '812 sideways'
] as const satisfies readonly Size[]
const Fans = ['1280 desk', '1440 desk', '1920 desk'] as const
const Uprights = ['375 phone', '390 phone'] as const
const sideways = (size: Size) => size === '812 sideways'

const Four = ['tax', 'conquer', 'move', 'explore'] as const
const Drafted = ['move', 'explore', 'tax', 'conquer']

function choosing(
    title: string,
    fixture: string,
    sizes: readonly Size[],
    body: (table: ScenarioTable, size: Size) => Promise<void>
): void {
    for (const size of sizes) {
        test.describe(size, () => {
            test.use(Sizes[size])
            test(title, async ({ page }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, 'hasTouch' in Sizes[size])
                await table.boardAtRest()
                await body(table, size)
            })
        })
    }
}

const view = (table: ScenarioTable) => table.page.locator('[data-board-view]')
const side = (table: ScenarioTable) => table.page.locator('[data-hand-side]')
const face = (table: ScenarioTable, kind: string) => table.handCard(kind).locator('button.face')
const discOver = (table: ScenarioTable) =>
    table.page.locator('[data-hand-card] :is([data-hand-pouch], [data-refused-saltpeter])')
const isFan = async (table: ScenarioTable) =>
    (await table.hand().getAttribute('data-bottom-hand')) === 'fan'

/** On a desk's carousel a side card first comes to the middle. */
async function pick(table: ScenarioTable, ...kinds: readonly string[]): Promise<void> {
    if (table.phone || (await isFan(table))) {
        await table.pickHand(...kinds)
        return
    }
    const row = table.page.locator('[data-hand-row]')
    for (const kind of kinds) {
        await focus(table, kind)
        await face(table, kind).click()
        await table.settled()
        await expect(row).toBeVisible()
    }
}

async function focus(table: ScenarioTable, kind: string): Promise<void> {
    const dots = table.page.locator('[data-hand-dots] [data-dot]')
    const order = await dots.evaluateAll((all) => all.map((dot) => dot.getAttribute('data-dot')))
    const middle = table.page.locator('[data-hand-card][data-focus]')
    const from = order.indexOf(await middle.getAttribute('data-hand-card'))
    const steps = order.indexOf(kind) - from
    for (let step = 0; step < Math.abs(steps); step += 1) {
        await middle.locator('button.face').press(steps < 0 ? 'ArrowLeft' : 'ArrowRight')
    }
    await expect(table.handCard(kind)).toHaveAttribute('data-focus', '')
    await table.handAtRest()
}

async function wholeIn(part: Locator, frame: BoundingBox): Promise<boolean> {
    const { x, y, width, height } = await boxOf(part)
    return (
        x >= frame.x - 0.5 &&
        y >= frame.y - 0.5 &&
        x + width <= frame.x + frame.width + 0.5 &&
        y + height <= frame.y + frame.height + 0.5
    )
}

async function kingDrawn(table: ScenarioTable): Promise<BoundingBox> {
    return table.king().evaluate((king) => {
        const parts = [...king.querySelectorAll('svg > circle, svg > path')].flatMap((one) => {
            const scale = one instanceof SVGGraphicsElement ? (one.getScreenCTM()?.a ?? 1) : 1
            const half = (Number(one.getAttribute('stroke-width') ?? 0) / 2) * scale
            const { left, top, right, bottom } = one.getBoundingClientRect()
            return { left, top: top - half, right, bottom: bottom + half }
        })
        const left = Math.min(...parts.map((one) => one.left))
        const top = Math.min(...parts.map((one) => one.top))
        const right = Math.max(...parts.map((one) => one.right))
        const bottom = Math.max(...parts.map((one) => one.bottom))
        return { x: left, y: top, width: right - left, height: bottom - top }
    })
}

async function meeting(table: ScenarioTable): Promise<string[]> {
    const boxes: { name: string; box: BoundingBox }[] = await cornerControls(table)
    const add = async (name: string, part: Locator) => {
        for (const one of await part.all()) {
            boxes.push({ name, box: await boxOf(one) })
        }
    }
    if ((await table.king().count()) > 0) {
        boxes.push({ name: 'the king', box: await kingDrawn(table) })
    }
    await add('a disc over a card', discOver(table))
    await add('the pouch or the sulfur', side(table).locator(':scope > *'))
    await add('the writs', table.page.locator('[data-mat]'))
    const cards = (await isFan(table)) ? '[data-hand-card]' : '[data-hand-card][data-focus]'
    const faces: { name: string; box: BoundingBox }[] = []
    for (const one of await table.page.locator(`${cards} button.face`).all()) {
        faces.push({ name: 'a card', box: await boxOf(one) })
    }
    const met: string[] = []
    boxes.forEach((one, at) => {
        for (const other of [...boxes.slice(at + 1), ...faces]) {
            // A disc stands over its own card; its neighbours' turned corners reach no higher.
            if (meets(one.box, other.box)) {
                met.push(`${one.name} meets ${other.name}`)
            }
        }
    })
    return met
}

choosing(
    'R-3.1 every card, the pouch and the sulfur stand whole in view',
    'hands-both',
    Every,
    async (table) => {
        const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
        const screen = { x: 0, y: 0, width, height }
        await expect(side(table).locator(':scope > *')).toHaveCount(2)
        for (const part of await side(table).locator(':scope > *').all()) {
            expect(await wholeIn(part, screen)).toBe(true)
        }
        await expectTargetSize(table, table.sulfur())
        if (await isFan(table)) {
            const cards = table.page.locator('[data-hand-card] button.face')
            await expect(cards).toHaveCount(11)
            for (const card of await cards.all()) {
                expect(await wholeIn(card, screen)).toBe(true)
            }
            return
        }
        const kinds = await table.page
            .locator('[data-hand-dots] [data-dot]')
            .evaluateAll((dots) => dots.map((dot) => dot.getAttribute('data-dot') ?? ''))
        expect(kinds).toHaveLength(11)
        for (const kind of kinds) {
            await focus(table, kind)
            expect(await wholeIn(face(table, kind), screen), kind).toBe(true)
            await expectPressable(table, face(table, kind))
        }
    }
)

choosing(
    'Contract, The hand: a desk fans the eleven with every name uncovered, the sulfur over the pouch right of them, all centred together',
    'hands-both',
    Fans,
    async (table, size) => {
        await expect(table.hand()).toHaveAttribute('data-bottom-hand', 'fan')
        const covered = await table.page.locator('[data-hand-card] button.face > svg').evaluateAll(
            (cards, box) =>
                cards.flatMap((card) => {
                    if (!(card instanceof SVGSVGElement)) {
                        return ['no card is drawn']
                    }
                    const matrix = card.getScreenCTM()
                    const kind = card.closest('[data-hand-card]')
                    const hidden = [0.28, 0.4, 0.5, 0.6, 0.72].filter((across) => {
                        const at = new DOMPoint(box.width * across, box.height * 0.07)
                        const { x, y } = at.matrixTransform(matrix ?? undefined)
                        return !kind?.contains(document.elementFromPoint(x, y))
                    })
                    return hidden.map(
                        (across) => `${kind?.getAttribute('data-hand-card')} at ${across}`
                    )
                }),
            CardBox
        )
        expect(covered).toEqual([])

        const row = await boxOf(table.page.locator('[data-hand-row]'))
        const first = await boxOf(face(table, 'migrate'))
        const last = await boxOf(face(table, 'guild'))
        const pouch = await boxOf(table.page.locator('[data-hand-pouch]'))
        const sulfur = await boxOf(table.sulfur())
        expect(sulfur.y + sulfur.height).toBeLessThanOrEqual(pouch.y)
        expect(sulfur.x + sulfur.width / 2).toBeCloseTo(pouch.x + pouch.width / 2, 0)
        expect(pouch.x).toBeGreaterThanOrEqual(last.x + last.width)
        const left = first.x - row.x
        const right = row.x + row.width - (pouch.x + pouch.width)
        expect(Math.abs(left - right)).toBeLessThanOrEqual(2)
        if (size === '1440 desk') {
            const width = await face(table, 'harvest').evaluate((card) => card.clientWidth)
            expect(Math.abs(width - 106)).toBeLessThanOrEqual(1)
        }
    }
)

choosing(
    "Contract, The hand: the board's view keeps its box whatever is picked, and on a fan no card moves but the one pressed",
    'hands-both',
    Every,
    async (table) => {
        const fan = await isFan(table)
        const before = await boxOf(view(table))
        const placeOf = () =>
            table.page
                .locator('[data-hand-card]')
                .evaluateAll((cards) =>
                    Object.fromEntries(
                        cards.map((card) => [
                            card.getAttribute('data-hand-card') ?? '',
                            card instanceof HTMLElement ? card.style.transform : ''
                        ])
                    )
                )
        const expectStill = async (pressed: readonly string[], from: Record<string, string>) => {
            await table.handAtRest()
            await table.boardAtRest()
            const now = await boxOf(view(table))
            for (const edge of ['x', 'y', 'width', 'height'] as const) {
                expect(Math.abs(now[edge] - before[edge]), edge).toBeLessThanOrEqual(0.5)
            }
            if (fan) {
                const moved = Object.entries(await placeOf()).filter(
                    ([kind, transform]) => transform !== from[kind]
                )
                expect(moved.map(([kind]) => kind)).toEqual(pressed)
            }
        }
        for (const kind of Four) {
            const from = await placeOf()
            await pick(table, kind)
            await expectStill([kind], from)
        }
        const four = await placeOf()
        await table.press(table.sulfur())
        await expectStill([], four)
        await table.press(table.sulfur())
        await pick(table, 'harvest')
        await expectStill(['harvest'], four)
    }
)

choosing(
    "Contract, Phone layout: upright no room is kept over the hand: the board's view is as tall as in play and ends 14 px above the middle card",
    'hands-first-saltpeter',
    Uprights,
    async (table, size) => {
        const { y, height } = await boxOf(view(table))
        expect(height).toBeCloseTo(size === '375 phone' ? 488 : 517, 0)
        const middle = await boxOf(table.page.locator('[data-hand-card][data-focus] button.face'))
        expect(middle.y - (y + height)).toBeCloseTo(14, 0)
        // The hand's row reaches over the view's foot.
        for (const button of await table.page.locator(`${ZoomRow} > button`).all()) {
            const { across, down } = await reach(button)
            const box = await boxOf(button)
            expect(across).toBeGreaterThanOrEqual(Math.floor(box.width))
            expect(down).toBeGreaterThanOrEqual(Math.floor(box.height))
        }
    }
)

choosing(
    'R-3.1, R-3.3 the king stands right over the middle of the hand, higher over a fifth card, and meets no card, disc, pouch or zoom button',
    'hands-first-saltpeter',
    Every,
    async (table, size) => {
        await pick(table, ...Four)
        await expect(table.king()).toHaveAccessibleName("Long live the king · can't be undone")
        await expect(table.page.getByText("can't be undone")).toHaveCount(0)
        await table.boardAtRest(table.king())
        expect(await meeting(table)).toEqual([])
        const alone = await boxOf(table.king())
        await pick(table, 'harvest')
        await table.handAtRest()
        await table.boardAtRest(table.king())
        expect(await meeting(table)).toEqual([])
        await expect(table.king()).toBeInViewport({ ratio: 1 })
        if (sideways(size) || size.startsWith('1024')) {
            return
        }
        const card = await boxOf(face(table, 'harvest'))
        const king = await kingDrawn(table)
        const disc = await boxOf(discOver(table))
        expect(king.x + king.width / 2).toBeCloseTo(card.x + card.width / 2, 0)
        expect(disc.y - (king.y + king.height)).toBeGreaterThanOrEqual(8)
        expect(disc.y - (king.y + king.height)).toBeLessThanOrEqual(26)
        expect(alone.width).toBeCloseTo(size.endsWith('desk') ? 130 : 100, 0)
        expect(alone.y - (await boxOf(table.king())).y).toBeGreaterThanOrEqual(disc.height)
        const { y, height } = await boxOf(view(table))
        expect(king.y).toBeLessThan(y + height)
    }
)

choosing(
    'R-3.3 a fifth card refused: a red ring, the crossed saltpeter over it, the king clear of it, then as he was',
    'hands-first-sulfur',
    [...Fans, ...Uprights],
    async (table) => {
        await pick(table, ...Four)
        await table.boardAtRest(table.king())
        const before = await boxOf(table.king())
        if (table.phone) {
            await table.bringToFocus('harvest')
        }
        // Read in the page, before the refusal's own time runs out.
        const seen = await table.page.evaluate(async () => {
            const query = (selector: string) => document.querySelector(selector)
            const card = query('[data-hand-card="harvest"] button.face')
            if (!(card instanceof HTMLElement)) {
                throw new Error('Harvest is drawn')
            }
            card.click()
            const danger = document.createElement('i')
            danger.style.color = 'var(--feudum-danger)'
            card.append(danger)
            const red = getComputedStyle(danger).color
            danger.remove()
            const frame = () => new Promise((done) => requestAnimationFrame(done))
            const frames = []
            for (let at = 0; at < 60; at += 1) {
                await frame()
                const disc = query('[data-refused-saltpeter]')?.getBoundingClientRect()
                const ribbon = query('[data-king] svg > path[stroke-width="20"]')
                if (disc && ribbon instanceof SVGGraphicsElement) {
                    const half = 10 * (ribbon.getScreenCTM()?.a ?? 1)
                    const face = card.getBoundingClientRect()
                    const { outlineStyle, outlineColor } = getComputedStyle(card)
                    frames.push({
                        ringed: outlineStyle === 'solid' && outlineColor === red,
                        overCard: face.top - disc.bottom,
                        aside: Math.abs(disc.x + disc.width / 2 - face.x - face.width / 2),
                        underKing: disc.top - ribbon.getBoundingClientRect().bottom - half
                    })
                }
            }
            return frames
        })
        // He slides up as the refusal starts, so its last frame is where he stands.
        const last = seen.at(-1)
        assertExists(last, 'The refusal draws its crossed saltpeter')
        expect(seen.every(({ ringed }) => ringed)).toBe(true)
        expect(last.overCard).toBeGreaterThanOrEqual(0)
        expect(last.aside).toBeLessThanOrEqual(8)
        expect(last.underKing).toBeGreaterThanOrEqual(0)
        await expect(table.page.locator('[data-refused-saltpeter]')).toHaveCount(0)
        await table.boardAtRest(table.king())
        expect((await boxOf(table.king())).y).toBeCloseTo(before.y, 0)
        await expect(table.handPicked()).toHaveCount(4)
    }
)

choosing(
    'R-4.4 with writs on the mat the king and the saltpeter over the fifth card meet none of them',
    'hands-writs',
    Every.filter((size) => !sideways(size)),
    async (table) => {
        await pick(table, ...Four, 'harvest')
        await table.handAtRest()
        await table.boardAtRest(table.king())
        expect(await meeting(table)).toEqual([])
        await expect(table.king()).toBeInViewport({ ratio: 1 })
    }
)

for (const [name, fixture, prepare, sent] of [
    ['nothing', 'hands-both', undefined, { cards: Drafted }],
    [
        'the sulfur',
        'hands-both',
        (table: ScenarioTable) => table.press(table.sulfur()),
        { cards: Drafted, pouchGood: 'sulfur' }
    ],
    [
        'the saltpeter',
        'hands-both',
        (table: ScenarioTable) => pick(table, 'harvest'),
        { cards: [...Drafted, 'harvest'], pouchGood: 'saltpeter' }
    ]
] as const) {
    choosing(
        `R-3.1, R-3.3 one press on the king finalises the hand with ${name} on the pouch`,
        fixture,
        ['1440 desk', '375 phone', '812 sideways'],
        async (table) => {
            await pick(table, ...Four)
            await prepare?.(table)
            const actions = () => table.page.evaluate(() => window.feudumFixture.host.actions)
            const before = (await actions()).length
            await table.press(table.king())
            await expect(table.hand()).toHaveAttribute('data-hand-mode', 'set')
            const mine = (await actions()).slice(before).filter(({ source }) => source === 'user')
            expect(mine).toHaveLength(1)
            const [finalise] = mine
            assert(isFinaliseHand(finalise), 'The king sends the hand')
            expect(finalise.cards.toSorted()).toEqual(sent.cards.toSorted())
            expect(finalise.pouchGood).toBe('pouchGood' in sent ? sent.pouchGood : undefined)
        }
    )
}

choosing(
    'R-3.1-H1 another seat sees nothing of what is picked or on the pouch',
    'hands-both',
    ['1440 desk', '375 phone'],
    async (table) => {
        await pick(table, ...Four)
        await table.press(table.sulfur())
        await expect(table.handPicked()).toHaveCount(4)
        await table.showSeat('p2')
        await expect(table.handPicked()).toHaveCount(0)
        await expect(table.king()).toHaveCount(0)
        await expect(table.page.locator('[data-pouch-disc="sulfur"]')).toHaveCount(0)
        const drafter = await table.seatPanel('p1')
        await expect(drafter.locator('[data-pouch-good]')).toHaveCount(0)
        await expect(drafter.locator('[data-hand-backs="4"]')).toHaveCount(0)
    }
)

choosing(
    'Contract, Card preview: a card of the hand is read beside its rules, and a press on it puts it back and picks nothing',
    'hands-both',
    ['1440 desk', '375 phone', '812 sideways'],
    async (table) => {
        await table.press(table.page.locator('[data-hand-card] [data-enlarge]').first())
        const layer = table.page.locator('[data-table-layer="enlarged"]')
        await expect(layer).toBeVisible()
        await expect(layer.locator('[data-rules-note]')).toBeVisible()
        await table.press(layer.locator('[data-enlarged]'))
        await expect(layer).toHaveCount(0)
        await expect(table.handPicked()).toHaveCount(0)
    }
)
