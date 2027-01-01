import { expect } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { holds } from '../src/lib/model/boxes.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { chipSizeOn, meets, shapeOf } from './pressable.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'

const Widths = [
    'desk',
    'phone',
    'upright',
    'sideways',
    'narrow'
] as const satisfies readonly Width[]

const Desert1 = 'space:space.desert.1'
const Forest1 = 'space:space.forest.1'
const Forest3 = 'space:space.forest.3'
const Badlands1 = 'space:space.badlands.1'

/** A finger's 44 px, but for what rounding a pixel takes. */
const Finger = 43.5

interface Press {
    readonly name: string
    readonly tall: number
    readonly chip: boolean
    readonly under?: string
}

interface Drawn {
    readonly rings: Readonly<Record<string, BoundingBox>>
    readonly chips: Readonly<Record<string, BoundingBox>>
    readonly crosses: Readonly<Record<string, BoundingBox>>
    readonly presses: readonly Press[]
    readonly view: BoundingBox
}

/** Read in one look, so nothing moves between two of them. */
async function drawnNow(table: ScenarioTable): Promise<Drawn> {
    await table.boardAtRest(table.lit())
    return table.page.locator('[data-board-surface]').evaluate((surface) => {
        const boxOf = (shape: Element) => {
            const { x, y, width, height } = shape.getBoundingClientRect()
            return { x, y, width, height }
        }
        const view = surface.ownerDocument.querySelector('[data-board-view]')
        if (!view) {
            throw new Error('the table shows the board view')
        }
        const targetOf = (shape: Element) => {
            const holder = shape.closest('[data-chip-of], [data-pick]')
            return holder?.getAttribute('data-chip-of') ?? holder?.getAttribute('data-pick') ?? ''
        }
        const named = (selector: string, shape: string) =>
            Object.fromEntries(
                [...surface.querySelectorAll(selector)].flatMap((one) => {
                    const drawn = one.querySelector(shape)
                    return drawn ? [[targetOf(one), boxOf(drawn)]] : []
                })
            )
        const presses = [
            ...surface.querySelectorAll(
                '[data-chip-press], [data-decline] [role="button"], [data-pick-role="lit"] > [role="button"]'
            )
        ].map((press) => {
            const { x, y, width, height } = press.getBoundingClientRect()
            const top = surface.ownerDocument.elementFromPoint(x + width / 2, y + height / 2)
            const itself =
                top !== null &&
                (press.contains(top) ||
                    top.contains(press) ||
                    (press.hasAttribute('data-chip-press') &&
                        press.closest('[data-chip]')?.contains(top) === true))
            return {
                name: `${targetOf(press)} ${press.getAttribute('aria-label') ?? 'chip'}`,
                tall: height,
                chip: press.closest('[data-chip-of], [data-chip]') !== null,
                ...(itself ? {} : { under: top?.outerHTML.slice(0, 80) ?? 'nothing' })
            }
        })
        return {
            rings: named('[data-pick][data-pick-role="lit"]', ':scope > rect'),
            chips: named('[data-chip]', 'rect'),
            crosses: named('[data-decline]', 'circle'),
            presses,
            view: boxOf(view)
        }
    })
}

const gapOf = (a: BoundingBox, b: BoundingBox) =>
    Math.hypot(
        Math.max(0, a.x - b.x - b.width, b.x - a.x - a.width),
        Math.max(0, a.y - b.y - b.height, b.y - a.y - a.height)
    )

/** The chip's rim and a pixel's rounding with it. */
const PopupGap = 10

const spaceOf = (target: string) => target.split(':')[1]

