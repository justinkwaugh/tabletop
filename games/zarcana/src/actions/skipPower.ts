import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { hasLegalUse } from '../model/candidates.js'
import { Power } from '../model/powers.js'
import { isTurnFaction } from './acting.js'
import { CarriedPlay, playCarried } from './carriedPlay.js'

// The power of the card being used left unused, or its second use. A card the Fool turned over
// must be used if it can be, as must the Fool while there is a card to turn over.
export type SkipPower = Type.Static<typeof SkipPower>
export const SkipPower = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.SkipPower),
            playerId: Type.String(),
            factionId: FactionId
        }),
        CarriedPlay
    ])
)

export const SkipPowerValidator = Compile(SkipPower)

export function isSkipPower(action?: GameAction): action is SkipPower {
    return action?.type === ActionType.SkipPower
}

// Whether the rules let the power being used be left unused.
export function maySkip(state: HydratedZarcanaGameState): boolean {
    const frame = state.currentFrame()
    if (frame === undefined) return false
    if (frame.power === Power.Fool) return state.drawableCount() === 0
    return frame.forced !== true || frame.used > 0 || !hasLegalUse(state)
}

export class HydratedSkipPower extends HydratableAction<typeof SkipPower> implements SkipPower {
    declare type: ActionType.SkipPower
    declare playerId: string
    declare factionId: number
    declare play?: number
    declare wildPair?: number[]

    constructor(data: SkipPower) {
        super(data, SkipPowerValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        return isTurnFaction(state, this.playerId, this.factionId) && maySkip(state)
    }

    apply(state: HydratedZarcanaGameState) {
        playCarried(state, this)
        if (!this.isValid(state)) throw Error('Invalid SkipPower action')
        state.putAwayFrame()
    }
}
