import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assertExists, GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { Coordinate, isSpace } from '@tabletop/card-territory'
import { PieceId } from '../model/board.js'
import { CardId } from '../model/cards.js'

export type PlaceStarterMetadata = Type.Static<typeof PlaceStarterMetadata>
export const PlaceStarterMetadata = Type.Object({ cardId: CardId, pieceId: PieceId })

// In the first round, a colour lays the card it bid beside any card, with a
// small pyramid on it.
export type PlaceStarter = Type.Static<typeof PlaceStarter>
export const PlaceStarter = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.PlaceStarter),
            playerId: Type.String(),
            factionId: FactionId,
            x: Coordinate,
            y: Coordinate,
            metadata: Type.Optional(PlaceStarterMetadata)
        })
    ])
)

export const PlaceStarterValidator = Compile(PlaceStarter)

export function isPlaceStarter(action?: GameAction): action is PlaceStarter {
    return action?.type === ActionType.PlaceStarter
}

export class HydratedPlaceStarter
    extends HydratableAction<typeof PlaceStarter>
    implements PlaceStarter
{
    declare type: ActionType.PlaceStarter
    declare playerId: string
    declare factionId: number
    declare x: number
    declare y: number
    declare metadata?: PlaceStarterMetadata

    constructor(data: PlaceStarter) {
        super(data, PlaceStarterValidator)
    }

    isValid(state: HydratedZarkCityGameState): boolean {
        if (state.nextToPlace !== this.factionId) return false
        if (state.faction(this.factionId).playerId !== this.playerId) return false
        const space = { x: this.x, y: this.y }
        return isSpace(space) && state.board.isOpening(space)
    }

    apply(state: HydratedZarkCityGameState) {
        if (!this.isValid(state)) throw Error('Invalid PlaceStarter action')
        const faction = state.faction(this.factionId)
        const cardId = faction.starter
        assertExists(cardId, 'The colour has a starting card')
        const pieceId = state.layStarter(this.factionId, { x: this.x, y: this.y })
        this.metadata = { cardId, pieceId }
    }
}
