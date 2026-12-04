import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert } from '@tabletop/common'
import { FORT_WAYNE } from '../components/map.js'
import { RailroadId } from '../components/railroads.js'
import { ActionType } from '../definition/actions.js'
import { wabashOpeningDue } from '../model/events.js'
import { ShareAuctionKind, type HydratedWabashGameState } from '../model/gameState.js'
import { railroadIncome } from '../model/network.js'
import { minimumBid, openShareAuction } from '../model/shareAuction.js'

export type OpenWabashMetadata = Type.Static<typeof OpenWabashMetadata>
export const OpenWabashMetadata = Type.Object({
    income: Type.Integer({ minimum: 0 }),
    openerId: Type.String(),
    minimumBid: Type.Integer({ minimum: 0 }),
    withdrawnPlayerIds: Type.Array(Type.String())
})

export type OpenWabash = Type.Static<typeof OpenWabash>
export const OpenWabash = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.OpenWabash),
            metadata: Type.Optional(OpenWabashMetadata)
        })
    ])
)

export const OpenWabashValidator = Compile(OpenWabash)

export function isOpenWabash(action?: GameAction): action is OpenWabash {
    return action?.type === ActionType.OpenWabash
}

export class HydratedOpenWabash extends HydratableAction<typeof OpenWabash> implements OpenWabash {
    declare type: ActionType.OpenWabash
    declare metadata?: OpenWabashMetadata

    constructor(data: OpenWabash) {
        super(data, OpenWabashValidator)
    }

    // The Wabash: right after the first Chicago Dividend its cube goes in Fort Wayne for
    // nothing, whoever is there already (rulings: the Wabash opens in a shared Fort Wayne),
    // and the current player opens the auction of one Wabash share.
    apply(state: HydratedWabashGameState, _context?: MachineContext) {
        assert(wabashOpeningDue(state), 'The Wabash opens only after the first Chicago entry')
        state.railroad(RailroadId.Wabash).track = [FORT_WAYNE]
        const openerId = state.turnPlayerId()
        const minimum = minimumBid(state, RailroadId.Wabash)
        const withdrawnPlayerIds = openShareAuction(
            state,
            ShareAuctionKind.Wabash,
            RailroadId.Wabash,
            openerId
        )
        this.metadata = {
            income: railroadIncome(state, RailroadId.Wabash),
            openerId,
            minimumBid: minimum,
            withdrawnPlayerIds
        }
    }
}
