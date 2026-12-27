import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, type GameAction } from '@tabletop/common'
import { TRANSPORTER_LIMIT, TransporterKind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { giveUpBoats, giveUpProblem } from '../model/drought.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'
import { PlaceId } from '../model/land.js'
import { PlayerAction, actingPlayer, assertNoProblem } from './shared.js'

export type GiveUpDetails = Type.Static<typeof GiveUpDetails>
export const GiveUpDetails = Type.Object({
    boats: Type.Array(Type.Object({ kind: Type.Enum(TransporterKind), place: PlaceId }))
})

export type GiveUpBoats = Type.Static<typeof GiveUpBoats>
export const GiveUpBoats = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.GiveUpBoats),
            transporterIds: Type.Array(Type.String(), { maxItems: TRANSPORTER_LIMIT }),
            metadata: Type.Optional(GiveUpDetails)
        })
    ])
)

const GiveUpBoatsValidator = Compile(GiveUpBoats)

export function isGiveUpBoats(action?: GameAction): action is GiveUpBoats {
    return action?.type === ActionType.GiveUpBoats
}

export class HydratedGiveUpBoats
    extends HydratableAction<typeof GiveUpBoats>
    implements GiveUpBoats
{
    declare type: ActionType.GiveUpBoats
    declare playerId: string
    declare transporterIds: string[]
    declare metadata?: GiveUpDetails

    constructor(data: GiveUpBoats) {
        super(data, GiveUpBoatsValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actingPlayer(state, this.playerId, MachineState.GivingUpBoats)
        assertNoProblem(giveUpProblem(state, this.playerId, this.transporterIds))
        const boats = this.transporterIds.map((id) => state.transporter(id))
        this.metadata = { boats: boats.map(({ kind, place }) => ({ kind, place })) }
        giveUpBoats(state, this.playerId, this.transporterIds)
    }
}
