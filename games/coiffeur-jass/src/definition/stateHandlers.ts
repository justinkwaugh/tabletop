import { TrickPlayHandler } from '@tabletop/card-games'
import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import { PlayCard } from '../actions/playCard.js'
import type { HydratedCoiffeurJassGameState } from '../model/gameState.js'
import { ChoosingContractStateHandler } from '../stateHandlers/choosingContract.js'
import { DealingStateHandler } from '../stateHandlers/dealing.js'
import { EndingHandStateHandler } from '../stateHandlers/endingHand.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'
import { SettlingSlateStateHandler } from '../stateHandlers/settlingSlate.js'
import { MachineState } from './states.js'

export const CoiffeurJassStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedCoiffeurJassGameState>
> = {
    [MachineState.Dealing]: new DealingStateHandler(),
    [MachineState.ChoosingContract]: new ChoosingContractStateHandler(),
    [MachineState.Playing]: new TrickPlayHandler(PlayCard, ({ gameState }) =>
        gameState.isHandOver() ? MachineState.EndingHand : MachineState.Playing
    ),
    [MachineState.EndingHand]: new EndingHandStateHandler(),
    [MachineState.SettlingSlate]: new SettlingSlateStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
