import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { Coordinate } from '@tabletop/card-territory'
import { CardId } from '../model/cards.js'
import { isTurnFaction } from './acting.js'

export type ActivateTerritoryMetadata = Type.Static<typeof ActivateTerritoryMetadata>
export const ActivateTerritoryMetadata = Type.Object({ cardId: CardId })

// A pyramid of the player's on a face-up territory uses its power.
export type ActivateTerritory = Type.Static<typeof ActivateTerritory>
export const ActivateTerritory = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.ActivateTerritory),
            playerId: Type.String(),
            factionId: FactionId,
            x: Coordinate,
            y: Coordinate,
            metadata: Type.Optional(ActivateTerritoryMetadata)
        })
    ])
)

export const ActivateTerritoryValidator = Compile(ActivateTerritory)

export function isActivateTerritory(action?: GameAction): action is ActivateTerritory {
    return action?.type === ActionType.ActivateTerritory
}

export class HydratedActivateTerritory
    extends HydratableAction<typeof ActivateTerritory>
    implements ActivateTerritory
{
    declare type: ActionType.ActivateTerritory
    declare playerId: string
    declare factionId: number
    declare x: number
    declare y: number
    declare metadata?: ActivateTerritoryMetadata

    constructor(data: ActivateTerritory) {
        super(data, ActivateTerritoryValidator)
    }

    // A face-up card the colour stands on, not one that gave the turn an extra turn.
    static canActivate(
        state: HydratedZarcanaGameState,
        factionId: number,
        space: { x: number; y: number }
    ): boolean {
        const cardId = state.board.faceUpCard(space)
        if (cardId === undefined) return false
        if (state.isBarred(cardId)) return false
        return state.board.occupies(factionId, space)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        if (!isTurnFaction(state, this.playerId, this.factionId)) return false
        return HydratedActivateTerritory.canActivate(state, this.factionId, {
            x: this.x,
            y: this.y
        })
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid ActivateTerritory action')
        const space = { x: this.x, y: this.y }
        const cardId = state.board.faceUpCard(space)
        if (cardId === undefined) throw Error('A face-up card to activate')
        state.pushCard(cardId, { space, wildRoyalty: false })
        this.metadata = { cardId }
    }
}