/** Chips of one space's pilfers share its goods. */
async function expectByTheirOwn(table: ScenarioTable, targets: readonly string[]): Promise<void> {
    const { rings, chips, crosses, presses, view } = await drawnNow(table)
    expect(Object.keys(chips).toSorted()).toEqual([...targets].toSorted())
    expect(Object.keys(crosses).toSorted()).toEqual([...targets].toSorted())
    expect(Object.keys(rings)).toEqual(expect.arrayContaining([...targets]))

    const pilfers = targets.every((target) => target.startsWith('pilfer:'))
    const isOwn = (target: string, ring: string) =>
        ring === target || (pilfers && spaceOf(ring) === spaceOf(target))
    const wrong: string[] = []
    for (const target of targets) {
        const nearest = (own: boolean) =>
            Math.min(
                ...Object.entries(rings)
                    .filter(([ring]) => isOwn(target, ring) === own)
                    .map(([, ring]) => gapOf(chips[target], ring))
            )
        if (nearest(true) >= nearest(false)) {
            wrong.push(`${target}'s chip is nearer another: ${nearest(true)} ${nearest(false)}`)
        }
    }
    const zoomRow = await table.page.locator(ZoomRow).boundingBox()
    const controls = zoomRow ? { 'zoom row': zoomRow } : {}
    const drawn = [
        ...Object.entries(chips).map(([target, box]) => ({ name: `chip ${target}`, box })),
        ...Object.entries(crosses).map(([target, box]) => ({ name: `cross ${target}`, box }))
    ]
    const others = [
        ...drawn,
        ...Object.entries({ ...rings, ...controls }).map(([name, box]) => ({ name, box }))
    ]
    for (const [index, { name, box }] of drawn.entries()) {
        const over = others.slice(index + 1).filter((other) => meets(box, other.box))
        wrong.push(...over.map((other) => `${name} over ${other.name}`))
        const whole =
            box.x >= view.x - 0.5 &&
            box.y >= view.y - 0.5 &&
            box.x + box.width <= view.x + view.width + 0.5 &&
            box.y + box.height <= view.y + view.height + 0.5
        if (!whole) {
            wrong.push(`${name} outside the view: ${JSON.stringify({ box, view })}`)
        }
    }
    expect(wrong).toEqual([])

    expect(presses.length).toBeGreaterThanOrEqual(2 * targets.length)
    expect(presses.filter(({ under }) => under)).toEqual([])
    if (chipSizeOn(table).chip > 30) {
        expect(presses.filter(({ chip, tall }) => chip && tall < Finger)).toEqual([])
    }
}

async function numbersHidden(table: ScenarioTable): Promise<string[]> {
    const { chips, crosses } = await drawnNow(table)
    const numbers = await table.page
        .locator('[data-board-surface] [data-trail] > text')
        .evaluateAll((texts) =>
            texts.map((text) => {
                const { x, y, width, height } = text.getBoundingClientRect()
                return { step: text.textContent, box: { x, y, width, height } }
            })
        )
    expect(numbers.length).toBeGreaterThan(1)
    const drawn = [...Object.values(chips), ...Object.values(crosses)]
    return numbers
        .filter(({ box }) => drawn.some((one) => meets(one, box)))
        .map(({ step }) => step ?? '')
}

const goodsAt = (space: string, ...goods: readonly string[]) =>
    goods.map((good) => `pilfer:${space}:space:${good}`)
const monks = ['pawn:p1:2', 'pawn:p1:3']

async function stepOn(table: ScenarioTable, ...presses: readonly string[]): Promise<void> {
    await table.playCard('Move')
    for (const press of presses) {
        await table.pressPick(press)
    }
}

const endSteps = (table: ScenarioTable) => table.press(table.page.locator('[data-played-done]'))

scenario(
    'S30 R-3.7.4 Three goods are lit where they lie, their chips in one column by them',
    'move-pilfers',
    async (table) => {
        await stepOn(table, Desert1)
        const pilfers = goodsAt('space.desert.1', 'iron', 'wood', 'food')
        await expectByTheirOwn(table, pilfers)
        const { chips, rings } = await drawnNow(table)
        const across = pilfers.map((target) => Math.round(chips[target].x + chips[target].width))
        expect(new Set(across).size).toBe(1)
        const tops = pilfers.map((target) => chips[target].y)
        expect(tops).toEqual(tops.toSorted((a, b) => a - b))
        const lefts = pilfers.map((target) => rings[target].x)
        expect(lefts).toEqual(lefts.toSorted((a, b) => a - b))
    },
    Widths
)

