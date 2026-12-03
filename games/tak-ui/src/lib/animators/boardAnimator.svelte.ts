import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import { isPlacePiece, type BoardSize, type HydratedTakGameState } from '@tabletop/tak'
import type { MoveInterrupter, TakGameSession } from '$lib/model/session.svelte.js'
import { SHADOW_OPACITY, STACK_STEP, WALL_HEIGHT, type BoardView } from '$lib/board/geometry.js'
import { layPieces, type PlacedPiece, type ShownBoard } from '$lib/board/pieceLayout.js'
import { pieceTop, stackHeight } from '$lib/board/stackLayout.js'
import type { Stance } from '$lib/board/looks.js'
import { poseOf, setPose } from './svgPose.js'

// A page load, a sync with the server or a switch of view shows the board as it is, unmoved.
const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

// A stack move: the hand lifts clear of everything on its way, slides over the spaces at a steady
// pace, and each piece drops onto its space as the hand passes over it, with a small bounce.
const MOVE = { lift: 0.13, slide: 0.12, drop: 0.13, clearance: 14, bounce: 2.5, bounceTime: 0.1 }
// A placed piece falls onto its space, gathering speed, with a small bounce.
const DROP = { fall: 0.26, height: 70, bounce: 3.5, bounceTime: 0.14 }
// A step without an action (Undo, a step back) ends within QUICK: each piece goes straight back
// over a low arc, a placement lifts off and fades.
const QUICK = 0.18
const QUICK_ARC = 16
const MARK_FADE = 0.15
// A winning road's outline grows along it over `draw`.
const ROAD = { draw: 0.55 }
const DRAW_WAIT = 0.01

type Timeline = gsap.core.Timeline
type Step = TransitionStep<HydratedTakGameState, AnimationContext>

export type BoardLayout = { view: BoardView; size: BoardSize; cap?: number }

export class BoardAnimator implements MoveInterrupter {
    // What the board draws while a step plays, and until the state it leads to is shown.
    shown: ShownBoard | undefined = $derived.by(() => {
        void this.session.gameState
        return undefined
    })
    // The state a step leads to while it plays, so what it brings (a winning road) can be drawn in.
    leadsTo: HydratedTakGameState | undefined = $derived.by(() => {
        void this.session.gameState
        return undefined
    })
    // Pieces leaving the board (an undone placement), drawn where they stood as they go.
    leaving: PlacedPiece[] = $derived.by(() => {
        void this.session.gameState
        return []
    })
    // Pieces in motion, drawn over everything else so they never pass under a stack.
    flying: ReadonlySet<number> = $derived.by(() => {
        void this.session.gameState
        return new Set<number>()
    })

    // A wall a capstone flattens stands until the capstone comes down on it, and after a step back
    // lies flat until the capstone has lifted off it: the stance each such piece keeps till then.
    stances: ReadonlyMap<number, Stance> = $derived.by(() => {
        void this.session.gameState
        return new Map<number, Stance>()
    })

    // The highest point on screen of each piece the hand carries over the board while a move plays,
    // so the frame can rise to keep it in view.
    reach: number[] = $derived.by(() => {
        void this.session.gameState
        return []
    })

    private readonly nodes = new Map<number, SVGGElement>()
    private readonly markNodes = new Set<SVGElement>()
    // The two sides of a winning road's outline, each with its length.
    private readonly roadNodes = new Map<SVGElement, number>()
    private readonly shadowNodes = new Map<string, SVGElement>()
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    private readonly tweened = new Set<object>()
    private landMove: (() => void) | undefined
    // How far each piece carried in the hand falls onto its space, in board height.
    private readonly falls = new Map<number, number>()
    private abandoned: HydratedTakGameState | undefined

