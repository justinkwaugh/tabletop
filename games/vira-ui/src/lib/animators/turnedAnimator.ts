import { tick } from 'svelte'
import { prefersReducedMotion } from 'svelte/motion'
import type { GameAction } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import { isTurnCards, type HydratedViraGameState } from '@tabletop/vira'
import { centerOf, scaleOf, type CardPlaces } from './cardPlaces.js'

const ACTION = {
    // Each card leaves the stock face down and lands face up...
    flight: 0.55,
    // ...one after another.
    stagger: 0.2
}

export type TurnedPresenter = {
    // Pre-reactivity override: shows the turned cards before the state swap, so they can fly in.
    present(cardIds: string[]): void
}

// Turné, vingel, tringel: the cards turned up for trumps fly from the stock to the middle of the
// table, turning face up as they go. Undo and history show or take them away with the state; the
// exchange animator flies them into the declarer's hand when they are drawn.
export class TurnedAnimator {
    constructor(
        private places: CardPlaces,
        private presenter: TurnedPresenter
    ) {}

    async onGameStateChange({
        from,
        to,
        action,
        animationContext
    }: {
        from?: HydratedViraGameState
        to: HydratedViraGameState
        action?: GameAction
        animationContext: AnimationContext
    }) {
        if (!from || !isTurnCards(action) || prefersReducedMotion.current) {
            return
        }
        const stock = this.places.stockElement()
        const stockBack = stock?.querySelector('.back')
        if (!stock || !stockBack) {
            return
        }
        const start = centerOf(stock)
        const stockWidth = stockBack.getBoundingClientRect().width
        this.presenter.present([...to.turned])
        await tick()

        const timeline = animationContext.actionTimeline
        to.turned.forEach((cardId, index) => {
            const element = this.places.turnedElement(cardId)
            const flip = element?.querySelector('[data-flip]')
            if (!element || !flip) {
                return
            }
            const end = centerOf(element)
            const scale = scaleOf(element)
            const at = index * ACTION.stagger
            timeline.fromTo(
                element,
                {
                    x: (start.x - end.x) / scale,
                    y: (start.y - end.y) / scale,
                    scale: stockWidth / end.width
                },
                {
                    x: 0,
                    y: 0,
                    scale: 1,
                    duration: ACTION.flight,
                    ease: 'power2.out',
                    clearProps: 'transform'
                },
                at
            )
            timeline.fromTo(
                flip,
                { rotationY: 180 },
                {
                    rotationY: 0,
                    duration: ACTION.flight,
                    ease: 'power1.inOut',
                    clearProps: 'transform'
                },
                at
            )
        })
    }
}
