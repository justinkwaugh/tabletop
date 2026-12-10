import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { HydratedCoiffeurJassGameState } from '../model/gameState.js'
import { ChoosingContractStateHandler } from '../stateHandlers/choosingContract.js'
import { DealingStateHandler } from '../stateHandlers/dealing.js'
import { EndingHandStateHandler } from '../stateHandlers/endingHand.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'
import { PlayingStateHandler } from '../stateHandlers/playing.js'
import { SettlingSlateStateHandler } from '../stateHandlers/settlingSlate.js'
import { MachineState } from './states.js'

export const CoiffeurJassStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedCoiffeurJassGameState>
> = {
    [MachineState.Dealing]: new DealingStateHandler(),
    [MachineState.ChoosingContract]: new ChoosingContractStateHandler(),
    [MachineState.Playing]: new PlayingStateHandler(),
    [MachineState.EndingHand]: new EndingHandStateHandler(),
    [MachineState.SettlingSlate]: new SettlingSlateStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
