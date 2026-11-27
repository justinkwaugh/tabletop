import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { RailroadId } from '../components/railroads.js'
import { Decision } from '../components/rules.js'
import { ActionType } from '../definition/actions.js'
import { canTakeDecision, takeDecision } from '../model/decisions.js'
import { ShareAuctionKind, type HydratedWabashGameState } from '../model/gameState.js'
import { minimumBid, offerRefusal, openShareAuction } from '../model/shareAuction.js'

export type CapitalizeMetadata = Type.Static<typeof CapitalizeMetadata>
export const CapitalizeMetadata = Type.Object({
    marker: Type.Integer(),
    minimum: Type.Optional(Type.Integer()),
    withdrawnPlayerIds: Type.Array(Type.String())
})

export type Capitalize = Type.Static<typeof Capitalize>
export const Capitalize = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Capitalize),
            playerId: Type.String(),
            metadata: Type.Optional(CapitalizeMetadata),
            railroadId: Type.Optional(Type.Enum(RailroadId))
        })
    ])
)

export const CapitalizeValidator = Compile(Capitalize)

export function isCapitalize(action?: GameAction): action is Capitalize {
    return action?.type === ActionType.Capitalize
}

export class HydratedCapitalize extends HydratableAction<typeof Capitalize> implements Capitalize {
    declare type: ActionType.Capitalize
    declare playerId: string
    declare metadata?: CapitalizeMetadata
    declare railroadId?: RailroadId

    constructor(data: Capitalize) {
        super(data, CapitalizeValidator)
    }

    // Capitalization: the chooser offers one unsold share, or none, and opens its bidding.
    apply(state: HydratedWabashGameState, _context?: MachineContext) {
        const marker = takeDecision(state, this.playerId, Decision.Capitalization)
        if (this.railroadId === undefined) {
            this.metadata = { marker, withdrawnPlayerIds: [] }
            return
        }
        const refusal = offerRefusal(state, this.railroadId)
        if (refusal !== undefined) throw new Error(refusal)
        const minimum = minimumBid(state, this.railroadId)
        const withdrawnPlayerIds = openShareAuction(
            state,
            ShareAuctionKind.Capitalization,
            this.railroadId,
            this.playerId
        )
        this.metadata = { marker, minimum, withdrawnPlayerIds }
    }

    static canCapitalize(state: HydratedWabashGameState, playerId: string): boolean {
        return canTakeDecision(state, playerId, Decision.Capitalization)
    }
}
