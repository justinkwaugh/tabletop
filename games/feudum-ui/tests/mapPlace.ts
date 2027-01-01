import type { Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { boxOf } from './helpers.js'
import type { ScenarioTable } from './scenarioTable.js'

const TableArea = { width: 2388, height: 841 } as const
const ZoomRowBand = 128
const CoverBelow = 0.2
export const SidewaysScale = 0.5036

/** Worked out apart from the code under test. */
export function restScaleIn(width: number, height: number, hold: string | null): number {
    if (hold !== 'upright' && hold !== 'sideways') {
        return Math.min(height / TableArea.height, 1)
    }
    const across = width / TableArea.width
    if (hold === 'sideways') {
        return Math.min(Math.max(SidewaysScale, across), 1)
    }
    const down = height / (TableArea.height + ZoomRowBand)
    const whole = Math.min(across, down, 1)
    return whole >= CoverBelow ? whole : Math.min(Math.max(across, down), 1)
}

export const ZoomRowRoom = 44

/**
 * Worked out apart from the code under test: in the room the hand leaves, all but the zoom row's.
 */
export function downInTheView(y: number, tableWidth: number, viewHeight: number): number {
    return Math.max(y, viewHeight - ZoomRowRoom - (tableWidth * TableArea.height) / TableArea.width)
}

export interface MapPlace {
    readonly view: BoundingBox
    readonly table: BoundingBox
    readonly scale: number
    readonly rest: number
}

export async function mapPlace(table: ScenarioTable): Promise<MapPlace> {
    await table.boardAtRest()
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const drawn = await boxOf(table.page.locator('[data-board-surface]'))
    const hold = await table.page.locator('.feudum-table').getAttribute('data-phone')
    return {
        view,
        table: drawn,
        scale: drawn.width / TableArea.width,
        rest: restScaleIn(view.width, view.height, hold)
    }
}

export type Edge = 'left' | 'right' | 'top' | 'bottom'

export const edgeGlow = (table: ScenarioTable, edge?: Edge): Locator =>
    table.page.locator(
        edge ? `[data-board-view] [data-edge-glow="${edge}"]` : '[data-board-view] [data-edge-glow]'
    )

export function edgePast(box: BoundingBox, view: BoundingBox): Edge | undefined {
    if (box.x + box.width <= view.x) return 'left'
    if (box.x >= view.x + view.width) return 'right'
    if (box.y + box.height <= view.y) return 'top'
    if (box.y >= view.y + view.height) return 'bottom'
    return undefined
}

/** In px: a ring's own line and glow. */
const EdgeSlack = 4

const spanOf = (box: BoundingBox, edge: Edge) =>
    edge === 'left' || edge === 'right'
        ? { from: box.y, to: box.y + box.height }
        : { from: box.x, to: box.x + box.width }

/** In px; under none where it stands inside it. */
function pastBy(box: BoundingBox, view: BoundingBox, edge: Edge): number {
    switch (edge) {
        case 'left':
            return view.x - box.x
        case 'right':
            return box.x + box.width - view.x - view.width
        case 'top':
            return view.y - box.y
        case 'bottom':
            return box.y + box.height - view.y - view.height
    }
}

/** One with no ring is its chip; its own box is wider, with the press round its cross. */
export async function drawnWith(table: ScenarioTable, target: Locator): Promise<BoundingBox[]> {
    const name = (await target.getAttribute('data-pick')) ?? ''
    const ring = target.locator(':scope > rect').first()
    const crosses = [
        `[data-pick="${name}"]`,
        `[data-chip-of="${name}"]`,
        `[data-marker-preview="${name.replace('space:', '')}"]`
    ].map((holder) => `[data-board-surface] ${holder} [data-decline] > circle`)
    const chips = await table.chip(name).all()
    const parts = [
        ...((await ring.count()) > 0 ? [ring] : chips.length > 0 ? [] : [target]),
        ...chips,
        ...(await table.page.locator(crosses.join(', ')).all())
    ]
    return Promise.all(parts.map(boxOf))
}

/**
 * Held sideways each edge that cuts a target's ring, chip or cross glows. A guild board lit for a
 * Guild turn has no glow, and with the boards in nothing cut has.
 */
export async function unmarkedTargets(table: ScenarioTable): Promise<string[]> {
    const lit = table.lit().and(table.page.locator(':not([data-pick^="guild:"])'))
    await table.boardAtRest(lit)
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const glows = await Promise.all(
        (await edgeGlow(table).all()).map(async (glow) => ({
            edge: await glow.getAttribute('data-edge-glow'),
            box: await boxOf(glow),
            used: false
        }))
    )
    const faults: string[] = []
    const hold = await table.page.locator('.feudum-table').getAttribute('data-phone')
    const guilds = await table.lit().and(table.page.locator('[data-pick^="guild:"]')).count()
    for (const one of await lit.all()) {
        const name = (await one.getAttribute('data-pick')) ?? 'a target'
        // A target's ring is its first shape; a picture or a chip is its own.
        const ring = one.locator(':scope > rect').first()
        const box = await boxOf((await ring.count()) > 0 ? ring : one)
        const past = edgePast(box, view)
        const near = (['left', 'right', 'top', 'bottom'] as const).some((edge) => {
            const grown = {
                x: box.x - (edge === 'right' ? EdgeSlack : 0),
                y: box.y - (edge === 'bottom' ? EdgeSlack : 0),
                width: box.width + (edge === 'left' || edge === 'right' ? EdgeSlack : 0),
                height: box.height + (edge === 'top' || edge === 'bottom' ? EdgeSlack : 0)
            }
            const shrunk = {
                x: box.x + EdgeSlack,
                y: box.y + EdgeSlack,
                width: box.width - 2 * EdgeSlack,
                height: box.height - 2 * EdgeSlack
            }
            return edgePast(grown, view) !== past || edgePast(shrunk, view) !== past
        })
        const levelOn = (side: Edge | undefined) =>
            glows.filter(({ edge, box: glow }) => {
                if (!side || edge !== side) {
                    return false
                }
                const along = spanOf(glow, side)
                const whole = spanOf(view, side)
                const target = spanOf(box, side)
                // Held sideways a glow keeps whole on the short view's edge, so by a corner its
                // middle stops half its length short.
                const half = hold === 'sideways' ? (along.to - along.from) / 2 : 0
                const middle = Math.max(
                    whole.from + half,
                    Math.min((target.from + target.to) / 2, whole.to - half)
                )
                return middle >= along.from - 1 && middle <= along.to + 1
            })
        const level = levelOn(past)
        for (const glow of level) {
            glow.used = true
        }
        if (hold === 'sideways' && !past && guilds === 0) {
            const drawn = await drawnWith(table, one)
            for (const edge of ['left', 'right', 'top', 'bottom'] as const) {
                const by = Math.max(...drawn.map((part) => pastBy(part, view, edge)))
                const marks = levelOn(edge)
                // One moved whole to the view's edge stands past it in its own place.
                for (const glow of by > -EdgeSlack - 1 ? marks : []) {
                    glow.used = true
                }
                if (by > 1 && marks.length === 0) {
                    faults.push(`${name} is cut ${by.toFixed(0)} px by the ${edge} with no glow`)
                }
            }
        }
        if (past && level.length === 0 && !near) {
            faults.push(`${name} is off the ${past} with no glow level with it`)
        }
        if (near) {
            for (const glow of glows) {
                glow.used = true
            }
        }
    }
    for (const { edge, used } of glows) {
        if (!used) {
            faults.push(`the ${edge} glows for nothing`)
        }
    }
    return faults
}
