import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ActionSource, assertExists, type GameAction } from '@tabletop/common'
import { AnimationContext } from '@tabletop/frontend-components'
import {
    ActionCards,
    ActionType,
    DiscardAnyTime,
    HydratedFeudumGameState,
    MachineState,
    handSizeFor,
    startingPawnOffers
} from '@tabletop/feudum'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { halfOf, raiseWrit } from '$lib/testing/matSteps.js'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import { pickCard, repeatTheMove } from '$lib/testing/sessionSteps.js'
import {
    GoodsCardDropSeconds,
    LeavingAnimator,
    LeavingFallbackSeconds,
    LeavingSeconds,
    type LeavingElement
} from './leavingAnimator.js'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

const hydrated = (table: FeudumHost) => new HydratedFeudumGameState(structuredClone(table.state))

async function choosingHands() {
    host = new FeudumHost(3)
    await host.playStartingGoods()
    await host.playStartingPawns()
    const { order } = host
    const states = [hydrated(host)]
    const actions: GameAction[] = []
    for (const [index, playerId] of order.slice(0, 2).entries()) {
        const move = {
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: ActionCards.map(({ kind }) => kind).slice(0, handSizeFor(undefined))
        }
        await host.send(playerId, move)
        actions.push({ id: `f${index}`, gameId: 'g', source: ActionSource.User, playerId, ...move })
        states.push(hydrated(host))
    }
    expect(states.map(({ machineState }) => machineState)).toEqual([
        MachineState.SelectingHands,
        MachineState.SelectingHands,
        MachineState.SelectingHands
    ])
    return { order, states, actions }
}

/** GSAP writes a plain object's own properties: the tween's target is the element itself. */
class FakeElement implements LeavingElement {
    opacity?: number | string
    pointerEvents?: string
    visibility?: string
    yPercent?: number
    readonly style = {
        removeProperty: (name: string) => {
            if (name === 'opacity') {
                this.opacity = undefined
            }
            if (name === 'pointer-events') {
                this.pointerEvents = undefined
            }
            if (name === 'visibility') {
                this.visibility = undefined
            }
            return ''
        }
    }
}

function rig(seats: readonly string[], reduced = false) {
    const animator = new LeavingAnimator(() => reduced)
    const chips = new Map(seats.map((playerId) => [playerId, new FakeElement()]))
    const undo = new FakeElement()
    const teardown = [
        ...[...chips].map(([playerId, chip]) => animator.waitingChip(playerId)(chip)),
        animator.undo(undo)
    ]
    return { animator, chips, undo, teardown }
}

function targetsOf(context: AnimationContext): unknown[] {
    const tweens: readonly { targets(): readonly unknown[] }[] = context.actionTimeline.getChildren(
        false,
        true,
        false
    )
    return [...new Set(tweens.flatMap((tween) => tween.targets()))]
}

