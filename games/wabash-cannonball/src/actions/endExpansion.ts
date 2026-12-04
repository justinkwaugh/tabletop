import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { CHICAGO } from '../components/map.js'
import { RailroadId } from '../components/railroads.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedWabashGameState } from '../model/gameState.js'

export type ExpansionResult = Type.Static<typeof ExpansionResult>
export const ExpansionResult = Type.Object({
    railroadId: Type.Enum(RailroadId),
    built: Type.Array(Type.String()),
    enteredChicago: Type.Boolean()
})

export type EndExpansion = Type.Static<typeof EndExpansion>
export const EndExpansion = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.EndExpansion),
            playerId: Type.String(),
            metadata: Type.Optional(ExpansionResult)
        })
    ])
)

export const EndExpansionValidator = Compile(EndExpansion)

export function isEndExpansion(action?: GameAction): action is EndExpansion {
    return action?.type === ActionType.EndExpansion
}

export type CompleteExpansion = Type.Static<typeof CompleteExpansion>
export const CompleteExpansion = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.CompleteExpansion),
            metadata: Type.Optional(ExpansionResult)
        })
    ])
)

export const CompleteExpansionValidator = Compile(CompleteExpansion)

export function isCompleteExpansion(action?: GameAction): action is CompleteExpansion {
    return action?.type === ActionType.CompleteExpansion
}

// Chicago Dividend: a railroad that built into Chicago pays it once its Expansion ends
// (rulings: when the Chicago Dividend and the Wabash opening happen).
function finishExpansion(state: HydratedWabashGameState): ExpansionResult {
    const expansion = state.expansion
    assertExists(expansion, 'No Expansion is in progress')
    const enteredChicago = expansion.built.includes(CHICAGO)
    if (enteredChicago) {
        state.chicagoDividendRailroadId = expansion.railroadId
    }
    state.expansion = undefined
    return { railroadId: expansion.railroadId, built: expansion.built, enteredChicago }
}

export class HydratedEndExpansion
    extends HydratableAction<typeof EndExpansion>
    implements EndExpansion
{
    declare type: ActionType.EndExpansion
    declare playerId: string
    declare metadata?: ExpansionResult

    constructor(data: EndExpansion) {
        super(data, EndExpansionValidator)
    }

    apply(state: HydratedWabashGameState, _context?: MachineContext) {
        assert(state.isExpanding(this.playerId), 'It is not your Expansion')
        this.metadata = finishExpansion(state)
    }

    static canEnd(state: HydratedWabashGameState, playerId: string): boolean {
        return state.isExpanding(playerId)
    }
}

// Rulings, one track per action: the Expansion ends by itself once nothing more can be built.
export class HydratedCompleteExpansion
    extends HydratableAction<typeof CompleteExpansion>
    implements CompleteExpansion
{
    declare type: ActionType.CompleteExpansion
    declare metadata?: ExpansionResult

    constructor(data: CompleteExpansion) {
        super(data, CompleteExpansionValidator)
    }

    apply(state: HydratedWabashGameState, _context?: MachineContext) {
        this.metadata = finishExpansion(state)
    }
}
