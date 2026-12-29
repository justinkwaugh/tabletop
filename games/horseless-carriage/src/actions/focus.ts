import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, assert } from '@tabletop/common'
import type { HydratedHorselessGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { FocusReport, focusTrack, settleFocus } from '../model/focus.js'
import { PlayerAction, actingPlayer } from './shared.js'

export type SetFocusReport = Type.Static<typeof SetFocusReport>
export const SetFocusReport = Type.Object({ charts: Type.Integer() })

export type SetFocus = Type.Static<typeof SetFocus>
export const SetFocus = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.SetFocus),
            slot: Type.Integer(),
            metadata: Type.Optional(SetFocusReport)
        })
    ])
)

const SetFocusValidator = Compile(SetFocus)

export function isSetFocus(action?: GameAction): action is SetFocus {
    return action?.type === ActionType.SetFocus
}

export class HydratedSetFocus extends HydratableAction<typeof SetFocus> implements SetFocus {
    declare type: ActionType.SetFocus
    declare playerId: string
    declare slot: number
    declare metadata?: SetFocusReport

    constructor(data: SetFocus) {
        super(data, SetFocusValidator)
    }

    apply(state: HydratedHorselessGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.SettingFocus)
        const { slots } = focusTrack(state)
        assert(slots[this.slot] === null, 'That slot is not open')
        slots[this.slot] = this.playerId
        this.metadata = { charts: player.gantt }
        player.gantt = 0
    }
}

export type PassFocus = Type.Static<typeof PassFocus>
export const PassFocus = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PassFocus)
        })
    ])
)

const PassFocusValidator = Compile(PassFocus)

export function isPassFocus(action?: GameAction): action is PassFocus {
    return action?.type === ActionType.PassFocus
}

export class HydratedPassFocus extends HydratableAction<typeof PassFocus> implements PassFocus {
    declare type: ActionType.PassFocus
    declare playerId: string

    constructor(data: PassFocus) {
        super(data, PassFocusValidator)
    }

    apply(state: HydratedHorselessGameState) {
        actingPlayer(state, this.playerId, MachineState.SettingFocus)
        focusTrack(state).passed.push(this.playerId)
    }
}

export type SettleFocus = Type.Static<typeof SettleFocus>
export const SettleFocus = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.SettleFocus),
            metadata: Type.Optional(FocusReport)
        })
    ])
)

const SettleFocusValidator = Compile(SettleFocus)

export function isSettleFocus(action?: GameAction): action is SettleFocus {
    return action?.type === ActionType.SettleFocus
}

export class HydratedSettleFocus
    extends HydratableAction<typeof SettleFocus>
    implements SettleFocus
{
    declare type: ActionType.SettleFocus
    declare metadata?: FocusReport

    constructor(data: SettleFocus) {
        super(data, SettleFocusValidator)
    }

    apply(state: HydratedHorselessGameState) {
        this.metadata = settleFocus(state)
    }
}
