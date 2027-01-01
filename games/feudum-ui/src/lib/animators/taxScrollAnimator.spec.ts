import { afterEach, describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { AnimationContext } from '@tabletop/frontend-components'
import { ActionType, HydratedFeudumGameState } from '@tabletop/feudum'
import { FeudumHost } from '$lib/testing/sessionHarness.js'
import {
    TaxScrollAnimator,
    TaxScrollOpenSeconds,
    TaxScrollRollUpMs,
    type TaxScrollElement
} from './taxScrollAnimator.svelte.js'

/** GSAP writes a plain object's own properties: the unroll's target is the scroll itself. */
class FakeScroll implements TaxScrollElement {
    scaleY?: number
    transformOrigin?: string
    readonly removed: string[] = []
    readonly style = {
        removeProperty: (name: string) => {
            this.removed.push(name)
            return ''
        }
    }
}

function actionOf(playerId: string, type: ActionType): GameAction {
    return { id: `${type}-${playerId}`, gameId: 'g', source: ActionSource.User, playerId, type }
}

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

async function taxShown({ readBefore = false } = {}) {
    host = new FeudumHost(3)
    const state = new HydratedFeudumGameState(structuredClone(host.state))
    const [me, other] = state.players.map(({ playerId }) => playerId)
    const animator = new TaxScrollAnimator(() => false)
    const element = new FakeScroll()
    if (readBefore) {
        animator.scroll(element)
    }
    const context = new AnimationContext()
    context.actionTimeline.pause()
    const committed = animator.onGameStateChange({
        from: state,
        action: actionOf(me, ActionType.Tax),
        animationContext: context,
        viewerId: me
    })
    if (!readBefore) {
        animator.scroll(element)
    }
    await committed
    expect(animator.shown).toBeDefined()
    return { state, me, other, animator, element, context }
}

describe('Contract, Playing a card: the Tax scroll', () => {
    it.each([
        ['an Undo or a History step (no Action)', () => undefined],
        ["another seat's Action", (_me: string, other: string) => actionOf(other, ActionType.Tax)],
        ["the seat's own next Action", (me: string) => actionOf(me, ActionType.Migrate)]
    ] as const)('%s closes the scroll at once, with no roll-up', async (_, next) => {
        const { state, me, other, animator } = await taxShown()
        const action = next(me, other)
        await animator.onGameStateChange({
            from: state,
            ...(action ? { action } : {}),
            animationContext: new AnimationContext(),
            viewerId: me
        })
        expect(animator.shown).toBeUndefined()
        expect(animator.rollUpMs).toBe(0)
    })

    it('the Actions of no seat that follow the Tax (the turn passing on) keep it', async () => {
        const { state, me, animator } = await taxShown()
        await animator.onGameStateChange({
            from: state,
            action: {
                id: 'advance',
                gameId: 'g',
                source: ActionSource.System,
                type: ActionType.AdvanceTurn
            },
            animationContext: new AnimationContext(),
            viewerId: me
        })
        expect(animator.shown).toBeDefined()
    })

    it("it stands until the card's rest ends, rolled up by then, and goes with the next state", async () => {
        const { animator, element } = await taxShown()
        const rest = new AnimationContext()
        rest.actionTimeline.pause()
        animator.closeBy(rest, 0.5)
        expect(rest.actionTimeline.duration()).toBeCloseTo(0.5)
        const [rollUp] = rest.actionTimeline.getTweensOf(element)
        expect(rollUp.startTime()).toBeCloseTo(0.5 - TaxScrollRollUpMs / 1000)
        expect(rollUp.vars).toMatchObject({ scaleY: 0 })
        rest.actionTimeline.progress(1)
        expect(animator.shown).toBeDefined()
        animator.settle()
        expect(animator.shown).toBeUndefined()
        expect(animator.closed).toBe(false)
    })

    it('a scroll still standing as the next state shows goes with it, with no roll-up', async () => {
        const { animator } = await taxShown()
        animator.settle()
        expect(animator.shown).toBeUndefined()
        expect(animator.rollUpMs).toBe(0)
    })

    it('a press rolls it up within 200 ms', async () => {
        const { animator } = await taxShown()
        expect(TaxScrollRollUpMs).toBeLessThanOrEqual(200)
        animator.close()
        expect(animator.shown).toBeUndefined()
        expect(animator.rollUpMs).toBe(TaxScrollRollUpMs)
    })

    it('R-3.12-H1 a scroll the seat was reading stays whole: its coins leave lines that do not move', async () => {
        const { element, context } = await taxShown({ readBefore: true })
        context.actionTimeline.seek(TaxScrollOpenSeconds / 2)
        expect(element.scaleY).toBeUndefined()
    })

    it('closing kills the unroll: the scroll stops where it was, its transform cleared', async () => {
        const { animator, element, context } = await taxShown()
        context.actionTimeline.seek(TaxScrollOpenSeconds / 2)
        const midway = element.scaleY ?? 0
        expect(midway).toBeGreaterThan(0.2)
        expect(midway).toBeLessThan(1)
        animator.close()
        context.actionTimeline.seek(TaxScrollOpenSeconds)
        expect(element.scaleY).toBe(midway)
        expect(element.removed).toContain('transform')
    })
})
