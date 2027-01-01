import type { Page } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { grownBy } from '../src/lib/model/boxes.js'
import { meets } from './pressable.js'

const touched = { hasTouch: true, isMobile: true }
export const FeedTableSizes = [
    { name: '1440x900', use: { viewport: { width: 1440, height: 900 } } },
    { name: '1280x800', use: { viewport: { width: 1280, height: 800 } } },
    { name: '375x812', use: { viewport: { width: 375, height: 812 }, ...touched } },
    { name: '390x844', use: { viewport: { width: 390, height: 844 }, ...touched } },
    { name: '812x375', use: { viewport: { width: 812, height: 375 }, ...touched } },
    { name: '667x375', use: { viewport: { width: 667, height: 375 }, ...touched } }
] as const

export const FeedStands = '[data-feed-stand]'

/** In px. */
const OffTiles = 8

interface Named {
    readonly name: string
    readonly box: BoundingBox
}

interface Ground {
    readonly view: BoundingBox
    readonly stands: readonly Named[]
    readonly spaces: readonly number[]
    readonly tails: readonly (readonly { readonly x: number; readonly y: number }[])[]
    readonly hungry: readonly Named[]
    readonly kept: readonly Named[]
    /** R-4.3.3 */
    readonly tiles: readonly Named[]
}

export function groundOf(page: Page): Promise<Ground> {
    return page.locator('div[data-game-ui]').evaluate((game): Ground => {
        const drawn = (shape: Element) => {
            const { x, y, width, height } = shape.getBoundingClientRect()
            return { x, y, width, height }
        }
        const all = (selector: string, attribute: string) =>
            [...game.querySelectorAll(selector)].map((shape) => ({
                name: `${attribute} ${shape.closest(`[${attribute}]`)?.getAttribute(attribute) ?? ''}`,
                box: drawn(shape)
            }))
        // In full screen the view leaves its place on the page.
        const view = game.querySelector(
            game.querySelector('dialog:modal')
                ? 'dialog:modal .scaling-surface > :first-child'
                : '[data-board-view]'
        )
        if (!view) {
            throw new Error('The board has a view')
        }
        return {
            view: drawn(view),
            stands: all('[data-feed-stand]', 'data-feed-stand'),
            spaces: [...game.querySelectorAll('[data-feed-stand]')].map(
                (stand) => stand.querySelectorAll('[data-ask-line]').length + 1
            ),
            tails: [
                ...game.querySelectorAll<SVGPathElement>('[data-feed-stand] [data-popup-tail] .rim')
            ].map((rim) => {
                const { x, y } = (rim.ownerSVGElement ?? rim).getBoundingClientRect()
                const long = rim.getTotalLength()
                return Array.from({ length: Math.ceil(long / 2) + 1 }, (_, step) => {
                    const at = rim.getPointAtLength(Math.min(long, step * 2))
                    return { x: x + at.x, y: y + at.y }
                })
            }),
            hungry: all(
                '[data-pick^="pawn:"][data-pick-role="lit"] > rect:first-of-type',
                'data-pick'
            ),
            kept: [
                ...all('[aria-label^="Zoom"]', 'aria-label'),
                ...all('[data-table-header]', 'data-table-header'),
                ...all('[data-mat-writ], [data-writs-fold]', 'data-mat-of')
            ],
            tiles: [
                ...all('[data-pay-box]', 'data-pay-box'),
                ...all('[data-plate-goods-box]', 'data-plate-goods-box'),
                ...all('[data-plate-choices]', 'data-plate-choices')
            ]
        }
    })
}

export function faultsOf({ view, stands, spaces, tails, hungry, kept, tiles }: Ground): string[] {
    const under = tiles.flatMap(({ name, box }) =>
        hungry
            .filter((other) => meets(box, other.box))
            .map((other) => `${name} meets ${other.name}`)
    )
    const besides = stands.flatMap(({ name, box }, index) => [
        ...tiles
            .filter((other) => meets(box, grownBy(other.box, OffTiles - 0.5)))
            .map((other) => `${name} ${index} is not ${OffTiles} px off ${other.name}`),
        ...[...hungry, ...kept, ...stands.slice(index + 1)]
            .filter((other) => meets(box, other.box))
            .map((other) => `${name} ${index} meets ${other.name}`),
        ...(box.x < view.x ||
        box.y < view.y ||
        box.x + box.width > view.x + view.width ||
        box.y + box.height > view.y + view.height
            ? [`${name} ${index} is past the view`]
            : [])
    ])
    const crossed = tails.flatMap((tail, index) =>
        tiles
            .filter(({ box }) => tail.some((at) => meets(box, { ...at, width: 0, height: 0 })))
            .map(({ name }) => `tail ${index} runs over ${name}`)
    )
    const crowded = spaces.flatMap((count, index) =>
        count > 2 ? [`box ${index} asks about ${count} spaces`] : []
    )
    return [...under, ...besides, ...crossed, ...crowded]
}
