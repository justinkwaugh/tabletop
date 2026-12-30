import type { StagedSelectionState } from '@tabletop/frontend-components'
import type { BoardTarget, ChipNote } from './boardOffer.js'
import type { FlowPlay, PieceArt } from './cardFlows.js'
import type { TurnContext } from './cardModes.js'
import type { SendPreview } from './confirmingSend.js'
import { StagedDraft } from './stagedDraft.svelte.js'
import type { TileArt } from './tileName.js'

export type DraftArt = TileArt | PieceArt

export interface DraftChoice {
    readonly label: string
    readonly art?: DraftArt
    readonly shown?: string
    readonly note?: ChipNote
    readonly picked: boolean
    readonly spent?: boolean
    readonly press?: () => void
    readonly lights?: () => readonly BoardTarget[]
}

export function draftChoice(label: string, picked: boolean, press: () => void): DraftChoice {
    return { label, picked, press }
}

export function playUnless(
    refused: string | undefined,
    build: FlowPlay['build'],
    preview?: SendPreview
): FlowPlay | undefined {
    return refused ? undefined : { ...preview, build }
}

/** R-X.1 It reads only while the session names this seat its decider. */
export abstract class DeciderDraft<
    TValues extends Record<string, unknown>,
    TContext = TurnContext
> extends StagedDraft<TValues> {
    private readonly seeing: StagedSelectionState<TValues> = $derived.by(() => {
        const context = this.contextOf()
        return context ? this.withAutos(super.read(), context) : {}
    })

    constructor(
        stageOrder: readonly Extract<keyof TValues, string>[],
        protected readonly contextOf: () => TContext | undefined,
        decisionOf?: () => string | undefined
    ) {
        super(stageOrder, decisionOf)
    }

    protected override read(): StagedSelectionState<TValues> {
        return this.seeing
    }

    protected withAutos(
        stages: StagedSelectionState<TValues>,
        _context: TContext
    ): StagedSelectionState<TValues> {
        return stages
    }
}
