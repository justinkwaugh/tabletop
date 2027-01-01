import {
    getStagedSelectionValue,
    pushStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type { TurnContext } from './cardModes.js'
import { DeciderDraft } from './deciderDraft.svelte.js'

export type StepsValues<Step, Asked = never> = {
    steps: readonly Step[]
    asks: Asked
}

export const StepsStageOrder: readonly ('steps' | 'asks')[] = ['steps', 'asks']

/** R-4.10-H4, R-4.12.3 */
export abstract class StepsDraft<Step, Asked = never> extends DeciderDraft<
    StepsValues<Step, Asked>
> {
    constructor(contextOf: () => TurnContext | undefined, decisionOf?: () => string | undefined) {
        super(StepsStageOrder, contextOf, decisionOf)
    }

    protected standing(_context: TurnContext, steps: readonly Step[]): readonly Step[] {
        return steps
    }

    /**
     * Another seat's send can take what a press counted on: the press falls away as the draft is
     * read, so Undo never meets one.
     */
    protected override withAutos(
        stages: StagedSelectionState<StepsValues<Step, Asked>>,
        context: TurnContext
    ): StagedSelectionState<StepsValues<Step, Asked>> {
        const steps = stepsIn(stages)
        const standing = this.standing(context, steps)
        return standing.length < steps.length ? stackOf(standing) : stages
    }

    private made: readonly Step[] = []

    protected steps: readonly Step[] = $derived(this.value('steps') ?? [])

    protected override write(stages: StagedSelectionState<StepsValues<Step, Asked>>): void {
        this.made = stepsIn(stages)
        super.write(stages)
    }

    /**
     * What this returns as the last press is sent takes that press off, for when its send comes to
     * nothing.
     */
    sendingLast(): () => void {
        const { made } = this
        return () => {
            if (this.made === made) {
                this.write(stackOf(made.slice(0, -1)))
            }
        }
    }

    /** As if they had been the only ones, so Undo goes back one at a time. */
    protected restack(steps: readonly Step[]) {
        const context = this.contextOf()
        this.write(stackOf(context ? this.standing(context, steps) : []))
    }
}

function stepsIn<Step, Asked>(
    stages: StagedSelectionState<StepsValues<Step, Asked>>
): readonly Step[] {
    return getStagedSelectionValue<StepsValues<Step, Asked>, 'steps'>(stages, 'steps') ?? []
}

function stackOf<Step, Asked>(
    steps: readonly Step[]
): StagedSelectionState<StepsValues<Step, Asked>> {
    return steps.reduce<StagedSelectionState<StepsValues<Step, Asked>>>(
        (stack, _, index) =>
            pushStagedSelectionValue(stack, StepsStageOrder, 'steps', steps.slice(0, index + 1)),
        {}
    )
}
