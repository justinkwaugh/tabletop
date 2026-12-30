import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { Coordinate, PyramidSize } from '@tabletop/card-territory'
import { PieceId } from '../model/board.js'
import { CardId } from '../model/cards.js'
import { isTurnFaction } from './acting.js'

export type SpawnMetadata = Type.Static<typeof SpawnMetadata>
export const SpawnMetadata = Type.Object({ pieceId: PieceId, cardId: CardId })

// The turn's option to add a small pyramid to a card the player occupies.
export type Spawn = Type.Static<typeof Spawn>
export const Spawn = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Spawn),
            playerId: Type.String(),
            factionId: FactionId,
            x: Coordinate,
            y: Coordinate,
            metadata: Type.Optional(SpawnMetadata)
        })
    ])
)

export const SpawnValidator = Compile(Spawn)

export function isSpawn(action?: GameAction): action is Spawn {
    return action?.type === ActionType.Spawn
}

export class HydratedSpawn extends HydratableAction<typeof Spawn> implements Spawn {
    declare type: ActionType.Spawn
    declare playerId: string
    declare factionId: number
    declare x: number
    declare y: number
    declare metadata?: SpawnMetadata

    constructor(data: Spawn) {
        super(data, SpawnValidator)
    }

    isValid(state: HydratedZarkCityGameState): boolean {
        if (!isTurnFaction(state, this.playerId, this.factionId)) return false
        const space = { x: this.x, y: this.y }
        if (!state.board.territoryAt(space) || !state.board.occupies(this.factionId, space))
            return false
        return state.board.freePiece(this.factionId, PyramidSize.Small) !== undefined
    }

    apply(state: HydratedZarkCityGameState) {
        if (!this.isValid(state)) throw Error('Invalid Spawn action')
        const pieceId = state.board.freePiece(this.factionId, PyramidSize.Small)
        if (pieceId === undefined) throw Error('A small pyramid is in the stash')
        state.board.addPyramid({ id: pieceId, x: this.x, y: this.y })
        this.metadata = { pieceId, cardId: state.board.requireTerritory(this).cardId }
    }
}
