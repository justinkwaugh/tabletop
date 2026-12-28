import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'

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
            metadata: Type.Optional(BrickDetails)
        })
    ])
)

const BuyBrickValidator = Compile(BuyBrick)

export function isBuyBrick(action?: GameAction): action is BuyBrick {
    return action?.type === ActionType.BuyBrick
}

export class HydratedBuyBrick extends HydratableAction<typeof BuyBrick> implements BuyBrick {
    declare type: ActionType.BuyBrick
    declare playerId: string
    declare payment: Payment
    declare metadata?: BrickDetails

    constructor(data: BuyBrick) {
        super(data, BuyBrickValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.BuildingWonder)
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
        const player = actingPlayer(state, this.playerId, MachineState.BuildingWonder)
        player.skipsWonder = true
    }
}
