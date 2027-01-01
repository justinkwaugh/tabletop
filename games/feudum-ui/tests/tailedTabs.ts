import type { Page } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { meets } from './pressable.js'

export const Haul = '[data-board-surface] [data-chip-of] > [data-chip="haul"]'

export interface Named {
    readonly name: string
    readonly box: BoundingBox
}

/** Read at once. */
export interface Ground {
    readonly view: BoundingBox
    readonly tabs: readonly Named[]
    readonly counts: number
    readonly rings: readonly Named[]
    readonly kept: readonly Named[]
}

export function groundOf(page: Page): Promise<Ground> {
    return page.locator('[data-board-view]').evaluate((view, haul): Ground => {
        const drawn = (shape: Element) => {
            const { x, y, width, height } = shape.getBoundingClientRect()
            return { x, y, width, height }
        }
        const all = (selector: string, attribute: string) =>
            [...view.querySelectorAll(selector)].map((shape) => ({
                name: `${attribute} ${shape.closest(`[${attribute}]`)?.getAttribute(attribute) ?? ''}`,
                box: drawn(shape)
            }))
        return {
            view: drawn(view),
            tabs: all(`${haul} > rect:first-of-type`, 'data-chip-of'),
            counts: view.querySelectorAll('[data-chip="haul-count"]').length,
            // A picked piece's ring is drawn raised with it.
            rings: [
                ...all('[data-pick][data-pick-role="lit"] > rect:first-of-type', 'data-pick'),
                ...all('[data-pick][data-pick-role="picked"] [data-pick-core] rect', 'data-pick')
            ],
            kept: [
                ...all('[data-goods-plate] > rect:nth-of-type(2)', 'data-goods-plate'),
                ...all('[data-stack] [data-world^="stack:"]', 'data-stack'),
                ...all('[aria-label^="Zoom"]', 'aria-label')
            ]
        }
    }, Haul)
}

export const middle = ({ x, y, width, height }: BoundingBox) => ({
    x: x + width / 2,
    y: y + height / 2
})

/** In px. */
function offRing(box: BoundingBox, ring: BoundingBox): number {
    const { x, y } = middle(ring)
    const across = Math.max(0, box.x - x, x - box.x - box.width)
    const down = Math.max(0, box.y - y, y - box.y - box.height)
    return Math.hypot(across, down) - ring.width / 2
}

export const targetOf = ({ name }: Named) => name.split(' ')[1]

export function faultsOf({ view, tabs, rings, kept }: Ground): string[] {
    return tabs.flatMap((tab, index) => {
        const own = rings.find((ring) => targetOf(ring) === targetOf(tab))
        if (!own) {
            return [`${tab.name} has no ring`]
        }
        const { box } = tab
        const off = offRing(box, own.box)
        const farm = targetOf(tab).startsWith('space:')
        return [
            ...[...rings, ...kept, ...tabs.slice(index + 1)]
                .filter((other) => meets(box, other.box))
                .map(({ name }) => `${tab.name} meets ${name}`),
            ...(farm && (off < 4.5 || off > 14.5)
                ? [`${tab.name} is ${off.toFixed(1)} px off its ring`]
                : []),
            ...rings
                .filter((ring) => ring !== own && offRing(box, ring.box) < off + 5.5)
                .map(({ name }) => `${tab.name} is nearly as near ${name}`),
            ...(box.x < view.x + 2.5 ||
            box.y < view.y + 2.5 ||
            box.x + box.width > view.x + view.width - 2.5 ||
            box.y + box.height > view.y + view.height - 2.5
                ? [`${tab.name} is past the view`]
                : [])
        ]
    })
}
