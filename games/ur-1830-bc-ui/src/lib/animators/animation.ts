import type { Attachment } from 'svelte/attachments'
import type { TransitionKind } from '@tabletop/frontend-components'
import type { UrGameSession } from '$lib/model/session.svelte.js'

// Changes that explain an action, played only when there is one.
export const ACTION_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'history',
    'exploration'
])

// Changes made on every step, quickly when there is no action (undo, stepping through history).
export const STEP_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    ...ACTION_KINDS,
    'undo'
])

type StateChangeListener = Parameters<UrGameSession['addGameStateChangeListener']>[0]

// Listens to the session's state changes while attached, and stops the animation when detached.
export function listening(
    session: UrGameSession,
    listener: StateChangeListener,
    stop: () => void
): Attachment {
    return () => {
        session.addGameStateChangeListener(listener)
        return () => {
            session.removeGameStateChangeListener(listener)
            stop()
        }
    }
}

// The moving part of a piece: offset from where it is drawn, scaled about its middle and
// squeezed across as it turns. Written as translate and scale, as a board drawn at view scale
// needs.
export class PiecePose {
    private at = { x: 0, y: 0, scale: 1, turn: 1 }

    constructor(private readonly node: SVGGElement) {}

    get x() {
        return this.at.x
    }
    set x(x: number) {
        this.at.x = x
        this.write()
    }
    get y() {
        return this.at.y
    }
    set y(y: number) {
        this.at.y = y
        this.write()
    }
    get scale() {
        return this.at.scale
    }
    set scale(scale: number) {
        this.at.scale = scale
        this.write()
    }
    get turn() {
        return this.at.turn
    }
    set turn(turn: number) {
        this.at.turn = turn
        this.write()
    }

    reset() {
        this.at = { x: 0, y: 0, scale: 1, turn: 1 }
        this.node.removeAttribute('transform')
        this.node.removeAttribute('opacity')
    }

    private write() {
        const { x, y, scale, turn } = this.at
        this.node.setAttribute('transform', `translate(${x} ${y}) scale(${scale * turn} ${scale})`)
    }
}
