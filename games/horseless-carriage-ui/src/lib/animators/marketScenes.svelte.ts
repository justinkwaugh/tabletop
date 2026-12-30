import { gsap } from 'gsap'
import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import {
    Axis,
    cellKey,
    isSellCars,
    requirement,
    segmentOf,
    vehicleCounts,
    VEHICLES,
    type Cell,
    type HydratedHorselessGameState
} from '@tabletop/horseless-carriage'
import type { HorselessGameSession } from '$lib/model/session.svelte.js'
import { NICHES } from '$lib/market/marketShape.js'
import type { Step } from './steps.js'

// Seconds. Without an action to tell of, a change is over within a fifth of a second.
const TOLD = { out: 0.16, in: 0.3, apart: 0.16, hold: 0.7 }
const BRIEF = { out: 0.08, in: 0.1, apart: 0, hold: 0 }

export type Laid = Pick<HydratedHorselessGameState, 'windows' | 'cardsInPlay'>
export type Sale = { niche: Cell; proceeds: number; playerId: string }

export function windowKey({ playerId, dealerId }: { playerId: string; dealerId: string }): string {
    return `${playerId}:${dealerId}`
}

/** The niches where sparks or buyers came or went. */
export function changedNiches(
    before: HydratedHorselessGameState,
    after: HydratedHorselessGameState
): Cell[] {
    return NICHES.filter(({ x, y }) => {
        const [was, is] = [before.niche(x, y), after.niche(x, y)].map((niche) => ({
            sparks: niche?.sparks ?? vehicleCounts(),
            buyers: niche?.buyers ?? vehicleCounts()
        }))
        return VEHICLES.some(
            (type) => was.sparks[type] !== is.sparks[type] || was.buyers[type] !== is.buyers[type]
        )
    })
}

function isAxisChanged(
    axis: Axis,
    before: HydratedHorselessGameState,
    after: HydratedHorselessGameState
): boolean {
    return (
        before.tracks[axis] !== after.tracks[axis] ||
        before.tracks.obsolete !== after.tracks.obsolete ||
        requirement(before, axis, 0) !== requirement(after, axis, 0)
    )
}

// What the market shows while one state gives way to the next.
export class MarketScenes {
    /** The state the niches and the axes are drawn from. */
    drawn: HydratedHorselessGameState = $derived.by(() => this.session.gameState)
    /** What lies on the niches, the leaving with the coming. */
    laid: Laid = $derived.by(() => this.session.gameState)
    marked: readonly Cell[] = $state.raw([])
    sale: Sale | undefined = $state.raw()

    private board: SVGElement | undefined
    private readonly listener = (step: Step) => this.onGameStateChange(step)

    constructor(private readonly session: HorselessGameSession) {}

    readonly attach: Attachment<SVGElement> = (node) => {
        this.board = node
        this.session.addGameStateChangeListener(this.listener)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.board = undefined
            this.clear()
        }
    }

    private clear() {
        this.marked = []
        this.sale = undefined
    }

    private parts(name: string, keys: readonly string[]): Element[] {
        return keys.flatMap((key) => [
            ...(this.board?.querySelectorAll(`[data-${name}="${key}"]`) ?? [])
        ])
    }

    private async onGameStateChange({ kind, from, to, action, animationContext }: Step) {
        if (!from) return
        const pace = action ? TOLD : BRIEF
        const cells = changedNiches(from, to)
        const axes = Object.values(Axis).filter((axis) => isAxisChanged(axis, from, to))

        const came = {
            windows: to.windows.filter(
                (placed) => !from.windows.some((other) => windowKey(other) === windowKey(placed))
            ),
            cards: to.cardsInPlay.filter(
                ({ playerId }) => !from.cardsInPlay.some((card) => card.playerId === playerId)
            )
        }
        const went = {
            windows: from.windows.filter(
                (placed) => !to.windows.some((other) => windowKey(other) === windowKey(placed))
            ),
            cards: from.cardsInPlay.filter(
                ({ playerId }) => !to.cardsInPlay.some((card) => card.playerId === playerId)
            )
        }
        const isStill = [cells, axes, ...Object.values(came), ...Object.values(went)].every(
            ({ length }) => length === 0
        )
        if (isStill) return

        const isTold = action !== undefined && kind !== 'own-action'
        this.laid = {
            windows: [...to.windows, ...went.windows],
            cardsInPlay: [...went.cards, ...to.cardsInPlay]
        }
        // A sale is seen from its window, and what it brought.
        this.marked = action && !isSellCars(action) ? cells : []
        this.sale =
            isTold && isSellCars(action) && action.metadata
                ? {
                      niche: action.niche,
                      proceeds: action.metadata.proceeds,
                      playerId: action.playerId
                  }
                : undefined
        await tick()
        if (!this.board) return

        const { actionTimeline } = animationContext
        const coming = [
            // The window you have just placed is there already.
            ...(kind === 'own-action' ? [] : this.parts('window', came.windows.map(windowKey))),
            ...this.parts(
                'card',
                came.cards.map(({ playerId }) => playerId)
            )
        ]
        const leaving = [
            ...this.parts('window', went.windows.map(windowKey)),
            ...this.parts(
                'card',
                went.cards.map(({ playerId }) => playerId)
            )
        ]
        const changing = [
            ...cells.map((cell) => ({
                parts: this.parts('niche', [cellKey(cell)]),
                marks: this.parts('mark', [cellKey(cell)]),
                at: segmentOf(cell.x, cell.y) * pace.apart
            })),
            ...axes.map((axis) => ({ parts: this.parts('axis', [axis]), marks: [], at: 0 }))
        ]
        if (coming.length > 0) {
            actionTimeline.fromTo(
                coming,
                { opacity: 0 },
                { opacity: 1, duration: pace.in, overwrite: 'auto' },
                0
            )
        }
        // What stands back on the board does so by its class.
        const yielding = [...coming, ...changing.flatMap(({ parts }) => parts)]
        animationContext.afterAnimations(() => {
            if (yielding.length > 0) gsap.set(yielding, { clearProps: 'opacity' })
            this.clear()
        })
        if (leaving.length > 0) {
            actionTimeline.to(leaving, { opacity: 0, duration: pace.in }, 0)
        }

        if (changing.length === 0) return
        // The windows come first, so that a sale is seen to be made through one.
        const start = action && coming.length > 0 && cells.length > 0 ? pace.in : 0
        for (const { parts } of changing) {
            actionTimeline.to(parts, { opacity: 0, duration: pace.out }, start)
        }
        const swap = start + pace.out
        actionTimeline.call(() => (this.drawn = to), [], swap)
        for (const { parts, marks, at } of changing) {
            actionTimeline.to(parts, { opacity: 1, duration: pace.in }, swap + 0.01 + at)
            if (marks.length > 0) {
                actionTimeline.fromTo(
                    marks,
                    { opacity: 0 },
                    { opacity: 1, duration: pace.in },
                    swap + at
                )
            }
        }
        if (this.marked.length > 0 || this.sale) {
            const last = Math.max(...changing.map(({ at }) => at)) + swap + pace.in
            actionTimeline.set({}, {}, last + (isTold ? pace.hold : pace.hold / 3))
        }
    }
}
