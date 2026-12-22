import { GameAction, HydratableAction } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { ActionType } from '../definition/actions.js'
import { SideSchema } from '../model/announcements.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'

export type ForceAnnouncementResult = Type.Static<typeof ForceAnnouncementResult>
export const ForceAnnouncementResult = Type.Union([
    Type.Object({ playerId: Type.String(), announced: Type.Literal(true), side: SideSchema }),
    // The side had already announced. Which side it is stays unsaid: with both sides announced,
    // nobody could tell.
    Type.Object({ playerId: Type.String(), announced: Type.Literal(false) })
])

// House rule: a first trick worth 30 or more makes its winner's side announce.
export type ForceAnnouncement = Type.Static<typeof ForceAnnouncement>
export const ForceAnnouncement = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['revealsInfo']),
        Type.Object({
            type: Type.Literal(ActionType.ForceAnnouncement),
            revealsInfo: Type.Literal(true),
            metadata: Type.Optional(ForceAnnouncementResult)
        })
    ])
)

export const ForceAnnouncementValidator = Compile(ForceAnnouncement)

export function isForceAnnouncement(action?: GameAction): action is ForceAnnouncement {
    return action?.type === ActionType.ForceAnnouncement
}

export class HydratedForceAnnouncement
    extends HydratableAction<typeof ForceAnnouncement>
    implements ForceAnnouncement
{
    declare type: ActionType.ForceAnnouncement
    declare revealsInfo: true
    declare metadata?: ForceAnnouncementResult

    constructor(data: ForceAnnouncement) {
        super(data, ForceAnnouncementValidator)
    }

    apply(state: HydratedDoppelkopfGameState) {
        this.metadata = state.forceAnnouncement()
    }
}
