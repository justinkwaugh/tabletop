import { assert } from '@tabletop/common'
import {
    SetMergerAutopass,
    activeAcquisitionRound,
    activeConversionRound,
    declaredMergerAutopassFor,
    mergerAutopassCompanyIds,
    mergerAutopassPasses,
    mergerAutopassStoppedDecision,
    threatenedDecisionWaits,
    toggledMergerAutopassDecisions,
    type MergerAutopass,
    type MergerAutopassDecision,
    type MergerAutopassStopReason
} from '@tabletop/18xx'
import type { SizedCompanyModuleSession } from './sizedCompanyModules.svelte.js'
import { orderedAs } from '../table/spreadsheetSort.js'

/**
 * One row of choices: a token per company for its own decision, and a chip for the decision
 * about other players' companies.
 */
export type MergerAutopassRow = {
    id: 'mergers' | 'sales'
    label: string
    company: { kind: 'merger' | 'sale'; title: (companyName: string) => string }
    shared: {
        decision: MergerAutopassDecision & { kind: 'trades' | 'bids' }
        label: string
        title: string
    }
}

export const mergerAutopassRows: readonly MergerAutopassRow[] = [
    {
        id: 'mergers',
        label: 'Mergers',
        company: { kind: 'merger', title: (name) => `Pass ${name}’s turn to convert or merge` },
        shared: {
            decision: { kind: 'trades' },
            label: 'Trades',
            title: 'Pass on every converted company’s shares'
        }
    },
    {
        id: 'sales',
        label: 'Sales',
        company: { kind: 'sale', title: (name) => `Keep ${name} off the market` },
        shared: {
            decision: { kind: 'bids' },
            label: 'Bids',
            title: 'Pass in every acquisition auction'
        }
    }
]

function rowOf(decision: MergerAutopassDecision): MergerAutopassRow {
    const row = mergerAutopassRows.find(
        (row) => row.company.kind === decision.kind || row.shared.decision.kind === decision.kind
    )
    assert(row, `No row for ${decision.kind}`)
    return row
}

/**
 * A player's merger autopass: the companies whose merger turns and sales it passes, and whether
 * it passes their converted-share trades and acquisition bids, until the acquisition round in
 * progress, or the next, ends.
 */
export class MergerAutopassModule {
    constructor(
        private readonly session: SizedCompanyModuleSession,
        private readonly operatingOrder: () => readonly string[]
    ) {}

    private readonly declared = $derived.by((): MergerAutopass | undefined =>
        this.session.playerId
            ? declaredMergerAutopassFor(this.session.state, this.session.playerId)
            : undefined
    )
    readonly companyIds = $derived.by((): string[] => {
        const { playerId, state } = this.session
        if (!playerId) return []
        return mergerAutopassCompanyIds(state, playerId).toSorted(orderedAs(this.operatingOrder()))
    })
    /** An autopass declared before players chose passes every decision, so shows them all. */
    private readonly decisions = $derived.by((): MergerAutopassDecision[] => {
        const declared = this.declared
        if (!declared) return []
        if (declared.decisions) return declared.decisions
        return declared.stopReason ? [] : this.everyDecision()
    })
    readonly stopReason = $derived(this.declared?.stopReason)
    private readonly stoppedDecision = $derived(
        this.stopReason && mergerAutopassStoppedDecision(this.stopReason)
    )
    /**
     * The row whose decision the stop handed back. An autopass declared before players chose
     * stops whole, and its notice sits in the first row.
     */
    readonly stoppedRow = $derived.by(
        (): MergerAutopassRow['id'] | undefined =>
            this.stopReason &&
            (this.stoppedDecision ? rowOf(this.stoppedDecision) : mergerAutopassRows[0]).id
    )
    private readonly available = $derived.by(
        () =>
            this.session.validActionTypes.includes('SetMergerAutopass') &&
            (!this.session.ordinaryHotseatPlay || this.session.viewingAsNonActivePlayer)
    )
    readonly canDeclare = $derived.by(() => this.available && this.session.interactive)
    /** Whether a merger or acquisition round is in progress, the only time its rows show. */
    private readonly inMergersAndAcquisitions = $derived.by(
        () =>
            !!activeConversionRound(this.session.state) ||
            !!activeAcquisitionRound(this.session.state)
    )
    readonly shown = $derived.by(
        () =>
            this.session.state.result === undefined &&
            this.inMergersAndAcquisitions &&
            (this.available || !!this.declared)
    )
    readonly canResume = $derived.by(() => {
        const { stopReason, stoppedDecision } = this
        const { state, playerId } = this.session
        return (
            !!stopReason &&
            !!playerId &&
            this.canDeclare &&
            !(stoppedDecision && this.passes(stoppedDecision)) &&
            !threatenedDecisionWaits(state, playerId, stopReason)
        )
    })

    passes(decision: MergerAutopassDecision): boolean {
        const { playerId, state } = this.session
        return !!playerId && mergerAutopassPasses(state, playerId, decision)
    }

    rowOn(row: MergerAutopassRow['id']): boolean {
        return this.decisions.some((decision) => rowOf(decision).id === row)
    }

    async toggle(decision: MergerAutopassDecision) {
        await this.declare(toggledMergerAutopassDecisions(this.decisions, decision))
    }

    /** An autopass declared before players chose stopped whole, so resumes every decision. */
    async resume() {
        const stopped = this.stoppedDecision
        await this.declare(
            this.declared?.decisions && stopped
                ? [...this.decisions, stopped]
                : this.everyDecision()
        )
    }

    private everyDecision(): MergerAutopassDecision[] {
        return mergerAutopassRows.flatMap((row) => [
            ...this.companyIds.map((companyId) => ({ kind: row.company.kind, companyId })),
            row.shared.decision
        ])
    }

    /** Leaves out companies the player no longer presides, which the logic would reject. */
    private async declare(decisions: MergerAutopassDecision[]) {
        assert(this.canDeclare, 'The merger autopass is unavailable')
        const presided = decisions.filter(
            (decision) => !('companyId' in decision) || this.companyIds.includes(decision.companyId)
        )
        const passing = presided.length > 0
        await this.session.applyAction(
            this.session.withSupersededAction(
                this.session.createPlayerAction(SetMergerAutopass, {
                    outOfTurn: true,
                    supersedable: true,
                    passing,
                    ...(passing && { decisions: presided })
                })
            )
        )
    }
}

type StopNoticeNames = {
    companyName: (id: string) => string
    playerName: (id: string) => string
}

/** What the stop handed back, as the subject of its notice. */
export function mergerAutopassStopSubject(
    reason: MergerAutopassStopReason,
    names: Pick<StopNoticeNames, 'companyName'>
): string {
    const decision = mergerAutopassStoppedDecision(reason)
    // An Undo stop recorded before players chose stopped every decision.
    if (!decision) return 'M&A autopass'
    if ('companyId' in decision)
        return `${names.companyName(decision.companyId)} ${decision.kind} autopass`
    return `${rowOf(decision).shared.label} autopass`
}

/** Why the autopass stopped, in the player's terms. */
export function mergerAutopassStopText(
    reason: MergerAutopassStopReason,
    names: StopNoticeNames
): string {
    return reason.code === 'undone'
        ? 'you took back its pass'
        : `${names.playerName(reason.playerId)} could take your presidency of ${names.companyName(reason.companyId)}`
}
