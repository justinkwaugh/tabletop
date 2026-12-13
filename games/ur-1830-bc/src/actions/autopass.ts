import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    ActionSource,
    GameAction,
    HydratableAction,
    MachineContext,
    assert
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedUrGameState } from '../model/gameState.js'
import {
    AutopassStop,
    AutopassStopReason,
    autopassBlock,
    declaredAutopass,
    setAutopass,
    stopAutopass
} from '../model/autopass.js'

const PlayerAction = Type.Omit(GameAction, ['playerId'])

// Declaring an autopass, with the changes it stops for, or withdrawing it (no stops). A player
// may do so out of turn; a new declaration replaces their last one (ADR 0007, ADR 0008).
export type SetAutopass = Type.Static<typeof SetAutopass>
export const SetAutopass = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.SetAutopass),
            playerId: Type.String(),
            outOfTurn: Type.Literal(true),
            supersedable: Type.Literal(true),
            stops: Type.Optional(Type.Array(Type.Enum(AutopassStop), { uniqueItems: true }))
        })
    ])
)

export const SetAutopassValidator = Compile(SetAutopass)

export function isSetAutopass(action?: GameAction): action is SetAutopass {
    return action?.type === ActionType.SetAutopass
}

export function setAutopassProblem(
    state: HydratedUrGameState,
    request: Pick<SetAutopass, 'playerId' | 'stops' | 'supersedesActionId'>
): string | undefined {
    const block = autopassBlock(state, request.playerId)
    if (block) return block
    // A withdrawal that names the declaration it replaces is replayed without that declaration,
    // so there is nothing left to withdraw.
    if (
        !request.stops &&
        request.supersedesActionId === undefined &&
        !declaredAutopass(state, request.playerId)
    )
        return 'There is no autopass to withdraw'
    return undefined
}

export class HydratedSetAutopass
    extends HydratableAction<typeof SetAutopass>
    implements SetAutopass
{
    declare type: ActionType.SetAutopass
    declare playerId: string
    declare outOfTurn: true
    declare supersedable: true
    declare stops?: AutopassStop[]

    constructor(data: SetAutopass) {
        super(data, SetAutopassValidator)
    }

    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(this.source === ActionSource.User, 'An autopass is a player decision')
        const problem = setAutopassProblem(state, this)
        assert(!problem, problem)
        setAutopass(state, this.playerId, this.stops)
    }
}

// An autopass stopping on its own, for one of the changes it watches for, or because its
// player undid a pass it made. The player keeps it, stopped, and may resume it.
export type StopAutopass = Type.Static<typeof StopAutopass>
export const StopAutopass = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.StopAutopass),
            playerId: Type.String(),
            reason: AutopassStopReason
        })
    ])
)

export const StopAutopassValidator = Compile(StopAutopass)

export function isStopAutopass(action?: GameAction): action is StopAutopass {
    return action?.type === ActionType.StopAutopass
}

export class HydratedStopAutopass
    extends HydratableAction<typeof StopAutopass>
    implements StopAutopass
{
    declare type: ActionType.StopAutopass
    declare playerId: string
    declare reason: AutopassStopReason

    constructor(data: StopAutopass) {
        super(data, StopAutopassValidator)
    }

    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(this.source === ActionSource.System, 'An autopass stops on its own')
        stopAutopass(state, this.playerId, this.reason)
    }
}
