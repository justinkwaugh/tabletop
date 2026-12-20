import type { HydratedAction } from '@tabletop/common'
import { CollectRevenues, CompareMythologies } from '../actions/rounds.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { ZimbabweStateHandler, type ZimbabweContext } from './handler.js'

export class RevenuesStateHandler extends ZimbabweStateHandler {
    protected readonly accepts = [ActionType.CollectRevenues]

    enter(context: ZimbabweContext) {
        context.gameState.activePlayerIds = []
        context.addSystemAction(CollectRevenues, {})
    }

    onAction(_action: HydratedAction, _context: ZimbabweContext): MachineState {
        return MachineState.Mythologies
    }
}

export class MythologiesStateHandler extends ZimbabweStateHandler {
    protected readonly accepts = [ActionType.CompareMythologies]

    enter(context: ZimbabweContext) {
        context.gameState.activePlayerIds = []
        context.addSystemAction(CompareMythologies, {})
    }

    onAction(_action: HydratedAction, context: ZimbabweContext): MachineState {
        return context.gameState.result ? MachineState.EndOfGame : MachineState.Generosity
    }
}

export class EndOfGameStateHandler extends ZimbabweStateHandler {
    protected readonly accepts = []

    enter(context: ZimbabweContext) {
        context.gameState.activePlayerIds = []
    }

    onAction(_action: HydratedAction, _context: ZimbabweContext): MachineState {
        return MachineState.EndOfGame
    }
}
