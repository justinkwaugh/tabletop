import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { HydratedPaxGameState } from '../model/gameState.js'
import {
    ActingStateHandler,
    ChoosingLoyaltyStateHandler,
    CleaningUpStateHandler,
    EndOfGameStateHandler,
    ResolvingToppleStateHandler,
    TaskStateHandler
} from '../stateHandlers/handlers.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

export const PaxStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedPaxGameState>
> = {
    [MachineState.ChoosingLoyalty]: new ChoosingLoyaltyStateHandler(),
    [MachineState.Acting]: new ActingStateHandler(),
    [MachineState.PlacingUnits]: new TaskStateHandler(ActionType.PlaceUnit),
    [MachineState.PayingDebt]: new TaskStateHandler(ActionType.PayDebt),
    [MachineState.Overthrown]: new TaskStateHandler(ActionType.LoseMinister),
    [MachineState.TakingRupee]: new TaskStateHandler(ActionType.TakeRupee),
    [MachineState.KeepingCards]: new TaskStateHandler(ActionType.KeepCards),
    [MachineState.SheddingHand]: new TaskStateHandler(ActionType.ShedHand),
    [MachineState.TrimmingTableau]: new TaskStateHandler(ActionType.TrimTableau),
    [MachineState.Answering]: new TaskStateHandler(ActionType.AnswerPlayer),
    [MachineState.Avenging]: new TaskStateHandler(ActionType.TakeBadal),
    [MachineState.Withdrawing]: new TaskStateHandler(ActionType.WithdrawUnits),
    [MachineState.Reinforcing]: new TaskStateHandler(ActionType.Reinforce),
    [MachineState.GivingUp]: new TaskStateHandler(ActionType.GiveUpPiece),
    [MachineState.PayingOverhead]: new TaskStateHandler(ActionType.PayOverhead),
    [MachineState.Interrupting]: new TaskStateHandler(ActionType.AnswerPlan),
    [MachineState.ResolvingTopple]: new ResolvingToppleStateHandler(),
    [MachineState.CleaningUp]: new CleaningUpStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
