import type { MinorAndMajorTrainLimits } from '@tabletop/18xx'
import { MinorIdsMex, NdmId } from './companies.js'
import { PhasesMex, ThreeHalfPhaseId } from './trains.js'

const MinorTrainLimit = 1

/** The minors' and majors' limits by phase, minors closing in phase 3½ (Table I). */
export const TrainLimitsMex: MinorAndMajorTrainLimits = Object.fromEntries(
    PhasesMex.phases.map(({ id, trainLimit }) => [
        id,
        PhasesMex.isAtLeast(id, ThreeHalfPhaseId)
            ? { major: trainLimit }
            : { minor: MinorTrainLimit, major: trainLimit }
    ])
)

/** The train limit: the phase's, the NdM's one higher from phase 3½; a minor's one (Table I). */
export function trainLimitMex(state: { phaseId: string }, companyId: string): number {
    if (MinorIdsMex.includes(companyId)) return MinorTrainLimit
    const limit = PhasesMex.phase(state.phaseId).trainLimit
    return companyId === NdmId && PhasesMex.isAtLeast(state.phaseId, ThreeHalfPhaseId)
        ? limit + 1
        : limit
}
