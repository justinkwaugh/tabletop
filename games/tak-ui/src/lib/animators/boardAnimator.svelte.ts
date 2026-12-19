import type { OffsetCoordinates } from '@tabletop/common'
import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import type { AnimationContext, TransitionStep } from '@tabletop/frontend-components'
import {
    isMoveStack,
    isPlacePiece,
    type BoardSize,
    type HydratedTakGameState,
    type MoveStack
} from '@tabletop/tak'
import type { MoveInterrupter, TakGameSession } from '$lib/model/session.svelte.js'
import { SHADOW_OPACITY, CELL, STACK_STEP, type BoardView } from '$lib/board/geometry.js'
import { stagedBoard } from '$lib/board/movePlan.js'
import { layPieces, type PlacedPiece, type ShownBoard } from '$lib/board/pieceLayout.js'
import { HAND_HOVER, pieceTop, standingHeight, wallHeight } from '$lib/board/stackLayout.js'
import type { Stance } from '$lib/board/looks.js'
import { poseOf, setPose, type Pose } from './svgPose.js'
import { ANIMATED_KINDS } from './animatedKinds.js'

// While a move is chosen, and as any move plays: a tapped stack rises into the hand, the hand carries over the next space
// and its bottom piece drops there with a small bounce. A tap further along the line carries the
// hand over each space in turn, pausing over each till the piece it drops there is nearly down. A
// tap during any of it picks up the pieces from where they are, so none of it holds a player up.
const HAND = { lift: 0.18, carry: 0.21, pause: 0.085, fall: 0.165, bounce: 2.5, bounceTime: 0.13 }
// Another player's move, or one played again, plays as the taps of one would, but the hand goes
// straight on from each space it drops on rather than waiting over it.
const REPLAY_PAUSE = 0
// A placed piece falls onto its space from higher than the hand drops one, at the same pace,
// gathering speed, bounces and settles with a second, smaller bounce. Its shadow waits on the
// space and closes in under it as it falls.
const DROP_HEIGHT = 70
const DROP = {
    height: DROP_HEIGHT,
    fall: HAND.fall * Math.sqrt(DROP_HEIGHT / HAND_HOVER),
    bounce: 3.5,
    bounceTime: 0.14,
    settle: 1.2,
    settleTime: 0.08,
    shadowFrom: 0.3,
    appear: 0.04
}
// How far through the carry (sine.inOut across) a piece is clear of the stack it leaves: two
// stones' half widths, 0.65 of a space.
const CLEARS = Math.acos(1 - 2 * 0.65) / Math.PI
// A capstone flattening a wall comes down on it hard: the wall lies flat as they meet, the capstone
// bounces higher than a dropped piece does and the stack under it gives a little and springs back.
const THUMP = { bounce: 5, jolt: 1.6, joltTime: 0.12 }
// A step without an action (Undo, a step back) ends within QUICK: each piece goes straight back
// over a low arc, a placement is lifted away and fades near the top.
const QUICK = 0.18
const QUICK_ARC = 16
const MARK_FADE = 0.15
// A winning road's outline grows along it over `draw` from when the last piece touches down,
// slowing as it reaches the far edge.
const ROAD = { draw: 0.6 }
const DRAW_WAIT = 0.01
// The frame eases up over what rises out of it as a step or a change to the move being chosen
// starts, over RAISE or half the motion, whichever is shorter, and down to what the board it
// leaves needs over the same length as the motion ends. The board shrinks to keep it in view.
const RAISE = 0.3
// How far, in board units, the board may slide down for pieces passing over the far rows.
const SLIDE = 90

type Timeline = gsap.core.Timeline
// A held piece the hand takes to another space, or lets go of.
type Leg = { node: SVGGElement; was: PlacedPiece; piece: PlacedPiece }
type Step = TransitionStep<HydratedTakGameState, AnimationContext>

// `square`: square stones rather than shaped ones.
export type BoardLayout = { view: BoardView; size: BoardSize; square: boolean }

// A wall a capstone comes down on, and how tall it stands.
type Wall = { coords: OffsetCoordinates; height: number }

