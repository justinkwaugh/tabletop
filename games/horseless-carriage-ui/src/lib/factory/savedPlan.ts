import { Compile } from 'typebox/compile'
import { Equal } from 'typebox/value'
import * as Type from 'typebox'
import { BuildOrder, copyOrder } from '@tabletop/horseless-carriage'

type SavedPlan = Type.Static<typeof SavedPlan>
const SavedPlan = Type.Object({
    year: Type.Integer(),
    plan: BuildOrder,
    // The plan last handed in when this one was made.
    after: Type.Optional(BuildOrder)
})
const SavedPlanValidator = Compile(SavedPlan)

/** Whose plan it is, for which year, and what they last handed in then. */
export type PlanOwner = {
    gameId: string
    playerId: string
    year: number
    handedIn: BuildOrder | undefined
    isScenario: boolean
}

function keyOf({ gameId, playerId }: PlanOwner): string {
    return `horseless-carriage:plan:${gameId}:${playerId}`
}

function stored(owner: PlanOwner): SavedPlan | undefined {
    if (owner.isScenario) return undefined
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(keyOf(owner)) ?? 'null')
        return SavedPlanValidator.Check(saved) ? saved : undefined
    } catch {
        return undefined
    }
}

/**
 * The plans made at an open table, to lay them out again when handing one in is undone. In this
 * browser the latest of a game also outlasts a reload. A plan gives way to one that was handed in
 * since, on another device for example.
 */
export class SavedPlans {
    private readonly plans = new Map<string, SavedPlan>()

    find(owner: PlanOwner): BuildOrder | undefined {
        const saved = this.plans.get(keyOf(owner)) ?? stored(owner)
        const isCurrent = saved?.year === owner.year && Equal(saved.after, owner.handedIn)
        return isCurrent ? saved.plan : undefined
    }

    keep(owner: PlanOwner, plan: BuildOrder) {
        const { year, handedIn } = owner
        const saved = { year, plan, ...(handedIn ? { after: copyOrder(handedIn) } : {}) }
        this.plans.set(keyOf(owner), saved)
        if (owner.isScenario) return
        try {
            localStorage.setItem(keyOf(owner), JSON.stringify(saved))
        } catch {
            // A browser that stores nothing only loses the plan when it is reloaded.
        }
    }
}
