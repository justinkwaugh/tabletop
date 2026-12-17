import { afterEach, describe, expect, it } from 'vitest'
import { GameEngine, PlayerStatus, defaultGameConfig, normalizeGameConfig } from '@tabletop/common'
import { AnimationContext, type GameStateChangeListener } from '@tabletop/frontend-components'
import { Definition, LwInfo, LwRuntime, type HydratedLwGameState } from '@tabletop/locomotive-werks'
import { BOX, NARROW_STRIP, WIDE_STRIP, useStripLayout } from '$lib/utils/boardLayout.js'
import { ShipmentDiceAnimator, type DiceBoard, type ShipmentDiceHost } from './shipmentDice.js'

function startedGameState(): HydratedLwGameState {
    const game = LwRuntime.initializer.initializeGame(
        {
            id: 'shipment-dice',
            typeId: LwInfo.id,
            ownerId: 'p0',
            config: normalizeGameConfig(defaultGameConfig(LwInfo.configurator?.options ?? [])),
            players: Array.from({ length: 3 }, (_, index) => ({
                id: `p${index}`,
                name: `Player ${index}`,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
    const { initialState } = new GameEngine(LwRuntime).startGame(game, {
        masterSeed: '0123456789abcdef0123456789abcdef'
    })
    return LwRuntime.hydrator.hydrateState(initialState)
}

// A state whose first locomotive has these Existing Orders.
function withOrders(faces: number[], actionCount: number): HydratedLwGameState {
    const state = startedGameState()
    state.spaces[0].existingOrders = faces
    state.actionCount = actionCount
    return state
}

function createAnimator(shown: HydratedLwGameState) {
    let listener: GameStateChangeListener<HydratedLwGameState> | undefined
    const host: ShipmentDiceHost = {
        gameState: shown,
        showBoardStep() {},
        addGameStateChangeListener(added) {
            listener = added
        },
        removeGameStateChangeListener() {
            listener = undefined
        }
    }
    const board: DiceBoard = { querySelector: () => ({ scaleY: 1, x: 0 }) }
    new ShipmentDiceAnimator(host, board).register()
    return () => listener
}

describe('order dice without their action', () => {
    it('steps forward over a die reduced in place within the 200ms fallback budget', async () => {
        const from = withOrders([5, 3], 1)
        const to = withOrders([2, 3], 2)
        const listener = createAnimator(to)
        const animationContext = new AnimationContext()
        await listener()?.({ kind: 'other-action', from, to, animationContext })

        expect(animationContext.actionTimeline.duration()).toBeGreaterThan(0)
        expect(animationContext.actionTimeline.duration()).toBeLessThanOrEqual(0.2)
    })
})

// A state whose first locomotive has these Existing Orders and Customer Base.
function withMarket(faces: number[], customerBase: number[], actionCount: number) {
    const state = withOrders(faces, actionCount)
    state.spaces[0].customerBase = customerBase
    return state
}

// One die the board hands the animator, wherever it is asked to look.
function animateOneDie(shown: HydratedLwGameState) {
    const die = { scaleY: 1, x: 0, y: 0 }
    let listener: GameStateChangeListener<HydratedLwGameState> | undefined
    const host: ShipmentDiceHost = {
        gameState: shown,
        showBoardStep() {},
        addGameStateChangeListener(added) {
            listener = added
        },
        removeGameStateChangeListener() {
            listener = undefined
        }
    }
    new ShipmentDiceAnimator(host, { querySelector: () => die }).register()
    return { die, listener: () => listener }
}

// How far a die drawn in `slot` of a row holding `count` orders and moved by (x, y) stands from
// the Customer Base pile's centre, in the strip's units.
function offPile(slot: number, count: number, die: { x: number; y: number }) {
    return {
        x: NARROW_STRIP.box(slot) + BOX / 2 + die.x - (NARROW_STRIP.customerBaseX + BOX / 2),
        y: NARROW_STRIP.line(slot, count) + die.y
    }
}

describe('order dice on a phone with four orders, on two lines', () => {
    afterEach(() => useStripLayout(WIDE_STRIP))

    it('a die sold from the second line ends its slide on the Customer Base pile', async () => {
        useStripLayout(NARROW_STRIP)
        const from = withMarket([6, 5, 4, 2], [], 1)
        const to = withMarket([6, 5, 4], [2], 2)
        const { die, listener } = animateOneDie(to)
        const animationContext = new AnimationContext()
        await listener()?.({ kind: 'other-action', from, to, animationContext })

        const timeline = animationContext.actionTimeline.pause()
        timeline.seek(timeline.duration() - 1e-6)
        const end = offPile(3, 4, die)
        expect(end.x).toBeCloseTo(0, 2)
        expect(end.y).toBeCloseTo(0, 2)
    })

    it('stepping back over a sale from the first line brings the die back from the pile to its place', async () => {
        useStripLayout(NARROW_STRIP)
        const before = withMarket([6, 5, 4, 2], [], 1)
        const after = withMarket([5, 4, 2], [6], 2)
        const { die, listener } = animateOneDie(before)
        const animationContext = new AnimationContext()
        await listener()?.({ kind: 'other-action', from: after, to: before, animationContext })

        const timeline = animationContext.actionTimeline.pause()
        timeline.seek(0)
        const start = offPile(0, 4, die)
        expect(start.x).toBeCloseTo(0, 2)
        expect(start.y).toBeCloseTo(0, 2)
        timeline.seek(timeline.duration())
        expect(die).toMatchObject({ x: 0, y: 0 })
    })
})
