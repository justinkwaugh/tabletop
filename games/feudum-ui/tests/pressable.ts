import { expect, type Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { boxOf, reach, Target } from './helpers.js'
import { ZoomRow } from './locators.js'
import { drawnWith, mapPlace, unmarkedTargets } from './mapPlace.js'
import type { ScenarioTable } from './scenarioTable.js'

export const EveryWidth = ['desk', 'laptop', 'tablet', 'phone', 'sideways'] as const

const ChipSizes = {
    desk: { chip: 30, cross: 26, gap: 7 },
    phone: { chip: 44, cross: 39, gap: 10 }
} as const

const PlateTarget = 32

/** A tablet keeps a desk's, though it is touched. */
export function chipSizeOn({ page }: ScenarioTable) {
    const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
    return ChipSizes[Math.min(width, height) < 500 ? 'phone' : 'desk']
}

/** Its rim's outer half left out: a size is the shape's own. */
export async function shapeOf(shape: Locator): Promise<BoundingBox> {
    return shape.evaluate((drawn) => {
        const { x, y, width, height } = drawn.getBoundingClientRect()
        return { x, y, width, height }
    })
}

export async function expectPressable(table: ScenarioTable, targets: Locator): Promise<void> {
    // A box read while the view moves is where no hand meets it.
    await table.boardAtRest(targets)
    const covered: string[] = []
    for (const target of await targets.all()) {
        // A hand pans to a pick on the map only where its middle, which it presses, is out of
        // reach.
        const isOnBoard = await target.evaluate(
            (element) => element.closest('[data-board-surface]') !== null
        )
        if (isOnBoard && ((await table.isHeldSideways()) || (await table.isPastView(target)))) {
            await table.panTo(target)
        }
        await expect(target).toBeInViewport()
        const hit = await target.evaluate((element) => {
            const box = element.getBoundingClientRect()
            const top = element.ownerDocument.elementFromPoint(
                box.left + box.width / 2,
                box.top + box.height / 2
            )
            if (top === null || element.contains(top) || top.contains(element)) {
                return undefined
            }
            const named = (one: Element) =>
                [
                    one.tagName,
                    ...one.getAttributeNames().filter((name) => name.startsWith('data-'))
                ].join(' ')
            let holder: Element | null = top
            while (holder && !holder.getAttributeNames().some((name) => name.startsWith('data-'))) {
                holder = holder.parentElement
            }
            const over = holder && holder !== top ? ` in ${named(holder)}` : ''
            return `${element.getAttribute('aria-label') ?? named(element)} under ${named(top)}${over}`
        })
        if (hit !== undefined) {
            covered.push(hit)
        }
    }
    expect(covered).toEqual([])
}

/** Measured as presses land: from its centre out, as far as a press still meets it. */
export async function expectTargetSize(table: ScenarioTable, targets: Locator): Promise<void> {
    const short: string[] = []
    const all = await targets.all()
    expect(all.length).toBeGreaterThan(0)
    for (const target of all) {
        if (await target.evaluate((element) => element.closest('[data-board-surface]') !== null)) {
            await table.panTo(target)
        }
        const { across, down } = await reach(target)
        if (across < Target || down < Target) {
            const name = await target.evaluate(
                (element) =>
                    element.getAttribute('aria-label') ??
                    element.closest('[aria-label]')?.getAttribute('aria-label') ??
                    element.tagName
            )
            short.push(`${name}: ${across} x ${down}`)
        }
    }
    expect(short).toEqual([])
}

export async function expectPlateTargets(table: ScenarioTable, targets: Locator): Promise<void> {
    const least = chipSizeOn(table) === ChipSizes.phone ? Target : PlateTarget
    const all = await targets.all()
    expect(all.length).toBeGreaterThan(0)
    for (const target of all) {
        const { across, down } = await reach(target)
        expect(Math.min(across, down)).toBeGreaterThanOrEqual(least)
    }
}

/** Two boxes meet when they share more than half a pixel each way. */
export const meets = (a: BoundingBox, b: BoundingBox): boolean =>
    a.x + 0.5 < b.x + b.width &&
    b.x + 0.5 < a.x + a.width &&
    a.y + 0.5 < b.y + b.height &&
    b.y + 0.5 < a.y + a.height

const nameOf = (part: Locator) =>
    part.evaluate(
        (element) =>
            element.getAttribute('aria-label') ??
            [
                element.tagName,
                ...element.getAttributeNames().filter((name) => name.startsWith('data-'))
            ].join(' ')
    )

const zoomRow = (table: ScenarioTable): Locator => table.page.locator(ZoomRow)

/** docs/game-ui-layout.md: the zoom row. */
export async function cornerControls(
    table: ScenarioTable
): Promise<{ name: string; box: BoundingBox }[]> {
    const controls: { name: string; box: BoundingBox }[] = []
    for (const row of await zoomRow(table).all()) {
        controls.push({ name: 'the zoom row', box: await boxOf(row) })
    }
    expect(controls.length).toBeGreaterThan(0)
    return controls
}

/** An upright phone's grown boards pass the view's foot and stand over the zoom row. */
async function overhangs(part: Locator): Promise<boolean> {
    return part.evaluate((element) => {
        const layer = element.closest('[data-guild-pick-layer]')
        return layer !== null && layer.closest('[data-board-view]') === null
    })
}

/** The view's width can be fractional where the table it shows is not. */
const InViewSlack = 1

export async function expectGuildsInReach(table: ScenarioTable, boards: Locator): Promise<void> {
    await table.boardAtRest(boards)
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const all = await boards.all()
    expect(all.length).toBeGreaterThan(0)
    for (const board of all) {
        // Its lit ring stands a little past the board itself.
        const { x, width } = await boxOf(board.locator('[role="button"]'))
        expect(x).toBeGreaterThanOrEqual(view.x - InViewSlack)
        expect(x + width).toBeLessThanOrEqual(view.x + view.width + InViewSlack)
        await expect(board.locator('[role="button"]')).toBeInViewport({ ratio: 0.99 })
    }
}

/** In px. */
export const OuterEdge = 36

/** An upright phone's grown board is as wide as the view, so Undo shows the others again. */
export async function expectLitBesideGrown(table: ScenarioTable): Promise<void> {
    const { width, height } = table.page.viewportSize() ?? { width: 0, height: 0 }
    if (width >= height || width >= 768) {
        await expectPressable(table, table.lit())
        return
    }
    await expectPressable(table, table.undo())
}

export async function expectFramed(table: ScenarioTable, parts: readonly Locator[]): Promise<void> {
    await table.boardAtRest(...parts)
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const controls = await cornerControls(table)
    const wrong: string[] = []
    for (const part of parts) {
        const all = await part.all()
        if (all.length === 0) {
            wrong.push(`${part.toString()} is not drawn`)
        }
        for (const one of all) {
            const box = await boxOf(one)
            const over = await overhangs(one)
            const within = over ? await boxOf(table.page.locator('[data-game-stack]')) : view
            const foot = within.y + within.height
            const whole =
                box.x >= view.x - InViewSlack &&
                box.y >= view.y - InViewSlack &&
                box.x + box.width <= view.x + view.width + InViewSlack &&
                box.y + box.height <= foot + InViewSlack
            if (!whole) {
                const at = [box.x, box.y, box.x + box.width, box.y + box.height]
                const frame = [view.x, view.y, view.x + view.width, foot]
                const round = (edges: number[]) => edges.map((edge) => edge.toFixed(1)).join(' ')
                wrong.push(`${await nameOf(one)} outside the view: ${round(at)} in ${round(frame)}`)
            }
            const near = over ? [] : controls
            for (const { name } of near.filter((control) => meets(box, control.box))) {
                wrong.push(`${await nameOf(one)} under ${name}`)
            }
        }
    }
    expect(wrong).toEqual([])
}

/**
 * Another lit target may stand under a phone's zoom row, a pan away; what is picked and an open
 * popup's space may not.
 */
export async function expectLitFramed(
    table: ScenarioTable,
    parts: readonly Locator[]
): Promise<void> {
    const { scale, rest } = await mapPlace(table)
    expect(Math.abs(scale / rest - 1), 'the table against its rest').toBeLessThan(0.005)
    if (await pickFits(table, parts)) {
        await expectFramed(table, parts)
        return
    }
    expect(await unmarkedTargets(table)).toEqual([])
    const { page } = table
    const anchors = await table
        .popup()
        .evaluateAll((all) => all.map((one) => one.getAttribute('data-board-popup') ?? ''))
    const kept = [
        ...(await page
            .locator('[data-board-surface] [data-pick-role="picked"] > rect:first-child')
            .all()),
        ...anchors.map((anchor) => table.pick(anchor).locator(':scope > rect').first())
    ]
    const controls = await cornerControls(table)
    const under: string[] = []
    for (const one of kept) {
        const box = await boxOf(one)
        for (const { name } of controls.filter((control) => meets(box, control.box))) {
            under.push(`${await nameOf(one.locator('..'))} under ${name}`)
        }
    }
    expect(under).toEqual([])
}

/** In px. */
const FrameInside = 12

const isOfALitTarget = (part: Locator): Promise<boolean> =>
    part.evaluate((drawn) => {
        if (drawn.closest('[data-pick-role="lit"]')) {
            return true
        }
        const chipOf = drawn.closest('[data-chip-of]')?.getAttribute('data-chip-of')
        const preview = drawn.closest('[data-marker-preview]')?.getAttribute('data-marker-preview')
        const target = chipOf ?? (preview ? `space:${preview}` : undefined)
        return (
            target !== undefined &&
            document.querySelector(`[data-pick="${target}"][data-pick-role="lit"]`) !== null
        )
    })

export async function fitTheView(
    table: ScenarioTable,
    boxes: readonly BoundingBox[]
): Promise<boolean> {
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const span = (from: 'x' | 'y', size: 'width' | 'height') =>
        Math.max(...boxes.map((box) => box[from] + box[size])) -
        Math.min(...boxes.map((box) => box[from]))
    const row = await boxOf(table.page.locator(ZoomRow))
    const [across, down] = [span('x', 'width'), span('y', 'height')]
    const width = view.width - 2 * FrameInside
    const height = view.height - 2 * FrameInside
    return (
        (across <= width && down <= height - row.height) ||
        (across <= width - row.width && down <= height)
    )
}

export async function pickFits(table: ScenarioTable, parts: readonly Locator[]): Promise<boolean> {
    if (!table.phone) {
        return true
    }
    const drawn = (await Promise.all(parts.map((part) => part.all()))).flat()
    const lit = await Promise.all(
        (await table.lit().all()).map((target) => drawnWith(table, target))
    )
    return fitTheView(table, [...(await Promise.all(drawn.map(boxOf))), ...lit.flat()])
}

/**
 * On a phone the lit targets of a pick larger than the view are in view or marked by the glow on
 * their side of it.
 */
export async function expectFramedOrMarked(
    table: ScenarioTable,
    parts: readonly Locator[]
): Promise<void> {
    await table.boardAtRest(...parts)
    if (!(await pickFits(table, parts))) {
        const drawn = (await Promise.all(parts.map((part) => part.all()))).flat()
        const ofLit = await Promise.all(drawn.map(isOfALitTarget))
        expect(drawn.length).toBeGreaterThan(0)
        await expectFramed(
            table,
            drawn.filter((_, index) => !ofLit[index])
        )
    }
    await expectLitFramed(table, parts)
}
