import { mapHex, type HexId } from '@tabletop/wabash-cannonball'
import { BOARD_HEIGHT, BOARD_WIDTH, HEX_RADIUS, hexCenter } from './boardGeometry.js'

export type BoardRect = { x: number; y: number; width: number; height: number }
export type ViewSize = { width: number; height: number }
type BoardPoint = { x: number; y: number }

// How the map's wrapper shows the board: no strip kept clear at the top (the zoom
// controls sit at the lower left, over the ground), its largest zoom, the largest scale it rests at with the whole map fitted, and the fit below
// which it rests at a cover fit instead (a phone).
export const BOARD_VIEW = { insetTop: 0, maxScale: 3, maxFitScale: 1.5, coverBelowScale: 0.6 }

// A flat-top hex's width, corner to corner, and its height, flat to flat, in map units.
export const HEX_WIDTH = 2 * HEX_RADIUS
export const HEX_HEIGHT = Math.sqrt(3) * HEX_RADIUS

// The zoom to a step's picks: a hex at most this wide on screen; on a phone at least this wide;
// and on a desktop frame no move unless it draws hexes this many times as wide as at rest.
export const PICK_ZOOM = { maxHexPx: 64, minHexPx: 37, minGain: 1.1 }

// The map steps whose picks the zoom follows: building track and developing a hex.
export enum PickStep {
    Build = 'Build',
    Develop = 'Develop'
}

const BOARD: BoardRect = { x: 0, y: 0, width: BOARD_WIDTH, height: BOARD_HEIGHT }

function containScale(rect: ViewSize, view: ViewSize): number {
    return Math.min(view.width / rect.width, view.height / rect.height)
}

// Whether the wrapper rests this view at a cover fit (a phone) rather than the whole map.
export function restsAtCover(view: ViewSize): boolean {
    return Math.min(containScale(BOARD, view), BOARD_VIEW.maxFitScale) < BOARD_VIEW.coverBelowScale
}

// The scale the wrapper rests this view at: the whole map fitted, or a cover fit on a phone.
export function restingScale(view: ViewSize): number {
    const cap = Math.min(BOARD_VIEW.maxFitScale, BOARD_VIEW.maxScale)
    if (!restsAtCover(view)) {
        return Math.min(containScale(BOARD, view), cap)
    }
    return Math.min(Math.max(view.width / BOARD.width, view.height / BOARD.height), cap)
}

// The part of the board a view at rest shows: the board centred, at the resting scale. Known
// from the view's size alone, so it holds before the wrapper has measured anything.
export function restingShown(view: ViewSize): BoardRect {
    const scale = restingScale(view)
    const width = view.width / scale
    const height = view.height / scale
    return { x: BOARD.width / 2 - width / 2, y: BOARD.height / 2 - height / 2, width, height }
}

function hexBox(hexId: HexId): BoardRect {
    const centre = hexCenter(mapHex(hexId))
    return {
        x: centre.x - HEX_WIDTH / 2,
        y: centre.y - HEX_HEIGHT / 2,
        width: HEX_WIDTH,
        height: HEX_HEIGHT
    }
}

function unionBox(a: BoardRect, b: BoardRect): BoardRect {
    const x = Math.min(a.x, b.x)
    const y = Math.min(a.y, b.y)
    return {
        x,
        y,
        width: Math.max(a.x + a.width, b.x + b.width) - x,
        height: Math.max(a.y + a.height, b.y + b.height) - y
    }
}

function containsBox(outer: BoardRect, inner: BoardRect): boolean {
    return (
        inner.x >= outer.x &&
        inner.y >= outer.y &&
        inner.x + inner.width <= outer.x + outer.width &&
        inner.y + inner.height <= outer.y + outer.height
    )
}

function centreOf(rect: BoardRect): BoardPoint {
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
}

// A one-unit rect at a point: focused, it is shown at exactly the scale the focus may reach.
function unitRectAt(point: BoardPoint): BoardRect {
    return { x: point.x - 0.5, y: point.y - 0.5, width: 1, height: 1 }
}

// The box the zoom fits: the picks' box with one hex more on every side, kept inside the board.
export function zoomRect(picks: readonly HexId[]): BoardRect | undefined {
    if (picks.length === 0) {
        return undefined
    }
    const box = picks.map(hexBox).reduce(unionBox)
    const x = Math.max(BOARD.x, box.x - HEX_WIDTH)
    const y = Math.max(BOARD.y, box.y - HEX_HEIGHT)
    return {
        x,
        y,
        width: Math.min(BOARD.width, box.x + box.width + HEX_WIDTH) - x,
        height: Math.min(BOARD.height, box.y + box.height + HEX_HEIGHT) - y
    }
}

// The box of the picks nearest a point that fit a view's size together: they join nearest first
// (map order breaks a tie), each only while their box still fits.
function nearestGroup(picks: readonly HexId[], point: BoardPoint, size: ViewSize): BoardRect {
    const distance = (box: BoardRect) => {
        const centre = centreOf(box)
        return Math.hypot(centre.x - point.x, centre.y - point.y)
    }
    const [nearest, ...rest] = picks.map(hexBox).toSorted((a, b) => distance(a) - distance(b))
    let group = nearest
    for (const box of rest) {
        const joined = unionBox(group, box)
        if (joined.width <= size.width && joined.height <= size.height) {
            group = joined
        }
    }
    return group
}

