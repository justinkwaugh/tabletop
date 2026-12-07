import { tick, untrack } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import { sameCoordinates, type AxialCoordinates, type Point } from '@tabletop/common'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import {
    BirdColor,
    birdColor,
    isAddBird,
    isFly,
    isKeepRegion,
    type HydratedVoloGameState
} from '@tabletop/volo'
import type { MoveInterrupter, VoloGameSession } from '$lib/model/session.svelte.js'
import { restingHeading } from '$lib/board/headings.js'
import { PEBBLE_THICKNESS, type BoardView } from '$lib/board/geometry.js'
import { turnLooks } from '$lib/board/pieces.js'
import { BirdPose, type BirdPart } from './birdPose.js'
import {
    FLY_AWAY,
    QUICK,
    flightDuration,
    flightPose,
    flyAwayPose,
    quickPose,
    type FlightShape
} from './flightPath.js'

// A page load, a sync with the server or a switch of view shows the board as it is, unmoved.
const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

// A held bird rises into its hover, `height` above the board, and sways gently up and down
// while it waits; let go of, it settles back.
const HOVER = { height: 16, rise: 0.22, settle: 0.2, bob: 2.5, bobPeriod: 0.9 }
// Above this a flying bird passes over every bird on the board; below it, it stands among them.
const CLEAR = PEBBLE_THICKNESS * 1.3
// An added bird drops in from about a row's height and bounces twice.
const DROP = { fall: 0.26, height: 50, wobble: [4, 1.5], settle: 0.06 }
// A line's birds leave one after the other, the leading bird first.
const FLOCK_GAP = 0.05
const MARK_FADE = 0.2
// Drawing the board's step before its motion starts may take a frame; the motion is placed at
// most this late on its timeline, so a longer draw skips only the part of its start past this.
const DRAW_WAIT = 0.01
// Draw order: a bird in the air over the board is drawn above every bird on it.
const OVERHEAD = 1e6

// A bird as the board draws it: where it stands, the way it points (a direction index, not yet
// turned with the board) and its place in the drawing order, back to front.
export type DrawnBird = {
    id: number
    coords: AxialCoordinates
    color: BirdColor
    heading: number
    depth: number
}

type Timeline = gsap.core.Timeline
type Step = TransitionStep<HydratedVoloGameState, AnimationContext>
type Move = { id: number; from: AxialCoordinates; to: AxialCoordinates }
// How a move comes to land: at its end; stopped by a toggle, its state still to be shown; or
// stopped by a switch of view, which shows another state instead.
type Landing = 'ended' | 'interrupted' | 'abandoned'

// How a choice's mark fades with a move: as a whole, or a tint by its fill alone, so a tint the
// size of a region is never drawn as a faded group.
export type MarkFade = 'opacity' | 'fill'

export class BoardAnimator implements MoveInterrupter {
    // While a move plays, the birds it moves as the board draws them, in the order it draws them.
    private moving: DrawnBird[] | undefined = $state.raw()
    // The state a move landed on, shown until the state it started from is replaced. A replay
    // plays several actions before the visible state catches up, so each animated action leaves
    // the board as it ended until that state lands.
    private landed: { from: HydratedVoloGameState; to: HydratedVoloGameState } | undefined =
        $state.raw()

    // The birds drawn, in the board's current view.
    birds: DrawnBird[] = $derived.by(() => {
        if (this.moving !== undefined) return this.moving
        const shown = this.session.gameState
        const landed = this.landed
        return this.drawnBirds(landed !== undefined && landed.from === shown ? landed.to : shown)
    })

    private readonly poses = new Map<number, BirdPose>()
    private readonly markNodes = new Map<SVGElement, MarkFade>()
    // The birds held up in their hover, and the tweens that raise, lower or sway them.
    private readonly hovering = new Set<number>()
    private readonly hoverTweens = new Map<number, gsap.core.Animation[]>()
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    private readonly follower = () => this.followHeld()
    // The move playing, and how to put the board as it leaves it.
    private motion: Timeline | undefined
    private landMove: ((landing: Landing) => void) | undefined
    // A move stopped by a toggle leaves its choices hidden until the state it started from is
    // replaced: they are that state's, and taps wait for the new one.
    private marksHiddenOn: HydratedVoloGameState | undefined
    // The state of a presentation a switch of view left behind.
    private abandoned: HydratedVoloGameState | undefined
    // The landing of a move a switch of view stopped: the switched state's choices stay hidden
    // until the rest of its presentation has run, as taps wait for it.
    private marksWaitFor: ((landing: Landing) => void) | undefined
    // The state the held birds were last followed in: a new one has let go of them itself.
    private followedState: HydratedVoloGameState | undefined

