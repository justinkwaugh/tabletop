import {
    clearStagedSelectionAtOrAfter,
    getStagedSelectionEntry,
    getStagedSelectionValue,
    hasManualStagedSelection,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    undoableStagedSelection,
    type LocalSelection,
    type StagedSelectionEntry,
    type StagedSelectionSource,
    type StagedSelectionState
} from '@tabletop/frontend-components'

type StageOf<TValues extends Record<string, unknown>> = Extract<keyof TValues, string>

/** docs/user-interactions.md, Lifetime: a kept draft reads only under the decision it was made in. */
export class StagedDraft<TValues extends Record<string, unknown>> {
    private stages: StagedSelectionState<TValues> = $state.raw({})
    private madeIn: string | undefined = $state.raw()
    private unsent: StagedSelectionState<TValues> | undefined = $state.raw()

    readonly localSelection: LocalSelection

    constructor(
        readonly stageOrder: readonly StageOf<TValues>[],
        private readonly decisionOf: () => string | undefined = () => ''
    ) {
        const staged = undoableStagedSelection(
            stageOrder,
            () => this.read(),
            (stages) => this.write(stages)
        )
        this.localSelection = {
            hasManual: () => staged.hasManual() || this.holdsPick(),
            undo: () => this.takeBack(() => staged.undo() || this.letGoPick()),
            clear: () => {
                staged.clear()
            }
        }
    }

    protected holdsPick(): boolean {
        return false
    }

    protected letGoPick(): boolean {
        return false
    }

    /** Undo's one press on the draft; false when it took nothing. */
    protected takeBack(pop: () => boolean): boolean {
        return pop()
    }

    protected read(): StagedSelectionState<TValues> {
        const decision = this.decisionOf()
        return decision !== undefined && decision === this.madeIn ? this.stages : {}
    }

    protected write(stages: StagedSelectionState<TValues>): void {
        this.madeIn = this.decisionOf()
        this.stages = stages
    }

    get selection(): StagedSelectionState<TValues> {
        return this.read()
    }

    entry<TStage extends StageOf<TValues>>(
        stage: TStage
    ): StagedSelectionEntry<TValues[TStage]> | undefined {
        return getStagedSelectionEntry(this.read(), stage)
    }

    value<TStage extends StageOf<TValues>>(stage: TStage): TValues[TStage] | undefined {
        return getStagedSelectionValue(this.read(), stage)
    }

    set<TStage extends StageOf<TValues>>(
        stage: TStage,
        value: TValues[TStage],
        source: StagedSelectionSource = 'manual'
    ): void {
        this.write(setStagedSelectionValue(this.read(), this.stageOrder, stage, value, source))
    }

    push<TStage extends StageOf<TValues>>(stage: TStage, value: TValues[TStage]): void {
        this.write(pushStagedSelectionValue(this.read(), this.stageOrder, stage, value))
    }

    clearFrom(stage: StageOf<TValues>): void {
        this.write(clearStagedSelectionAtOrAfter(this.read(), this.stageOrder, stage))
    }

    clear(): void {
        this.localSelection.clear()
    }

    /** R-X.2 These same picks were sent, and still stand: their next send is its button's press. */
    get sendFailed(): boolean {
        return this.unsent === this.stages
    }

    /** Called as a send leaves; what it returns, once the send is over, for its button to stand. */
    keepingPicks(): () => void {
        const sent = this.stages
        return () => {
            this.unsent = sent
        }
    }

    /** As `keepingPicks`, where no button would stand: the press that sent is asked again. */
    takingLastBack(): () => void {
        const sent = this.stages
        return () => {
            if (this.stages === sent && this.madeIn === this.decisionOf()) {
                this.localSelection.undo()
            }
        }
    }

    get hasManual(): boolean {
        return hasManualStagedSelection(this.read(), this.stageOrder)
    }

    get allManual(): boolean {
        const stages = this.read()
        return this.stageOrder.every((stage) => stages[stage]?.source !== 'auto')
    }
}

export function withLoneChoice<
    TValues extends Record<string, unknown>,
    TStage extends StageOf<TValues>
>(
    stages: StagedSelectionState<TValues>,
    stageOrder: readonly StageOf<TValues>[],
    stage: TStage,
    choices: readonly TValues[TStage][]
): StagedSelectionState<TValues> {
    if (choices.length !== 1 || getStagedSelectionEntry(stages, stage)) {
        return stages
    }
    return setStagedSelectionValue(stages, stageOrder, stage, choices[0], 'auto')
}