async function standsWhole(table: ScenarioTable) {
    const { rings, chips, crosses, view } = await drawnNow(table)
    const zoomRow = await table.page.locator(ZoomRow).boundingBox()
    const stands = (box: BoundingBox) =>
        box.x >= view.x - 0.5 &&
        box.y >= view.y - 0.5 &&
        box.x + box.width <= view.x + view.width + 0.5 &&
        box.y + box.height <= view.y + view.height + 0.5 &&
        !(zoomRow && meets(box, zoomRow))
    return {
        goods: Object.keys(rings).filter((target) => stands(rings[target])),
        chips: Object.keys(chips).filter(
            (target) => stands(chips[target]) && stands(crosses[target])
        )
    }
}

async function slideToChip(table: ScenarioTable, target: string): Promise<void> {
    for (let slide = 0; slide < 4; slide += 1) {
        const { chips, view } = await drawnNow(table)
        const chip = chips[target]
        const short = view.y + view.height / 2 - (chip.y + chip.height / 2)
        // A shorter slide than this is a tap, and would press what is under it.
        if (Math.abs(short) < 24) {
            return
        }
        const most = view.height - 60
        await table.touchPan(0, Math.max(-most, Math.min(most, short)))
    }
}

for (const [fixture, goods, tile] of [
    ['move-pilfers-four', ['saltpeter', 'iron', 'wood', 'food'], []],
    [
        'move-pilfers-six',
        ['saltpeter', 'sulfur', 'iron', 'wood', 'food'],
        ['pilfer:space.desert.1:landscape:targets']
    ]
] as const) {
    scenario(
        `S30 R-3.7.4 ${fixture}: more chips than the view is tall for rest with their goods, each of the others is a slide away, and the lowest takes its press there`,
        fixture,
        async (table) => {
            await stepOn(table, Desert1)
            const pilfers = [...tile, ...goodsAt('space.desert.1', ...goods)]
            const atRest = await standsWhole(table)
            expect(atRest.goods).toEqual(expect.arrayContaining(pilfers))
            expect(atRest.chips.length).toBeGreaterThan(0)
            const cut = pilfers.filter((target) => !atRest.chips.includes(target))
            expect(cut.length).toBeGreaterThan(0)
            await expect(table.page.locator('[data-edge-glow]').first()).toBeVisible()

            for (const target of cut) {
                await slideToChip(table, target)
                expect((await standsWhole(table)).chips).toContain(target)
            }
            // The lowest: at the narrower view it rested partly behind the zoom row. A sulfur's
            // press asks about the barrel first, so it isn't the one pressed.
            const { chips } = await drawnNow(table)
            const [lowest] = cut
                .filter((target) => !target.endsWith(':sulfur'))
                .toSorted((a, b) => chips[b].y - chips[a].y)
            await slideToChip(table, lowest)
            const moves = () =>
                table.page.evaluate(
                    () =>
                        window.feudumFixture.host.actions.filter(({ type }) => type === 'Move')
                            .length
                )
            const before = await moves()
            await table.press(table.page.locator(`[data-chip-of="${lowest}"] [data-chip-press]`))
            await expect.poll(moves).toBe(before + 1)
        },
        ['sideways', 'narrow']
    )
}

