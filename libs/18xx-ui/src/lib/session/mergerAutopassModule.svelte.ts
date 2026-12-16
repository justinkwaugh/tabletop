import { assert } from '@tabletop/common'
import {
    SetMergerAutopass,
    activeAcquisitionRound,
    activeConversionRound,
    declaredMergerAutopassFor,
    type MergerAutopass,
    type MergerAutopassStopReason
} from '@tabletop/18xx'
import type { SizedCompanyModuleSession } from './sizedCompanyModules.svelte.js'

/**
 * A player's merger autopass: on, it passes each of their merger and acquisition decisions until
 * the acquisition round in progress, or the next, ends. It is offered through the operating set,
 * where those rounds fall.
 */
export class MergerAutopassModule {
    constructor(private readonly session: SizedCompanyModuleSession) {}

    private readonly declared = $derived.by((): MergerAutopass | undefined =>
        this.session.playerId
            ? declaredMergerAutopassFor(this.session.state, this.session.playerId)
            : undefined
    )
    /** Whether it passes for the player now. */
    readonly on = $derived(!!this.declared && !this.declared.stopReason)
    /** Why it stopped by itself, until the player turns it on again or the rounds end. */
    readonly stopReason = $derived(this.declared?.stopReason)
    private readonly operating = $derived.by(() => {
        const { state } = this.session
        return state.result === undefined && !!state.operatingSet && !state.operatingSet.completed
    })
    private readonly available = $derived.by(
        () =>
            this.session.validActionTypes.includes('SetMergerAutopass') &&
            (!this.session.ordinaryHotseatPlay || this.session.viewingAsNonActivePlayer)
    )
    readonly canDeclare = $derived.by(() => this.available && this.session.interactive)
    readonly shown = $derived(this.operating && (this.available || !!this.declared))
    /** Whether it lasts through the acquisition round in progress rather than the next. */
    readonly endsThisRound = $derived.by(
        () =>
            !!activeConversionRound(this.session.state) ||
            !!activeAcquisitionRound(this.session.state)
    )
    /** A stop for a threatened presidency would stop again at once while that decision waits. */
    readonly canResume = $derived.by(() => {
        const reason = this.stopReason
        if (!reason || !this.canDeclare) return false
        if (reason.code !== 'presidency-threatened') return true
        const { state, playerId } = this.session
        const conversion = activeConversionRound(state)?.conversion
        return !(
            state.machineState === 'TradingConvertedShares' &&
            conversion?.companyId === reason.companyId &&
            conversion.traderIds[0] === playerId
        )
    })

    async set(passing: boolean) {
        assert(this.canDeclare, 'The merger autopass is unavailable')
        await this.session.applyAction(
            this.session.withSupersededAction(
                this.session.createPlayerAction(SetMergerAutopass, {
                    outOfTurn: true,
                    supersedable: true,
                    passing
                })
            )
        )
    }
}

/** Why the autopass stopped, in the player's terms. */
export function mergerAutopassStopText(
    reason: MergerAutopassStopReason,
    names: { companyName: (id: string) => string; playerName: (id: string) => string }
): string {
    return reason.code === 'undone'
        ? 'you took back one of its passes'
        : `${names.playerName(reason.playerId)} could take your presidency of ${names.companyName(reason.companyId)}`
}
