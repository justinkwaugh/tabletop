import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Color, GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedOathGameState } from '../model/gameState.js'
import { BoardSide } from '../model/chronicle.js'
import { ActionType } from '../definition/actions.js'
import { chooseBoard, reasonCannotChooseBoard } from '../util/boardChoice.js'

export type ChooseBoardMetadata = Type.Static<typeof ChooseBoardMetadata>
export const ChooseBoardMetadata = Type.Object({
    /** R-8.7.2 — the side it was saved on, which it is taken on. */
    side: Type.Enum(BoardSide)
})

/** R-1.9 — a continued game's non-Chancellor chooses a board from the box, in turn order. */
export type ChooseBoard = Type.Static<typeof ChooseBoard>
export const ChooseBoard = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.ChooseBoard),
            playerId: Type.String(),
            color: Type.Enum(Color),
            metadata: Type.Optional(ChooseBoardMetadata)
        })
    ])
)

export const ChooseBoardValidator = Compile(ChooseBoard)

export function isChooseBoard(action?: GameAction): action is ChooseBoard {
    return action?.type === ActionType.ChooseBoard
}

export class HydratedChooseBoard
    extends HydratableAction<typeof ChooseBoard>
    implements ChooseBoard
{
    declare type: ActionType.ChooseBoard
    declare playerId: string
    declare color: Color
    declare metadata?: ChooseBoardMetadata

    constructor(data: ChooseBoard) {
        super(data, ChooseBoardValidator)
    }

    apply(state: HydratedOathGameState, _context?: MachineContext) {
        const { side, dealt } = chooseBoard(state, this.playerId, this.color)
        // R-X.3 — the last choice deals the setup hands (R-1.20), so Undo stops there.
        this.revealsInfo = dealt
        this.metadata = { side }
    }

    /** Whether the choice waits on this player. */
    static canDoChooseBoard(state: HydratedOathGameState, playerId: string): boolean {
        return reasonCannotChooseBoard(state, playerId, undefined) === undefined
    }
}
