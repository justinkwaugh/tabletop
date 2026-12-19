import { visualClientRect } from '@tabletop/frontend-components'
import { CELL, BOARD_MARGIN } from '$lib/board/geometry.js'
import tile from '$lib/images/table/candle.webp'
import seen5 from '$lib/images/table/candle-5.webp'
import seen6 from '$lib/images/table/candle-6.webp'
import seen7 from '$lib/images/table/candle-7.webp'

// The candlelit walnut table of the 2021 box, seen as the board is (scripts/render-table.py):
// straight down, its seamless tile; from the near side, one image per board size in the board's
// own perspective, reaching REACH of the board's half widths from its middle, one image pixel to
// a board unit.
const SEEN: Record<number, string> = { 5: seen5, 6: seen6, 7: seen7 }
// The tile's size on the table, in board units (a square is CELL across).
const TILE = { width: 800, height: 520 }
const REACH = { x: 3.5, y: 3 }

// Lays the table under the board, its middle under the board's middle and at the board's scale,
// following every zoom and pan, with the candle's pool of light round it. The table is the
// background of the columns' scroller, so sliding over to the player cards carries it along with
// the board: a layer of its own under the board would cost WebKit a repaint of it with every
// frame of a move. Full screen lifts the board into a modal dialog over the page, so there the
// table is the background of the dialog's backdrop (GameTable.svelte), laid the same way.
const PROPERTIES = [
    'background-color',
    'background-image',
    'background-position',
    'background-size',
    'background-repeat',
    'background-attachment'
]

// One attachment for the board's whole life: it reads the view only as it lays the table, so a
// new view never tears the table down and leaves the table's colour bare for a frame. It lays
// the table again before the next paint whenever the board changes its view box or moves, and
// reads the frame from the view box itself, which the board animator writes as it eases it.
export function layTable(get: () => { size: number; flat: boolean }) {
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
            const { size, flat } = get()
            const frame = svg.viewBox.baseVal
            const full = dialog?.matches(':modal') ?? false
            const target = full
                ? dialog?.querySelector<HTMLElement>('.fullscreen-backdrop')
                : scroller
            // The backdrop mounts just after the dialog turns modal.
            if (!target) {
                frameId ||= requestAnimationFrame(update)
                return
            }
            // As drawn, under the ScalingWrapper's zoom, which Safari 26 leaves out of the rect.
            const rect = visualClientRect(svg)
            if (!rect.width || !frame?.width) return
            const box = target.getBoundingClientRect()
            const k = rect.width / frame.width
            // The board's middle, in the target's content.
            const x = rect.left - frame.x * k - box.left + target.scrollLeft
            const y = rect.top - frame.y * k - box.top + target.scrollTop
            const half = (size * CELL) / 2 + BOARD_MARGIN
            const light = `radial-gradient(ellipse at ${x}px ${y}px, var(--tak-light-0) 0%, var(--tak-light-1) 35%, var(--tak-light-2) 55%, var(--tak-light-3) 100%)`
            const [image, left, top, width, height, repeat] = flat
                ? [tile, x, y, TILE.width * k, TILE.height * k, 'repeat']
                : [
                      SEEN[size],
                      x - REACH.x * half * k,
                      y - REACH.y * half * k,
                      2 * REACH.x * half * k,
                      2 * REACH.y * half * k,
                      'no-repeat'
                  ]
            const key = `${image} ${left} ${top} ${width} ${height} ${x} ${y}`
            for (const old of shown.keys()) if (!old.isConnected) shown.delete(old)
            if (shown.get(target) === key) return
            shown.set(target, key)
            target.style.backgroundColor = 'var(--tak-table-deep)'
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
        // dialog's role; a new view, size or frame changes the board's view box.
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
