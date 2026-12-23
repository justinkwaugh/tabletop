import {
    ActionSource,
    type HydratedAction,
    type HydratedGameState,
    type MachineContext,
    type MachineStateHandler
} from '@tabletop/common'
import type * as Type from 'typebox'

// A Machine State in which the game makes one Title Move by itself, such as a deal, and goes on to
// the state `next` names. Naming the same state again repeats the move, as a redeal does.
export class SystemActionHandler<State extends HydratedGameState> implements MachineStateHandler<
    HydratedAction,
    State
> {
    constructor(
        private readonly schema: Type.TObject<{ type: Type.TLiteral<string> }>,
        private readonly next: (state: State) => string
    ) {}

    isValidAction(action: HydratedAction): boolean {
        return (
            action.type === this.schema.properties.type.const &&
            action.source === ActionSource.System
        )
    }

    validActionsForPlayer(): string[] {
        return []
    }

    enter(context: MachineContext<State>) {
        context.addSystemAction(this.schema)
    }

    onAction(_action: HydratedAction, { gameState }: MachineContext<State>): string {
        return this.next(gameState)
    }
}
