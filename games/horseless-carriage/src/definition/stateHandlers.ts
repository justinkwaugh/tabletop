import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { HydratedHorselessGameState } from '../model/gameState.js'
import {
    BuildingStateHandler,
    EndOfGameStateHandler,
    PlayingCardsStateHandler,
    ResearchingStateHandler,
    ResolvingStateHandler,
    SellingStateHandler,
    SettingFocusStateHandler
} from '../stateHandlers/handlers.js'
import { MachineState } from './states.js'

export const HorselessStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedHorselessGameState>
> = {
    [MachineState.Building]: new BuildingStateHandler(),
    [MachineState.Researching]: new ResearchingStateHandler(),
    [MachineState.SettingFocus]: new SettingFocusStateHandler(),
    [MachineState.Selling]: new SellingStateHandler(),
    [MachineState.PlayingCards]: new PlayingCardsStateHandler(),
    [MachineState.Resolving]: new ResolvingStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
