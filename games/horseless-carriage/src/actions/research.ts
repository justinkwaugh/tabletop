import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import type { HydratedHorselessGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import {
    ResearchReport,
    ResearchTrack,
    advanceResearch,
    researchProblem
} from '../model/research.js'
import { PlayerAction, actingPlayer, assertNoProblem } from './shared.js'

export type AdvanceResearch = Type.Static<typeof AdvanceResearch>
export const AdvanceResearch = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.AdvanceResearch),
            ownerId: Type.String(),
            track: ResearchTrack,
            metadata: Type.Optional(ResearchReport)
        })
    ])
)

const AdvanceResearchValidator = Compile(AdvanceResearch)

export function isAdvanceResearch(action?: GameAction): action is AdvanceResearch {
    return action?.type === ActionType.AdvanceResearch
}

export class HydratedAdvanceResearch
    extends HydratableAction<typeof AdvanceResearch>
    implements AdvanceResearch
{
    declare type: ActionType.AdvanceResearch
    declare playerId: string
    declare ownerId: string
    declare track: ResearchTrack
    declare metadata?: ResearchReport

    constructor(data: AdvanceResearch) {
        super(data, AdvanceResearchValidator)
    }

    apply(state: HydratedHorselessGameState) {
        actingPlayer(state, this.playerId, MachineState.Researching)
        assertNoProblem(researchProblem(state, this.playerId, this))
        this.metadata = advanceResearch(state, this)
    }
}