    constructor(private readonly session: VoloGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        this.session.moveInterrupters.add(this)
        this.session.heldFollowers.add(this.follower)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.session.moveInterrupters.delete(this)
            this.session.heldFollowers.delete(this.follower)
            this.stop('abandoned')
            for (const id of new Set([...this.hovering, ...this.hoverTweens.keys()])) {
                this.stopHover(id)
            }
        }
    }

    // The turned looks show only while a bird takes off; loading them early keeps the first
    // turn from flashing. Again for each view, as its looks differ.
    readonly preload: Attachment = () => {
        const view = this.session.view
        untrack(() => preloadTurns(view))
    }

    // A bird's nodes: where it is on the board, its body, the look that turns, its shadow.
    part(id: number, part: BirdPart): Attachment<SVGGElement> {
        return (node) => {
            const pose = this.poseOf(id)
            pose.nodes[part] = node
            if (!pose.atRest) pose.write()
            return () => {
                if (pose.nodes[part] === node) delete pose.nodes[part]
                // A move redraws its birds as their order changes; their poses carry the move.
                if (this.moving !== undefined) return
                if (Object.keys(pose.nodes).length === 0 && pose.atRest) this.poses.delete(id)
            }
        }
    }

    // Marks for the choices, which fade with the move. One that appears while a move plays, or
    // while its choices are hidden, starts hidden too.
    mark(fade: MarkFade = 'opacity'): Attachment<SVGElement> {
        return (node) => {
            this.markNodes.set(node, fade)
            if (this.marksHidden) hide(node, fade)
            return () => {
                this.markNodes.delete(node)
            }
        }
    }

    // A change of view or look lands the move at once: its motion was laid out in the old one.
    interrupt() {
        this.stop('interrupted')
        for (const pose of this.poses.values()) pose.write()
    }

    // A switch of view shows another state at once: the move stops where it is and the rest of
    // its replay is dropped.
    abandon() {
        if (this.stop('abandoned')) this.abandoned = this.session.presentingState
    }

    private stop(landing: Landing): boolean {
        const land = this.landMove
        if (land === undefined) return false
        // The move's own timeline holds its draw-order calls as well as its tweens.
        this.motion?.kill()
        land(landing)
        return true
    }

    private get marksHidden(): boolean {
        return (
            this.landMove !== undefined ||
            this.marksHiddenOn !== undefined ||
            this.marksWaitFor !== undefined
        )
    }

    private showMarks() {
        this.marksHiddenOn = undefined
        this.marksWaitFor = undefined
        for (const [node, fade] of this.markNodes) {
            gsap.set(node, { clearProps: fade === 'fill' ? 'fillOpacity' : 'opacity' })
        }
    }

    // The held birds rise into their hover; birds let go of settle back onto the board. A new
    // state has let go of them itself: its step brought them down, or it shows them down at once.
    private followHeld() {
        if (this.landMove !== undefined) return
        const shown = this.session.gameState
        const newState = shown !== this.followedState
        this.followedState = shown
        if (
            this.marksWaitFor === undefined &&
            this.marksHiddenOn !== undefined &&
            this.marksHiddenOn !== shown
        ) {
            this.showMarks()
        }
        const held = new Set(
            this.session.heldLine.flatMap((coords) => {
                const bird = this.birds.find((candidate) =>
                    sameCoordinates(candidate.coords, coords)
                )
                return bird === undefined ? [] : [bird.id]
            })
        )
        for (const id of held) {
            if (!this.hovering.has(id)) this.raise(id)
            else if (!this.hoverTweens.has(id)) this.sway(id)
        }
        for (const id of [...this.hovering]) {
            if (held.has(id)) continue
            if (newState) this.putDown(id)
            else this.settle(id)
        }
    }

    private raise(id: number) {
        this.stopHover(id)
        this.hovering.add(id)
        const pose = this.poseOf(id)
        const rise = gsap.to(pose, { lift: HOVER.height, duration: HOVER.rise, ease: 'power2.out' })
        this.hoverTweens.set(id, [rise])
        this.sway(id, HOVER.rise)
    }

    // A hovering bird sways gently up and down while it waits.
    private sway(id: number, delay = 0) {
        const pose = this.poseOf(id)
        const sway = gsap.to(pose, {
            bob: HOVER.bob,
            duration: HOVER.bobPeriod / 2,
            ease: 'sine.inOut',
            repeat: -1,
            yoyo: true,
            delay
        })
        this.hoverTweens.set(id, [...(this.hoverTweens.get(id) ?? []), sway])
    }

    private settle(id: number) {
        this.stopHover(id)
        const pose = this.poseOf(id)
        const down = gsap
            .timeline()
            .to(pose, { lift: 0, bob: 0, duration: HOVER.settle, ease: 'power2.in' }, 0)
            .to(pose, { lift: 1.5, duration: 0.06, ease: 'power1.out' }, HOVER.settle)
            .to(pose, { lift: 0, duration: 0.06, ease: 'power1.in' }, HOVER.settle + 0.06)
        this.hoverTweens.set(id, [down])
    }

    private putDown(id: number) {
        this.stopHover(id)
        this.poses.get(id)?.reset()
    }

    // Stops a bird's hover tweens and forgets it hovers, leaving it where it is.
    private stopHover(id: number) {
        for (const tween of this.hoverTweens.get(id) ?? []) tween.kill()
        this.hoverTweens.delete(id)
        this.hovering.delete(id)
    }

    private poseOf(id: number): BirdPose {
        let pose = this.poses.get(id)
        if (pose === undefined) {
            pose = new BirdPose(() => ({
                view: this.session.view,
                discs: this.session.discs,
                tone: birdColor(id) === BirdColor.Yellow ? 'yellow' : 'blue'
            }))
            this.poses.set(id, pose)
        }
        return pose
    }

    private drawnBirds(state: HydratedVoloGameState): DrawnBird[] {
        return state.board.birds.map((bird) => ({
            id: bird.id,
            coords: bird.coords,
            color: birdColor(bird.id),
            heading: bird.heading ?? restingHeading(bird.coords),
            depth: this.session.view.center(bird.coords).y
        }))
    }

    private async onGameStateChange(step: Step) {
        try {
            await this.present(step)
        } catch (error) {
            this.stop('ended')
            throw error
        }
    }

    private async present({ kind, from, to, action, animationContext }: Step) {
        if (from === undefined || !ANIMATED_KINDS.has(kind)) return
        const presenting = this.session.presentingState
        if (presenting !== undefined && presenting === this.abandoned) return
        this.abandoned = undefined
        const started = performance.now()
        const shown = this.session.gameState
        const quick = action === undefined
        const before = this.drawnBirds(from)
        const after = this.drawnBirds(to)
        const moves: Move[] = []
        for (const bird of after) {
            const was = before.find((candidate) => candidate.id === bird.id)
            if (was && !sameCoordinates(was.coords, bird.coords)) {
                moves.push({ id: bird.id, from: was.coords, to: bird.coords })
            }
        }
        const appeared = after.filter((bird) => !before.some((other) => other.id === bird.id))
        const vanished = before.filter((bird) => !after.some((other) => other.id === bird.id))
        const moved = new Set([...moves, ...appeared, ...vanished].map((bird) => bird.id))
        // Your own Undo of a flight with other places to go holds its line up again.
        const restages = kind === 'undo' && this.session.restagesFlight(to)
        const restaged = new Set(restages ? moves.map((move) => move.id) : [])
        // Every other new state lets go of the held line, so its step brings down the held birds
        // it does not move. A hosted Undo presents twice, the second time with nothing to move.
        const reheld = restages ? (this.session.restagedFlight(to)?.line ?? []) : []
        const lowered = [...this.hovering].filter((id) => {
            const bird = after.find((candidate) => candidate.id === id)
            const kept = bird !== undefined && reheld.some((c) => sameCoordinates(c, bird.coords))
            return !moved.has(id) && !kept
        })
        if (moved.size === 0 && lowered.length === 0) return
        const touched = new Set<number>([...moved, ...lowered])
        for (const id of touched) {
            this.stopHover(id)
            // A hovering bird's sway becomes part of its height, which its move starts from.
            const pose = this.poses.get(id)
            if (pose !== undefined && pose.bob !== 0) pose.set({ lift: pose.height, bob: 0 })
        }

        this.moving = [...before, ...appeared]
        await tick()
        const motion = gsap.timeline()
        this.motion = motion
        const headings = new Map(after.map((bird) => [bird.id, bird.heading]))
        if (quick) {
            for (const move of moves) {
                const endLift = restaged.has(move.id) ? HOVER.height : 0
                this.quickMove(move, headings.get(move.id) ?? 0, endLift, motion)
            }
            for (const bird of appeared) this.quickDrop(bird.id, motion)
            for (const bird of vanished) this.quickLift(bird.id, motion)
        } else if (isFly(action)) {
            this.flock(moves, motion)
        } else if (isAddBird(action)) {
            for (const bird of appeared) this.drop(bird.id, motion)
        } else if (isKeepRegion(action)) {
            vanished.forEach((bird, index) => this.flyAway(bird, index * FLY_AWAY.stagger, motion))
        }
        for (const id of lowered) this.lower(id, quick ? QUICK : MARK_FADE, motion)
        this.fadeMarks(motion, quick ? QUICK : MARK_FADE)
        const waited = (performance.now() - started) / 1000
        animationContext.actionTimeline.add(motion, Math.min(DRAW_WAIT, waited))

        // Run once: when the move ends, or at once when it is stopped.
        const land = (landing: Landing) => {
            if (this.landMove !== land) return
            this.landMove = undefined
            this.motion = undefined
            // A switch of view shows a state where nothing this move held up is held.
            const holds = landing !== 'abandoned'
            for (const id of touched) {
                const pose = this.poses.get(id)
                pose?.reset(holds && restaged.has(id) ? HOVER.height : 0)
                // A bird the move took off the board has no nodes left to forget its pose.
                if (pose?.atRest && Object.keys(pose.nodes).length === 0) this.poses.delete(id)
            }
            if (landing === 'ended') {
                this.showMarks()
            } else {
                // The fade may have been stopped part way.
                if (landing === 'interrupted') this.marksHiddenOn = shown
                else this.marksWaitFor = land
                for (const [node, fade] of this.markNodes) hide(node, fade)
            }
            this.moving = undefined
            // A switch of view while the move played has already shown another state, or is
            // about to, which this move's board must not cover.
            if (!holds || this.session.gameState !== shown) return
            this.landed = { from: shown, to }
            for (const id of restaged) this.hovering.add(id)
        }
        this.landMove = land
        animationContext.afterAnimations(() => {
            if (this.marksWaitFor === land) this.showMarks()
            else land('ended')
        })
    }

    // A line flies: the leading bird first, each one turning to face along its curving path as
    // it goes. The whole line swings out as its leading bird turns, so no two paths cross.
    private flock(moves: Move[], motion: Timeline) {
        const ahead = (move: Move) => {
            const start = this.plane(move.from)
            const end = this.plane(move.to)
            return start.x * (end.x - start.x) + start.y * (end.y - start.y)
        }
        const order = moves.toSorted((a, b) => ahead(b) - ahead(a))
        const lead = order[0]
        const turn = lead === undefined ? 0 : turnBetween(this.facing(lead.id), this.course(lead))
        order.forEach((move, rank) => {
            const shape: FlightShape = {
                length: this.distance(move.from, move.to),
                startLift: this.poseOf(move.id).height,
                turn
            }
            const duration = flightDuration(shape)
            this.travel(move, motion, rank * FLOCK_GAP, duration, (time) => flightPose(time, shape))
        })
    }

    // Moves a bird along a path from its point to another, `posed` giving where it is each
    // moment; it is drawn above the board while it is high enough to pass over the birds.
    private travel(
        move: Move,
        motion: Timeline,
        at: number,
        duration: number,
        posed: (time: number) => {
            along: number
            aside: number
            lift: number
            veer: number
            turned: number
        },
        endHeading?: number
    ) {
        const pose = this.poseOf(move.id)
        const start = this.plane(move.from)
        const end = this.plane(move.to)
        const length = Math.hypot(end.x - start.x, end.y - start.y) || 1
        const way = { x: (end.x - start.x) / length, y: (end.y - start.y) / length }
        const right = { x: -way.y, y: way.x }
        const facing = this.facing(move.id)
        const target = endHeading === undefined ? this.course(move) : endHeading
        const tilt = this.session.view.tilt
        const write = (time: number) => {
            const { along, aside, lift, veer, turned } = posed(time)
            const x = way.x * along + right.x * aside
            const y = (way.y * along + right.y * aside) * tilt
            const angle = facing + turnBetween(facing, target + veer) * turned
            pose.set({ x, y, lift, angle })
        }
        write(0)
        const clock = timeClock(write)
        motion.to(clock, { time: duration, duration, ease: 'none' }, at)
        this.layer(move.id, move.from, move.to, motion, at, duration, (time) => posed(time).lift)
    }

    // Draws a moving bird among the birds at its start until it climbs clear of them, above
    // them while it is clear, and among them at its landing point once it comes down.
    private layer(
        id: number,
        from: AxialCoordinates,
        to: AxialCoordinates,
        motion: Timeline,
        at: number,
        duration: number,
        liftAt: (time: number) => number
    ) {
        const samples = 60
        let up: number | undefined
        let down: number | undefined
        for (let index = 0; index <= samples; index++) {
            const time = (duration * index) / samples
            if (liftAt(time) > CLEAR) {
                up ??= time
                down = undefined
            } else if (up !== undefined && down === undefined) {
                down = time
            }
        }
        const view = this.session.view
        const startDepth = view.center(from).y
        const endDepth = view.center(to).y
        if (up !== undefined) {
            motion.call(() => this.setDepth(id, OVERHEAD + endDepth), undefined, at + up)
        }
        motion.call(() => this.setDepth(id, endDepth), undefined, at + (down ?? duration))
        this.setDepth(id, startDepth)
    }

    private setDepth(id: number, depth: number) {
        const moving = this.moving
        if (moving === undefined) return
        this.moving = moving.map((bird) => (bird.id === id ? { ...bird, depth } : bird))
    }

    // Undo and history: straight back in one quick low arc, turning to the way it faced.
    private quickMove(move: Move, heading: number, endLift: number, motion: Timeline) {
        const startLift = this.poseOf(move.id).height
        const length = this.distance(move.from, move.to)
        this.travel(
            move,
            motion,
            0,
            QUICK,
            (time) => quickPose(time / QUICK, length, startLift, endLift),
            this.screenHeading(heading) * 60
        )
    }

    // An added bird drops in from above and bounces as it lands.
    private drop(id: number, motion: Timeline) {
        const pose = this.poseOf(id)
        const immediateRender = true
        motion.fromTo(
            pose,
            { opacity: 0 },
            { opacity: 1, duration: DROP.fall * 0.25, immediateRender },
            0
        )
        motion.fromTo(
            pose,
            { lift: DROP.height },
            { lift: 0, duration: DROP.fall, ease: 'power1.in', immediateRender },
            0
        )
        DROP.wobble.forEach((height, bounce) => {
            const up = DROP.fall + bounce * DROP.settle * 2
            motion.to(pose, { lift: height, duration: DROP.settle, ease: 'power1.out' }, up)
            motion.to(pose, { lift: 0, duration: DROP.settle, ease: 'power1.in' }, up + DROP.settle)
        })
    }

    private quickDrop(id: number, motion: Timeline) {
        const pose = this.poseOf(id)
        const immediateRender = true
        motion.fromTo(pose, { opacity: 0 }, { opacity: 1, duration: QUICK, immediateRender }, 0)
        motion.fromTo(
            pose,
            { lift: DROP.height * 0.6 },
            { lift: 0, duration: QUICK, ease: 'power1.in', immediateRender },
            0
        )
    }

    // A bird taken off by an Undo or a step back rises and fades.
    private quickLift(id: number, motion: Timeline) {
        const pose = this.poseOf(id)
        motion.to(pose, { lift: DROP.height * 0.6, duration: QUICK, ease: 'power1.out' }, 0)
        motion.to(pose, { opacity: 0, duration: QUICK, ease: 'power2.in' }, 0)
    }

    // A held bird the step does not move comes down with it.
    private lower(id: number, duration: number, motion: Timeline) {
        motion.to(this.poseOf(id), { lift: 0, duration, ease: 'power2.in' }, 0)
    }

    // A bird cut off and cleared lifts, turns away from the board's centre and flies off.
    private flyAway(bird: DrawnBird, at: number, motion: Timeline) {
        const pose = this.poseOf(bird.id)
        const start = this.plane(bird.coords)
        const length = Math.hypot(start.x, start.y) || 1
        const way = { x: start.x / length, y: start.y / length }
        const facing = this.facing(bird.id)
        const course = (Math.atan2(way.x, -way.y) * 180) / Math.PI
        const startLift = pose.height
        const hover = HOVER.height
        const tilt = this.session.view.tilt
        const write = (time: number) => {
            const { along, lift, turned, opacity } = flyAwayPose(time, startLift, hover)
            const angle = facing + turnBetween(facing, course) * turned
            pose.set({ x: way.x * along, y: way.y * along * tilt, lift, angle, opacity })
        }
        write(0)
        const clock = timeClock(write)
        motion.to(clock, { time: FLY_AWAY.duration, duration: FLY_AWAY.duration, ease: 'none' }, at)
        const up = 0.12
        motion.call(
            () => this.setDepth(bird.id, OVERHEAD + this.session.view.center(bird.coords).y),
            undefined,
            at + up
        )
    }

    // The way a bird faces now, in degrees clockwise from up the screen.
    // The way a move flies on the board's plane, in degrees clockwise from the top.
    private course(move: Move): number {
        const start = this.plane(move.from)
        const end = this.plane(move.to)
        return (Math.atan2(end.x - start.x, -(end.y - start.y)) * 180) / Math.PI
    }

    private facing(id: number): number {
        const pose = this.poseOf(id)
        if (pose.angle !== undefined) return pose.angle
        const bird = this.birds.find((candidate) => candidate.id === id)
        return this.screenHeading(bird?.heading ?? 0) * 60
    }

    private screenHeading(heading: number): number {
        return this.session.view.turned ? (heading + 3) % 6 : heading
    }

    // A point on the board's plane, before it is tilted for the screen.
    private plane(coords: AxialCoordinates): Point {
        const center = this.session.view.center(coords)
        return { x: center.x, y: center.y / this.session.view.tilt }
    }

    private distance(from: AxialCoordinates, to: AxialCoordinates): number {
        const start = this.plane(from)
        const end = this.plane(to)
        return Math.hypot(end.x - start.x, end.y - start.y)
    }

    private fadeMarks(motion: Timeline, duration: number) {
        const marks = [...this.markNodes]
        const whole = marks.filter(([, fade]) => fade === 'opacity').map(([node]) => node)
        const tints = marks.filter(([, fade]) => fade === 'fill').map(([node]) => node)
        if (whole.length > 0) motion.to(whole, { opacity: 0, duration }, 0)
        if (tints.length > 0) motion.to(tints, { fillOpacity: 0, duration }, 0)
    }
}

function hide(node: SVGElement, fade: MarkFade) {
    gsap.set(node, fade === 'fill' ? { fillOpacity: 0 } : { opacity: 0 })
}

function preloadTurns(view: BoardView) {
    if (typeof Image === 'undefined') return
    for (const look of turnLooks(view)) {
        const image = new Image()
        image.src = look.url
        void image.decode().catch(() => undefined)
    }
}

// The shortest turn from one way to another, in degrees, clockwise positive.
function turnBetween(from: number, to: number): number {
    return ((((to - from + 180) % 360) + 360) % 360) - 180
}

// A clock a timeline runs, calling `write` with its time whenever it is set, so a seek leaves
// what it drives where it should be.
function timeClock(write: (time: number) => void) {
    return {
        at: 0,
        get time() {
            return this.at
        },
        set time(time: number) {
            this.at = time
            write(time)
        }
    }
}
