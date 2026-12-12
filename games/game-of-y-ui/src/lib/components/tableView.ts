import type { BoardView } from '$lib/board/geometry.js'
import { tatamiLook } from '$lib/board/looks.js'
import { LOOK_URLS } from '$lib/board/lookUrls.js'
import { TATAMI_TILE, tatamiBox } from '$lib/board/tatami.js'

// Lays the tatami under the board at the board's scale, following every zoom and pan, with a soft
// pool of light round the board: straight down, the mat's seamless tile, from the board's own
// middle; from the near side, the board's own image of the mat in its perspective
// (board/tatami.ts). The mat is the background of the columns' scroller, so sliding over to the
// player cards carries it along with the board: a layer of its own under the board would cost
// WebKit a repaint of it with every frame of a move. Full screen lifts the board into a modal
// dialog over the page, so there the mat is the background of the dialog's backdrop
// (GameTable.svelte), laid the same way.
const PROPERTIES = [
    'background-color',
    'background-image',
    'background-position',
    'background-size',
    'background-repeat',
    'background-attachment'
]

// One attachment for the board's whole life: it reads the view only as it lays the mat, so a new
// view never tears the mat down and leaves the table's colour bare for a frame. It lays the mat
// again before the next paint whenever the board changes its view box or moves.
export function layTable(get: () => BoardView) {
    return (svg: SVGSVGElement) => {
        const scroller = svg.closest<HTMLElement>('.table-scroller')
        if (!scroller) return
        const dialog = svg.closest('dialog')
        let pending = false
        let frameId = 0
        const shown = new Map<HTMLElement, string>()
        const update = () => {
            pending = false
            frameId = 0
            const view = get()
            const full = dialog?.matches(':modal') ?? false
            const target = full
                ? dialog?.querySelector<HTMLElement>('.fullscreen-backdrop')
                : scroller
            // The backdrop mounts just after the dialog turns modal.
            if (!target) {
                frameId ||= requestAnimationFrame(update)
                return
            }
            const rect = svg.getBoundingClientRect()
            if (!rect.width) return
            const box = target.getBoundingClientRect()
            const { frame, woodBox } = view
            const k = rect.width / frame.width
            // The view's origin, the board's middle in plan, in the target's content.
            const x = rect.left - frame.x * k - box.left + target.scrollLeft
            const y = rect.top - frame.y * k - box.top + target.scrollTop
            const middleX = x + (woodBox.x + woodBox.width / 2) * k
            const middleY = y + (woodBox.y + woodBox.height / 2) * k
            const light = `radial-gradient(ellipse at ${middleX}px ${middleY}px, var(--y-table-light) 0%, rgb(255 250 225 / 0) 70%)`
            const seen = tatamiBox(view)
            const [left, top, width, height, repeat] = view.flat
                ? [x, y, TATAMI_TILE * k, TATAMI_TILE * k, 'repeat']
                : [x + seen.x * k, y + seen.y * k, seen.width * k, seen.height * k, 'no-repeat']
            const image = LOOK_URLS[tatamiLook(view.shape, view.flat)]
            const key = `${image} ${left} ${top} ${width} ${height} ${middleX} ${middleY}`
            for (const old of shown.keys()) if (!old.isConnected) shown.delete(old)
            if (shown.get(target) === key) return
            shown.set(target, key)
            target.style.backgroundColor = 'var(--y-table-deep)'
            target.style.backgroundImage = `${light}, url(${image})`
            target.style.backgroundPosition = `0 0, ${left}px ${top}px`
            target.style.backgroundSize = `auto, ${width}px ${height}px`
            target.style.backgroundRepeat = `no-repeat, ${repeat}`
            target.style.backgroundAttachment = full ? 'scroll' : 'local'
        }
        const schedule = () => {
            if (pending) return
            pending = true
            queueMicrotask(update)
        }
        const resized = new ResizeObserver(schedule)
        resized.observe(svg)
        resized.observe(scroller)
        // Zoom and pan move the board by its ancestors' transforms; full screen changes the
        // dialog's role; a new board or view changes the board's view box.
        const moved = new MutationObserver(schedule)
        moved.observe(svg, { attributes: true, attributeFilter: ['viewBox'] })
        for (let el = svg.parentElement; el && el !== scroller; el = el.parentElement) {
            moved.observe(el, { attributes: true, attributeFilter: ['style', 'role'] })
        }
        addEventListener('resize', schedule)
        // A column scrolling inside the scroller carries the board with it. Scroll events don't
        // bubble, but the scroller catches its descendants' as they pass on their way down.
        scroller.addEventListener('scroll', schedule, { capture: true, passive: true })
        schedule()
        return () => {
            resized.disconnect()
            moved.disconnect()
            removeEventListener('resize', schedule)
            scroller.removeEventListener('scroll', schedule, { capture: true })
            if (frameId) cancelAnimationFrame(frameId)
            for (const target of shown.keys()) {
                for (const property of PROPERTIES) target.style.removeProperty(property)
            }
        }
    }
}
