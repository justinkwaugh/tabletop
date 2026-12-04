import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { IncomeGain } from '../model/economy.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'

export type ChooseGrowthMetadata = Type.Static<typeof ChooseGrowthMetadata>
export const ChooseGrowthMetadata = Type.Object({
    incomeGains: Type.Array(IncomeGain)
})

export type ChooseGrowth = Type.Static<typeof ChooseGrowth>
export const ChooseGrowth = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.ChooseGrowth),
            playerId: Type.String(),
            metadata: Type.Optional(ChooseGrowthMetadata),
            cityId: Type.String()
        })
    ])
)

export const ChooseGrowthValidator = Compile(ChooseGrowth)

export function isChooseGrowth(action?: GameAction): action is ChooseGrowth {
    return action?.type === ActionType.ChooseGrowth
}

// When the roll finds both its cities grown, the card's player chooses the city that grows.
export class HydratedChooseGrowth
    extends HydratableAction<typeof ChooseGrowth>
    implements ChooseGrowth
{
    declare type: ActionType.ChooseGrowth
    declare playerId: string
    declare metadata?: ChooseGrowthMetadata
    declare cityId: string

    constructor(data: ChooseGrowth) {
        super(data, ChooseGrowthValidator)
    }

    apply(state: HydratedPrairieGameState, _context?: MachineContext) {
        assert(HydratedChooseGrowth.canChoose(state, this.playerId), 'No growth choice is yours')
        assert(state.growthChoices().includes(this.cityId), 'That city cannot grow')
        const growth = state.growth
        assertExists(growth, 'Growth has been rolled')
        const incomeGains = state.grow(this.cityId)
        growth.choiceOwed = false
        this.metadata = { incomeGains }
    }

    static canChoose(state: HydratedPrairieGameState, playerId: string): boolean {
        return state.growth?.choiceOwed === true && state.turnPlayerId() === playerId
    }
}
