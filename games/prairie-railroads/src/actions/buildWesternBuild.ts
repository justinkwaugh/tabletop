import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { RailroadId } from '../maps/types.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { Payout, payShareholders } from '../model/payouts.js'

export type BuildWesternBuildMetadata = Type.Static<typeof BuildWesternBuildMetadata>
export const BuildWesternBuildMetadata = Type.Object({
    cost: Type.Number(),
    perShare: Type.Number(),
    payouts: Type.Array(Payout)
})

export type BuildWesternBuild = Type.Static<typeof BuildWesternBuild>
export const BuildWesternBuild = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.BuildWesternBuild),
            playerId: Type.String(),
            metadata: Type.Optional(BuildWesternBuildMetadata),
            railroadId: Type.Enum(RailroadId),
            boxId: Type.String()
        })
    ])
)

export const BuildWesternBuildValidator = Compile(BuildWesternBuild)

export function isBuildWesternBuild(action?: GameAction): action is BuildWesternBuild {
    return action?.type === ActionType.BuildWesternBuild
}

// A railroad builds at a Western Build box beside a segment it built on an earlier turn, as
// the whole build of a personal Construct Track. It costs $15 plus $5 for every Western Build
// already on the board, adds $25 of value and no income, and at once pays that railroad's
// shareholders a dividend of its income divided by five, rounded up, a share. That dividend
// is not one of the Pay Dividends cards.
export class HydratedBuildWesternBuild
    extends HydratableAction<typeof BuildWesternBuild>
    implements BuildWesternBuild
{
    declare type: ActionType.BuildWesternBuild
    declare playerId: string
    declare metadata?: BuildWesternBuildMetadata
    declare railroadId: RailroadId
    declare boxId: string

    constructor(data: BuildWesternBuild) {
        super(data, BuildWesternBuildValidator)
    }

    apply(state: HydratedPrairieGameState, _context?: MachineContext) {
        assert(state.isReadyToBuild(), 'No Construct Track is ready to build')
        const singleOnly = state.buildsSingleOnly()
        assert(!singleOnly, 'A drawn Construct Track builds a single segment')
        assert(
            state.builderRailroads(this.playerId, singleOnly).includes(this.railroadId),
            'You cannot build for this railroad'
        )
        const refusal = state.westernBuildRefusal(this.railroadId, this.boxId)
        if (refusal !== undefined) {
            throw Error(refusal)
        }
        const cost = state.westernBuildCost()
        state.railroad(this.railroadId).treasury -= cost
        state.westernBuilds.push({ boxId: this.boxId, railroadId: this.railroadId })
        state.delegation = undefined
        const perShare = state.dividendPerShare(this.railroadId)
        this.metadata = {
            cost,
            perShare,
            payouts: payShareholders(state, [{ railroadId: this.railroadId, perShare }])
        }
    }

    static canBuildWesternBuild(state: HydratedPrairieGameState, playerId: string): boolean {
        return (
            state.freeBuild === undefined &&
            state.isReadyToBuild() &&
            state.westernBuildChoices(playerId).length > 0
        )
    }
}