scenario(
    'S30 R-3.7.4 A pilfer turned down takes its ring with it; the good itself can be pressed',
    'move-pilfers',
    async (table) => {
        await stepOn(table, Desert1)
        const [iron, wood, food] = goodsAt('space.desert.1', 'iron', 'wood', 'food')
        await table.press(
            table.page.locator(`[data-chip-of="${iron}"] [data-decline] [role="button"]`)
        )
        await expect(table.pick(iron)).toHaveCount(0)
        await expectByTheirOwn(table, [wood, food])
        const held = await table.goodsHeld('p1', 'food')
        await table.press(table.pick(food).locator(':scope > [role="button"]'))
        await table.settled()
        expect(await table.goodsHeld('p1', 'food')).toBe(held + 1)
    },
    Widths
)

scenario(
    'S30 R-4.10.2 A lone sulfur is lit where it lies, its chip by it',
    'move-sulfur-pilfer',
    async (table) => {
        await stepOn(table, Desert1)
        await expectByTheirOwn(table, goodsAt('space.desert.1', 'sulfur'))
    },
    Widths
)

async function byGodspeed(table: ScenarioTable): Promise<void> {
    await stepOn(table, 'pawn:p1:2', Desert1, 'pawn:p1:3', Forest1)
    await endSteps(table)
    await table.pressPick('pawn:p1:1')
    await table.pressPick(Forest3)
}

const toTheDesert = (table: ScenarioTable) => stepOn(table, Desert1)

for (const { among, fixture, walk, space, isUnderItsGood = false } of [
    { among: 'alone', fixture: 'move-sulfur-pilfer', walk: toTheDesert, space: 'space.desert.1' },
    {
        among: 'between two other goods',
        fixture: 'move-sulfur-among',
        walk: toTheDesert,
        space: 'space.desert.1'
    },
    {
        among: 'in the tallest column',
        fixture: 'move-pilfers-six',
        walk: toTheDesert,
        space: 'space.desert.1'
    },
    {
        among: 'after Godspeed',
        fixture: 'move-godspeed-sulfur',
        walk: byGodspeed,
        space: 'space.forest.3',
        isUnderItsGood: true
    }
]) {
    scenario(
        `S30 R-4.10.2 A sulfur ${among}: the other pilfers close as it asks, and its popup stands by its chip: right of it, under it, or held sideways over it where its good leaves the room`,
        fixture,
        async (table) => {
            await walk(table)
            const offered = Object.keys(await table.litChips())
            const [sulfur] = goodsAt(space, 'sulfur')
            await table.pressPick(sulfur)
            await table.boardAtRest(table.popup())
            const popup = await boxOf(table.popup().locator('[data-popup-panel]'))
            const chip = await boxOf(table.chip(sulfur).locator('rect').first())
            const good = await boxOf(table.pick(sulfur).locator('rect').first())
            const zoomRow = await boxOf(table.page.locator(ZoomRow))
            const { chips, view } = await drawnNow(table)
            expect(Object.keys(chips)).toEqual([sulfur])
            for (const [name, other] of Object.entries({ good, chip, zoomRow })) {
                expect(meets(popup, other), name).toBe(false)
            }
            expect(gapOf(popup, chip)).toBeLessThanOrEqual(PopupGap)
            expect(holds(view, popup), JSON.stringify({ view, popup })).toBe(true)
            const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
            if (!table.phone) {
                expect(popup.x).toBeGreaterThanOrEqual(chip.x + chip.width)
            } else if (height > width) {
                expect(popup.y).toBeGreaterThanOrEqual(chip.y + chip.height)
            } else if (!isUnderItsGood) {
                expect(popup.y + popup.height).toBeLessThanOrEqual(chip.y)
            }
            await table.press(table.undo())
            expect(Object.keys(await table.litChips()).toSorted()).toEqual(offered.toSorted())
        },
        Widths
    )
}

scenario(
    'S30 R-3.7.4 Allowance spent: the one good is lit where it lies, its chip by it',
    'move-last-step-farmer',
    async (table) => {
        await stepOn(table, Badlands1)
        await expectByTheirOwn(table, goodsAt('space.badlands.1', 'food'))
    },
    Widths
)

