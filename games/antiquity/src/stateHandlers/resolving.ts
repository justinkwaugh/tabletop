import type { HydratedAction } from '@tabletop/common'
import { SetOrderOfPlay } from '../actions/rounds.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import {
    afterJudgement,
    chooseStores,
    continueExploring,
    continueFamine,
    continuePolluting,
    openCityBuilding,
    openCountryside,
    openHarvest
} from './flow.js'
import { AntiquityStateHandler, type AntiquityContext } from './handler.js'

const AFTER: Partial<Record<string, (context: AntiquityContext) => MachineState>> = {
    [ActionType.StartRound]: openCityBuilding,
    [ActionType.RevealCities]: (context) => {
        context.addSystemAction(SetOrderOfPlay)
        return MachineState.Resolving
    },
    [ActionType.SetOrderOfPlay]: openCountryside,
    [ActionType.SpoilGoods]: (context) =>
        chooseStores(context) ? MachineState.StoringGoods : openHarvest(context),
    [ActionType.Harvest]: (context) => continueExploring(context),
    [ActionType.SufferFamine]: continueFamine,
    [ActionType.RaiseFamine]: continuePolluting,
    [ActionType.CheckVictory]: afterJudgement
}

export class ResolvingStateHandler extends AntiquityStateHandler {
    protected readonly accepts = [
        ActionType.StartRound,
        ActionType.RevealCities,
        ActionType.SetOrderOfPlay,
        ActionType.SpoilGoods,
        ActionType.Harvest,
        ActionType.SufferFamine,
        ActionType.RaiseFamine,
        ActionType.CheckVictory
    ]

    protected afterAction(action: HydratedAction, context: AntiquityContext): MachineState {
        const next = AFTER[action.type]
        if (!next) throw Error(`Nothing follows ${action.type}`)
        return next(context)
    }
}
