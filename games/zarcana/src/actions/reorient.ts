import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { STOCK } from '../model/board.js'
import { NewFacing } from '../model/uses.js'
import { isTurnFaction } from './acting.js'

export type ReorientMetadata = Type.Static<typeof ReorientMetadata>
export const ReorientMetadata = Type.Object({ before: Type.Array(NewFacing) })

// The turn's option to point any or all of the player's pyramids anew.
export type Reorient = Type.Static<typeof Reorient>
export const Reorient = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Reorient),
            playerId: Type.String(),
            factionId: FactionId,
            facings: Type.Array(NewFacing, { minItems: 1, maxItems: 15 }),
            metadata: Type.Optional(ReorientMetadata)
        })
    ])
)

export const ReorientValidator = Compile(Reorient)

export function isReorient(action?: GameAction): action is Reorient {
    return action?.type === ActionType.Reorient
}

export class HydratedReorient extends HydratableAction<typeof Reorient> implements Reorient {
    declare type: ActionType.Reorient
    declare playerId: string
    declare factionId: number
    declare facings: NewFacing[]
    declare metadata?: ReorientMetadata

    constructor(data: Reorient) {
        super(data, ReorientValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        if (!isTurnFaction(state, this.playerId, this.factionId)) return false
        const ids = this.facings.map((change) => change.pieceId)
        if (new Set(ids).size !== ids.length) return false
        return this.facings.every((change) => {
            const piece = state.board.pyramid(change.pieceId)
            return (
                piece !== undefined &&
                STOCK.factionOf(piece.id) === this.factionId &&
                piece.facing !== change.facing
            )
        })
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid Reorient action')
        this.metadata = {
            before: this.facings.map((change) => {
                const piece = state.board.requirePyramid(change.pieceId)
                const before = { pieceId: piece.id, facing: piece.facing }
                piece.facing = change.facing
                return before
            })
        }
    }
}
