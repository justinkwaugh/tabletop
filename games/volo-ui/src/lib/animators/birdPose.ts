import type { BoardView } from '$lib/board/geometry.js'
import { PEBBLE_THICKNESS } from '$lib/board/geometry.js'
import { TURN_STEP, turnLook, pieceLook } from '$lib/board/pieces.js'
import type { PieceLook } from '$lib/board/pieceLooks.js'

// What a bird's pose draws on: the board draws each bird at its point and these inside it.
export type BirdPart = 'ground' | 'body' | 'turn' | 'shadow'

export type BirdLooks = { view: BoardView; discs: boolean; tone: 'yellow' | 'blue' }

// A bird's motion, written straight to its nodes. Firefox leaves the offset of a matrix() out of
// the CSS zoom the board is drawn under, so every move is a translate() of its own.
//   ground: where on the board it is, from its point (screen units);
//   lift and bob: how high above the board, in board units, the bob being a hover's idle sway;
//   angle: the way it faces, in degrees clockwise from up the screen, while it turns; at rest
//   the board's own look shows;
//   opacity: the whole bird's, shadow too.
export class BirdPose {
    readonly nodes: Partial<Record<BirdPart, SVGGElement>> = {}
    private at = { x: 0, y: 0, lift: 0, bob: 0, opacity: 1 }
    private facing: number | undefined

    constructor(private readonly looks: () => BirdLooks) {}

    get lift() {
        return this.at.lift
    }
    set lift(lift: number) {
        this.at.lift = lift
        this.write()
    }
    get bob() {
        return this.at.bob
    }
    set bob(bob: number) {
        this.at.bob = bob
        this.write()
    }
    get opacity() {
        return this.at.opacity
    }
    set opacity(opacity: number) {
        this.at.opacity = opacity
        this.write()
    }
    get angle() {
        return this.facing
    }

    get height() {
        return this.at.lift + this.at.bob
    }

    get atRest(): boolean {
        const { x, y, lift, bob, opacity } = this.at
        return (
            x === 0 &&
            y === 0 &&
            lift === 0 &&
            bob === 0 &&
            opacity === 1 &&
            this.facing === undefined
        )
    }

    set(pose: {
        x?: number
        y?: number
        lift?: number
        bob?: number
        opacity?: number
        angle?: number
    }) {
        const { angle, ...rest } = pose
        Object.assign(this.at, rest)
        if ('angle' in pose) this.facing = angle
        this.write()
    }

    reset(lift = 0) {
        this.at = { x: 0, y: 0, lift, bob: 0, opacity: 1 }
        this.facing = undefined
        this.write()
    }

    write() {
        const { ground, body, turn, shadow } = this.nodes
        const { view, discs, tone } = this.looks()
        const { x, y, opacity } = this.at
        const height = this.height
        // Seen straight down a height shows only as a piece drawn a little larger.
        const grow = view.tilt === 1 ? 1 + height / 160 : 1
        const groundMove = x === 0 && y === 0 ? undefined : `translate(${x} ${y})`
        setTransform(ground, groundMove)
        const rise = view.height(height)
        setTransform(
            body,
            rise === 0 && grow === 1
                ? undefined
                : `translate(0 ${-rise})${grow === 1 ? '' : ` scale(${grow})`}`
        )
        setOpacity(body, opacity)
        const shrink = 1 - Math.min(0.3, height / 110)
        setTransform(
            shadow,
            [groundMove, shrink === 1 ? undefined : `scale(${shrink})`].filter(Boolean).join(' ') ||
                undefined
        )
        setOpacity(shadow, opacity * Math.max(0.3, 1 - height / 45))

        const turning = this.facing !== undefined && !discs
        const angle = this.facing ?? 0
        if (turn) {
            const step = angle / TURN_STEP
            const nearest = Math.round(step)
            showTurn(
                turn,
                turning ? turnLook(view, tone, nearest) : undefined,
                (step - nearest) * TURN_STEP,
                view,
                view.height(PEBBLE_THICKNESS) / 2
            )
        }
        if (shadow) {
            const heading = Math.round(angle / 60)
            showTurn(
                shadow,
                turning ? pieceLook(false, view, 'shadow', ((heading % 6) + 6) % 6) : undefined,
                angle - heading * 60,
                view,
                0
            )
        }
    }
}

function setTransform(node: SVGElement | undefined, transform: string | undefined) {
    if (node === undefined) return
    if (transform === undefined) node.removeAttribute('transform')
    else node.setAttribute('transform', transform)
}

function setOpacity(node: SVGElement | undefined, opacity: number) {
    if (node === undefined) return
    node.style.opacity = opacity === 1 ? '' : String(opacity)
}

// While a bird turns, its own look hides and a turning look shows in its place: the nearest
// pre-rendered one, turned the rest of the way on the board's plane about a point `pivot` up the
// piece.
function showTurn(
    node: SVGGElement,
    look: PieceLook | undefined,
    residual: number,
    view: BoardView,
    pivot: number
) {
    const rest = node.querySelector<SVGImageElement>('image.rest')
    const turning = node.querySelector<SVGImageElement>('image.turning')
    if (rest === null || turning === null) return
    if (look === undefined) {
        rest.style.display = ''
        turning.style.display = 'none'
        return
    }
    rest.style.display = 'none'
    turning.style.display = ''
    if (turning.getAttribute('href') !== look.url) {
        turning.setAttribute('href', look.url)
        turning.setAttribute('x', String(look.x))
        turning.setAttribute('y', String(look.y))
        turning.setAttribute('width', String(look.width))
        turning.setAttribute('height', String(look.height))
    }
    if (Math.abs(residual) < 0.01) {
        turning.removeAttribute('transform')
        return
    }
    const radians = (residual * Math.PI) / 180
    const cos = Math.cos(radians)
    const sin = Math.sin(radians)
    const tilt = view.tilt
    const matrix = `matrix(${cos} ${sin * tilt} ${-sin / tilt} ${cos} 0 0)`
    turning.setAttribute(
        'transform',
        pivot === 0 ? matrix : `translate(0 ${-pivot}) ${matrix} translate(0 ${pivot})`
    )
}
