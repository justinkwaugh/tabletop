import type { BoundingBox } from '@tabletop/common'
import { visualClientRect } from '@tabletop/frontend-components'
import { TableArea } from './boardGeometry.js'

/** In ms. */
export const ViewRestMs = 150

/** In board units, and its px to a board unit. */
export interface TableView extends BoundingBox {
    readonly scale: number
}

const tableIn = (viewport: Element): Element | null =>
    viewport.querySelector('[data-board-surface]')

export function shownTable(
    viewport: Element,
    table: Element | null = tableIn(viewport)
): TableView | undefined {
    if (!table) {
        return undefined
    }
    const view = visualClientRect(viewport)
    const board = visualClientRect(table)
    const scale = board.width / TableArea.width
    return scale > 0
        ? {
              x: TableArea.x + (view.x - board.x) / scale,
              y: TableArea.y + (view.y - board.y) / scale,
              width: view.width / scale,
              height: view.height / scale,
              scale
          }
        : undefined
}

/** In px. */
export const footCovered = (view: Element | null): number =>
    Number(view?.getAttribute('data-foot-covered') ?? 0)

/** The scaling wrapper moves the table by its style alone. */
export function onEachTableMove(viewport: Element, moved: () => void): () => void {
    const styles = new MutationObserver(moved)
    const surface = viewport.firstElementChild
    for (const node of [surface, surface?.firstElementChild]) {
        if (node) {
            styles.observe(node, { attributes: true, attributeFilter: ['style'] })
        }
    }
    return () => styles.disconnect()
}

export function followTable(viewport: Element, read: (view: TableView) => void): () => void {
    // Found once: what follows runs on every frame of a slide.
    const table = tableIn(viewport)
    const board = viewport.closest('[data-board-view]')
    if (!table) {
        return () => {}
    }
    const readNow = () => {
        const view = shownTable(viewport, table)
        if (view) {
            read({ ...view, height: view.height - footCovered(board) / view.scale })
        }
    }
    const stop = onEachTableMove(viewport, readNow)
    const covered = new MutationObserver(readNow)
    if (board) {
        covered.observe(board, { attributes: true, attributeFilter: ['data-foot-covered'] })
    }
    const sizes = new ResizeObserver(readNow)
    sizes.observe(viewport)
    readNow()
    return () => {
        stop()
        covered.disconnect()
        sizes.disconnect()
    }
}

export function untilStill(rested: () => void): { moved(): void; stop(): void } {
    let timer: ReturnType<typeof setTimeout> | undefined
    let frame: number | undefined
    const stop = () => {
        clearTimeout(timer)
        if (frame !== undefined) {
            cancelAnimationFrame(frame)
            frame = undefined
        }
    }
    const moved = () => {
        stop()
        timer = setTimeout(() => {
            // On a slow phone a slide's next frame may be late: it comes, and moves the table,
            // first.
            frame = requestAnimationFrame(() => {
                frame = requestAnimationFrame(rested)
            })
        }, ViewRestMs)
    }
    moved()
    return { moved, stop }
}

/**
 * `longest` is in ms. A page out of sight draws no frame, and nobody sees its view come: it is told
 * at once.
 */
export function onceCome(comes: () => boolean, longest: number, tell: () => void): void {
    if (document.hidden) {
        tell()
        return
    }
    const look = () => {
        if (comes()) {
            frame = requestAnimationFrame(look)
            return
        }
        clearTimeout(timer)
        tell()
    }
    let frame = requestAnimationFrame(look)
    const timer = setTimeout(() => {
        cancelAnimationFrame(frame)
        tell()
    }, longest)
}

export function eachTableRest(viewport: Element, rested: () => void): () => void {
    const still = untilStill(rested)
    const stopWatching = onEachTableMove(viewport, still.moved)
    return () => {
        stopWatching()
        still.stop()
    }
}

export function onceTableRests(viewport: Element, rested: () => void): () => void {
    const stop = eachTableRest(viewport, () => {
        stop()
        rested()
    })
    return stop
}

export class RestWait {
    private stop: (() => void) | undefined

    constructor(private readonly viewport: () => Element | undefined) {}

    readonly onceRests = (told: (() => void) | undefined) => {
        this.stop?.()
        const viewport = this.viewport()
        this.stop = told && viewport && onceTableRests(viewport, told)
    }
}
