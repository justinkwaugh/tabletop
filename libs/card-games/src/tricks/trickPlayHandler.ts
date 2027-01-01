import type {
    HydratedAction,
    HydratedGameState,
    MachineContext,
    MachineStateHandler
} from '@tabletop/common'
import type * as Type from 'typebox'
import { trickJustWon, type Contribution, type TrickTable } from './trick.js'

export type TrickPlayState = HydratedGameState &
    TrickTable<Contribution> & {
        nextToPlay(): string
        beginTurn(playerId: string): void
        finishTurn(): void
    }

// A Machine State in which each player in turn makes one Title Move that contributes to the Trick.
// After every Contribution the title names the next state, told of the Trick it completed, if any:
// this state again, a state of the title's own between Tricks, or the end of the Round.
export class TrickPlayHandler<State extends TrickPlayState> implements MachineStateHandler<
    HydratedAction,
    State
> {
    constructor(
        private readonly schema: Type.TObject<{ type: Type.TLiteral<string> }>,
        private readonly next: (
            context: MachineContext<State>,
            won?: State['tricks'][number]
        ) => string
    ) {}

    isValidAction(action: HydratedAction): boolean {
        return action.type === this.schema.properties.type.const
    }

    validActionsForPlayer(playerId: string, { gameState }: MachineContext<State>): string[] {
        return playerId === gameState.nextToPlay() ? [this.schema.properties.type.const] : []
    }

    enter({ gameState }: MachineContext<State>) {
        gameState.beginTurn(gameState.nextToPlay())
    }

    onAction(_action: HydratedAction, context: MachineContext<State>): string {
        context.gameState.finishTurn()
        return this.next(context, trickJustWon(context.gameState))
    }
}
