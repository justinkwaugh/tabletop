import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedPonteGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { TileColor } from '../model/tile.js'
import { ISLAND_SIZE } from '../model/layout.js'
import { TurnOutcome } from './turnOutcome.js'

export type PlaceTileMetadata = Type.Static<typeof PlaceTileMetadata>
export const PlaceTileMetadata = Type.Object({
    color: TileColor,
    // Whether the tile is the turn's second.
    second: Type.Boolean(),
    // Whether the tile completes an island of four.
    formsIsland: Type.Boolean(),
    // The points the tile gained its placer.
    gained: Type.Integer({ minimum: 0 }),
    ...TurnOutcome
})

export type PlaceTile = Type.Static<typeof PlaceTile>
export const PlaceTile = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.PlaceTile),
            playerId: Type.String(),
            square: Type.String(),
            metadata: Type.Optional(PlaceTileMetadata)
        })
    ])
)

export const PlaceTileValidator = Compile(PlaceTile)

export function isPlaceTile(action?: GameAction): action is PlaceTile {
    return action?.type === ActionType.PlaceTile
}

export class HydratedPlaceTile extends HydratableAction<typeof PlaceTile> implements PlaceTile {
    declare type: ActionType.PlaceTile
    declare playerId: string
    declare square: string
    declare metadata?: PlaceTileMetadata

    constructor(data: PlaceTile) {
        super(data, PlaceTileValidator)
    }

    apply(state: HydratedPonteGameState, _context?: MachineContext) {
        if (!this.isValid(state)) {
            throw Error('Invalid PlaceTile action')
        }
        const second = state.machineState === MachineState.PlacingSecondTile
        const before = state.standing(this.playerId).points
        const tile = state.board.place(this.square, state.colorOf(this.playerId))
        this.metadata = {
            color: tile.color,
            second,
            formsIsland: state.board.groupAt(this.square).length === ISLAND_SIZE,
            gained: state.standing(this.playerId).points - before
        }
    }

    // A turn's first tile must leave room for its second.
    isValid(state: HydratedPonteGameState): boolean {
        const color = state.colorOf(this.playerId)
        return state.machineState === MachineState.PlacingSecondTile
            ? state.board.canPlace(this.square, color)
            : state.board.canPlaceFirst(this.square, color)
    }
}