// How far the frame rises above the board's own (`BoardView.raised`), and how much of that makes
// it taller rather than sliding the board down.
type Raise = { raise: number; grow: number }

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
    // Pieces in motion drawn other than in their place: among the stacks of the space they are
    // over, above that stack, or over everything else (riding clear above every stack). A carried
    // piece keeps to the space it leaves till clear of it, or, toward the viewer, till it is above
    // the stack it goes over, so it never jumps in front of a nearer stack or behind one it is over.
    drawnWith: ReadonlyMap<number, DrawnWith> = $derived.by(() => {
        void this.session.gameState
        return new Map<number, DrawnWith>()
    })

    // A wall a capstone flattens stands until the capstone comes down on it, and after a step back
    // lies flat until the capstone has lifted off it: the stance each such piece keeps till then.
    stances: ReadonlyMap<number, Stance> = $derived.by(() => {
        void this.session.gameState
        return new Map<number, Stance>()
    })

    private readonly nodes = new Map<number, SVGGElement>()
    private readonly markNodes = new Set<SVGElement>()
    // Each part of the winning road, and how to draw it grown a fraction of the way along, or
    // (undefined) whole.
    private readonly roadNodes = new Map<SVGElement, (node: SVGElement, t?: number) => void>()
    private readonly shadowNodes = new Map<string, SVGElement>()
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    private readonly tweened = new Set<object>()
    private landMove: (() => void) | undefined
    // How far each piece carried in the hand falls onto its space, in board height.
    private readonly falls = new Map<number, number>()
    // When a capstone the hand lets go of meets the top of the wall it flattens.
    private readonly meetsWall = new Map<number, number>()
    private abandoned: object | undefined
    // The motion of the latest change to the move being chosen, and the nodes it moves.
    private staging: { timeline: Timeline; nodes: SVGElement[] } | undefined
    private pendingStage: object | undefined
    private handShadeNode: SVGGElement | undefined
    private frameNode: SVGSVGElement | undefined
    // The frame as drawn, and the view it was drawn in.
    private drawnRaise: Raise = { raise: 0, grow: 0 }
    private drawnView: BoardView | undefined
    // The frame while motion eases it; until then, and after, the frame is the board's own.
    private raising: Raise | undefined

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
        if (this.stop()) this.abandoned = this.session.presenting
    }

    private stop(): boolean {
        this.settleStaged()
        const land = this.landMove
        if (land === undefined) {
            this.endRaise()
            return false
        }
        gsap.killTweensOf([...this.tweened])
        // With every tween in it, as a carry's own.
        for (const tweened of this.tweened) {
            if (tweened instanceof gsap.core.Timeline) tweened.kill()
        }
        land()
        return true
    }

    // A tap while a move is chosen: every piece goes from where it is drawn to where the tap leaves
    // it, the hand carrying, rising or letting a piece fall.
    restage(change: () => void) {
        if (this.landMove !== undefined) {
            change()
            return
        }
        const { view } = this.layout()
        const before = this.drawnFrom(this.settleStaged())
        const shade = this.handShadeNode && shadeAt(this.handShadeNode)
        // The frame stays as it is till the change's motion eases it.
        this.raising ??= { ...this.drawnRaise }
        change()
        // Once drawn: a stack the tap starts has its shadow.
        const pending = {}
        this.pendingStage = pending
        void tick().then(() => {
            if (this.pendingStage !== pending) return
            this.pendingStage = undefined
            this.playRestage(before, shade, view)
        })
    }

    private playRestage(
        before: Map<number, PlacedPiece>,
        shade: { x: number; y: number } | undefined,
        view: BoardView
    ) {
        const after = this.drawnPieces()
        const timeline = gsap.timeline()
        const nodes: SVGElement[] = []
        const legs: Leg[] = []
        for (const piece of after) {
            const was = before.get(piece.id)
            if (was === undefined || samePlace(was, piece)) continue
            const node = this.nodes.get(piece.id)
            if (node === undefined) continue
            nodes.push(node)
            if (was.held && (!piece.held || !sameSpace(was, piece))) {
                legs.push({ node, was, piece })
            } else {
                this.handMove(node, was, piece, timeline, view)
            }
        }
        const drawnWith = new Map<number, DrawnWith>()
        const reach: number[] = []
        const times = this.routeHand(legs, timeline, view, drawnWith, reach)
        const landings = new Map(
            legs
                .filter((leg) => !leg.piece.held)
                .map((leg) => [leg.piece.id, times.get(leg.piece.id) ?? 0])
        )
        const handArrives = Math.max(
            HAND.carry,
            ...legs.filter((leg) => leg.piece.held).map((leg) => times.get(leg.piece.id) ?? 0)
        )
        // A piece let fall on an empty space casts its shadow as it comes down.
        const stacks = (this.session.staged ?? boardOf(this.session.gameState)).stacks
        for (const stack of stacks) {
            const landing = landings.get(stack.pieces[0])
            const node = this.shadowNodes.get(`${stack.coords.col},${stack.coords.row}`)
            if (landing === undefined || node === undefined) continue
            nodes.push(node)
            this.shadowIn(node, timeline, landing, HAND_HOVER, view)
        }
        // The hand's shadow follows it, or darkens as it lifts.
        const shadeNode = this.handShadeNode
        if (shadeNode !== undefined) {
            nodes.push(shadeNode)
            const to = shadeAt(shadeNode)
            if (shade === undefined) {
                timeline.fromTo(
                    shadeNode,
                    { opacity: 0 },
                    { opacity: 1, duration: HAND.lift, immediateRender: true },
                    0
                )
            } else if (shade.x !== to.x || shade.y !== to.y) {
                const across = Math.abs(shade.x - to.x) > 1 || Math.abs(shade.y - to.y) > CELL / 3
                timeline.fromTo(
                    poseOf(shadeNode),
                    { x: shade.x - to.x, y: shade.y - to.y },
                    {
                        x: 0,
                        y: 0,
                        duration: across ? handArrives : HAND.fall,
                        ease: 'sine.inOut',
                        immediateRender: true
                    },
                    0
                )
            }
        }
        this.drawnWith = drawnWith
        this.raiseFrame(timeline, reach)
        timeline.call(
            () => {
                this.settleStaged()
                this.endRaise()
            },
            undefined,
            timeline.duration()
        )
        this.staging = { timeline, nodes }
    }

    // Ends the motion of a change to the move being chosen, and gives where each piece it moved
    // was drawn from where it rests.
    private settleStaged(): Map<number, Pose> {
        this.pendingStage = undefined
        const offsets = new Map<number, Pose>()
        const staging = this.staging
        if (staging === undefined) return offsets
        this.staging = undefined
        staging.timeline.kill()
        for (const [id, node] of this.nodes) {
            if (!staging.nodes.includes(node)) continue
            const pose = poseOf(node)
            offsets.set(id, { x: pose.x, y: pose.y, scale: pose.scale })
        }
        for (const node of staging.nodes) setPose(node, { x: 0, y: 0, scale: 1 })
        if (staging.nodes.length > 0) gsap.set(staging.nodes, { clearProps: 'opacity' })
        this.drawnWith = new Map()
        return offsets
    }

    // Each piece where it is drawn now, part way through any motion it was in.
    private drawnFrom(offsets: Map<number, Pose>): Map<number, PlacedPiece> {
        return new Map(
            this.drawnPieces().map((piece) => {
                const offset = offsets.get(piece.id)
                const at = offset
                    ? {
                          ...piece,
                          x: piece.x + offset.x,
                          y: piece.y + offset.y,
                          scale: (piece.scale ?? 1) * offset.scale
                      }
                    : piece
                return [piece.id, at]
            })
        )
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

    // A stroked part of the road, `length` long, grown by its dashes.
    roadSide(length: number): Attachment<SVGElement> {
        return this.roadPart((node, t) => {
            if (t === undefined) node.removeAttribute('stroke-dasharray')
            else node.setAttribute('stroke-dasharray', `${length * t} ${length + 1}`)
        })
    }

    // A filled part of the road, drawn grown a fraction of the way along by `grown`.
    roadFill(grown: (t: number) => string): Attachment<SVGElement> {
        return this.roadPart((node, t) => node.setAttribute('d', grown(t ?? 1)))
    }

    private roadPart(draw: (node: SVGElement, t?: number) => void): Attachment<SVGElement> {
        return (node) => {
            this.roadNodes.set(node, draw)
            return () => this.roadNodes.delete(node)
        }
    }

    // The shadow the lifted hand casts on the surface under it.
    handShade(): Attachment<SVGGElement> {
        return (node) => {
            this.handShadeNode = node
            return () => {
                if (this.handShadeNode === node) this.handShadeNode = undefined
            }
        }
    }

    mark(): Attachment<SVGElement> {
        return (node) => {
            this.markNodes.add(node)
            return () => this.markNodes.delete(node)
        }
    }

    // The board's frame, written to its view box: the board's own, raised over any stack taller
    // than it keeps room for, and while motion plays, eased as `raiseFrame` sets out. A switch of
    // view draws the new view in its own frame at once.
    readonly frame: Attachment<SVGSVGElement> = (svg) => {
        this.frameNode = svg
        const settled = this.framing([])
        if (this.raising === undefined) this.drawFrame(settled)
        return () => {
            if (this.frameNode === svg) this.frameNode = undefined
        }
    }

    // How far the frame rises over the pieces drawn, and over `reach`, the highest points of
    // pieces in motion. Stacks taller than the frame keeps room for raise it, and the board
    // shrinks to keep them in view. The hand and pieces carried over the far rows only pass: for
    // them the board slides down first, its near edge passing under the controls below it, and
    // the frame grows only for what that leaves out.
    private framing(reach: readonly number[]): Raise {
        const { view, size, square } = this.layout()
        const top = (piece: PlacedPiece) =>
            pieceTop(
                view,
                view.center(piece.coords).y,
                piece.z,
                piece.stance,
                standingHeight(size, piece.id, piece.stance, square)
            )
        const pieces = this.drawnPieces()
        const lasting = view.raiseFor(pieces.filter((piece) => !piece.held).map(top))
        const raise = view.raiseFor([...pieces.map(top), ...reach])
        return { raise, grow: lasting + Math.max(0, raise - lasting - SLIDE) }
    }

    // Written straight to the board's attributes, so easing it costs no reactive update a frame.
    private drawFrame(at: Raise) {
        const { view } = this.layout()
        const same =
            view === this.drawnView &&
            at.raise === this.drawnRaise.raise &&
            at.grow === this.drawnRaise.grow
        this.drawnRaise = { raise: at.raise, grow: at.grow }
        const svg = this.frameNode
        if (svg === undefined || (same && svg.hasAttribute('viewBox'))) return
        this.drawnView = view
        const frame = view.raised(at.raise, at.grow)
        svg.setAttribute('viewBox', `${frame.x} ${frame.y} ${frame.width} ${frame.height}`)
        svg.setAttribute('width', String(frame.width))
        svg.setAttribute('height', String(frame.height))
    }

    // Eases the frame up over what rises out of it as `timeline` plays (the pieces it leaves drawn,
    // and each piece in motion at its highest), from where it is drawn now, and down to what the
    // board it leaves needs as it ends.
    private raiseFrame(timeline: Timeline, reach: readonly number[]) {
        const end = timeline.duration()
        const length = Math.min(RAISE, end / 2)
        const from = { ...this.drawnRaise }
        const peak = this.framing(reach)
        const settled = this.framing([])
        const highest = {
            raise: Math.max(peak.raise, from.raise),
            grow: Math.max(peak.grow, from.grow)
        }
        const raising = { ...from }
        this.raising = raising
        const onUpdate = () => this.drawFrame(raising)
        if (highest.raise !== from.raise || highest.grow !== from.grow) {
            timeline.to(raising, { ...highest, duration: length, ease: 'power2.out', onUpdate }, 0)
        }
        if (settled.raise !== highest.raise || settled.grow !== highest.grow) {
            timeline.to(
                raising,
                { ...settled, duration: length, ease: 'power2.inOut', onUpdate },
                end - length
            )
        }
    }

    // Motion over or cut short: the frame is the board's own again.
    private endRaise() {
        if (this.raising === undefined) return
        this.raising = undefined
        this.drawFrame(this.framing([]))
    }

    private async onGameStateChange(step: Step) {
        try {
            await this.present(step)
        } catch (error) {
            this.shown = undefined
            this.leadsTo = undefined
            this.leaving = []
            this.drawnWith = new Map()
            this.endRaise()
            throw error
        }
    }

    private async present({ kind, to, from, action, animationContext }: Step) {
        if (from === undefined || !ANIMATED_KINDS.has(kind)) return
        const presenting = this.session.presenting
        if (presenting !== undefined && presenting === this.abandoned) return
        this.abandoned = undefined
        const shownState = this.session.gameState
        const { view, size, square } = this.layout()
        const quick = action === undefined

        // From where each piece is drawn now (a move being chosen shows its hand) to where the
        // step leaves it: the new board, or after your own Undo of a move, that move lifted again.
        const before = this.drawnFrom(this.settleStaged())
        const target = this.session.restagedBoard(kind, to) ?? boardOf(to)
        const after = layPieces(view, size, target, square)
        // A wall flattened where it stands, or stood up again, stays put and turns in its time.
        const turning = after.filter((piece) => {
            const was = before.get(piece.id)
            return was !== undefined && sameSpace(was, piece) && was.stance !== piece.stance
        })
        // Seen straight down, stones that stay where they are move up or down their stack, or
        // between it and the small stack beside its foot, as stones come onto it or go.
        const settling = after.filter((piece) => {
            const was = before.get(piece.id)
            return (
                was !== undefined &&
                !was.held &&
                sameSpace(was, piece) &&
                was.stance === piece.stance &&
                was.level === piece.level &&
                !samePlace(was, piece)
            )
        })
        const arriving = after.filter((piece) => {
            const was = before.get(piece.id)
            return (
                !turning.includes(piece) &&
                !settling.includes(piece) &&
                (was === undefined || !samePlace(was, piece))
            )
        })
        const going = [...before.values()].filter(
            (piece) => !after.some((other) => other.id === piece.id)
        )

        // The frame stays as it is till the step's motion eases it.
        this.raising ??= { ...this.drawnRaise }
        this.shown = target
        this.leadsTo = to
        this.leaving = going
        // Each piece set to move keeps to its own space till it is clear; pieces going rise
        // over everything.
        const drawnWith = new Map<number, DrawnWith>()
        for (const piece of arriving) {
            const was = before.get(piece.id)
            if (was === undefined) continue
            drawnWith.set(piece.id, handOrder(was))
        }
        for (const piece of going) drawnWith.set(piece.id, 'top')
        this.drawnWith = drawnWith
        const drawing = performance.now()
        await tick()
        const timeline = gsap.timeline()
        animationContext.actionTimeline.add(
            timeline,
            Math.min(DRAW_WAIT, (performance.now() - drawing) / 1000)
        )
        this.tweened.add(timeline)
        const touched: SVGGElement[] = []

        const placed = isPlacePiece(action)
        this.falls.clear()
        this.meetsWall.clear()
        // Walls standing where the hand lets a capstone fall on them.
        const walls: Wall[] = turning
            .filter((piece) => before.get(piece.id)?.stance === 'wall')
            .map((piece) => ({ coords: piece.coords, height: wallHeight(size, piece.id, square) }))
        const landings = new Map<number, number>()
        const reach: number[] = []
        // Your own move's last tap: the hand carries on as it did for every tap before.
        const legs: Leg[] = []
        // Another player's move, or one played again: the stack rises into the hand as yours does
        // when you tap it, and the hand takes it on as it would at each of your taps.
        const lifted =
            !quick && isMoveStack(action) && ![...before.values()].some((piece) => piece.held)
                ? liftedHand(view, size, from, action, square)
                : undefined
        const raised: Leg[] = []
        for (const piece of arriving) {
            const node = this.nodeOf(piece.id)
            touched.push(node)
            const was = before.get(piece.id)
            if (was === undefined) {
                landings.set(piece.id, this.dropIn(node, timeline, quick || !placed, view.rise))
            } else if (quick) {
                landings.set(piece.id, this.goBack(node, was, piece, timeline))
            } else if (was.held) {
                this.tweened.add(poseOf(node))
                legs.push({ node, was, piece })
                this.falls.set(piece.id, HAND_HOVER)
            } else {
                const held = lifted?.get(piece.id)
                if (held === undefined) {
                    landings.set(piece.id, this.goBack(node, was, piece, timeline))
                    continue
                }
                this.tweened.add(poseOf(node))
                raised.push({ node, was: held, piece })
                this.falls.set(piece.id, HAND_HOVER)
            }
        }
        for (const [id, time] of this.routeHand(legs, timeline, view, drawnWith, reach, walls)) {
            landings.set(id, time)
        }
        if (raised.length > 0) {
            // The hand sets off once the stack is up in it.
            const route = gsap.timeline({ paused: true })
            this.tweened.add(route)
            const times = this.routeHand(raised, route, view, drawnWith, reach, walls, REPLAY_PAUSE)
            for (const [id, time] of times) {
                landings.set(id, time + HAND.lift)
                const meets = this.meetsWall.get(id)
                if (meets !== undefined) this.meetsWall.set(id, meets + HAND.lift)
            }
            timeline.add(route.play(0), HAND.lift)
            // Up off its stack into the hand.
            for (const { node, was: held, piece } of raised) {
                const was = before.get(piece.id)
                if (was === undefined) continue
                const pose = poseOf(node)
                const lift = { duration: HAND.lift, immediateRender: true }
                timeline.fromTo(
                    pose,
                    { x: was.x - piece.x },
                    { x: held.x - piece.x, ease: 'sine.inOut', ...lift },
                    0
                )
                timeline.fromTo(
                    pose,
                    { y: was.y - piece.y },
                    { y: held.y - piece.y, ease: 'power2.out', ...lift },
                    0
                )
            }
        }
        // The hand's route sets where each piece it carries is drawn as it sets off.
        this.drawnWith = new Map(drawnWith)
        // A stack whose bottom piece arrives casts its shadow as that piece comes down.
        const shadows: SVGElement[] = []
        for (const stack of target.stacks) {
            const landing = landings.get(stack.pieces[0])
            const node = this.shadowNodes.get(`${stack.coords.col},${stack.coords.row}`)
            if (landing === undefined || node === undefined) continue
            shadows.push(node)
            this.tweened.add(node)
            const bottom = before.get(stack.pieces[0])
            if (!quick && (bottom === undefined ? placed : bottom.held)) {
                this.tweened.add(poseOf(node))
                this.shadowIn(node, timeline, landing, bottom ? HAND_HOVER : DROP.height, view)
                continue
            }
            const fade = Math.min(0.12, landing)
            timeline.fromTo(
                node,
                { opacity: 0 },
                { opacity: SHADOW_OPACITY, duration: fade, immediateRender: true },
                landing - fade
            )
        }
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
                            ? (this.meetsWall.get(capstone.id) ??
                              Math.max(
                                  0,
                                  lands -
                                      this.lastFall(
                                          capstone,
                                          wallHeight(size, piece.id, square),
                                          quick
                                      )
                              ))
                            : QUICK * 0.35
                }
                if (was.stance === 'wall' && !quick && capstone !== undefined && lands) {
                    // The stack under the capstone gives as it lands.
                    for (const below of after) {
                        if (!sameSpace(below, piece) || below.z >= capstone.z) continue
                        const node = this.nodeOf(below.id)
                        touched.push(node)
                        const pose = poseOf(node)
                        this.tweened.add(pose)
                        timeline.to(
                            pose,
                            {
                                keyframes: [
                                    {
                                        y: THUMP.jolt * view.rise,
                                        duration: THUMP.joltTime * 0.35,
                                        ease: 'power2.out'
                                    },
                                    { y: 0, duration: THUMP.joltTime * 0.65, ease: 'sine.inOut' }
                                ]
                            },
                            lands
                        )
                    }
                }
                timeline.call(() => this.letStand(piece.id), undefined, at)
            }
            this.stances = stances
        }
        // A stack the move lands on makes room as the last piece comes down on it; one it lifts
        // from settles as the hand rises.
        for (const piece of settling) {
            const was = before.get(piece.id)
            if (was === undefined) continue
            const node = this.nodeOf(piece.id)
            touched.push(node)
            const pose = poseOf(node)
            this.tweened.add(pose)
            const lands = Math.max(
                0,
                ...after
                    .filter((other) => sameSpace(other, piece) && landings.has(other.id))
                    .map((other) => landings.get(other.id) ?? 0)
            )
            timeline.fromTo(
                pose,
                { ...poseFrom(was, piece) },
                {
                    x: 0,
                    y: 0,
                    scale: 1,
                    duration: QUICK,
                    ease: 'sine.inOut',
                    immediateRender: true
                },
                Math.max(0, lands - QUICK)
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
                for (const [node, draw] of road) {
                    node.setAttribute('visibility', drawn.t > 0 ? 'visible' : 'hidden')
                    draw(node, drawn.t)
                }
            }
            show()
            this.tweened.add(drawn)
            timeline.to(
                drawn,
                {
                    t: 1,
                    duration: quick ? QUICK : ROAD.draw,
                    ease: quick ? 'none' : 'sine.out',
                    onUpdate: show
                },
                quick ? 0 : Math.max(0, ...landings.values())
            )
        }
        this.raiseFrame(timeline, reach)

        const land = () => {
            if (this.landMove === land) this.landMove = undefined
            this.tweened.clear()
            for (const node of touched) {
                setPose(node, { x: 0, y: 0, scale: 1 })
                gsap.set(node, { opacity: 1 })
            }
            for (const node of shadows) setPose(node, { x: 0, y: 0 })
            if (shadows.length > 0) gsap.set(shadows, { clearProps: 'opacity' })
            for (const [node, draw] of road) {
                node.removeAttribute('visibility')
                draw(node)
            }
            if (this.markNodes.size > 0) gsap.set([...this.markNodes], { clearProps: 'opacity' })
            this.leaving = []
            this.drawnWith = new Map()
            if (this.stances.size > 0) this.stances = new Map()
            // A switch of view while the move played has already shown another state.
            if (this.session.gameState !== shownState) {
                this.shown = undefined
                this.leadsTo = undefined
            }
            this.endRaise()
        }
        this.landMove = land
        animationContext.afterAnimations(land)
    }

    // How a piece in motion is drawn from now: as given, or in its own place.
    private drawWith(id: number, how?: DrawnWith) {
        if (how === undefined && !this.drawnWith.has(id)) return
        const drawnWith = new Map(this.drawnWith)
        if (how === undefined) drawnWith.delete(id)
        else drawnWith.set(id, how)
        this.drawnWith = drawnWith
    }

    private letStand(id: number) {
        if (!this.stances.has(id)) return
        const stances = new Map(this.stances)
        stances.delete(id)
        this.stances = stances
    }

    // How long before it lands a capstone falling onto a wall `height` tall meets the wall's top:
    // the last stretch of its drop, from the wall's height down to the stone it then lies on.
    private lastFall(capstone: PlacedPiece, height: number, quick: boolean): number {
        if (quick) return QUICK * 0.4
        const fall = this.falls.get(capstone.id)
        if (fall === undefined || fall <= 0) return 0
        const below = height - STACK_STEP
        return HAND.fall * (1 - Math.sqrt(Math.max(0, 1 - below / fall)))
    }

    private nodeOf(id: number): SVGGElement {
        const node = this.nodes.get(id)
        if (node === undefined) throw Error(`Piece ${id} is drawn before it moves`)
        return node
    }

    // The shadow of a piece falling onto an empty space waits on it, faint and away from the lamp,
    // and closes in under the piece, darkening, as it falls from `height` to land at `landing`.
    private shadowIn(
        node: SVGElement,
        timeline: Timeline,
        landing: number,
        height: number,
        view: BoardView
    ) {
        const fall = Math.min(landing, height === HAND_HOVER ? HAND.fall : landing)
        timeline.fromTo(
            poseOf(node),
            { ...view.shadowShift(height) },
            { x: 0, y: 0, duration: fall, ease: 'power2.in', immediateRender: true },
            landing - fall
        )
        timeline.fromTo(
            node,
            { opacity: 0 },
            { opacity: SHADOW_OPACITY * DROP.shadowFrom, duration: 0.01, immediateRender: true },
            0
        )
        timeline.to(
            node,
            { opacity: SHADOW_OPACITY, duration: fall, ease: 'power2.in' },
            landing - fall
        )
    }

    // The held pieces the hand takes on to other spaces: it stops over each space in turn, its
    // bottom piece dropping there, and goes on. Gives when each piece lands, or for a piece still
    // held, when the hand gets where it stays.
    private routeHand(
        legs: Leg[],
        timeline: Timeline,
        view: BoardView,
        // Each piece's drawing order as it sets off, filled in.
        drawnWith: Map<number, DrawnWith>,
        reach: number[],
        walls: Wall[] = [],
        // How long the hand waits over each space it drops on before going on.
        pause = HAND.pause
    ): Map<number, number> {
        // Over a wall that still stands till the capstone comes down on it, the hand clears it.
        const standing = (coords: OffsetCoordinates) => {
            const wall = walls.find((wall) => sameSpace(wall, { coords }))
            return wall ? wall.height - STACK_STEP : 0
        }
        const { size, square } = this.layout()
        const times = new Map<number, number>()
        const stageOf = (leg: Leg) =>
            Math.abs(leg.piece.coords.col - leg.was.coords.col) +
            Math.abs(leg.piece.coords.row - leg.was.coords.row)
        // Lowest first, so the pieces dropped together on a space come down in the time the
        // bottom one takes, and land as one.
        const staged = legs
            .map((leg) => ({ ...leg, stage: stageOf(leg) }))
            .sort((a, b) => a.stage - b.stage || a.piece.z - b.piece.z)
        const downs = new Map<number, number | undefined>()
        for (const { node, was, piece, stage } of staged) {
            const pose = poseOf(node)
            timeline.set(pose, { x: was.x - piece.x, y: was.y - piece.y, immediateRender: true }, 0)
            const step = {
                col: Math.sign(piece.coords.col - was.coords.col),
                row: Math.sign(piece.coords.row - was.coords.row)
            }
            let from = { coords: was.coords, at: { x: was.x - piece.x, y: was.y - piece.y } }
            // Its height over the space it leaves.
            let fromZ = was.z
            if (stage > 0) drawnWith.set(piece.id, handOrder(was))
            for (let stop = 1; stop <= stage; stop++) {
                const coords = {
                    col: was.coords.col + step.col * stop,
                    row: was.coords.row + step.row * stop
                }
                let at = { x: 0, y: 0 }
                // The stack there as it stands before its drop, and how high over the board the
                // piece comes over it: the hand's pieces as far apart as they were.
                const dropped = staged.filter((leg) => leg.stage === stop && !leg.piece.held)
                const below = Math.min(...dropped.map((leg) => leg.piece.z))
                const lowest = Math.min(
                    ...staged.filter((leg) => leg.stage >= stop).map((leg) => leg.was.z)
                )
                const top =
                    (Number.isFinite(below) ? below : piece.z - HAND_HOVER - (was.z - lowest)) +
                    standing(coords)
                let toZ = piece.z
                if (stop < stage || !piece.held) {
                    toZ = top + HAND_HOVER + was.z - lowest
                    const center = view.center(coords)
                    at = { x: center.x - piece.x, y: center.y - view.height(toZ) - piece.y }
                }
                const leaves = (stop - 1) * (HAND.carry + pause)
                // Its highest on screen between the two: over the farther space, as high as the
                // higher of its heights over each.
                const groundFrom = view.center(from.coords).y
                const groundTo = view.center(coords).y
                const highest =
                    Math.min(groundFrom, groundTo) +
                    Math.min(piece.y + from.at.y - groundFrom, piece.y + at.y - groundTo)
                const height = standingHeight(size, piece.id, piece.stance, square)
                reach.push(pieceTop(view, highest, 0, piece.stance, height))
                // It goes among the stacks of the space ahead once clear of the one it leaves;
                // toward the viewer, once it is above the stack ahead, so that stack stays in
                // front of it till then.
                const toward = view.center(coords).y > view.center(from.coords).y + 0.5
                let over = CLEARS
                if (toward) {
                    const rise = fromZ >= top ? 0 : (top - fromZ) / Math.max(toZ - fromZ, 0.01)
                    over = 1 - Math.cbrt(1 - Math.min(1, rise))
                }
                const ahead = { coords, level: HAND_LEVEL + was.level }
                if (over <= 0 && stop === 1) drawnWith.set(piece.id, ahead)
                else
                    timeline.call(
                        () => this.drawWith(piece.id, ahead),
                        undefined,
                        leaves + over * HAND.carry
                    )
                fromZ = toZ
                const drops = stop === stage && !piece.held
                const down = !drops
                    ? undefined
                    : downs.has(stage)
                      ? downs.get(stage)
                      : this.fallOn(view, from, coords, at)
                if (drops && !downs.has(stage)) downs.set(stage, down)
                if (down !== undefined) {
                    // Coming down onto its space, it carries straight on down to it.
                    const to = { coords, at: { x: 0, y: 0 } }
                    // Its fall gathers speed from rest as it leaves, over the whole height.
                    const wall = view.height(standing(coords))
                    const height = view.center(from.coords).y - view.center(coords).y - from.at.y
                    const meets = wall > 0 && height > wall
                    this.carry(pose, timeline, view, from, to, piece.coords, leaves, down)
                    const lands = leaves + down
                    // Among its stack's own once there, or once the pieces the hand keeps are
                    // over it in theirs, so it stays under them as it falls on.
                    timeline.call(
                        () => this.drawWith(piece.id),
                        undefined,
                        Math.min(lands, leaves + HAND.carry)
                    )
                    if (meets) {
                        this.meetsWall.set(piece.id, leaves + down * Math.sqrt(1 - wall / height))
                    }
                    const bounce = meets ? THUMP.bounce : HAND.bounce
                    this.bounce(pose, timeline, lands, bounce * view.rise, HAND.bounceTime)
                    times.set(piece.id, lands)
                    break
                }
                this.carry(pose, timeline, view, from, { coords, at }, piece.coords, leaves)
                from = { coords, at }
            }
            if (times.has(piece.id)) continue
            const arrives = stage === 0 ? 0 : (stage - 1) * (HAND.carry + pause) + HAND.carry
            timeline.call(() => this.drawWith(piece.id), undefined, arrives)
            if (piece.held) {
                times.set(piece.id, arrives)
                continue
            }
            // A fall begun part way, as after a quick tap, takes the time of what is left of it.
            const hover = view.height(HAND_HOVER)
            const wall = view.height(standing(piece.coords))
            const height = stage === 0 ? piece.y - was.y : hover + wall
            const fall = HAND.fall * Math.sqrt(Math.max(0.15, height / hover))
            const meets = wall > 0 && height > wall
            const lands = arrives + fall
            timeline.to(pose, { x: 0, y: 0, duration: fall, ease: 'power2.in' }, arrives)
            if (meets) {
                this.meetsWall.set(piece.id, arrives + fall * Math.sqrt(1 - wall / height))
            }
            const bounce = meets ? THUMP.bounce : HAND.bounce
            this.bounce(pose, timeline, lands, bounce * view.rise, HAND.bounceTime)
            times.set(piece.id, lands)
        }
        return times
    }

    // How long a piece the hand lets go of takes from leaving the last space to landing, when it
    // carries straight on into the drop rather than stopping short of it. Over a lower space, the
    // hand coming down to its hover there, the pieces still held come down with it at one pace
    // till they stop, and it falls on, gathering speed. Toward the viewer the hand comes down the
    // screen even as it rises over a taller stack, and a stop over the space before the drop goes
    // on down would read as a hitch: already above where it rests, it sinks to it as it goes, in
    // the time a stop and drop would take. Nothing otherwise.
    private fallOn(
        view: BoardView,
        from: { coords: OffsetCoordinates; at: { x: number; y: number } },
        to: OffsetCoordinates,
        hover: { x: number; y: number }
    ): number | undefined {
        // Heights on screen over where it rests: on leaving, and at the hover over its space.
        const leaving = from.at.y - (view.center(from.coords).y - view.center(to).y)
        const descent = hover.y - leaving
        const drop = -hover.y
        if (drop <= 0) return undefined
        const fall = HAND.fall * Math.sqrt(drop / view.height(HAND_HOVER))
        if (descent >= 0.5) {
            return Math.min(HAND.carry * Math.sqrt((descent + drop) / descent), HAND.carry + fall)
        }
        const toward = hover.y - from.at.y > 0.5
        return toward && leaving < 0 ? HAND.carry + fall : undefined
    }

    // A piece into the hand or along with it on its space: lifted off its stack, risen or lowered
    // as the stack under the hand grows or shrinks, or (an Undo) taken back to the hand.
    private handMove(
        node: SVGGElement,
        was: PlacedPiece,
        piece: PlacedPiece,
        timeline: Timeline,
        view: BoardView
    ) {
        const pose = poseOf(node)
        const start = { x: was.x - piece.x, y: was.y - piece.y }
        if (!sameSpace(was, piece)) {
            timeline.set(pose, { ...start, immediateRender: true }, 0)
            const end = { coords: piece.coords, at: { x: 0, y: 0 } }
            this.carry(
                pose,
                timeline,
                view,
                { coords: was.coords, at: start },
                end,
                piece.coords,
                0
            )
            return
        }
        const lifting = piece.held && !was.held
        const duration = lifting ? HAND.lift : HAND.fall
        const scale = poseFrom(was, piece).scale
        timeline.fromTo(
            pose,
            { x: start.x, scale },
            { x: 0, scale: 1, duration, ease: 'sine.inOut', immediateRender: true },
            0
        )
        timeline.fromTo(
            pose,
            { y: start.y },
            { y: 0, duration, ease: lifting ? 'power2.out' : 'sine.inOut', immediateRender: true },
            0
        )
    }

    // From over one space to over the next, poses taken from where the piece rests on `rest`:
    // across at an even pace, and to the hand's height there, rising early to clear a taller stack
    // ahead, or keeping clear of the one it leaves and coming down late.
    private carry(
        pose: Pose,
        timeline: Timeline,
        view: BoardView,
        from: { coords: OffsetCoordinates; at: { x: number; y: number } },
        to: { coords: OffsetCoordinates; at: { x: number; y: number } },
        rest: OffsetCoordinates,
        leaves: number,
        // Coming down to rest on `rest` instead: how long it takes, gathering speed all the way.
        down?: number
    ) {
        // The spaces' own part of where it is on screen, and the height's.
        const restY = view.center(rest).y
        const groundFrom = view.center(from.coords).y - restY
        const groundTo = view.center(to.coords).y - restY
        const heightFrom = from.at.y - groundFrom
        const heightTo = to.at.y - groundTo
        const at = { across: 0, up: 0 }
        const write = () => {
            pose.x = from.at.x + (to.at.x - from.at.x) * at.across
            pose.y =
                groundFrom +
                (groundTo - groundFrom) * at.across +
                heightFrom +
                (heightTo - heightFrom) * at.up
        }
        const rising = heightTo < heightFrom
        timeline.to(
            at,
            { across: 1, duration: HAND.carry, ease: 'sine.inOut', onUpdate: write },
            leaves
        )
        timeline.to(
            at,
            {
                up: 1,
                duration: down ?? HAND.carry,
                ease: rising ? 'power2.out' : 'power2.in',
                onUpdate: write
            },
            leaves
        )
    }

    // A placed piece falls in from above, seen at once, gathering speed, then bounces and settles.
    // Without an action to show (a step forward), it drops in quicker and without the bounces.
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
            { opacity: 1, duration: quick ? fall * 0.25 : DROP.appear, immediateRender: true },
            0
        )
        if (quick) return fall
        this.bounce(pose, timeline, fall, DROP.bounce * rise, DROP.bounceTime)
        this.bounce(pose, timeline, fall + DROP.bounceTime, DROP.settle * rise, DROP.settleTime)
        return fall
    }

    // An undone placement is picked up and taken away: it rises to the height a placed piece drops
    // from, gathering speed, and fades as it nears the top.
    private liftOff(node: SVGGElement, timeline: Timeline, rise: number) {
        const pose = poseOf(node)
        this.tweened.add(pose)
        this.tweened.add(node)
        timeline.to(pose, { y: -DROP.height * rise, duration: QUICK, ease: 'power2.in' }, 0)
        timeline.to(node, { opacity: 0, duration: QUICK * 0.3, ease: 'none' }, QUICK * 0.7)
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
        // It goes among the stacks of each space on its way once halfway to it, in the hand's
        // place over a space's own pieces, so a stack in front of it stays in front.
        const spaces =
            Math.abs(piece.coords.col - was.coords.col) +
            Math.abs(piece.coords.row - was.coords.row)
        for (let stop = 1; stop <= spaces; stop++) {
            const coords = {
                col: was.coords.col + Math.sign(piece.coords.col - was.coords.col) * stop,
                row: was.coords.row + Math.sign(piece.coords.row - was.coords.row) * stop
            }
            const along = (stop - 0.5) / spaces
            timeline.call(
                () => this.drawWith(piece.id, { coords, level: HAND_LEVEL + was.level }),
                undefined,
                (QUICK * Math.acos(1 - 2 * along)) / Math.PI
            )
        }
        timeline.call(() => this.drawWith(piece.id), undefined, QUICK)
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

// Where the hand's shadow is drawn (its `data-x` and `data-y`), part way through any motion it is
// in.
function shadeAt(node: SVGGElement): { x: number; y: number } {
    const pose = poseOf(node)
    return { x: Number(node.dataset.x) + pose.x, y: Number(node.dataset.y) + pose.y }
}

// How a piece in motion is drawn: over everything, or among the stacks of a space at a level.
export type DrawnWith = 'top' | { coords: OffsetCoordinates; level: number }

// A level above any stack's own, for pieces in the hand over a space.
const HAND_LEVEL = 1000

// Among the stacks of the space it starts from, where it stood.
function handOrder(was: PlacedPiece): DrawnWith {
    return { coords: was.coords, level: (was.held ? HAND_LEVEL : 0) + was.level }
}

function sameSpace(a: { coords: OffsetCoordinates }, b: { coords: OffsetCoordinates }): boolean {
    return a.coords.col === b.coords.col && a.coords.row === b.coords.row
}

// The pieces a move takes up, as the hand holds them over the stack it lifts them from.
function liftedHand(
    view: BoardView,
    size: BoardSize,
    state: HydratedTakGameState,
    move: MoveStack,
    square: boolean
): Map<number, PlacedPiece> {
    const carried = move.drops.reduce((sum, count) => sum + count, 0)
    const hand = stagedBoard(state.board, { from: move.from, carried, drops: [] })
    return new Map(
        layPieces(view, size, hand, square)
            .filter((piece) => piece.held)
            .map((piece) => [piece.id, piece])
    )
}

// Whether a piece is drawn where, and as large as, it was.
function samePlace(was: PlacedPiece, piece: PlacedPiece): boolean {
    return was.x === piece.x && was.y === piece.y && (was.scale ?? 1) === (piece.scale ?? 1)
}

// The pose that draws a piece where, and as large as, it was, from where it now rests.
function poseFrom(was: PlacedPiece, piece: PlacedPiece): Pose {
    return { x: was.x - piece.x, y: was.y - piece.y, scale: (was.scale ?? 1) / (piece.scale ?? 1) }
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
