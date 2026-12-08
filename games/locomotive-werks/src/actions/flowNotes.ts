import * as Type from 'typebox'
import { assertExists } from '@tabletop/common'
import { PhaseName } from '../stateHandlers/flow.js'

// Why the engine passed over a player's turn: they could afford nothing, had no locomotive left
// to develop in a development turn, owned no werk to spend on in a capacity turn, or had nothing to
// sell.
export enum PassOverReason {
    CantAfford = 'cantAfford',
    NothingToDevelop = 'nothingToDevelop',
    NoWerk = 'noWerk',
    NothingToSell = 'nothingToSell'
}

// A turn the engine passed over, which leaves no action of its own.
export type PassOver = Type.Static<typeof PassOver>
export const PassOver = Type.Object({
    playerId: Type.String(),
    reason: Type.Enum(PassOverReason),
    phase: Type.Enum(PhaseName)
})

// Why selling ended: nobody sold in the last selling round, or nobody had anything left to sell.
export enum SellingEnd {
    NobodySold = 'nobodySold',
    NothingLeft = 'nothingLeft'
}

// What processing an action set off past its own player's turn, recorded in its metadata for
// History: the turns passed over, in order, and how selling ended. Only actions recorded since
// these were added carry them, and only when there is something to say, so earlier records
// replay unchanged.
export type FlowNotes = Type.Static<typeof FlowNotes>
export const FlowNotes = Type.Object({
    passedOver: Type.Optional(Type.Array(PassOver)),
    sellingEnds: Type.Optional(Type.Enum(SellingEnd))
})

// Collects the flow notes while the game moves on from one action.
export class FlowLog {
    private readonly passedOver: PassOver[] = []
    private sellingEnds?: SellingEnd

    cantAfford(playerId: string, phase: PhaseName) {
        this.passedOver.push({ playerId, reason: PassOverReason.CantAfford, phase })
    }

    nothingToDevelop(playerId: string, phase: PhaseName) {
        this.passedOver.push({ playerId, reason: PassOverReason.NothingToDevelop, phase })
    }

    noWerk(playerId: string, phase: PhaseName) {
        this.passedOver.push({ playerId, reason: PassOverReason.NoWerk, phase })
    }

    nothingToSell(playerId: string, phase: PhaseName) {
        this.passedOver.push({ playerId, reason: PassOverReason.NothingToSell, phase })
    }

    endSelling(nobodySold: boolean) {
        this.sellingEnds = nobodySold ? SellingEnd.NobodySold : SellingEnd.NothingLeft
    }

    notes(): FlowNotes {
        return {
            ...(this.passedOver.length > 0 ? { passedOver: this.passedOver } : {}),
            ...(this.sellingEnds ? { sellingEnds: this.sellingEnds } : {})
        }
    }

    isEmpty(): boolean {
        return this.passedOver.length === 0 && this.sellingEnds === undefined
    }
}

// An action's metadata with the flow notes added.
export function withFlowNotes<M extends object>(
    metadata: M | undefined,
    log: FlowLog
): M & FlowNotes {
    assertExists(metadata, 'The action recorded no metadata')
    return { ...metadata, ...log.notes() }
}
