import { tick } from 'svelte'
import type { GameAction } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import {
    isAdjustMarket,
    isDevelop,
    type AdjustMarket,
    type Develop,
    type HydratedLwGameState
} from '@tabletop/locomotive-werks'
import type { LwGameSession } from '$lib/model/session.svelte.js'
import {
    BOX,
    CUSTOMER_BASE_X,
    INITIAL_X,
    ROW_HEIGHT,
    existingOrderBox,
    rowTop
} from '$lib/utils/boardLayout.js'
import { orderDieId } from './shipmentDice.js'

// The distance between faces on a reel, as a fraction of the die's size.
export const REEL_STEP = 0.8

export function reelId(dieId: string): string {
    return `${dieId}-reel`
}

export function initialDieId(locomotiveId: string): string {
    return `lw-initial-${locomotiveId}`
}

// A reel starts spinning at this many faces a second and slows evenly (power2.out) to a stop.
const FACES_PER_SECOND = 22
const MIN_FACES = 6
// The reel runs a little past its face and springs back onto it.
const OVERSHOOT = 0.3
const SETTLE = 0.16
// The die body clacks as its reel lands.
const CLACK = 0.06
const CLACK_TIME = 0.2

// Market Demands: Customer Base dice slide out to Existing Orders, spinning as they go, and stop
// one after another along the row.
const SLIDE = 0.5
const SLIDE_STAGGER = 0.07
const SPIN = 0.85
const STOP_STAGGER = 0.14
const STOP_SPREAD = 0.56
const ROW_STAGGER = 0.05
const ROW_SPREAD = 0.25

// Locomotive Development: the Initial Orders die joins Existing Orders and the next locomotive's
// Initial Orders die is rolled in place.
const RELEASE = 0.4
const INITIAL_START = 0.12
const INITIAL_SPIN = 0.9

// One die to roll: where it is found, the face it lands on, when its reel starts and stops, and
// how far left of its place it starts, if it slides in.
export type DieRoll = {
    dieId: string
    face: number
    centre: { x: number; y: number }
    start: number
    stop: number
    slideFrom?: number
}

// One die that moves without being rolled.
export type DieSlide = { dieId: string; slideFrom: number; duration: number }

export type RollPlan = { rolls: DieRoll[]; slides: DieSlide[] }

function centreOf(row: number, x: number) {
    return { x, y: rowTop(row) + ROW_HEIGHT / 2 }
}

// The rolls Market Demands made: each step's rolls fill the last Existing Orders of its row.
export function marketRolls(to: HydratedLwGameState, action: AdjustMarket): RollPlan {
    const rows = (action.metadata?.steps ?? [])
        .filter((step) => step.rolls.length > 0)
        .map((step) => ({
            step,
            row: to.spaces.findIndex((space) => space.locomotiveId === step.locomotiveId)
        }))
        .filter(({ row }) => row >= 0)
        .sort((a, b) => a.row - b.row)
    const rowStagger = Math.min(ROW_STAGGER, ROW_SPREAD / Math.max(1, rows.length - 1))
    const rolls = rows.flatMap(({ step, row }, order): DieRoll[] => {
        const space = to.spaces[row]
        const first = space.existingOrders.length - step.rolls.length
        const stopStagger = Math.min(STOP_STAGGER, STOP_SPREAD / Math.max(1, step.rolls.length - 1))
        const offset = order * rowStagger
        return step.rolls.map((face, index) => {
            const slot = first + index
            const x = existingOrderBox(slot) + BOX / 2
            const start = offset + index * SLIDE_STAGGER
            return {
                dieId: orderDieId(space.locomotiveId, slot),
                face,
                centre: centreOf(row, x),
                start,
                stop: offset + SPIN + index * stopStagger,
                slideFrom: CUSTOMER_BASE_X + BOX / 2 - x
            }
        })
    })
    return { rolls, slides: [] }
}

// The rolls a development made: its Initial Orders die slides into Existing Orders, and the next
// locomotive's Initial Orders die is rolled.
export function developRolls(to: HydratedLwGameState, action: Develop): RollPlan {
    const metadata = action.metadata
    const slides: DieSlide[] = []
    if (metadata?.initialOrder !== undefined) {
        const space = to.spaces.find((space) => space.locomotiveId === action.locomotiveId)
        const slot = (space?.existingOrders.length ?? 0) - 1
        if (space && slot >= 0) {
            slides.push({
                dieId: orderDieId(space.locomotiveId, slot),
                slideFrom: INITIAL_X - existingOrderBox(slot),
                duration: RELEASE
            })
        }
    }
    const rolls: DieRoll[] = []
    if (metadata?.nextLocomotiveId !== undefined && metadata.nextRoll !== undefined) {
        const row = to.spaces.findIndex((space) => space.locomotiveId === metadata.nextLocomotiveId)
        if (row >= 0) {
            rolls.push({
                dieId: initialDieId(metadata.nextLocomotiveId),
                face: metadata.nextRoll,
                centre: centreOf(row, INITIAL_X + BOX / 2),
                start: INITIAL_START,
                stop: INITIAL_START + INITIAL_SPIN
            })
        }
    }
    return { rolls, slides }
}

