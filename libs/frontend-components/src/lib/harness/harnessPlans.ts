import type { GameAction, PlanEdit, PlanEditResult, PlayerPlan } from '@tabletop/common'

export class HarnessPlans {
    private readonly plans = new Map<string, PlayerPlan>()

    of(playerId: string): PlayerPlan {
        return structuredClone(this.plans.get(playerId) ?? { playerId, revision: 0, steps: [] })
    }

    write(playerId: string, steps: readonly GameAction[]): PlayerPlan {
        const revision = this.of(playerId).revision + 1
        this.plans.set(playerId, structuredClone({ playerId, revision, steps: [...steps] }))
        return this.of(playerId)
    }

    edit(playerId: string, { expectedRevision, steps }: PlanEdit): PlanEditResult {
        const plan = this.of(playerId)
        if (plan.revision !== expectedRevision) return { plan, conflict: true }
        return { plan: this.write(playerId, steps), conflict: false }
    }
}
