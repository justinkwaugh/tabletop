import { tick } from 'svelte'
import { cubicInOut } from 'svelte/easing'
import type { TransitionConfig } from 'svelte/transition'
import type { ActionCardKind } from '@tabletop/feudum'
import type { SlotCard } from '$lib/model/playedSlot.js'
import { focusedIn, handFocusOn } from '$lib/utils/heldFocus.js'

export const CardGlideMs = 700
/** Counted from the press, to end inside the 200 ms a change with no Action may take. */
export const CardReturnMs = 150
export const HandDrop = 190

export const CardAsideMs = 400

type Way = 'play' | 'aside' | 'back'

const WayMs: Readonly<Record<Way, number>> = {
    play: CardGlideMs,
    aside: CardAsideMs,
    back: CardReturnMs
}

export interface CardStand {
    readonly x: number
    readonly y: number
    readonly width: number
    /** In radians. */
    readonly turn: number
}

interface Leaving {
    readonly way: Way
    readonly until: number
    readonly hand: ReadonlyMap<string, CardStand>
    readonly played: ReadonlyMap<string, CardStand>
    readonly writs: ReadonlyMap<string, CardStand>
    readonly folded: CardStand | undefined
    readonly dropped: number
}

interface Arriving {
    readonly from: CardStand
    readonly until: number
}

const Still: TransitionConfig = { duration: 0 }

export function standOf(element: HTMLElement): CardStand {
    const { transform } = getComputedStyle(element)
    const { a, b } = new DOMMatrixReadOnly(transform === 'none' ? '' : transform)
    const turn = Math.atan2(b, a)
    const rect = (element.querySelector('[data-hand-lift]') ?? element).getBoundingClientRect()
    const tall = element.offsetHeight / Math.max(1, element.offsetWidth)
    return {
        x: rect.x + rect.width / 2,
        y: rect.y + rect.height / 2,
        // The rect is the turned card's: its width by the turn gives the card's own.
        width: rect.width / (Math.abs(Math.cos(turn)) + tall * Math.abs(Math.sin(turn))),
        turn
    }
}

function standsIn(
    roots: ReadonlySet<HTMLElement>,
    attribute: string
): ReadonlyMap<string, CardStand> {
    const cards = [...roots].flatMap((root) => [
        ...root.querySelectorAll<HTMLElement>(`[${attribute}]`)
    ])
    return new Map(cards.map((card) => [card.getAttribute(attribute) ?? '', standOf(card)]))
}

function hideIn(root: HTMLElement, selector: string) {
    for (const part of root.querySelectorAll<HTMLElement>(selector)) {
        part.style.setProperty('visibility', 'hidden')
    }
}

function leftOf(leaving: Leaving): number {
    return Math.max(0, leaving.until - performance.now())
}

/**
 * Svelte reads a transition's duration only as its motion starts, a frame after it is made, and
 * later under load.
 */
export function endingAt(
    until: number,
    motion: Omit<TransitionConfig, 'duration'>
): TransitionConfig {
    return {
        ...motion,
        get duration() {
            return Math.max(0, until - performance.now())
        }
    }
}

export class CardGlide {
    private readonly hands = new Set<HTMLElement>()
    private readonly slots = new Set<HTMLElement>()
    private readonly writRows = new Set<HTMLElement>()
    private readonly folds = new Set<HTMLElement>()
    private leaving: Leaving | undefined
    private goneAside: Leaving | undefined
    private arriving: Arriving | undefined
    private until = 0
    private taken: ActionCardKind | undefined

    constructor(
        private readonly table: {
            readonly slot: () => readonly SlotCard[]
            readonly reducedMotion: () => boolean
        }
    ) {}

    readonly hand = (node: HTMLElement) => {
        this.hands.add(node)
        return () => this.hands.delete(node)
    }

    readonly played = (node: HTMLElement) => {
        this.slots.add(node)
        return () => this.slots.delete(node)
    }