describe('Contract, Watching and Spacing: the waiting chips and Undo leave as a motion of the state change', () => {
    it('with the Action, the chip of the seat that finished fades over 0.3 s from the start; the others stay whole', async () => {
        const { order, states, actions } = await choosingHands()
        const { animator, chips, undo } = rig(order)
        const context = new AnimationContext()
        animator.onGameStateChange({
            from: states[0],
            to: states[1],
            action: actions[0],
            animationContext: context,
            endsUndo: false
        })
        const timeline = context.actionTimeline
        timeline.pause()
        const leaving = chips.get(order[0])
        expect(targetsOf(context)).toEqual([leaving])
        expect(timeline.duration()).toBeCloseTo(LeavingSeconds, 5)
        timeline.time(LeavingSeconds / 2)
        expect(leaving?.pointerEvents).toBe('none')
        expect(Number(leaving?.opacity)).toBeGreaterThan(0)
        expect(Number(leaving?.opacity)).toBeLessThan(1)
        timeline.progress(1)
        expect(Number(leaving?.opacity)).toBe(0)
        expect([order[1], order[2]].map((seat) => chips.get(seat)?.opacity)).toEqual([
            undefined,
            undefined
        ])
        expect(undo.opacity).toBeUndefined()

        animator.settle()
        expect([...chips.values()].map(({ opacity }) => opacity)).toEqual([
            undefined,
            undefined,
            undefined
        ])
        expect(leaving?.pointerEvents).toBeUndefined()
    })

    it('Undo fades with them only when the change ends it', async () => {
        const { order, states, actions } = await choosingHands()
        const { animator, chips, undo } = rig(order)
        const context = new AnimationContext()
        animator.onGameStateChange({
            from: states[0],
            to: states[1],
            action: actions[0],
            animationContext: context,
            endsUndo: true
        })
        context.actionTimeline.pause()
        expect(targetsOf(context)).toEqual([chips.get(order[0]), undo])
        context.actionTimeline.progress(1)
        expect(Number(undo.opacity)).toBe(0)
        animator.settle()
        expect(undo.opacity).toBeUndefined()
    })

    it('the words fade with the last chip, never before it, so they never stand without a name', async () => {
        const { order, states, actions } = await choosingHands()
        for (const { seats, wordsFade } of [
            { seats: order, wordsFade: false },
            { seats: order.slice(0, 1), wordsFade: true }
        ]) {
            const { animator, chips } = rig(seats)
            const words = new FakeElement()
            animator.waitingWords(words)
            const context = new AnimationContext()
            animator.onGameStateChange({
                from: states[0],
                to: states[1],
                action: actions[0],
                animationContext: context,
                endsUndo: false
            })
            context.actionTimeline.pause()
            const chip = chips.get(order[0])
            expect(targetsOf(context)).toEqual(wordsFade ? [chip, words] : [chip])
            context.actionTimeline.time(LeavingSeconds / 2)
            expect(words.opacity).toBe(wordsFade ? chip?.opacity : undefined)
            animator.settle()
            expect(words.opacity).toBeUndefined()
        }
    })

    it('a replay that lets the seats go one by one fades the words with the last', async () => {
        const { order, states, actions } = await choosingHands()
        const { animator, chips } = rig(order.slice(0, 2))
        const words = new FakeElement()
        animator.waitingWords(words)
        const faded: unknown[][] = []
        for (const [index, action] of actions.entries()) {
            const context = new AnimationContext()
            animator.onGameStateChange({
                from: states[index],
                to: states[index + 1],
                action,
                animationContext: context,
                endsUndo: false
            })
            faded.push(targetsOf(context))
        }
        expect(faded).toEqual([[chips.get(order[0])], [chips.get(order[1]), words]])
    })

    it('Undo and a step back bring a seat back: nothing leaves, nothing fades', async () => {
        const { order, states, actions } = await choosingHands()
        const { animator, chips, undo } = rig(order)
        for (const backwards of [undefined, actions[0]]) {
            const context = new AnimationContext()
            animator.onGameStateChange({
                from: states[1],
                to: states[0],
                ...(backwards ? { action: backwards } : {}),
                animationContext: context,
                endsUndo: false
            })
            expect(context.actionTimeline.duration()).toBe(0)
        }
        expect([...chips.values(), undo].map(({ opacity }) => opacity)).toEqual([
            undefined,
            undefined,
            undefined,
            undefined
        ])
    })

    it('a step forward through history without the Action fades within the 200 ms fallback', async () => {
        const { order, states } = await choosingHands()
        const { animator, chips } = rig(order)
        const context = new AnimationContext()
        animator.onGameStateChange({
            from: states[0],
            to: states[2],
            animationContext: context,
            endsUndo: false
        })
        context.actionTimeline.pause()
        expect(targetsOf(context)).toEqual([chips.get(order[0]), chips.get(order[1])])
        expect(context.actionTimeline.duration()).toBeCloseTo(LeavingFallbackSeconds, 5)
        expect(LeavingFallbackSeconds).toBeLessThanOrEqual(0.2)
    })

    it('a replay fades each chip at its own Action, once, and the state swap draws whatever stays whole', async () => {
        const { order, states, actions } = await choosingHands()
        const { animator, chips } = rig(order)
        const faded: unknown[][] = []
        for (const [index, action] of actions.entries()) {
            const context = new AnimationContext()
            animator.onGameStateChange({
                from: states[index],
                to: states[index + 1],
                action,
                animationContext: context,
                endsUndo: false
            })
            faded.push(targetsOf(context))
            context.actionTimeline.progress(1)
        }
        expect(faded).toEqual([[chips.get(order[0])], [chips.get(order[1])]])
        expect([order[0], order[1]].map((seat) => Number(chips.get(seat)?.opacity))).toEqual([0, 0])
        animator.settle()
        expect([...chips.values()].map(({ opacity }) => opacity)).toEqual([
            undefined,
            undefined,
            undefined
        ])
    })

    it('with reduced motion, and with no state before, nothing moves', async () => {
        const { order, states, actions } = await choosingHands()
        const reduced = rig(order, true)
        const context = new AnimationContext()
        reduced.animator.onGameStateChange({
            from: states[0],
            to: states[1],
            action: actions[0],
            animationContext: context,
            endsUndo: true
        })
        expect(context.actionTimeline.duration()).toBe(0)

        const { animator } = rig(order)
        const fresh = new AnimationContext()
        animator.onGameStateChange({
            to: states[1],
            animationContext: fresh,
            endsUndo: true
        })
        expect(fresh.actionTimeline.duration()).toBe(0)
    })

    it('an element torn down is let go: a later change neither tweens nor clears it', async () => {
        const { order, states, actions } = await choosingHands()
        const { animator, chips, undo, teardown } = rig(order)
        for (const release of teardown) {
            release()
        }
        const context = new AnimationContext()
        animator.onGameStateChange({
            from: states[0],
            to: states[1],
            action: actions[0],
            animationContext: context,
            endsUndo: true
        })
        expect(context.actionTimeline.duration()).toBe(0)
        expect([...chips.values(), undo].every(({ opacity }) => opacity === undefined)).toBe(true)
    })
})

