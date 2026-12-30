import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type {
    HydratedRoadsAndBoatsGameState,
    RoadsAndBoatsProjectedState
} from '../model/gameState.js'

import { MachineState } from '../definition/states.js'
import { Payment, pay } from '../model/payment.js'
import { Laid, brickCost, brickProblem, layBrick } from '../model/wonder.js'
import { PlayerAction, actingPlayer, assertNoProblem } from './shared.js'

export type BrickDetails = Type.Static<typeof BrickDetails>
export const BrickDetails = Type.Object({ cost: Type.Integer(), laid: Laid })

export type BuyBrick = Type.Static<typeof BuyBrick>
export const BuyBrick = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BuyBrick),
            payment: Payment,
            // For a planned brick: how many the wonder is to have before it. With more by then
            // somebody else has laid one first, and the player is asked.
            bricksBelow: Type.Optional(Type.Integer()),
            metadata: Type.Optional(BrickDetails)
        })
    ])
)

const BuyBrickValidator = Compile(BuyBrick)

export function isBuyBrick(action?: GameAction): action is BuyBrick {
    return action?.type === ActionType.BuyBrick
}

// Whoever plans a brick sees it on top of what others lay before it, and is asked in the game itself.
export function isLaidBefore(
    { wonder, planner }: Pick<RoadsAndBoatsProjectedState, 'planner' | 'wonder'>,
    { bricksBelow }: Pick<BuyBrick, 'bricksBelow'>
): boolean {
    return planner === undefined && bricksBelow !== undefined && bricksBelow < wonder.length
}

export function laidAnyway(step: GameAction): GameAction {
    if (!isBuyBrick(step)) return step
    const { bricksBelow: _bricksBelow, ...brick } = step
    return brick
}

export class HydratedBuyBrick extends HydratableAction<typeof BuyBrick> implements BuyBrick {
    declare type: ActionType.BuyBrick
    declare playerId: string
    declare payment: Payment
    declare bricksBelow?: number
    declare metadata?: BrickDetails

    constructor(data: BuyBrick) {
        super(data, BuyBrickValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.BuildingWonder)
        assert(!isLaidBefore(state, this), 'Somebody else has laid a brick first')
        // The others are not told that the brick was planned.
        delete this.bricksBelow
        assertNoProblem(brickProblem(state, player, this.payment))
        const cost = brickCost(state, player)
        pay(state, this.payment)
        player.bricksBought += 1
        this.metadata = { cost, laid: layBrick(state, this.playerId) }
    }
}

export type PassWonder = Type.Static<typeof PassWonder>
export const PassWonder = Type.Evaluate(
    Type.Intersect([PlayerAction, Type.Object({ type: Type.Literal(ActionType.PassWonder) })])
)

const PassWonderValidator = Compile(PassWonder)

export function isPassWonder(action?: GameAction): action is PassWonder {
    return action?.type === ActionType.PassWonder
}

export class HydratedPassWonder extends HydratableAction<typeof PassWonder> implements PassWonder {
    declare type: ActionType.PassWonder
    declare playerId: string

    constructor(data: PassWonder) {
        super(data, PassWonderValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.BuildingWonder).leaveWonder()
    }
}
