import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { RailroadId } from '../components/railroads.js'
import type { HydratedOstbahnGameState } from '../model/gameState.js'

export type ChooseStart = Type.Static<typeof ChooseStart>
export const ChooseStart = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.ChooseStart),
            playerId: Type.String(),
            railroadId: Type.Enum(RailroadId),
            spaceId: Type.String()
        })
    ])
)

export const ChooseStartValidator = Compile(ChooseStart)

export function isChooseStart(action?: GameAction): action is ChooseStart {
    return action?.type === ActionType.ChooseStart
}

export class HydratedChooseStart
    extends HydratableAction<typeof ChooseStart>
    implements ChooseStart
{
    declare type: ActionType.ChooseStart
    declare playerId: string
    declare railroadId: RailroadId
    declare spaceId: string

    constructor(data: ChooseStart) {
        super(data, ChooseStartValidator)
    }

    apply(state: HydratedOstbahnGameState, _context?: MachineContext) {
        assert(HydratedChooseStart.canChoose(state, this.playerId), 'It is not your start to place')
        assert(
            state.awaitingStart()?.id === this.railroadId,
            'That railroad is not waiting for its start'
        )
        assert(state.startChoices().includes(this.spaceId), 'That is not an empty start city')
        state.railroad(this.railroadId).track.push(this.spaceId)
    }

    static canChoose(state: HydratedOstbahnGameState, playerId: string): boolean {
        return state.awaitingStart()?.owners[0] === playerId
    }
}