    readonly writRow = (node: HTMLElement) => {
        this.writRows.add(node)
        return () => this.writRows.delete(node)
    }

    readonly writFold = (node: HTMLElement) => {
        this.folds.add(node)
        return () => this.folds.delete(node)
    }

    get secondsLeft(): number {
        return Math.max(0, this.until - performance.now()) / 1000
    }

    get returning(): ActionCardKind | undefined {
        return this.taken
    }

    setOff(way: Way) {
        const taken = way === 'back' ? this.table.slot().at(-1)?.kind : undefined
        this.taken = taken
        const [slot] = this.slots
        const held = slot && focusedIn(slot)
        void tick().then(() => {
            if (this.taken === taken) {
                this.taken = undefined
            }
            if (taken) {
                this.keepTheFocus(held, taken)
            }
        })
        if (this.hands.size + this.slots.size === 0 || this.table.reducedMotion()) {
            return
        }
        const leaving: Leaving = {
            way,
            until: performance.now() + WayMs[way],
            hand: standsIn(this.hands, 'data-hand-card'),
            played: standsIn(this.slots, 'data-played-key'),
            writs: standsIn(new Set([...this.hands, ...this.writRows]), 'data-mat-writ'),
            folded: [...this.folds].map(standOf).at(0),
            dropped: this.droppedBy()
        }
        this.leaving = leaving
        void tick().then(() => {
            if (this.leaving === leaving) {
                this.leaving = undefined
            }
        })
    }

    arrive(from: CardStand | undefined) {
        if (!from || this.table.reducedMotion()) {
            return
        }
        const arriving = { from, until: performance.now() + CardGlideMs }
        this.arriving = arriving
        void tick().then(() => {
            if (this.arriving === arriving) {
                this.arriving = undefined
            }
        })
    }

    readonly toPlace = (
        node: HTMLElement,
        card: SlotCard
    ): TransitionConfig | (() => TransitionConfig) => {
        node.style.removeProperty('visibility')
        const way = this.arriving && !card.done ? this.arriving : this.leaving
        const from = way && ('from' in way ? way.from : this.setsOffFrom(way, card))
        if (!way || !from) {
            return Still
        }
        if ('way' in way && way.way === 'play') {
            // R-3.15 A Repeat stands beside the round's cards, so the hand it drops with hides it
            // too.
            for (const hand of this.hands) {
                if (!hand.contains(node)) {
                    hideIn(hand, `[data-hand-card="${card.kind}"], [data-played-key="${card.key}"]`)
                }
            }
        }
        this.until = way.until
        const glide = (): TransitionConfig => {
            const to = standOf(node)
            return {
                duration: this.msLeft,
                easing: cubicInOut,
                css: (_, u) =>
                    `transform: translate(${(from.x - to.x) * u}px, ${(from.y - to.y) * u}px) rotate(${from.turn * u}rad) scale(${1 + (from.width / to.width - 1) * u}); pointer-events: none;`
            }
        }
        if ('way' in way && way.way === 'aside') {
            this.goneAside = way
            return glide
        }
        return glide()
    }

    readonly afterGlide = (_node: HTMLElement): TransitionConfig | (() => TransitionConfig) => {
        const { leaving } = this
        if (!leaving || leaving.way === 'back') {
            return Still
        }
        const waits = { duration: leftOf(leaving), css: () => 'visibility: hidden;' }
        if (leaving.way === 'aside') {
            return () => (this.goneAside === leaving ? waits : Still)
        }
        return this.table.slot().some((card) => this.setsOffFrom(leaving, card)) ? waits : Still
    }

    readonly foldStands = (node: HTMLElement): TransitionConfig | (() => TransitionConfig) => {
        node.style.removeProperty('visibility')
        const { leaving } = this
        if (!leaving?.folded) {
            return this.afterGlide(node)
        }
        for (const fold of this.folds) {
            if (fold !== node) {
                fold.style.setProperty('visibility', 'hidden')
            }
        }
        return this.glideFrom(node, leaving.folded, leaving.until) ?? this.afterGlide(node)
    }

