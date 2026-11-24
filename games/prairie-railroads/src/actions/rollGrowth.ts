import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { CardKind } from '../model/cards.js'
import { IncomeGain } from '../model/economy.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { GROWTH_DIE_SIDES, growthRoll, rolledCity } from '../model/growth.js'

export type RollGrowthMetadata = Type.Static<typeof RollGrowthMetadata>
export const RollGrowthMetadata = Type.Object({
    dice: Type.Tuple([Type.Number(), Type.Number()]),
    cityId: Type.Optional(Type.String()),
    choiceOwed: Type.Boolean(),
    incomeGains: Type.Array(IncomeGain)
})

export type RollGrowth = Type.Static<typeof RollGrowth>
export const RollGrowth = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.RollGrowth),
            playerId: Type.String(),
            metadata: Type.Optional(RollGrowthMetadata)
        })
    ])
)

export const RollGrowthValidator = Compile(RollGrowth)

export function isRollGrowth(action?: GameAction): action is RollGrowth {
    return action?.type === ActionType.RollGrowth
}

// Every Construct Track starts by discovering growth: two dice from the protected stream pick
// the chart row, and the roll is public once made, so undo stops here.
export class HydratedRollGrowth extends HydratableAction<typeof RollGrowth> implements RollGrowth {
    declare type: ActionType.RollGrowth
    declare playerId: string
    declare metadata?: RollGrowthMetadata

    constructor(data: RollGrowth) {
        super(data, RollGrowthValidator)
    }

    apply(state: HydratedPrairieGameState, _context?: MachineContext) {
        assert(
            state.cardInPlay?.kind === CardKind.ConstructTrack && state.growth === undefined,
            'Growth is discovered once, at the start of a Construct Track'
        )
        const prng = state.getProtectedPrng()
        const dice: [number, number] = [
            prng.dieRoll(GROWTH_DIE_SIDES),
            prng.dieRoll(GROWTH_DIE_SIDES)
        ]
        const cityId = rolledCity(state, growthRoll(dice))
        const choiceOwed = cityId === undefined && state.growthChoices().length > 0
        const incomeGains = cityId === undefined ? [] : state.grow(cityId)
        state.growth = { dice, choiceOwed }
        this.revealsInfo = true
        this.metadata = {
            dice,
            ...(cityId === undefined ? {} : { cityId }),
            choiceOwed,
            incomeGains
        }
    }
}
