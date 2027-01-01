import { toast } from 'svelte-sonner'
import type { GameAction, PlanEdit, PlanEditResult, PlayerPlan } from '@tabletop/common'

/** A change to a plan, made again on the plan as it stands when the host has another. */
export type PlanChange = (steps: readonly GameAction[]) => readonly GameAction[]

/** A change that shows already, and that the host hears of once it is confirmed. */
export type ProposedPlanChange = {
    confirm(): void
    /** Confirms it unless the host has made it already. */
    confirmIfMissing(): void
    withdraw(): void
}

export type HostedPlanSession = {
    edit(edit: PlanEdit): Promise<PlanEditResult>
    isDisposed(): boolean
    onAnswer(): void
}

const MAX_ATTEMPTS = 4

/** The plan of the Player at this screen as the host keeps it, with the changes under way. */
export class HostedPlan {
    private kept: PlayerPlan | undefined = $state.raw()
    private changes = $state.raw<readonly PlanChange[]>([])
    private lastEdit: Promise<void> = Promise.resolve()
    // A change whose answer never came may have been made all the same.
    private isInDoubt = false

    constructor(
        private readonly session: HostedPlanSession,
        plan: PlayerPlan | undefined
    ) {
        this.kept = plan
    }

    get steps(): readonly GameAction[] {
        return this.changes.reduce((steps, change) => change(steps), this.keptSteps)
    }

    get keptSteps(): readonly GameAction[] {
        return this.kept?.steps ?? []
    }

    get isChanging(): boolean {
        return this.changes.length > 0
    }

    /** Whether `steps` is what the host has, as far as anybody can tell. */
    get isSettled(): boolean {
        return !this.isChanging && !this.isInDoubt
    }

    /** For a request that changes the plan as well, and that came to nothing here. */
    doubt() {
        this.isInDoubt = true
    }

    accept(plan: PlayerPlan | undefined) {
        if (!plan || (this.kept && plan.revision < this.kept.revision)) return
        this.isInDoubt = false
        if (plan.revision === this.kept?.revision) return
        this.kept = plan
        this.session.onAnswer()
    }

    propose(change: PlanChange): ProposedPlanChange {
        this.changes = [...this.changes, change]
        const confirm = () => {
            this.lastEdit = this.lastEdit.then(() => this.send(change))
        }
        const withdraw = () => this.settle(change)
        const confirmIfMissing = () => {
            const steps = this.changes
                .filter((other) => other !== change)
                .reduce((before, other) => other(before), this.keptSteps)
            const changed = change(steps)
            const isMade =
                changed.length === steps.length &&
                changed.every((step, index) => step === steps[index])
            if (isMade) withdraw()
            else confirm()
        }
        return { confirm, confirmIfMissing, withdraw }
    }

    private settle(change: PlanChange) {
        this.changes = this.changes.filter((other) => other !== change)
    }

    private async send(change: PlanChange): Promise<void> {
        try {
            for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
                if (this.session.isDisposed()) return
                const { plan, conflict } = await this.session.edit({
                    expectedRevision: this.kept?.revision ?? 0,
                    steps: change(this.keptSteps)
                })
                this.kept = plan
                this.isInDoubt = false
                if (!conflict) return
            }
            throw Error('The plan kept changing')
        } catch (error) {
            this.isInDoubt = true
            console.error('Unable to change the plan:', error)
            if (!this.session.isDisposed()) toast.error('Unable to change your plan')
        } finally {
            this.settle(change)
            this.session.onAnswer()
        }
    }
}