/** R-4.4-H4 The writ's Farmer half, which brings three goods out of the haversack. */
async function playTheMandate(session: FeudumGameSession) {
    await raiseWrit(session, 'writ.mandate.6')
    await session.pressDraftChoice({ press: halfOf(session, 'farmer').press })
}

describe('the session hands the animator each committed change', () => {
    async function firstPawnPlaced() {
        host = new FeudumHost(3)
        await host.playStartingGoods()
        const first = host.setupSeat
        await host.playStartingPawns(1)
        const session = await host.openSeat(first)
        expect(session.undoableAction?.playerId).toBe(first)
        const changes = vi.spyOn(session.leavingAnimator, 'onGameStateChange')
        return { table: host, first, session, changes }
    }

    it("another seat's answer ends Undo: the change says so, and Undo is gone with the state", async () => {
        const { table, session, changes } = await firstPawnPlaced()
        const second = table.setupSeat
        await table.playStartingPawns(1)
        await settled(session)
        expect(changes).toHaveBeenCalledWith(
            expect.objectContaining({
                action: expect.objectContaining({ playerId: second }),
                endsUndo: true
            })
        )
        expect(session.undoableAction).toBeUndefined()
    })

    it.each([
        [
            'Explore',
            'cards-explore-no-iron',
            (session: FeudumGameSession) => session.playFromHand('explore'),
            [[ActionType.Explore, true]]
        ],
        [
            'a Move whose voyage draws',
            'voyage-advance',
            repeatTheMove,
            [
                [ActionType.Move, false],
                [ActionType.PlaceDisc, true]
            ]
        ],
        [
            'a mandate that draws goods',
            'writs-many-ways',
            playTheMandate,
            [[ActionType.PlayMandate, true]]
        ],
        [
            'the same over a picked card, whose pick the send ends',
            'writs-many-ways',
            async (session: FeudumGameSession) => {
                pickCard(session, 'tax')
                await playTheMandate(session)
            },
            [[ActionType.PlayMandate, true]]
        ]
    ] as const)(
        'R-X.2 a draw ends Undo though what sent it was picked: %s',
        async (_what, fixture, send, ends) => {
            const table = await fixtureNamed(fixture).build()
            host = table.host
            const session = await table.host.openSeat(table.seat)
            const changes = vi.spyOn(session.leavingAnimator, 'onGameStateChange')
            await send(session)
            await settled(session)
            expect(
                changes.mock.calls.map(([{ action, endsUndo }]) => [action?.type, endsUndo])
            ).toEqual(ends)
            expect(session.hasLocalSelection || session.undoableAction).toBeFalsy()
        }
    )

    it('R-X.2 a mandate whose send comes to nothing is a pick again, and keeps Undo up', async () => {
        const table = await fixtureNamed('writs-many-ways').build()
        host = table.host
        const session = await table.host.openSeat(table.seat)
        vi.spyOn(session, 'applyAction').mockRejectedValueOnce(new Error('Not sent'))
        await expect(playTheMandate(session)).rejects.toThrow('Not sent')
        await settled(session)
        expect(session.hasLocalSelection).toBe(true)
        const changes = vi.spyOn(session.leavingAnimator, 'onGameStateChange')
        const other = table.host.state.players.find(({ playerId }) => playerId !== table.seat)
        assertExists(other, 'Another seat plays')
        await table.host.send(other.playerId, {
            type: ActionType.DiscardWrit,
            writId: 'writ.mandate.8',
            ...DiscardAnyTime
        })
        await settled(session)
        expect(
            changes.mock.calls.map(([{ action, endsUndo }]) => [action?.type, endsUndo])
        ).toEqual([[ActionType.DiscardWrit, false]])
        expect(session.hasLocalSelection).toBe(true)
    })

    it('a connection coming back shows the state silently: no animator hears it', async () => {
        const { table, first, session, changes } = await firstPawnPlaced()
        const second = table.setupSeat
        const offers = startingPawnOffers(hydrated(table), second)
        table.sendUnheard(second, {
            type: ActionType.PlaceStartingPawn,
            character: offers.characters[0].character,
            spaceId: offers.spaces[0]
        })
        await table.reconcile(first)
        expect(session.undoableAction).toBeUndefined()
        expect(changes).not.toHaveBeenCalled()
    })
})

