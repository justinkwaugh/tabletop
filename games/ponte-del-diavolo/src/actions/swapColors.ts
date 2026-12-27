import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedPonteGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { pieRuleFromConfig } from '../definition/config.js'
import { TurnOutcome } from './turnOutcome.js'

export type SwapColorsMetadata = Type.Static<typeof SwapColorsMetadata>
export const SwapColorsMetadata = Type.Object({ ...TurnOutcome })

// The pie rule: rather than place dark tiles, the second player takes light, opening and all.
export type SwapColors = Type.Static<typeof SwapColors>
export const SwapColors = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.SwapColors),
            playerId: Type.String(),
            metadata: Type.Optional(SwapColorsMetadata)
        })
    ])
)

export const SwapColorsValidator = Compile(SwapColors)

export function isSwapColors(action?: GameAction): action is SwapColors {
    return action?.type === ActionType.SwapColors
}

export class HydratedSwapColors extends HydratableAction<typeof SwapColors> implements SwapColors {
    declare type: ActionType.SwapColors
    declare playerId: string
    declare metadata?: SwapColorsMetadata

    constructor(data: SwapColors) {
        super(data, SwapColorsValidator)
    }

    apply(state: HydratedPonteGameState, context?: MachineContext) {
        if (!context || !pieRuleFromConfig(context.gameConfig) || !state.swapIsOpen()) {
            throw Error('Invalid SwapColors action')
        }
        state.swapColors()
        this.metadata = {}
    }
}
