import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { applyUse, checkUse, PowerUse, revealsCards, UseResult } from '../model/uses.js'
import { isTurnFaction } from './acting.js'
import { CarriedPlay, playCarried } from './carriedPlay.js'

// One use of the power of the card being used.
export type UsePower = Type.Static<typeof UsePower>
export const UsePower = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.UsePower),
            playerId: Type.String(),
            factionId: FactionId,
            use: PowerUse,
            metadata: Type.Optional(UseResult)
        }),
        CarriedPlay
    ])
)

export const UsePowerValidator = Compile(UsePower)

export function isUsePower(action?: GameAction): action is UsePower {
    return action?.type === ActionType.UsePower
}

export class HydratedUsePower extends HydratableAction<typeof UsePower> implements UsePower {
    declare type: ActionType.UsePower
    declare playerId: string
    declare factionId: number
    declare use: PowerUse
    declare metadata?: UseResult
    declare play?: number
    declare wildPair?: number[]

    constructor(data: UsePower) {
        super(data, UsePowerValidator)
    }

    problem(state: HydratedZarcanaGameState): string | undefined {
        if (!isTurnFaction(state, this.playerId, this.factionId)) return 'It is not your turn'
        if (revealsCards(state, this.use) && this.revealsInfo !== true)
            return 'This use reveals cards'
        return checkUse(state, this.use)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        return this.problem(state) === undefined
    }

    apply(state: HydratedZarcanaGameState) {
        playCarried(state, this)
        if (!this.isValid(state)) throw Error('Invalid UsePower action')
        this.metadata = applyUse(state, this.use)
    }
}