    /**
     * Svelte keeps the first drop's motion where an Undo cuts it short and the hand drops again.
     */
    readonly dropAway = (_node: HTMLElement): TransitionConfig =>
        this.leaving?.way === 'play'
            ? {
                  duration: CardGlideMs,
                  easing: cubicInOut,
                  css: (_, u) => `transform: translateY(${HandDrop * u}px);`
              }
            : Still

    readonly toHand = (node: HTMLElement, kind: ActionCardKind): TransitionConfig => {
        node.style.removeProperty('visibility')
        const { leaving } = this
        if (leaving?.way !== 'back') {
            return Still
        }
        const from = leaving.played.get(kind) ?? leaving.played.get(`replay:${kind}`)
        return (from && this.glideFrom(node, from, leaving.until)) ?? this.rise(node)
    }

    readonly writToHand = (node: HTMLElement, writId: string): TransitionConfig => {
        const { leaving } = this
        const from = leaving?.way === 'back' ? leaving.writs.get(writId) : undefined
        return (leaving && from && this.glideFrom(node, from, leaving.until)) ?? this.rise(node)
    }

    readonly writToRow = (
        node: HTMLElement,
        writId: string
    ): TransitionConfig | (() => TransitionConfig) => {
        const { leaving } = this
        const from = leaving?.way === 'play' ? leaving.writs.get(writId) : undefined
        return (
            (leaving && from && this.glideFrom(node, from, leaving.until)) ?? this.afterGlide(node)
        )
    }

    private glideFrom(
        node: HTMLElement,
        from: CardStand,
        until: number
    ): TransitionConfig | undefined {
        const row = node.offsetParent
        if (!row) {
            return undefined
        }
        const to = standOf(node)
        const { x, y } = row.getBoundingClientRect()
        const foot = {
            x: x + node.offsetLeft + node.offsetWidth / 2,
            y: y + node.offsetTop + node.offsetHeight
        }
        const arm = { x: to.x - foot.x, y: to.y - foot.y }
        return endingAt(until, {
            easing: cubicInOut,
            css: (_, u) => {
                const turn = (from.turn - to.turn) * u
                const scale = 1 + (from.width / to.width - 1) * u
                const swung = {
                    x: (arm.x * Math.cos(turn) - arm.y * Math.sin(turn)) * scale,
                    y: (arm.x * Math.sin(turn) + arm.y * Math.cos(turn)) * scale
                }
                const left = to.x + (from.x - to.x) * u - foot.x - swung.x
                const top = to.y + (from.y - to.y) * u - foot.y - swung.y
                return `translate: ${left}px ${top}px; rotate: ${turn}rad; scale: ${scale};`
            }
        })
    }

    readonly rise = (_node: HTMLElement): TransitionConfig => {
        const { leaving } = this
        return leaving?.way === 'back'
            ? endingAt(leaving.until, {
                  easing: cubicInOut,
                  css: (_, u) => `translate: 0 ${leaving.dropped * u}px;`
              })
            : Still
    }

    /**
     * A press that takes its own button away, as the last Undo does, would lose the focus to the
     * page.
     */
    private keepTheFocus(held: Element | undefined, card: ActionCardKind) {
        handFocusOn(held, () =>
            [...this.hands]
                .map((hand) =>
                    hand.querySelector<HTMLElement>(`[data-hand-card="${card}"] button.face`)
                )
                .find((face) => face !== null)
        )
    }

    private get msLeft(): number {
        return Math.max(0, this.until - performance.now())
    }

    private setsOffFrom({ hand, played }: Leaving, card: SlotCard): CardStand | undefined {
        return played.get(card.key) ?? (card.done ? undefined : hand.get(card.kind))
    }

    private droppedBy(): number {
        const dropping = [...this.hands].map((hand) => hand.closest('[inert]')).find(Boolean)
        return dropping ? new DOMMatrixReadOnly(getComputedStyle(dropping).transform).m42 : HandDrop
    }
}
