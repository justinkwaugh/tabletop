import { afterEach, describe, expect, it, vi } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { AnimationContext, type TransitionKind } from '@tabletop/frontend-components'
import { ActionType, HydratedFeudumGameState } from '@tabletop/feudum'
import type { FeudumHost } from '$lib/testing/sessionHarness.js'
import { atPlayingCards } from '$lib/testing/turnTable.js'
import { CardEndAnimator, CardRestSeconds } from './cardEndAnimator.svelte.js'

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

const TurnPasses: GameAction = {
    id: 'advance',
    gameId: 'g',
    source: ActionSource.System,
    type: ActionType.AdvanceTurn
}

async function cardDone({
    kind = 'own-action',
    drawn = true,
    nextWaits = false
}: {
    readonly kind?: TransitionKind
    readonly drawn?: boolean
    readonly nextWaits?: boolean
} = {}) {
    const table = await atPlayingCards(['tax', 'guild'])
    host = table.host
    const { seat } = table
    const from = new HydratedFeudumGameState(structuredClone(host.state))
    from.getPlayerState(seat).played.push({ kind: 'tax', use: 'regular' })
    const animator = new CardEndAnimator()
    if (drawn) {
        animator.table()
    }
    const animationContext = new AnimationContext()
    const rests = animator.onGameStateChange({
        from,
        to: from,
        action: TurnPasses,
        kind,
        animationContext,
        nextWaits
    })
    return { animator, animationContext, rests, seat, from }
}

describe('Contract, Playing a card: a card that is done rests, dark', () => {
    it('R-3.2 the turn passing on ends the card, and the table rests half a second', async () => {
        const { animator, animationContext, rests, seat } = await cardDone()
        expect(CardRestSeconds).toBe(0.5)
        expect(rests).toBe(true)
        expect(animator.resting).toBe(true)
        expect(animator.ended).toMatchObject({ playerId: seat, kinds: ['tax'] })
        expect(animationContext.actionTimeline.duration()).toBe(CardRestSeconds)
    })

    it("another seat's card ends the same way", async () => {
        const { rests } = await cardDone({ kind: 'other-action' })
        expect(rests).toBe(true)
    })

    it.each<TransitionKind>(['history', 'undo', 'exploration'])(
        'a step of kind %s has no rest and no dark card',
        async (kind) => {
            const { animator, rests } = await cardDone({ kind })
            expect(rests).toBe(false)
            expect(animator.ended).toBeUndefined()
        }
    )

    it('with no table drawn, or the next Action already come, the card is dark and nothing waits', async () => {
        for (const options of [{ drawn: false }, { nextWaits: true }]) {
            const { animator, animationContext, rests } = await cardDone(options)
            expect(rests).toBe(false)
            expect(animator.ended).toBeDefined()
            expect(animationContext.actionTimeline.duration()).toBe(0)
            host?.close()
        }
    })

    it('the rest ends at a press: the step it plays in ends at once', async () => {
        const { animator, animationContext } = await cardDone()
        const started = performance.now()
        const played = animationContext.play()
        animator.endRest()
        await played
        expect(performance.now() - started).toBeLessThan((CardRestSeconds * 1000) / 2)
        expect(animator.resting).toBe(false)
        expect(animator.ended).toBeDefined()
        animator.settle()
        expect(animator.ended).toBeUndefined()
    })

    it('a press before the step plays ends the rest alone, and every other motion goes on', async () => {
        const { animator, animationContext } = await cardDone()
        const landed = vi.fn()
        const beside = new AnimationContext()
        beside.actionTimeline.to({ t: 0 }, { t: 1, duration: 60, onComplete: landed }, 0)
        animator.endRest()
        expect(landed).not.toHaveBeenCalled()
        expect(animationContext.actionTimeline.duration()).toBe(0)
        expect(animator.resting).toBe(false)
        beside.actionTimeline.kill()
    })

    it('left alone, the step lasts its half second', async () => {
        const { animator, from } = await cardDone()
        // The animation clock's first tick comes after the table is built.
        const first = new AnimationContext()
        first.ensureDuration(0.05)
        await first.play()
        const animationContext = new AnimationContext()
        animator.onGameStateChange({
            from,
            to: from,
            action: TurnPasses,
            kind: 'own-action',
            animationContext
        })
        const started = performance.now()
        await animationContext.play()
        expect(performance.now() - started).toBeGreaterThan(CardRestSeconds * 1000 - 50)
    })

    it('R-3.15 a replay is done with the card it replayed, and stays dark through what follows', async () => {
        const { animator, from, seat } = await cardDone()
        from.getPlayerState(seat).played.push({
            kind: 'repeat',
            use: 'regular',
            replayedKind: 'tax'
        })
        const change = { from, to: from, kind: 'own-action' as const }
        animator.onGameStateChange({
            ...change,
            action: TurnPasses,
            animationContext: new AnimationContext()
        })
        expect(animator.ended?.kinds).toEqual(['repeat', 'tax'])
        const rests = animator.onGameStateChange({
            ...change,
            action: { ...TurnPasses, type: ActionType.NourishPawns },
            animationContext: new AnimationContext()
        })
        expect(rests).toBe(false)
        expect(animator.resting).toBe(false)
        expect(animator.ended?.kinds).toEqual(['repeat', 'tax'])
    })
})
