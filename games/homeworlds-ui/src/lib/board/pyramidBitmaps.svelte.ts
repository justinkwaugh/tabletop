import { SvelteMap } from 'svelte/reactivity'
import type { PyramidColor, PyramidSize } from '@tabletop/homeworlds'
import type { PyramidPose } from './pyramid.js'
import type { BoardView } from './view.js'

// A pyramid at rest drawn once into a bitmap and shown as an image. WebKit, which every iPhone
// browser runs, repaints each translucent face and stroked edge of the vector drawing whenever
// anything near it moves: a discovery's room phase, every piece shifting, took about 85 ms a frame
// on a 3x phone, and 30 ms with the pyramids as bitmaps. The bitmap is the vector drawing itself,
// rasterised by the browser, so the look is the same. A piece turning in flight stays vector.
//
// Bitmaps are made at the board's device pixels per table unit, in steps of STEP, and made again
// when a zoom needs more. Past MOST, as zoomed in on a phone, pieces are drawn live again: a
// bitmap would cost more memory than it saves, and WebKit paints only what is on screen.

export type PyramidBitmap = { href: string; x: number; y: number; width: number; height: number }

const STEP = 1.5
const MOST = 6
// Beyond the silhouette: half the widest edge stroke, and a little for anti-aliasing.
const PAD = 2

type Bounds = { x: number; y: number; width: number; height: number }
type Drawing = { markup: string; bounds: Bounds }

class PyramidBitmaps {
    // Device pixels per table unit the bitmaps are made at; 0 until the board's zoom is known.
    density = $state(0)
    readonly shown = new SvelteMap<string, PyramidBitmap & { density: number }>()
    private readonly drawings = new Map<string, Drawing>()
    private readonly queue = new Set<string>()
    private draining = false

    bitmap(key: string | undefined): PyramidBitmap | undefined {
        if (key === undefined || this.density === 0 || this.density > MOST) return undefined
        return this.shown.get(key)
    }

    request(key: string, node: SVGGElement, outline: string) {
        if (this.drawings.has(key)) return
        this.drawings.set(key, { markup: node.innerHTML, bounds: boundsOf(outline) })
        this.queue.add(key)
        this.drain()
    }

    // The board drawn at `pixelsPerUnit` device pixels per table unit.
    showAt(pixelsPerUnit: number) {
        const density = STEP ** Math.ceil(Math.log(pixelsPerUnit) / Math.log(STEP))
        if (!Number.isFinite(density) || density === this.density) return
        this.density = density
        if (density > MOST) return
        for (const key of this.drawings.keys()) this.queue.add(key)
        this.drain()
    }

    // One drawing per idle moment, so a move under way keeps its frames.
    private drain() {
        if (this.draining || this.density === 0 || this.density > MOST) return
        const key = this.queue.values().next().value
        if (key === undefined) return
        this.queue.delete(key)
        const drawing = this.drawings.get(key)
        const density = this.density
        if (drawing === undefined || this.shown.get(key)?.density === density) {
            this.drain()
            return
        }
        this.draining = true
        whenIdle(async () => {
            try {
                const made = await rasterise(drawing, density)
                const old = this.shown.get(key)
                this.shown.set(key, made)
                if (old) URL.revokeObjectURL(old.href)
            } catch {
                // Left drawn live.
            }
            this.draining = false
            this.drain()
        })
    }
}

const bitmaps = new PyramidBitmaps()

// One key per drawing: a resting pose in a view. Undefined for a pose mid-turn, drawn live.
export function bitmapKey(
    view: BoardView,
    color: PyramidColor,
    size: PyramidSize,
    pose: PyramidPose
): string | undefined {
    if (pose.kind === 'turning') return undefined
    const turn =
        pose.kind === 'star'
            ? `star ${pose.yaw.toFixed(5)} ${pose.lift.toFixed(3)}`
            : `ship ${pose.heading.toFixed(5)}`
    return `${view.tilt} ${color} ${size} ${turn}`
}

export function pyramidBitmap(key: string | undefined): PyramidBitmap | undefined {
    return bitmaps.bitmap(key)
}

// Asks for the drawing in `node`, the vector pyramid as drawn now, to be made a bitmap when the
// page is idle. `outline` is the silhouette's points, which bound the drawing.
export function requestPyramidBitmap(key: string, node: SVGGElement, outline: string) {
    bitmaps.request(key, node, outline)
}

// Follows the zoom the board is drawn at (ScalingWrapper's `--render-zoom` on an ancestor), the
// board's own scale being one CSS pixel per table unit.
export function followBoardZoom(svg: SVGSVGElement) {
    const holders: HTMLElement[] = []
    for (let at = svg.parentElement; at !== null; at = at.parentElement) holders.push(at)
    const read = () => {
        const zoom = holders
            .map((holder) => Number.parseFloat(holder.style.getPropertyValue('--render-zoom')))
            .find((value) => Number.isFinite(value) && value > 0)
        bitmaps.showAt((zoom ?? 1) * window.devicePixelRatio)
    }
    read()
    const watch = new MutationObserver(read)
    for (const holder of holders) watch.observe(holder, { attributeFilter: ['style'] })
    return () => watch.disconnect()
}

function boundsOf(outline: string): Bounds {
    const points = outline.split(' ').map((pair) => pair.split(',').map(Number))
    const xs = points.map(([x]) => x ?? 0)
    const ys = points.map(([, y]) => y ?? 0)
    const x = Math.min(...xs) - PAD
    const y = Math.min(...ys) - PAD
    return { x, y, width: Math.max(...xs) + PAD - x, height: Math.max(...ys) + PAD - y }
}

function whenIdle(run: () => void) {
    if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 500 })
    else setTimeout(run, 30)
}

async function rasterise({ markup, bounds }: Drawing, density: number) {
    // On whole pixels of the bitmap, so the image is drawn at its density exactly.
    const x = Math.floor(bounds.x * density) / density
    const y = Math.floor(bounds.y * density) / density
    const pixelsWide = Math.ceil((bounds.x + bounds.width - x) * density)
    const pixelsHigh = Math.ceil((bounds.y + bounds.height - y) * density)
    const width = pixelsWide / density
    const height = pixelsHigh / density
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelsWide}" height="${pixelsHigh}" ` +
        `viewBox="${x} ${y} ${width} ${height}">${markup}</svg>`
    const image = new Image()
    image.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    try {
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = pixelsWide
        canvas.height = pixelsHigh
        canvas.getContext('2d')?.drawImage(image, 0, 0, pixelsWide, pixelsHigh)
        const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/png')
        )
        // Safari keeps a canvas's pixels until it is collected; let them go now.
        canvas.width = 0
        canvas.height = 0
        if (blob === null) throw Error('The pyramid was drawn')
        const href = URL.createObjectURL(blob)
        // Decoded before it is shown, so the piece is never drawn without it for a frame.
        const shown = new Image()
        shown.src = href
        await shown.decode()
        return { href, x, y, width, height, density }
    } finally {
        URL.revokeObjectURL(image.src)
    }
}