// What the wrapper's focusRect is given: a rect, and the largest scale it may show it at.
export type FocusRequest = { rect: BoardRect; maxScale: number }

// The focus on a step's picks, or none to stay put. `view` is the part of the frame the map
// shows (under the zoom strip), `shown` the board it shows now.
//
// On a desktop frame: their zoom box fitted, at most 64 px a hex and never below the resting fit,
// and only where that draws hexes at least 1.1 times as wide. On a phone: their zoom box fitted
// with hexes at least 37 px (or the rest, if larger), at most 64 px; where it does not fit at
// that size, the nearest group of picks that does, centred, at that size.
export function pickFocus(
    picks: readonly HexId[],
    view: ViewSize,
    shown: BoardRect
): FocusRequest | undefined {
    const rect = zoomRect(picks)
    if (!rect) {
        return undefined
    }
    const rest = restingScale(view)
    const largest = PICK_ZOOM.maxHexPx / HEX_WIDTH
    if (!restsAtCover(view)) {
        const maxScale = Math.max(rest, largest)
        const scale = Math.min(containScale(rect, view), maxScale)
        return scale >= rest * PICK_ZOOM.minGain ? { rect, maxScale } : undefined
    }
    const floor = Math.max(rest, PICK_ZOOM.minHexPx / HEX_WIDTH)
    if (containScale(rect, view) >= floor) {
        return { rect, maxScale: Math.max(floor, largest) }
    }
    const size = { width: view.width / floor, height: view.height / floor }
    const group = nearestGroup(picks, centreOf(shown), size)
    return { rect: unitRectAt(centreOf(group)), maxScale: floor }
}

// Whether every pick lies whole inside the board a view shows.
export function picksInView(picks: readonly HexId[], shown: BoardRect): boolean {
    return picks.every((hexId) => containsBox(shown, hexBox(hexId)))
}

// How the view moves for the picks: fit them (first remembering the view, to return to when the
// step ends), fit them again only if one has left the view, or return to the remembered view.
export type PickMove =
    | { kind: 'fit'; picks: readonly HexId[]; remember: boolean }
    | { kind: 'keep-in-view'; picks: readonly HexId[] }
    | { kind: 'restore' }

// When the map zooms to a step's picks. A step's first picks are fitted; after a placement the
// next picks are fitted again only once one has left the view. A manual pan or zoom stops the
// following until the next step. When the step ends, the view returns to where it was before
// the first zoom. An empty set (a save in flight) moves nothing.
export class PickZoom {
    private step: PickStep | undefined
    private started = false
    private byHand = false
    private remembered = false
    private key = ''

    follow({
        step,
        picks
    }: {
        step: PickStep | undefined
        picks: readonly HexId[]
    }): PickMove | undefined {
        if (step !== this.step) {
            this.step = step
            this.started = false
            this.byHand = false
            this.key = ''
            if (step === undefined && this.remembered) {
                this.remembered = false
                return { kind: 'restore' }
            }
        }
        if (step === undefined || picks.length === 0) {
            return undefined
        }
        const key = picks.join(' ')
        if (!this.started) {
            this.started = true
            this.key = key
            const remember = !this.remembered
            this.remembered = true
            return { kind: 'fit', picks, remember }
        }
        if (key === this.key) {
            return undefined
        }
        this.key = key
        return this.byHand ? undefined : { kind: 'keep-in-view', picks }
    }

    // The player panned or zoomed: the view stays where they left it until the next step.
    moveByHand() {
        if (this.started) {
            this.byHand = true
        }
    }
}

// How far past the board the frame can ever show, in map units: the view at the smallest zoom the
// wrapper allows (the whole map contained), centred across and either at the top under the
// controls strip or centred down (full screen), with a little to spare. `frame` is the wrapper's
// whole view, the strip included. The ground paints only inside it: WebKit keeps a bitmap for all
// of the board's SVG it paints, so ground no view can reach still costs memory on a phone.
export const GROUND_SPARE = 8

export function groundReach(frame: ViewSize, insetTop: number = BOARD_VIEW.insetTop): BoardRect {
    const view = { width: frame.width, height: Math.max(1, frame.height - insetTop) }
    const scale = containScale(BOARD, view)
    if (!(scale > 0) || !Number.isFinite(scale)) {
        return BOARD
    }
    const halfWidth = Math.max(BOARD.width, frame.width / scale) / 2
    const top = Math.min(-insetTop / scale, BOARD.height / 2 - frame.height / scale / 2)
    const bottom = Math.max(
        (frame.height - insetTop) / scale,
        BOARD.height / 2 + frame.height / scale / 2,
        BOARD.height
    )
    const x = BOARD.width / 2 - halfWidth - GROUND_SPARE
    const y = Math.min(0, top) - GROUND_SPARE
    return {
        x,
        y,
        width: 2 * (halfWidth + GROUND_SPARE),
        height: bottom + GROUND_SPARE - y
    }
}
