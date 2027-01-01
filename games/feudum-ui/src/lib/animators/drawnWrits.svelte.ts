import { tick } from 'svelte'
import { cubicInOut } from 'svelte/easing'
import { prefersReducedMotion } from 'svelte/motion'
import type { TransitionConfig } from 'svelte/transition'
import type { GameAction } from '@tabletop/common'
import type { TransitionKind } from '@tabletop/frontend-components'
import { followUpSeat, type HydratedFeudumGameState, type WritId } from '@tabletop/feudum'
import { writFaceShown } from '$lib/model/perspective.js'
import { CardGlideMs, CardReturnMs, endingAt, standOf, type CardStand } from './cardGlide.js'
import { drawnWritIdsOf } from './flightPlan.js'
import { focusedIn, handFocusOn } from '$lib/utils/heldFocus.js'

export interface WritDealChange {
    readonly to: HydratedFeudumGameState
    readonly action?: GameAction
    readonly kind: TransitionKind
    readonly viewerId?: string
}

interface Leaving {
    readonly until: number
    readonly writs: ReadonlyMap<string, CardStand>
    readonly card: CardStand | undefined
}

const Still: TransitionConfig = { duration: 0 }

export class DrawnWrits {
    dealt: readonly WritId[] = $state.raw([])

    private table: HTMLElement | undefined
    private leaving: Leaving | undefined

    constructor(
        private readonly kept: () => readonly WritId[],
        private readonly reduced: () => boolean = () => prefersReducedMotion.current
    ) {}

    readonly attach = (table: HTMLElement) => {
        this.table = table
        return () => {
            if (this.table === table) {
                this.table = undefined
            }
        }
    }

    deal({ to, action, kind, viewerId }: WritDealChange): boolean {
        const played = kind === 'own-action' || kind === 'other-action'
        const drawn = drawnWritIdsOf(action)
        if (!played || drawn.length === 0 || !to.flow.writDraw) {
            return false
        }
        if (!writFaceShown(viewerId, followUpSeat(to))) {
            return false
        }
        this.dealt = drawn
        return true
    }

    settle() {
        this.dealt = []
    }

    setOff(way: 'keep' | 'back') {
        const { table } = this
        if (!table) {
            return
        }
        this.keepTheFocus(table)
        if (this.reduced()) {
            return
        }
        const writs = table.querySelectorAll<HTMLElement>('[data-writ-offer]')
        const card = table.querySelector<HTMLElement>('[data-writ-backs]')
        const leaving: Leaving = {
            until: performance.now() + (way === 'keep' ? CardGlideMs : CardReturnMs),
            writs: new Map(
                [...writs].map((writ) => [writ.dataset['writOffer'] ?? '', standOf(writ)])
            ),
            card: card ? standOf(card) : undefined
        }
        this.leaving = leaving
        void tick().then(() => {
            if (this.leaving === leaving) {
                this.leaving = undefined
            }
        })
    }

    readonly arrives = (node: HTMLElement, writId: WritId): TransitionConfig =>
        this.between(node, this.leaving?.writs.get(writId) ?? this.leaving?.card)

    /**
     * A kept writ glides from its new place, though Svelte keeps this one in the page until the
     * others have left.
     */
    readonly leaves = (node: HTMLElement, writId: WritId): TransitionConfig => {
        if (!this.leaving) {
            return Still
        }
        return this.kept().includes(writId)
            ? endingAt(this.leaving.until, { css: () => 'visibility: hidden;' })
            : this.between(node, this.leaving.card)
    }

    /** The press takes its own button away, which would lose the focus to the page. */
    private keepTheFocus(table: HTMLElement) {
        const held = focusedIn(table)
        const writId = held?.closest('[data-writ-offer]')?.getAttribute('data-writ-offer')
        void tick().then(() => {
            if (writId) {
                handFocusOn(held, () =>
                    table.querySelector<HTMLElement>(
                        `[data-writ-offer="${writId}"]:not([inert]) button`
                    )
                )
            }
        })
    }

    private between(node: HTMLElement, far: CardStand | undefined): TransitionConfig {
        if (!this.leaving || !far) {
            return Still
        }
        const own = standOf(node)
        return endingAt(this.leaving.until, {
            easing: cubicInOut,
            css: (_, u) =>
                `transform: translate(${(far.x - own.x) * u}px, ${(far.y - own.y) * u}px) rotate(${own.turn + (far.turn - own.turn) * u}rad) scale(${1 + (far.width / own.width - 1) * u}); pointer-events: none;`
        })
    }
}
