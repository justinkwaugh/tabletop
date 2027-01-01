import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { HydratedFeudumGameState } from '../model/gameState.js'

export type FeudumStateHandler = MachineStateHandler<HydratedAction, HydratedFeudumGameState>