function randomFace(not: number[]): number {
    const faces = [1, 2, 3, 4, 5, 6].filter((face) => !not.includes(face))
    return faces[Math.floor(Math.random() * faces.length)]
}

// The faces a reel shows: random faces, never one twice running, then the face it lands on and
// one more for the overshoot to reveal.
export function reelFaces(face: number, spinTime: number): number[] {
    const passing = Math.max(MIN_FACES, Math.round((FACES_PER_SECOND * spinTime) / 2))
    const faces: number[] = []
    for (let index = 0; index < passing; index++) {
        const avoid = [faces[index - 1] ?? 0]
        if (index === passing - 1) {
            avoid.push(face)
        }
        faces.push(randomFace(avoid))
    }
    return [...faces, face, randomFace([face])]
}

export type DiceRollHost = Pick<
    LwGameSession,
    | 'gameState'
    | 'showBoardStep'
    | 'setReels'
    | 'addGameStateChangeListener'
    | 'removeGameStateChangeListener'
>

export type RollBoard = { querySelector(selectors: string): object | null }

type Change = {
    to: HydratedLwGameState
    from?: HydratedLwGameState
    action?: GameAction
    animationContext: AnimationContext
}

// Rolls dice the way a slot machine stops its reels. Each rolled die's face becomes a window on a
// reel of faces that spins fast, slows, runs just past the rolled face and springs back onto it
// as the die clacks. Dice stop one after another along a row. Only the action plays it: undo and
// history steps without their action show the dice at once.
export class DiceRollAnimator {
    private readonly listener = (change: Change) => this.onGameStateChange(change)

    constructor(
        private readonly session: DiceRollHost,
        private readonly board: RollBoard,
        private readonly dieSize: number
    ) {}

    register() {
        this.session.addGameStateChangeListener(this.listener)
    }

    unregister() {
        this.session.removeGameStateChangeListener(this.listener)
        this.session.setReels({})
    }

    private async onGameStateChange({ from, to, action, animationContext }: Change) {
        if (!from || !action) {
            return
        }
        const plan = isAdjustMarket(action)
            ? marketRolls(to, action)
            : isDevelop(action)
              ? developRolls(to, action)
              : undefined
        if (!plan || (plan.rolls.length === 0 && plan.slides.length === 0)) {
            return
        }
        await this.play(to, plan, animationContext)
    }

    private async play(
        to: HydratedLwGameState,
        plan: RollPlan,
        animationContext: AnimationContext
    ) {
        const shown = this.session.gameState
        const reels = Object.fromEntries(
            plan.rolls.map((roll) => [roll.dieId, reelFaces(roll.face, roll.stop - roll.start)])
        )
        this.session.setReels(reels)
        if (this.session.gameState === shown) {
            this.session.showBoardStep(to)
        }
        await tick()
        const timeline = animationContext.actionTimeline
        for (const slide of plan.slides) {
            const die = this.find(slide.dieId)
            if (die) {
                timeline.fromTo(
                    die,
                    { x: slide.slideFrom },
                    { x: 0, duration: slide.duration, ease: 'power2.inOut' },
                    0
                )
            }
        }
        for (const roll of plan.rolls) {
            this.roll(roll, reels[roll.dieId].length, timeline)
        }
        animationContext.afterAnimations(() => this.session.setReels({}))
    }

    // The reel's faces sit one step above the next, so landing on the last but one moves it down
    // by that many steps.
    private roll(roll: DieRoll, faces: number, timeline: AnimationContext['actionTimeline']) {
        const die = this.find(roll.dieId)
        const reel = this.find(reelId(roll.dieId))
        if (!die || !reel) {
            return
        }
        if (roll.slideFrom !== undefined) {
            timeline.fromTo(
                die,
                { x: roll.slideFrom },
                { x: 0, duration: SLIDE, ease: 'power3.out' },
                roll.start
            )
        }
        const step = this.dieSize * REEL_STEP
        const landing = (faces - 2) * step
        const spin = roll.stop - roll.start
        timeline.fromTo(
            reel,
            { y: 0 },
            { y: landing + OVERSHOOT * step, duration: spin - SETTLE, ease: 'power2.out' },
            roll.start
        )
        timeline.to(
            reel,
            { y: landing, duration: SETTLE, ease: 'power2.inOut' },
            roll.stop - SETTLE
        )
        const svgOrigin = `${roll.centre.x} ${roll.centre.y}`
        timeline.to(
            die,
            { scale: 1 + CLACK, svgOrigin, duration: CLACK_TIME / 2, ease: 'power2.out' },
            roll.stop - SETTLE
        )
        timeline.to(
            die,
            { scale: 1, svgOrigin, duration: CLACK_TIME / 2, ease: 'power2.in' },
            roll.stop - SETTLE + CLACK_TIME / 2
        )
    }

    private find(id: string): object | null {
        return this.board.querySelector(`#${id}`)
    }
}
