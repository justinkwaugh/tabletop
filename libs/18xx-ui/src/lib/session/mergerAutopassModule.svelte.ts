import { assert } from '@tabletop/common'
import {
    SetMergerAutopass,
    activeAcquisitionRound,
    activeConversionRound,
    declaredMergerAutopassFor,
    mergerAutopassCompanyIds,
    threatenedDecisionWaits,
    type MergerAutopass,
    type MergerAutopassDecision,
    type MergerAutopassStopReason
} from '@tabletop/18xx'
import type { SizedCompanyModuleSession } from './sizedCompanyModules.svelte.js'
import { orderedAs } from '../table/spreadsheetSort.js'

/** The two parts of the merger and acquisition rounds, each with its own row of choices. */
export type MergerAutopassPhase = 'mergers' | 'sales'

const phaseOf: Record<MergerAutopassDecision['kind'], MergerAutopassPhase> = {
    merger: 'mergers',
    trades: 'mergers',
    sale: 'sales',
    bids: 'sales'
}

function sameDecision(a: MergerAutopassDecision, b: MergerAutopassDecision): boolean {
    return (
        a.kind === b.kind &&
        ('companyId' in a ? a.companyId : undefined) ===
            ('companyId' in b ? b.companyId : undefined)
    )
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
    /** The companies the player presides, in operating order. */
    readonly companyIds = $derived.by((): string[] => {
        const { playerId, state } = this.session
        if (!playerId) return []
        return mergerAutopassCompanyIds(state, playerId).toSorted(orderedAs(this.operatingOrder()))
    })
    /** The decisions it passes now; one declared before players chose passes every decision. */
    readonly decisions = $derived.by((): MergerAutopassDecision[] => {
        const declared = this.declared
        if (!declared) return []
        if (declared.decisions) return declared.decisions
        if (declared.stopReason) return []
        return [
            ...this.companyIds.map((companyId) => ({ kind: 'merger' as const, companyId })),
            { kind: 'trades' },
            ...this.companyIds.map((companyId) => ({ kind: 'sale' as const, companyId })),
            { kind: 'bids' }
        ]
    })
    /** Why it last stopped passing a decision, until the player changes their choices. */
    readonly stopReason = $derived(this.declared?.stopReason)
    /** The row whose decision the stop handed back. */
    readonly stoppedPhase = $derived.by((): MergerAutopassPhase | undefined => {
        const decision = this.stoppedDecision
        return decision ? phaseOf[decision.kind] : this.stopReason && 'mergers'
    })
    private readonly stoppedDecision = $derived.by((): MergerAutopassDecision | undefined => {
        const reason = this.stopReason
        if (!reason) return undefined
        return reason.code === 'presidency-threatened' ? { kind: 'trades' } : reason.decision
    })
    private readonly available = $derived.by(
        () =>
            this.session.validActionTypes.includes('SetMergerAutopass') &&
            (!this.session.ordinaryHotseatPlay || this.session.viewingAsNonActivePlayer)
    )
    readonly canDeclare = $derived.by(() => this.available && this.session.interactive)
    readonly shown = $derived.by(
        () => this.session.state.result === undefined && (this.available || !!this.declared)
    )
    /** Whether it lasts through the acquisition round in progress rather than the next. */
    readonly endsThisRound = $derived.by(
        () =>
            !!activeConversionRound(this.session.state) ||
            !!activeAcquisitionRound(this.session.state)
    )
    readonly canResume = $derived.by(() => {
        const { stopReason, stoppedDecision } = this
        const { state, playerId } = this.session
        return (
            !!stopReason &&
            !!stoppedDecision &&
            !!playerId &&
            this.canDeclare &&
            !this.passes(stoppedDecision) &&
            !threatenedDecisionWaits(state, playerId, stopReason)
        )
    })

    passes(decision: MergerAutopassDecision): boolean {
        return this.decisions.some((chosen) => sameDecision(chosen, decision))
    }

    phaseOn(phase: MergerAutopassPhase): boolean {
        return this.decisions.some((decision) => phaseOf[decision.kind] === phase)
    }

    /** Passes the decision from now on, or stops passing it. */
    async toggle(decision: MergerAutopassDecision) {
        const decisions = this.passes(decision)
            ? this.decisions.filter((chosen) => !sameDecision(chosen, decision))
            : [...this.decisions, decision]
        await this.declare(decisions)
    }

    /** Passes again the decision the autopass last handed back. */
    async resume() {
        assert(this.stoppedDecision, 'The autopass has not stopped')
        await this.declare([...this.decisions, this.stoppedDecision])
    }

    private async declare(decisions: MergerAutopassDecision[]) {
        assert(this.canDeclare, 'The merger autopass is unavailable')
        const passing = decisions.length > 0
        await this.session.applyAction(
            this.session.withSupersededAction(
                this.session.createPlayerAction(SetMergerAutopass, {
                    outOfTurn: true,
                    supersedable: true,
                    passing,
                    ...(passing && { decisions })
                })
            )
        )
    }
}

type Names = { companyName: (id: string) => string; playerName: (id: string) => string }

/** What the stop handed back, as the subject of its notice. */
export function mergerAutopassStopSubject(
    reason: MergerAutopassStopReason,
    names: Pick<Names, 'companyName'>
): string {
    const decision: MergerAutopassDecision | undefined =
        reason.code === 'presidency-threatened' ? { kind: 'trades' } : reason.decision
    switch (decision?.kind) {
        case 'merger':
            return `${names.companyName(decision.companyId)} merger autopass`
        case 'sale':
            return `${names.companyName(decision.companyId)} sale autopass`
        case 'trades':
            return 'Trades autopass'
        case 'bids':
            return 'Bids autopass'
        default:
            return 'M&A autopass'
    }
}

/** Why the autopass stopped, in the player's terms. */
export function mergerAutopassStopText(reason: MergerAutopassStopReason, names: Names): string {
    return reason.code === 'undone'
        ? 'you took back its pass'
        : `${names.playerName(reason.playerId)} could take your presidency of ${names.companyName(reason.companyId)}`
}
