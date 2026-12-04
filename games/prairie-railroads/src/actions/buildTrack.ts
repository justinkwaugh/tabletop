import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { RailroadId } from '../maps/types.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { DOUBLE_LINK_COST, LINK_COST } from '../model/track.js'

export type BuildTrackMetadata = Type.Static<typeof BuildTrackMetadata>
export const BuildTrackMetadata = Type.Object({
    cost: Type.Number(),
    income: Type.Number()
})

export type BuildTrack = Type.Static<typeof BuildTrack>
export const BuildTrack = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.BuildTrack),
            playerId: Type.String(),
            metadata: Type.Optional(BuildTrackMetadata),
            railroadId: Type.Enum(RailroadId),
            linkIds: Type.Array(Type.String(), { minItems: 1, maxItems: 2 })
        })
    ])
)

export const BuildTrackValidator = Compile(BuildTrack)

export function isBuildTrack(action?: GameAction): action is BuildTrack {
    return action?.type === ActionType.BuildTrack
}

export class HydratedBuildTrack extends HydratableAction<typeof BuildTrack> implements BuildTrack {
    declare type: ActionType.BuildTrack
    declare playerId: string
    declare metadata?: BuildTrackMetadata
    declare railroadId: RailroadId
    declare linkIds: string[]

    constructor(data: BuildTrack) {
        super(data, BuildTrackValidator)
    }

    apply(state: HydratedPrairieGameState, _context?: MachineContext) {
        const cost = state.freeBuild ? this.validateFreeBuild(state) : this.validatePaidBuild(state)
        state.railroad(this.railroadId).treasury -= cost
        for (const linkId of this.linkIds) {
            state.track.push({ linkId, railroadId: this.railroadId })
        }
        state.freeBuild = undefined
        state.delegation = undefined
        this.metadata = { cost, income: state.income(this.railroadId) }
    }

    // A single segment costs $5; a double costs $15 and needs a Construct Track of the player's
    // own, since a drawn one builds a single segment only.
    private validatePaidBuild(state: HydratedPrairieGameState): number {
        const singleOnly = state.buildsSingleOnly()
        assert(
            state.builderRailroads(this.playerId, singleOnly).includes(this.railroadId),
            'You cannot build for this railroad'
        )
        if (this.linkIds.length === 1) {
            assert(
                state.singleBuilds(this.railroadId).includes(this.linkIds[0]),
                'That segment cannot be built'
            )
            return LINK_COST
        }
        assert(!singleOnly, 'A drawn Construct Track builds a single segment')
        assert(
            state.isDoubleBuild(this.railroadId, this.linkIds),
            'Those segments cannot be built together'
        )
        return DOUBLE_LINK_COST
    }

    // The share's new owner builds one open segment from the railroad's listed cities, free.
    private validateFreeBuild(state: HydratedPrairieGameState): number {
        const due = state.freeBuild
        assertExists(due, 'No free build is due')
        assert(
            due.playerId === this.playerId && due.railroadId === this.railroadId,
            'This free build belongs to another railroad'
        )
        assert(this.linkIds.length === 1, 'The free build is one segment')
        assert(
            state.freeFirstLinks(this.railroadId).includes(this.linkIds[0]),
            'The free segment must be open and leave one of the railroad’s listed cities'
        )
        return 0
    }

    static canBuild(state: HydratedPrairieGameState, playerId: string): boolean {
        if (state.freeBuild) {
            return state.freeBuild.playerId === playerId
        }
        return state.isReadyToBuild() && state.trackBuilds(playerId).length > 0
    }
}
