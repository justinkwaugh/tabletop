import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, assert } from '@tabletop/common'
import type { HydratedHorselessGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Cell, Rect } from '../model/geometry.js'
import { SaleReport, saleProblem, sell } from '../model/selling.js'
import { PlayerAction, assertNoProblem } from './shared.js'

export type SellCars = Type.Static<typeof SellCars>
export const SellCars = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.SellCars),
            dealerId: Type.String(),
            window: Type.Optional(Rect),
            niche: Cell,
            metadata: Type.Optional(SaleReport)
        })
    ])
)

const SellCarsValidator = Compile(SellCars)

export function isSellCars(action?: GameAction): action is SellCars {
    return action?.type === ActionType.SellCars
}

export class HydratedSellCars extends HydratableAction<typeof SellCars> implements SellCars {
    declare type: ActionType.SellCars
    declare playerId: string
    declare dealerId: string
    declare window?: Rect
    declare niche: Cell
    declare metadata?: SaleReport

    constructor(data: SellCars) {
        super(data, SellCarsValidator)
    }

    apply(state: HydratedHorselessGameState) {
        assert(state.machineState === MachineState.Selling, 'Nobody is selling now')
        const player = state.getPlayerState(this.playerId)
        assertNoProblem(saleProblem(state, player, this.dealerId, this.window, this.niche))
        this.metadata = sell(state, player, this.dealerId, this.window, this.niche)
    }
}
