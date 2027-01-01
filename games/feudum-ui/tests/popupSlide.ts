import type { BoundingBox, Point } from '@tabletop/common'
import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import type { ScenarioTable } from './scenarioTable.js'

const PopupPadding = 12
const CornerRowBand = 44

export interface LitPlace {
    readonly pick: string
    readonly picked: boolean
    readonly box: BoundingBox
}

const within = (box: BoundingBox, room: BoundingBox) =>
    box.x >= room.x - 1 &&
    box.y >= room.y - 1 &&
    box.x + box.width <= room.x + room.width + 1 &&
    box.y + box.height <= room.y + room.height + 1

const meets = (a: BoundingBox, b: BoundingBox) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

export async function wholeInView(table: ScenarioTable): Promise<LitPlace[]> {
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const row = await boxOf(table.page.locator(ZoomRow))
    const lit = await table.page
        .locator(
            '[data-board-surface] :is([data-pick-role="lit"], [data-pick-role="picked"]):not([data-way-picture])'
        )
        .evaluateAll((picks) =>
            picks.map((pick) => {
                const { x, y, width, height } = pick.getBoundingClientRect()
                return {
                    pick: pick.getAttribute('data-pick') ?? '',
                    picked: pick.getAttribute('data-pick-role') === 'picked',
                    box: { x, y, width, height }
                }
            })
        )
    return lit.filter(({ box }) => within(box, view) && !meets(box, row))
}

/**
 * Worked out apart from the code under test. A picked piece goes only where every such slide loses
 * it.
 */
async function fewestLost(
    table: ScenarioTable,
    stood: readonly LitPlace[],
    space: string
): Promise<{ readonly lost: number; readonly picked: number }> {
    const { page } = table
    const view = await boxOf(page.locator('[data-board-view]'))
    const row = await boxOf(page.locator(ZoomRow))
    const popup = await boxOf(table.popup())
    const now = await boxOf(table.pick(space).first())
    const before = stood.find(({ pick }) => pick === space)?.box
    if (!before) {
        throw new Error(`${space} did not stand whole in the view`)
    }
    const inside = {
        x: view.x + PopupPadding,
        y: view.y + PopupPadding,
        width: view.width - 2 * PopupPadding,
        height: view.height - 2 * PopupPadding
    }
    const overRow = { ...inside, height: view.height - PopupPadding - CornerRowBand }
    const by = (box: BoundingBox, { x, y }: Point) => ({ ...box, x: box.x + x, y: box.y + y })
    const opened = by(popup, { x: before.x - now.x, y: before.y - now.y })
    // Upright the map slides across alone.
    const down = view.height > view.width ? 0 : Math.ceil(view.height)
    let fewest = { lost: Infinity, picked: Infinity }
    for (let x = -Math.ceil(view.width); x <= view.width; x += 1) {
        for (let y = -down; y <= down; y += 1) {
            const stands = by(opened, { x, y })
            const clear = within(stands, overRow) || (within(stands, inside) && !meets(stands, row))
            const own = by(before, { x, y })
            if (!clear || !within(own, view) || meets(own, row)) {
                continue
            }
            const gone = stood.filter(({ box }) => {
                const slid = by(box, { x, y })
                return !within(slid, view) || meets(slid, row)
            })
            const picked = gone.filter((one) => one.picked).length
            if (picked < fewest.picked || (picked === fewest.picked && gone.length < fewest.lost)) {
                fewest = { lost: gone.length, picked }
            }
        }
    }
    return fewest
}

export async function expectFewestLost(
    table: ScenarioTable,
    stood: readonly LitPlace[],
    space: string
) {
    const whole = (await wholeInView(table)).map(({ pick }) => pick)
    const gone = stood.filter(({ pick }) => !whole.includes(pick))
    if (gone.length === 0) {
        return
    }
    const fewest = await fewestLost(table, stood, space)
    const names = `${space} sent out ${gone.map(({ pick }) => pick).join(', ')}`
    expect(gone.length, names).toBeLessThanOrEqual(fewest.lost)
    expect(gone.filter(({ picked }) => picked).length, names).toBeLessThanOrEqual(fewest.picked)
}

export async function pathOf(
    table: ScenarioTable,
    moves: () => Promise<void>
): Promise<{ readonly went: number; readonly apart: number }> {
    const places = await table.page.locator('[data-board-surface]').evaluateHandle((surface) => {
        const seen: { x: number; y: number }[] = []
        let watches = true
        const read = () => {
            const view = surface.closest('[data-board-view]')?.getBoundingClientRect()
            const { x, y } = surface.getBoundingClientRect()
            seen.push({ x: x - (view?.x ?? 0), y: y - (view?.y ?? 0) })
            if (watches) {
                requestAnimationFrame(read)
            }
        }
        read()
        return {
            stop: () => {
                watches = false
                return seen
            }
        }
    })
    await moves()
    const seen = await places.evaluate((all) => all.stop())
    const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
    return {
        went: seen.slice(1).reduce((sum, place, at) => sum + far(place, seen[at]), 0),
        apart: far(seen[0], seen[seen.length - 1])
    }
}
