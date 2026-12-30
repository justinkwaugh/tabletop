import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { Coordinate, isSpace } from '@tabletop/card-territory'
import { PieceId } from '../model/board.js'
import { CardId, isNumberCard } from '../model/cards.js'
import { isTurnFaction } from './acting.js'

export type HatchMetadata = Type.Static<typeof HatchMetadata>
export const HatchMetadata = Type.Object({ pieceId: PieceId })

// With no pyramids on the board, a number card from the hand laid beside any card, a small
// pyramid on it.
export type Hatch = Type.Static<typeof Hatch>
export const Hatch = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Hatch),
            playerId: Type.String(),
            factionId: FactionId,
            cardId: CardId,
            x: Coordinate,
            y: Coordinate,
            metadata: Type.Optional(HatchMetadata)
        })
    ])
)

export const HatchValidator = Compile(Hatch)

export function isHatch(action?: GameAction): action is Hatch {
    return action?.type === ActionType.Hatch
}

export class HydratedHatch extends HydratableAction<typeof Hatch> implements Hatch {
    declare type: ActionType.Hatch
    declare playerId: string
    declare factionId: number
    declare cardId: number
    declare x: number
    declare y: number
    declare metadata?: HatchMetadata

    constructor(data: Hatch) {
        super(data, HatchValidator)
    }

    isValid(state: HydratedZarkCityGameState): boolean {
        if (!isTurnFaction(state, this.playerId, this.factionId)) return false
        if (state.hasPyramids(this.factionId)) return false
        const space = { x: this.x, y: this.y }
        if (!isSpace(space) || !state.board.isOpening(space)) return false
        return isNumberCard(this.cardId) && state.faction(this.factionId).holds(this.cardId)
    }

    apply(state: HydratedZarkCityGameState) {
        if (!this.isValid(state)) throw Error('Invalid Hatch action')
        const pieceId = state.settle(this.factionId, this.cardId, { x: this.x, y: this.y })
        this.metadata = { pieceId }
    }
}