    constructor(
        private readonly session: TakGameSession,
        private readonly layout: () => BoardLayout,
        // The pieces as the board draws them now.
        private readonly drawnPieces: () => PlacedPiece[]
    ) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        this.session.moveInterrupter = this
        return () => {
            this.stop()
            this.session.removeGameStateChangeListener(this.listener)
            if (this.session.moveInterrupter === this) this.session.moveInterrupter = undefined
        }
    }

    interrupt() {
        this.stop()
    }

    abandon() {
        if (this.stop()) this.abandoned = this.session.presentingState
    }

    private stop(): boolean {
        const land = this.landMove
        if (land === undefined) return false
        gsap.killTweensOf([...this.tweened])
        land()
        return true
    }

    // The moving node of a piece, inside the group that stands it where it rests.
    piece(id: number): Attachment<SVGGElement> {
        return (node) => {
            this.nodes.set(id, node)
            return () => {
                if (this.nodes.get(id) === node) this.nodes.delete(id)
            }
        }
    }

    // A stack's shadow on the board, by space.
    shadow(key: string): Attachment<SVGElement> {
        return (node) => {
            this.shadowNodes.set(key, node)
            return () => {
                if (this.shadowNodes.get(key) === node) this.shadowNodes.delete(key)
            }
        }
    }

    roadSide(length: number): Attachment<SVGElement> {
        return (node) => {
            this.roadNodes.set(node, length)
            return () => this.roadNodes.delete(node)
        }
    }

    mark(): Attachment<SVGElement> {
        return (node) => {
            this.markNodes.add(node)
            return () => this.markNodes.delete(node)
        }
    }

    private async onGameStateChange(step: Step) {
        try {
            await this.present(step)
        } catch (error) {
            this.shown = undefined
            this.leadsTo = undefined
            this.leaving = []
            this.flying = new Set()
            throw error
        }
    }

    private async present({ kind, to, from, action, animationContext }: Step) {
        if (from === undefined || !ANIMATED_KINDS.has(kind)) return
        const presenting = this.session.presentingState
        if (presenting !== undefined && presenting === this.abandoned) return
        this.abandoned = undefined
        const shownState = this.session.gameState
        const { view, size, cap } = this.layout()
        const quick = action === undefined

        // From where each piece is drawn now (a move being chosen shows its hand) to where the
        // step leaves it: the new board, or after your own Undo of a move, that move lifted again.
        const before = new Map(this.drawnPieces().map((piece) => [piece.id, piece]))
        const target = this.session.restagedBoard(kind, to) ?? boardOf(to)
        const after = layPieces(view, size, target, cap)
        // A wall flattened where it stands, or stood up again, stays put and turns in its time.
        const turning = after.filter((piece) => {
            const was = before.get(piece.id)
            return was !== undefined && sameSpace(was, piece) && was.stance !== piece.stance
        })
        // A stack lifted from with the stack limit on kept its stones' spacing while the move was
        // chosen; the stones left on it settle to their own.
        const settling = after.filter((piece) => {
            const was = before.get(piece.id)
            return (
                was !== undefined &&
                sameSpace(was, piece) &&
                was.stance === piece.stance &&
                was.level === piece.level &&
                was.y !== piece.y
            )
        })
        const arriving = after.filter((piece) => {
            const was = before.get(piece.id)
            return (
                !turning.includes(piece) &&
                !settling.includes(piece) &&
                (was === undefined || was.x !== piece.x || was.y !== piece.y)
            )
        })
        const going = [...before.values()].filter(
            (piece) => !after.some((other) => other.id === piece.id)
        )

        this.shown = target
        this.leadsTo = to
        this.leaving = going
        this.flying = new Set([...arriving, ...going].map((piece) => piece.id))
        const drawing = performance.now()
        await tick()
        const timeline = gsap.timeline()
        animationContext.actionTimeline.add(
            timeline,
            Math.min(DRAW_WAIT, (performance.now() - drawing) / 1000)
        )
        this.tweened.add(timeline)
        const touched: SVGGElement[] = []

        // The hand of a move clears the tallest stack on its way.
        const clear =
            Math.max(0, ...target.stacks.map((stack) => stackHeight(view, size, stack, cap))) +
            MOVE.clearance
        const placed = isPlacePiece(action)
        this.falls.clear()
        const landings = new Map<number, number>()
        const reach: number[] = []
        for (const piece of arriving) {
            const node = this.nodeOf(piece.id)
            touched.push(node)
            const was = before.get(piece.id)
            if (was === undefined) {
                landings.set(piece.id, this.dropIn(node, timeline, quick || !placed, view.rise))
            } else if (quick) {
                landings.set(piece.id, this.goBack(node, was, piece, timeline))
            } else {
                landings.set(
                    piece.id,
                    this.travel(node, was, piece, timeline, view, clear, before, arriving, reach)
                )
            }
        }
        // A stack whose bottom piece arrives casts its shadow as that piece comes down.
        const shadows: SVGElement[] = []
        for (const stack of target.stacks) {
            const landing = landings.get(stack.pieces[0])
            const node = this.shadowNodes.get(`${stack.coords.col},${stack.coords.row}`)
            if (landing === undefined || node === undefined) continue
            shadows.push(node)
            this.tweened.add(node)
            const fade = Math.min(0.12, landing)
            timeline.fromTo(
                node,
                { opacity: 0 },
                { opacity: SHADOW_OPACITY, duration: fade, immediateRender: true },
                landing - fade
            )
        }
        this.reach = reach
        if (turning.length > 0) {
            const stances = new Map<number, Stance>()
            for (const piece of turning) {
                const was = before.get(piece.id)
                if (was === undefined) continue
                stances.set(piece.id, was.stance)
                // The capstone landing on it, or lifting off it.
                const capstone = arriving.find(
                    (other) => sameSpace(other, piece) && other.z > piece.z
                )
                const lands = capstone && landings.get(capstone.id)
                let at = 0
                if (capstone !== undefined && lands !== undefined) {
                    at =
                        was.stance === 'wall'
                            ? Math.max(0, lands - this.lastFall(capstone, quick))
                            : QUICK * 0.35
                }
                timeline.call(() => this.letStand(piece.id), undefined, at)
            }
            this.stances = stances
        }
        for (const piece of settling) {
            const was = before.get(piece.id)
            if (was === undefined) continue
            const node = this.nodeOf(piece.id)
            touched.push(node)
            const pose = poseOf(node)
            this.tweened.add(pose)
            timeline.fromTo(
                pose,
                { y: was.y - piece.y },
                { y: 0, duration: QUICK, ease: 'sine.inOut', immediateRender: true },
                0
            )
        }
        for (const piece of going) {
            const node = this.nodeOf(piece.id)
            touched.push(node)
            this.liftOff(node, timeline, view.rise)
        }
        if (this.markNodes.size > 0) {
            timeline.to([...this.markNodes], { opacity: 0, duration: quick ? QUICK : MARK_FADE }, 0)
        }
        // The winning road's outline grows from the edge it starts on, both sides together, and
        // closes at the other edge, once the last piece is down.
        const road = [...this.roadNodes]
        if (road.length > 0) {
            const drawn = { t: 0 }
            const show = () => {
                for (const [node, length] of road) {
                    node.setAttribute('visibility', drawn.t > 0 ? 'visible' : 'hidden')
                    node.setAttribute('stroke-dasharray', `${length * drawn.t} ${length + 1}`)
                }
            }
            show()
            this.tweened.add(drawn)
            timeline.to(
                drawn,
                {
                    t: 1,
                    duration: quick ? QUICK : ROAD.draw,
                    ease: quick ? 'none' : 'sine.inOut',
                    onUpdate: show
                },
                quick ? 0 : Math.max(0, ...landings.values())
            )
        }

        const land = () => {
            if (this.landMove === land) this.landMove = undefined
            this.tweened.clear()
            for (const node of touched) {
                setPose(node, { x: 0, y: 0, scale: 1 })
                gsap.set(node, { opacity: 1 })
            }
            if (shadows.length > 0) gsap.set(shadows, { clearProps: 'opacity' })
            for (const [node] of road) {
                node.removeAttribute('visibility')
                node.removeAttribute('stroke-dasharray')
            }
            if (this.markNodes.size > 0) gsap.set([...this.markNodes], { clearProps: 'opacity' })
            this.leaving = []
            this.flying = new Set()
            this.reach = []
            if (this.stances.size > 0) this.stances = new Map()
            // A switch of view while the move played has already shown another state.
            if (this.session.gameState !== shownState) {
                this.shown = undefined
                this.leadsTo = undefined
            }
        }
        this.landMove = land
        animationContext.afterAnimations(land)
    }

    private letStand(id: number) {
        if (!this.stances.has(id)) return
        const stances = new Map(this.stances)
        stances.delete(id)
        this.stances = stances
    }

    // How long before it lands a capstone falling onto a wall meets the wall's top: the last
    // stretch of its drop, from the wall's height down to the stone it then lies on.
    private lastFall(capstone: PlacedPiece, quick: boolean): number {
        if (quick) return QUICK * 0.4
        const fall = this.falls.get(capstone.id)
        if (fall === undefined || fall <= 0) return 0
        const below = WALL_HEIGHT - STACK_STEP
        return MOVE.drop * (1 - Math.sqrt(Math.max(0, 1 - below / fall)))
    }

    private nodeOf(id: number): SVGGElement {
        const node = this.nodes.get(id)
        if (node === undefined) throw Error(`Piece ${id} is drawn before it moves`)
        return node
    }

    // A piece carried in the hand: up clear of the stacks on its way, across at a steady pace
    // with the rest of the hand, and down onto its space.
    private travel(
        node: SVGGElement,
        was: PlacedPiece,
        piece: PlacedPiece,
        timeline: Timeline,
        view: BoardView,
        clear: number,
        before: Map<number, PlacedPiece>,
        arriving: PlacedPiece[],
        reach: number[]
    ): number {
        // The hand keeps its shape: each piece rides as far above the hand's lowest piece as it
        // started above it.
        const fellows = arriving
            .map((other) => before.get(other.id))
            .filter((other): other is PlacedPiece => other !== undefined && sameSpace(other, was))
        const lowest = Math.min(...fellows.map((other) => other.z))
        const ride = Math.max(was.z, clear + (was.z - lowest))
        const spaces =
            Math.abs(was.coords.col - piece.coords.col) +
            Math.abs(was.coords.row - piece.coords.row)
        const startCenter = view.center(was.coords)
        const endCenter = view.center(piece.coords)
        reach.push(pieceTop(view, Math.min(startCenter.y, endCenter.y), ride, piece.stance))
        const up = { x: was.x - piece.x, y: startCenter.y - view.height(ride) - piece.y }
        const over = { x: 0, y: endCenter.y - view.height(ride) - piece.y }
        const pose = poseOf(node)
        this.tweened.add(pose)
        timeline.set(pose, { x: was.x - piece.x, y: was.y - piece.y }, 0)
        const lift = ride > was.z + 0.5 ? MOVE.lift : 0
        if (lift > 0) timeline.to(pose, { ...up, duration: lift, ease: 'power1.out' }, 0)
        const slide = spaces * MOVE.slide
        if (slide > 0) timeline.to(pose, { ...over, duration: slide, ease: 'none' }, lift)
        const down = lift + slide
        timeline.to(pose, { x: 0, y: 0, duration: MOVE.drop, ease: 'power2.in' }, down)
        this.falls.set(piece.id, ride - piece.z)
        this.bounce(pose, timeline, down + MOVE.drop, MOVE.bounce * view.rise, MOVE.bounceTime)
        return down + MOVE.drop
    }

    // A placed piece falls in from above, seen almost at once, gathering speed, then bounces.
    private dropIn(node: SVGGElement, timeline: Timeline, quick: boolean, rise: number): number {
        const pose = poseOf(node)
        this.tweened.add(pose)
        this.tweened.add(node)
        const fall = quick ? QUICK * 0.8 : DROP.fall
        timeline.fromTo(
            pose,
            { y: -DROP.height * rise },
            { y: 0, duration: fall, ease: 'power2.in', immediateRender: true },
            0
        )
        timeline.fromTo(
            node,
            { opacity: 0 },
            { opacity: 1, duration: fall * 0.25, immediateRender: true },
            0
        )
        if (!quick) this.bounce(pose, timeline, fall, DROP.bounce * rise, DROP.bounceTime)
        return fall
    }

    // An undone placement lifts off, seen rising before it fades.
    private liftOff(node: SVGGElement, timeline: Timeline, rise: number) {
        const pose = poseOf(node)
        this.tweened.add(pose)
        this.tweened.add(node)
        timeline.to(pose, { y: -40 * rise, duration: QUICK, ease: 'power1.out' }, 0)
        timeline.to(node, { opacity: 0, duration: QUICK, ease: 'power2.in' }, 0)
    }

    // Undo and steps back: straight to where it was, over a low arc.
    private goBack(
        node: SVGGElement,
        was: PlacedPiece,
        piece: PlacedPiece,
        timeline: Timeline
    ): number {
        const pose = poseOf(node)
        this.tweened.add(pose)
        const dx = was.x - piece.x
        const dy = was.y - piece.y
        timeline.set(pose, { x: dx, y: dy }, 0)
        timeline.to(pose, { x: 0, duration: QUICK, ease: 'sine.inOut' }, 0)
        timeline.to(
            pose,
            {
                keyframes: [
                    { y: dy / 2 - QUICK_ARC, duration: QUICK / 2, ease: 'sine.out' },
                    { y: 0, duration: QUICK / 2, ease: 'sine.in' }
                ]
            },
            0
        )
        return QUICK
    }

    private bounce(pose: object, timeline: Timeline, at: number, height: number, duration: number) {
        timeline.to(
            pose,
            {
                keyframes: [
                    { y: -height, duration: duration * 0.45, ease: 'power1.out' },
                    { y: 0, duration: duration * 0.55, ease: 'power1.in' }
                ]
            },
            at
        )
    }
}

function sameSpace(a: PlacedPiece, b: PlacedPiece): boolean {
    return a.coords.col === b.coords.col && a.coords.row === b.coords.row
}

export function boardOf(state: HydratedTakGameState): ShownBoard {
    return {
        stacks: state.board.stacks.map((stack) => ({
            coords: stack.coords,
            pieces: stack.pieces,
            wall: stack.wall === true
        }))
    }
}