scenario(
    'S29 R-3.7.3 R-3.7.4 Godspeed’s chip by its monk, then each good and tile lit with its chip by it',
    'move-godspeed',
    async (table) => {
        await stepOn(table, 'pawn:p1:2', Desert1, 'pawn:p1:3', Forest1)
        await endSteps(table)
        await expectByTheirOwn(table, ['pawn:p1:1'])
        await table.pressPick('pawn:p1:1')
        await table.pressPick(Forest3)
        const pilfers = Object.keys(await table.litChips())
        expect(pilfers).toContain('pilfer:space.forest.3:landscape:targets')
        const countsOver = await table
            .pick('pilfer:space.forest.3:landscape:targets')
            .evaluate((ring) => {
                const map = ring instanceof SVGElement ? ring.ownerSVGElement : undefined
                const lit = ring.getBoundingClientRect()
                return [...(map?.querySelectorAll('[aria-label^="count "]') ?? [])]
                    .filter((count) => {
                        const { x, y, width, height } = count.getBoundingClientRect()
                        return (
                            x < lit.right &&
                            lit.x < x + width &&
                            y < lit.bottom &&
                            lit.y < y + height
                        )
                    })
                    .map(
                        (count) =>
                            (ring.compareDocumentPosition(count) &
                                Node.DOCUMENT_POSITION_FOLLOWING) >
                            0
                    )
            })
        expect(countsOver).toEqual([true])
        expect(new Set(pilfers.map(spaceOf)).size).toBeGreaterThan(1)
        await expectByTheirOwn(table, pilfers)
        expect(await numbersHidden(table)).toEqual([])
    },
    Widths
)

scenario(
    'S29 R-3.7.3 Godspeed is the word alone by each monk; the pressed monk’s goes, no space says it, and Undo brings it back',
    'move-two-monks',
    async (table) => {
        // Held sideways the two stand further apart than the view is tall.
        const view = table.page.viewportSize()
        const inOneView = !table.phone || (view !== null && view.width < view.height)
        await stepOn(table, 'pawn:p1:1', Desert1)
        await endSteps(table)
        for (const monk of monks) {
            await expect(table.chip(monk)).toHaveAttribute('aria-label', 'Godspeed')
            await expect(table.chip(monk)).toHaveText('Godspeed')
            await expect(table.chip(monk).locator('svg, image')).toHaveCount(0)
        }
        await (inOneView ? expectByTheirOwn(table, monks) : table.boardAtRest())

        const surface = table.page.locator('[data-board-surface]')
        await table.pressPick(monks[0])
        await expect(table.pick(monks[0])).toHaveAttribute('data-pick-role', 'picked')
        await expect(table.pick(Forest3)).toHaveAttribute('data-pick-role', 'lit')
        await expect(table.chip(monks[0])).toHaveCount(0)
        await expect(surface.locator(`[data-chip-of="${monks[0]}"]`)).toHaveCount(0)
        await expect(table.chip(monks[1])).toHaveText('Godspeed')
        await expect(surface.locator('[data-chip]')).toHaveCount(1)

        await table.press(table.undo())
        await expect(table.chip(monks[0])).toHaveText('Godspeed')
        await (inOneView ? expectByTheirOwn(table, monks) : table.boardAtRest())
    },
    Widths
)

scenario(
    'S28 R-4.2.4 A held pawn’s chip shows the monster that holds it and a lock, and is named for it',
    'move-pinned',
    async (table) => {
        await table.playCard('Move')
        const held = table.chip('pawn:p1:1')
        await expect(held).toHaveAttribute('aria-label', 'Held by the Behemoth')
        await expect(held.locator('[data-chip-lock]')).toHaveCount(1)
        await expect(held.locator('[aria-label="behemoth"]')).toHaveCount(1)
        await expect(held.locator('text')).toHaveCount(0)
        await expect(table.page.getByText('pinned')).toHaveCount(0)
        const shape = held.locator(':scope > rect')
        await expect(shape).toHaveAttribute('stroke', 'var(--feudum-text-muted)')
        if (table.phone) {
            await table.boardAtRest()
            expect((await shapeOf(shape)).height).toBeCloseTo(30, 0)
        }
    },
    Widths
)

