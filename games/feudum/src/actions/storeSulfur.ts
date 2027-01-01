import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedFeudumGameState } from '../model/gameState.js'
import { ComponentCount } from '../model/stateSchemas.js'
import { clearSulfurAsk, sulfurToStore } from '../model/sulfurToStore.js'
import { barrelRoom, putSulfurInBarrel, reasonSulfurCountToBarrelRefused } from '../model/supply.js'

export type StoreSulfurMetadata = Type.Static<typeof StoreSulfurMetadata>
export const StoreSulfurMetadata = Type.Object({
    gained: ComponentCount
})

export type StoreSulfur = Type.Static<typeof StoreSulfur>
export const StoreSulfur = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.StoreSulfur),
            playerId: Type.String(),
            /** R-4.10.2 The rest of what the seat gained stays in its supply. */
            toBarrel: ComponentCount,
            metadata: Type.Optional(StoreSulfurMetadata)
        })
    ])
)

export const StoreSulfurValidator = Compile(StoreSulfur)

export function isStoreSulfur(action?: GameAction): action is StoreSulfur {
    return action?.type === ActionType.StoreSulfur
}

/** R-4.10-H2 After a dawn's collections several rulers may store at once, each on its own. */
export function storeSulfurGroup(state: HydratedFeudumGameState): string | undefined {
    return state.machineState === MachineState.CollectingLandscapes
        ? `store-${state.roundManager.currentRound?.number ?? 0}`
        : undefined
}

export interface StoreSulfurOffer {
    readonly gained: number
    readonly mostToBarrel: number
}

/** R-4.10-H2 None while a dawn's serfs still collect. */
export function storeSulfurOffer(
    state: HydratedFeudumGameState,
    playerId: string
): StoreSulfurOffer | undefined {
    const gained = state.flow.landscapes ? 0 : sulfurToStore(state, playerId)
    return gained > 0
        ? { gained, mostToBarrel: Math.min(gained, barrelRoom(state, playerId)) }
        : undefined
}

export function reasonStoreSulfurRefused(
    state: HydratedFeudumGameState,
    playerId: string,
    toBarrel: number
): string | undefined {
    const gained = sulfurToStore(state, playerId)
    return gained > 0
        ? reasonSulfurCountToBarrelRefused(state, playerId, gained, toBarrel)
        : 'You have no sulfur to store.'
}

export class HydratedStoreSulfur
    extends HydratableAction<typeof StoreSulfur>
    implements StoreSulfur
{
    declare type: ActionType.StoreSulfur
    declare playerId: string
    declare toBarrel: number
    declare metadata?: StoreSulfurMetadata

    constructor(data: StoreSulfur) {
        super(data, StoreSulfurValidator)
    }

    /** R-4.10.2 */
    apply(state: HydratedFeudumGameState, _context?: MachineContext) {
        const reason = reasonStoreSulfurRefused(state, this.playerId, this.toBarrel)
        if (reason) {
            throw Error(reason)
        }
        this.metadata = { gained: sulfurToStore(state, this.playerId) }
        putSulfurInBarrel(state, this.playerId, this.toBarrel)
        clearSulfurAsk(state, this.playerId)
    }
}