describe('Contract, Setup (S1): the goods card closes as its goods leave it', () => {
    const LeavesAt = 0.1
    const LandsAt = 0.8

    function goodsRig(reduced = false) {
        const animator = new LeavingAnimator(() => reduced)
        const [card, dim] = [new FakeElement(), new FakeElement()]
        animator.goodsCard(card)
        animator.goodsDim(dim)
        return { animator, card, dim, context: new AnimationContext() }
    }

    it('the card and the dimming go together as the first good leaves, and come back with the state', () => {
        const { animator, card, dim, context } = goodsRig()
        animator.closeGoods(context, LeavesAt)
        const timeline = context.actionTimeline
        timeline.pause()
        timeline.time(LeavesAt / 2)
        expect([card.visibility, dim.visibility]).not.toContain('hidden')
        timeline.time(LeavesAt + 0.01)
        expect([card.visibility, dim.visibility]).toEqual(['hidden', 'hidden'])
        expect(card.opacity).toBeUndefined()
        animator.settle()
        expect([card.visibility, dim.visibility]).toEqual([undefined, undefined])
    })

    it('R-4.10.2 a card whose barrel takes the sulfur stands until it lands, then slides away whole', () => {
        const { animator, card, dim, context } = goodsRig()
        animator.closeGoods(context, LeavesAt, LandsAt)
        const timeline = context.actionTimeline
        timeline.pause()
        expect(timeline.duration()).toBeCloseTo(LeavesAt + LandsAt + GoodsCardDropSeconds)
        timeline.time(LeavesAt + LandsAt - 0.01)
        expect(dim.visibility).toBe('hidden')
        expect(card.visibility).not.toBe('hidden')
        expect(card.yPercent ?? 0).toBe(0)
        expect(card.pointerEvents).toBe('none')
        timeline.time(LeavesAt + LandsAt + GoodsCardDropSeconds / 2)
        expect(card.yPercent).toBeGreaterThan(0)
        expect(card.visibility).not.toBe('hidden')
        timeline.progress(1)
        expect(card.yPercent).toBeGreaterThan(100)
        expect(card.visibility).toBe('hidden')
        expect(card.opacity).toBeUndefined()
        animator.settle()
        expect([card.visibility, card.pointerEvents]).toEqual([undefined, undefined])
    })

    it('S65 with reduced motion the card goes at once, whatever takes the sulfur', () => {
        const { animator, card, dim, context } = goodsRig(true)
        animator.closeGoods(context, LeavesAt, LandsAt)
        const timeline = context.actionTimeline
        timeline.pause()
        expect(timeline.duration()).toBe(0)
        timeline.progress(1)
        expect([card.visibility, dim.visibility]).toEqual(['hidden', 'hidden'])
    })
})

describe('Contract, Animation plan (S20, S21): a popup of goods goes as they leave it', () => {
    const LeavesAt = 0.5

    it.each([false, true])(
        'hidden whole where it stands, so each good is still met there; it comes back with the state (reduced motion: %s)',
        (reduced) => {
            const animator = new LeavingAnimator(() => reduced)
            const popup = new FakeElement()
            animator.popup(popup)
            const context = new AnimationContext()
            animator.closePopup(context, LeavesAt)
            const timeline = context.actionTimeline
            timeline.pause()
            timeline.time(LeavesAt - 0.01)
            expect(popup.visibility).not.toBe('hidden')
            timeline.time(LeavesAt + 0.01)
            expect(popup.visibility).toBe('hidden')
            expect(popup.opacity).toBeUndefined()
            animator.settle()
            expect(popup.visibility).toBeUndefined()
        }
    )
})
