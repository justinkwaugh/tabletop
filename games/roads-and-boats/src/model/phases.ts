export enum Phase {
    Production = 'production',
    Movement = 'movement',
    Building = 'building',
    Wonder = 'wonder'
}

export const PHASES: readonly Phase[] = [
    Phase.Production,
    Phase.Movement,
    Phase.Building,
    Phase.Wonder
]

export function phaseRank(phase: Phase): number {
    return PHASES.indexOf(phase)
}

// The production still has to be played as it comes, and the wonder is built in turn.
export const PLANNED_PHASES: readonly Phase[] = [Phase.Movement, Phase.Building]

export function canPlanIn(phase: Phase): boolean {
    return PLANNED_PHASES.includes(phase)
}

export function phaseAfter(phase: Phase): Phase {
    return PHASES[Math.min(phaseRank(phase) + 1, PHASES.length - 1)]
}