for (const fixture of ['move-none', 'move-none-off-map']) {
    scenario(
        `S28 R-3.7 R-3.2 ${fixture}: with nothing of the seat’s that can move the map is dark, and Forfeit alone is lit`,
        fixture,
        async (table) => {
            const actions = () =>
                table.page.evaluate(() => window.feudumFixture.host.actions.length)
            const before = await actions()
            await table.playCard('Move')
            await expect(table.forfeit()).toBeVisible()
            expect(await table.mapDims()).toBe(true)
            await expect(table.lit()).toHaveCount(0)
            await expect(table.panel().locator('[data-refusal-line]')).toHaveCount(0)
            await expect(table.spokenLine()).toHaveText('Nothing of yours can move.')
            await expect(table.cardSend()).toHaveCount(0)
            await expect(table.page.locator('[data-played-done]')).toHaveCount(0)

            const held = fixture === 'move-none' ? 1 : 0
            await expect(table.page.locator('[data-board-surface] [data-chip]')).toHaveCount(held)
            if (held > 0) {
                await expect(table.chip('pawn:p1:1')).toHaveAttribute(
                    'aria-label',
                    'Held by the Behemoth'
                )
                await table.press(table.pick('pawn:p1:1').locator('[data-refuse-press]'))
                await expect(table.pick('pawn:p1:1').locator('[data-pick-refused]')).toHaveCount(1)
            }
            expect(await actions()).toBe(before)
            await table.press(table.forfeit())
            await expect.poll(actions).toBeGreaterThan(before)
        },
        Widths
    )
}

async function piecesDark(table: ScenarioTable, staged: readonly string[]) {
    await table.boardAtRest(table.lit())
    const pieces = await table.page.locator('[data-board-surface]').evaluate((surface) =>
        [...surface.querySelectorAll('[data-world^="pawn:"], [data-world^="monster:"]')].map(
            (piece) => ({
                name: piece.getAttribute('data-world') ?? '',
                dark: piece.querySelector('[data-dim-veil="piece"]') !== null
            })
        )
    )
    return {
        staged: staged.map((name) => pieces.find((piece) => piece.name === name)?.dark),
        rest: pieces.filter(({ name }) => !staged.includes(name)).map(({ dark }) => dark)
    }
}

const PhonesAndDesk = ['desk', 'phone', 'sideways', 'narrow'] as const satisfies readonly Width[]

scenario(
    'S30 R-3.7.4 The pawn that may pilfer stays bright on the dark map, with no ring of its own',
    'move-last-step-farmer',
    async (table) => {
        await stepOn(table, Badlands1)
        await expect(table.pick('pilfer:space.badlands.1:space:food')).toBeVisible()
        const { staged, rest } = await piecesDark(table, ['pawn:p1:1'])
        expect(staged).toEqual([false])
        expect(rest).toContain(true)
        expect(rest).not.toContain(false)
        await expect(table.pick('pawn:p1:1')).not.toHaveAttribute('data-pick-role', /lit|picked/)
    },
    PhonesAndDesk
)

scenario(
    'S30 R-3.7.4 Both pawns that moved stay bright while one may pilfer; the piece that stayed is dark',
    'move-trail',
    async (table) => {
        await stepOn(table, 'pawn:p1:1', Desert1, 'pawn:p1:2', 'space:space.forest.2')
        await endSteps(table)
        await expect(table.page.locator('[data-pick^="pilfer:"]').first()).toBeVisible()
        const { staged, rest } = await piecesDark(table, ['pawn:p1:1', 'pawn:p1:2'])
        expect(staged).toEqual([false, false])
        expect(rest).toContain(true)
        expect(rest).not.toContain(false)
    },
    PhonesAndDesk
)
