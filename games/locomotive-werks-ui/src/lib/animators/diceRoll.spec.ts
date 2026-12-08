import { afterEach, describe, expect, it } from 'vitest'
import {
    ActionSource,
    GameEngine,
    PlayerStatus,
    defaultGameConfig,
    normalizeGameConfig
} from '@tabletop/common'
import {
    ActionType,
    DemandChange,
    Definition,
    LwInfo,
    LwRuntime,
    type AdjustMarket,
    type Develop,
    type HydratedLwGameState
} from '@tabletop/locomotive-werks'
import { developRolls, initialDieId, marketRolls, reelFaces } from './diceRoll.js'
import { orderDieId } from './shipmentDice.js'
import {
    BOX,
    NARROW_STRIP,
    WIDE_STRIP,
    existingOrderBox,
    useStripLayout
} from '$lib/utils/boardLayout.js'

function startedGameState(): HydratedLwGameState {
    const game = LwRuntime.initializer.initializeGame(
        {
            id: 'dice-roll',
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

describe('reel faces', () => {
    it('land on the rolled face with one more beyond it and never repeat a face running', () => {
        for (let trial = 0; trial < 50; trial++) {
            const faces = reelFaces(4, 1)
            expect(faces.at(-2)).toBe(4)
            expect(faces.at(-1)).not.toBe(4)
            faces.slice(1).forEach((face, index) => expect(face).not.toBe(faces[index]))
        }
    })

    it('pass more faces on a reel that spins longer', () => {
        expect(reelFaces(1, 1.4).length).toBeGreaterThan(reelFaces(1, 0.8).length)
    })
})

describe('Market Demands rolls', () => {
    it('roll the last Existing Orders of a row, stopping left to right', () => {
        const to = startedGameState()
        const space = to.spaces[0]
        space.existingOrders = [6, 2, 5, 3]
        const action = {
            type: ActionType.AdjustMarket,
            metadata: {
                steps: [
                    {
                        locomotiveId: space.locomotiveId,
                        change: DemandChange.Grown,
                        added: 1,
                        returned: 0,
                        rolls: [5, 3]
                    }
                ]
            }
        } as AdjustMarket
        const { rolls } = marketRolls(to, action)
        expect(rolls.map((roll) => [roll.dieId, roll.face])).toEqual([
            [orderDieId(space.locomotiveId, 2), 5],
            [orderDieId(space.locomotiveId, 3), 3]
        ])
        expect(rolls[1].stop).toBeGreaterThan(rolls[0].stop)
        expect(rolls.every((roll) => roll.slideFrom !== undefined && roll.slideFrom > 0)).toBe(true)
    })
})

describe('development rolls', () => {
    it('slide the Initial Orders die into Existing Orders and roll the next one', () => {
        const to = startedGameState()
        const developed = to.spaces[1]
        developed.existingOrders = [4]
        const action = {
            type: ActionType.Develop,
            playerId: 'p0',
            locomotiveId: developed.locomotiveId,
            metadata: {
                cost: 8,
                initialOrder: 4,
                nextLocomotiveId: to.spaces[2].locomotiveId,
                nextRoll: 2
            }
        } as Develop
        const { rolls, slides } = developRolls(to, action)
        expect(slides.map((slide) => slide.dieId)).toEqual([orderDieId(developed.locomotiveId, 0)])
        expect(rolls.map((roll) => [roll.dieId, roll.face, roll.slideFrom])).toEqual([
            [initialDieId(to.spaces[2].locomotiveId), 2, undefined]
        ])
    })
})

describe('rolls on the narrow strip', () => {
    afterEach(() => useStripLayout(WIDE_STRIP))

    it('slide new orders in from the Customer Base to their own boxes', () => {
        useStripLayout(NARROW_STRIP)
        const to = startedGameState()
        const space = to.spaces[0]
        space.existingOrders = [6, 2, 5]
        const action: AdjustMarket = {
            id: 'market',
            gameId: 'dice-roll',
            source: ActionSource.System,
            type: ActionType.AdjustMarket,
            metadata: {
                steps: [
                    {
                        locomotiveId: space.locomotiveId,
                        change: DemandChange.Grown,
                        added: 1,
                        returned: 0,
                        rolls: [5]
                    }
                ]
            }
        }
        const [roll] = marketRolls(to, action).rolls
        expect(roll.centre.x).toBe(NARROW_STRIP.box(2) + BOX / 2)
        expect(roll.slideFrom).toBe(NARROW_STRIP.customerBaseX - NARROW_STRIP.box(2))
    })

    it('leave the Initial Orders die in place as it becomes the first Existing Order', () => {
        useStripLayout(NARROW_STRIP)
        const to = startedGameState()
        const developed = to.spaces[1]
        developed.existingOrders = [4]
        const action: Develop = {
            id: 'develop',
            gameId: 'dice-roll',
            source: ActionSource.User,
            type: ActionType.Develop,
            playerId: 'p0',
            locomotiveId: developed.locomotiveId,
            metadata: { cost: 8, initialOrder: 4 }
        }
        const { slides } = developRolls(to, action)
        expect(slides.map((slide) => slide.slideFrom)).toEqual([0])
        expect(existingOrderBox(0)).toBe(NARROW_STRIP.initialX)
    })
})
