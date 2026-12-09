import { CELL, BOARD_MARGIN, type Frame } from '$lib/board/geometry.js'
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
// frame of a move.
export function layTable(get: () => { frame: Frame; size: number; flat: boolean }) {
    return (svg: SVGSVGElement) => {
        const { frame, size, flat } = get()
        const scroller = svg.closest<HTMLElement>('.table-scroller')
        if (!scroller) return
        let frameId = 0
        let shown = ''
        const update = () => {
            frameId = 0
            const rect = svg.getBoundingClientRect()
            if (!rect.width) return
            const box = scroller.getBoundingClientRect()
            const k = rect.width / frame.width
            // The board's middle, in the scroller's content.
            const x = rect.left - frame.x * k - box.left + scroller.scrollLeft
            const y = rect.top - frame.y * k - box.top + scroller.scrollTop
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
            if (key === shown) return
            shown = key
            scroller.style.backgroundColor = 'var(--tak-table-deep)'
            scroller.style.backgroundImage = `${light}, url(${image})`
            scroller.style.backgroundPosition = `0 0, ${left}px ${top}px`
            scroller.style.backgroundSize = `auto, ${width}px ${height}px`
            scroller.style.backgroundRepeat = `no-repeat, ${repeat}`
            scroller.style.backgroundAttachment = 'local'
        }
        const schedule = () => {
            if (!frameId) frameId = requestAnimationFrame(update)
        }
        const resized = new ResizeObserver(schedule)
        resized.observe(svg)
        resized.observe(scroller)
        // Zoom and pan move the board by its ancestors' transforms.
        const moved = new MutationObserver(schedule)
        for (let el = svg.parentElement; el && el !== scroller; el = el.parentElement) {
            moved.observe(el, { attributes: true, attributeFilter: ['style'] })
        }
        addEventListener('resize', schedule)
        schedule()
        return () => {
            resized.disconnect()
            moved.disconnect()
            removeEventListener('resize', schedule)
            if (frameId) cancelAnimationFrame(frameId)
            for (const property of [
                'background-color',
                'background-image',
                'background-position',
                'background-size',
                'background-repeat',
                'background-attachment'
            ]) {
                scroller.style.removeProperty(property)
            }
        }
    }
}
