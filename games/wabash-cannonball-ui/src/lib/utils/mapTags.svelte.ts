import type { Point } from '@tabletop/common'
import { mapHex, type HexId } from '@tabletop/wabash-cannonball'
import { namedHexAt } from './nameTag.js'
import type { BoardRect } from './pickFocus.js'

// A press held this long without moving is a long press: it shows the city's tag and never picks.
export const LONG_PRESS = { ms: 500, slopPx: 8 }

type TagSource = 'pointer' | 'focus' | 'press'
export type Tagged = { hexId: HexId; view: BoardRect | undefined; source: TagSource }

type Press = { x: number; y: number; at: number; timer: ReturnType<typeof setTimeout> }

// Which city's name tag the map shows: the one under a mouse or pen, the city pick with keyboard
// focus, or the one under a finger held still (a long press, which stays until the next touch).
// `shown` reads the part of the board on screen, so the tag is placed inside it.
export class MapTags {
    tagged: Tagged | undefined = $state()
    #press: Press | undefined
    #longPressed = false
    readonly #shown: () => BoardRect | undefined

    constructor(shown: () => BoardRect | undefined) {
        this.#shown = shown
    }

    #show(hexId: HexId | undefined, source: TagSource) {
        if (hexId === undefined) {
            if (this.tagged?.source === source) this.tagged = undefined
            return
        }
        if (this.tagged?.hexId === hexId && this.tagged.source === source) return
        this.tagged = { hexId, view: this.#shown(), source }
    }

    // A mouse or pen over the board, with no button held: the city under it, or none.
    hover(point: Point | undefined) {
        this.#show(point ? namedHexAt(point)?.id : undefined, 'pointer')
    }

    leave() {
        this.#show(undefined, 'pointer')
    }

    // A finger down: any tag goes; held still long enough, the city under it shows.
    touchStart(client: Point, point: Point | undefined, at: number) {
        this.#cancelPress()
        this.#longPressed = false
        this.tagged = undefined
        const hexId = point ? namedHexAt(point)?.id : undefined
        const timer = setTimeout(() => {
            if (hexId) this.#show(hexId, 'press')
        }, LONG_PRESS.ms)
        this.#press = { ...client, at, timer }
    }

    touchMove(client: Point) {
        const press = this.#press
        if (press && Math.hypot(client.x - press.x, client.y - press.y) > LONG_PRESS.slopPx) {
            this.#cancelPress()
        }
    }

    touchEnd(at: number) {
        const press = this.#press
        this.#longPressed = press !== undefined && at - press.at >= LONG_PRESS.ms
        this.#cancelPress()
    }

    touchCancel() {
        this.#cancelPress()
    }

    // A mouse button down: the hover tag steps aside while the map is dragged.
    pointerDown() {
        this.#longPressed = false
        this.leave()
    }

    // Keyboard focus on a pick shows its hex's tag, if the hex is a named city.
    focus(hexId: HexId | undefined) {
        this.#show(hexId && mapHex(hexId).name ? hexId : undefined, 'focus')
    }

    blur() {
        this.#show(undefined, 'focus')
    }

    // Whether the click that ends a press may pick: never after a long press.
    takesClick(): boolean {
        const takes = !this.#longPressed
        this.#longPressed = false
        return takes
    }

    #cancelPress() {
        if (this.#press) clearTimeout(this.#press.timer)
        this.#press = undefined
    }
}
