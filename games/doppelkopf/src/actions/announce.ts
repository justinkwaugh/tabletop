import { GameAction, HydratableAction } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { ActionType } from '../definition/actions.js'
import { CallSchema, SideSchema, type Call } from '../model/announcements.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'

// An announcement tells everyone which side the speaker is on.
export type AnnounceResult = Type.Static<typeof AnnounceResult>
export const AnnounceResult = Type.Object({
    side: SideSchema
})

export type Announce = Type.Static<typeof Announce>
export const Announce = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Announce),
            playerId: Type.String(),
            // TSR 6.4.1: announcements need not wait for the speaker's turn.
            outOfTurn: Type.Literal(true),
            sequenced: Type.Literal(true),
            call: CallSchema,
            metadata: Type.Optional(AnnounceResult)
        })
    ])
)

export const AnnounceValidator = Compile(Announce)

export const AtAnyTime = { outOfTurn: true, sequenced: true } as const

export function isAnnounce(action?: GameAction): action is Announce {
    return action?.type === ActionType.Announce
}

export class HydratedAnnounce extends HydratableAction<typeof Announce> implements Announce {
    declare type: ActionType.Announce
    declare playerId: string
    declare outOfTurn: true
    declare sequenced: true
    declare call: Call
    declare metadata?: AnnounceResult

    constructor(data: Announce) {
        super(data, AnnounceValidator)
    }

    apply(state: HydratedDoppelkopfGameState) {
        this.metadata = { side: state.announce(this.playerId, this.call) }
    }
}
