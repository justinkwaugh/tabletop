import {
    TerminalStateHandler,
    type HydratedAction,
    type MachineStateHandler
} from '@tabletop/common'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { MachineState } from './states.js'

// Each state takes its own handler with the turn flow; until then none accepts an action.
export const WabashStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedWabashGameState>
> = {
    [MachineState.ShareBidding]: new TerminalStateHandler(),
    [MachineState.ChoosingDecision]: new TerminalStateHandler(),
    [MachineState.Expanding]: new TerminalStateHandler(),
    [MachineState.ResolvingEvents]: new TerminalStateHandler(),
    [MachineState.EndOfGame]: new TerminalStateHandler()
}
