import type {
    ExplorationPopulation,
    GameAction,
    GameExploration,
    GameState,
    HydratedGameState
} from '@tabletop/common'
import type { EighteenXXState } from './eighteenXXState.js'
import { isStockInstructionDeclaration } from '../stock/stockInstructionActions.js'
import { isRunInstructionDeclaration } from '../routes/runInstructionActions.js'

/** A title's own standing declarations, which an exploration starts without. */
export type TitleDeclarations<Hydrated> = {
    is(action: GameAction): boolean
    clear(state: Hydrated): void
}

type ExplorationState<State extends GameState> = HydratedGameState<State> &
    Pick<EighteenXXState, 'stockRound' | 'runInstructions'>

export class EighteenXXGameExploration<
    State extends GameState = EighteenXXState,
    Hydrated extends ExplorationState<State> = ExplorationState<State>
> implements GameExploration<State> {
    readonly createFromProjectedState?: (input: ExplorationPopulation<State>) => State
    constructor(
        private readonly hydrate: (state: State) => Hydrated,
        populate?: (input: ExplorationPopulation<State>) => State,
        readonly isCompleteProjection?: GameExploration<State>['isCompleteProjection'],
        private readonly titleDeclarations: TitleDeclarations<Hydrated> = {
            is: () => false,
            clear: () => {}
        }
    ) {
        if (populate)
            this.createFromProjectedState = (input) =>
                this.createFromCanonicalState(populate(input))
    }
    createFromCanonicalState(state: State): State {
        const exploration = this.hydrate(state)
        delete exploration.stockRound.instructions
        delete exploration.runInstructions
        this.titleDeclarations.clear(exploration)
        return exploration.dehydrate()
    }
    keepsSourceDeclaration(action: GameAction): boolean {
        return (
            !isStockInstructionDeclaration(action) &&
            !isRunInstructionDeclaration(action) &&
            !this.titleDeclarations.is(action)
        )
    }
}
