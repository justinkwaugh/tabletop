import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { Contract, ContractSchema, Declaration } from '../components/contracts.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedCoiffeurJassGameState } from '../model/gameState.js'

export type ChooseContractResult = Type.Static<typeof ChooseContractResult>
export const ChooseContractResult = Type.Object({
    // Pagat: a player who may not pass is "in the barrel" and must choose.
    inBarrel: Type.Boolean()
})

export type ChooseContract = Type.Static<typeof ChooseContract>
export const ChooseContract = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.ChooseContract),
            playerId: Type.String(),
            contract: ContractSchema,
            declaration: Declaration,
            metadata: Type.Optional(ChooseContractResult)
        })
    ])
)

export const ChooseContractValidator = Compile(ChooseContract)

export function isChooseContract(action?: GameAction): action is ChooseContract {
    return action?.type === ActionType.ChooseContract
}

export class HydratedChooseContract
    extends HydratableAction<typeof ChooseContract>
    implements ChooseContract
{
    declare type: ActionType.ChooseContract
    declare playerId: string
    declare contract: Contract
    declare declaration: Declaration
    declare metadata?: ChooseContractResult

    constructor(data: ChooseContract) {
        super(data, ChooseContractValidator)
    }

    apply(state: HydratedCoiffeurJassGameState) {
        const inBarrel = !state.canPass(this.playerId)
        state.chooseContract(this.playerId, this.contract, this.declaration)
        this.metadata = { inBarrel }
    }
}
