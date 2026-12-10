import type { Point } from '@tabletop/common'

export type TokenPlace = { id: string; locationId: string; nodeId: string; point: Point }

const SlideMilliseconds = 200

/**
 * Slides a station token across its hex when it moves to another city there while the hex is
 * previewed, as a tap on a yellow OO tile moves a station to the other city.
 */
export class TokenSlides {
    readonly #places = new Map<string, TokenPlace>()
    constructor(private readonly slidesAt: (locationId: string) => boolean) {}

    /** Where the token was last drawn, relative to its new point, when it should slide from there. */
    offset(place: TokenPlace): Point | undefined {
        const last = this.#places.get(place.id)
        this.#places.set(place.id, place)
        if (
            !last ||
            last.locationId !== place.locationId ||
            last.nodeId === place.nodeId ||
            !this.slidesAt(place.locationId)
        )
            return undefined
        return { x: last.point.x - place.point.x, y: last.point.y - place.point.y }
    }

    readonly action = (node: SVGGElement, place: TokenPlace) => {
        let stop = this.#slide(node, place)
        return {
            update: (next: TokenPlace) => {
                stop()
                stop = this.#slide(node, next)
            },
            destroy: () => stop()
        }
    }

    // Written as a transform attribute, not CSS, so the offset holds under the board's CSS zoom.
    #slide(node: SVGGElement, place: TokenPlace): () => void {
        const from = this.offset(place)
        if (!from) return () => {}
        const start = performance.now()
        let frame = 0
        const draw = (now: number) => {
            const progress = Math.min(1, (now - start) / SlideMilliseconds)
            const remaining = (1 - progress) ** 3
            if (progress < 1) {
                node.setAttribute(
                    'transform',
                    `translate(${from.x * remaining} ${from.y * remaining})`
                )
                frame = requestAnimationFrame(draw)
            } else node.removeAttribute('transform')
        }
        draw(start)
        return () => {
            cancelAnimationFrame(frame)
            node.removeAttribute('transform')
        }
    }
}
