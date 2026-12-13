import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert } from '@tabletop/common'
import type { CellId } from '../components/map.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Board } from '../model/board.js'
import type { HydratedZimbabweGameState } from '../model/gameState.js'
import { PlayerAction } from './shared.js'

export type PlaceFirstMonument = Type.Static<typeof PlaceFirstMonument>
export const PlaceFirstMonument = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceFirstMonument),
            playerId: Type.String(),
            cell: Type.String()
        })
    ])
)

export const PlaceFirstMonumentValidator = Compile(PlaceFirstMonument)

export function isPlaceFirstMonument(action?: GameAction): action is PlaceFirstMonument {
    return action?.type === ActionType.PlaceFirstMonument
}

export function openStartCells(state: HydratedZimbabweGameState): CellId[] {
    return new Board(state).startCells().filter((cell) => !state.monumentAt(cell))
}

export class HydratedPlaceFirstMonument
    extends HydratableAction<typeof PlaceFirstMonument>
    implements PlaceFirstMonument
{
    declare type: ActionType.PlaceFirstMonument
    declare playerId: string
    declare cell: CellId

    constructor(data: PlaceFirstMonument) {
        super(data, PlaceFirstMonumentValidator)
    }

    apply(state: HydratedZimbabweGameState, _context?: MachineContext) {
        assert(state.machineState === MachineState.FirstMonuments, 'The game is under way')
        assert(state.turnManager.currentTurn()?.playerId === this.playerId, 'It is not your turn')
        assert(openStartCells(state).includes(this.cell), 'That is not an open starting area')
        state.monuments.push({ cell: this.cell, playerId: this.playerId, level: 1 })
        state.turnManager.endTurn(state.actionCount)
    }
}
