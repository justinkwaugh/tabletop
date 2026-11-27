import {
    TerminalStateHandler,
    type HydratedAction,
    type MachineStateHandler
} from '@tabletop/common'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { MachineState } from './states.js'

export const WabashStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedWabashGameState>
> = {
    [MachineState.EndOfGame]: new TerminalStateHandler()
}
