<script lang="ts">
    import type { MergerAutopassDecision } from '@tabletop/18xx'
    import type { SizedCompanySessionView } from '../session/sizedCompanySession.svelte.js'
    import {
        mergerAutopassStopSubject,
        mergerAutopassStopText,
        type MergerAutopassPhase
    } from '../session/mergerAutopassModule.svelte.js'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import HelpPopover from '../table/HelpPopover.svelte'
    import StopNotice from '../table/StopNotice.svelte'
    let { session }: { session: SizedCompanySessionView } = $props()
    const autopass = $derived(session.mergerAutopass)
    const disabled = $derived(session.busy || session.isViewingHistory || !autopass.canDeclare)
    const until = $derived(
        autopass.endsThisRound
            ? 'until the acquisition round ends'
            : 'through the next merger and acquisition rounds'
    )
    const names = {
        companyName: (id: string) => session.actionCompanyName(id),
        playerName: (id: string) => session.getPlayerName(id)
    }

    type Phase = {
        id: MergerAutopassPhase
        label: string
        company: 'merger' | 'sale'
        companyTitle: (name: string) => string
        shared: MergerAutopassDecision
        sharedLabel: string
        sharedTitle: string
    }
    const phases: Phase[] = [
        {
            id: 'mergers',
            label: 'Mergers',
            company: 'merger',
            companyTitle: (name) => `Pass ${name}’s turn to convert or merge`,
            shared: { kind: 'trades' },
            sharedLabel: 'Trades',
            sharedTitle: 'Pass on every converted company’s shares'
        },
        {
            id: 'sales',
            label: 'Sales',
            company: 'sale',
            companyTitle: (name) => `Keep ${name} off the market`,
            shared: { kind: 'bids' },
            sharedLabel: 'Bids',
            sharedTitle: 'Pass in every acquisition auction'
        }
    ]
</script>

{#if autopass.shown}
    {#each phases as phase (phase.id)}
        <div class="row" role="group" aria-label={`${phase.label} autopass`}>
            <div class="pill">
                <span class="pill-label" class:on={autopass.phaseOn(phase.id)}>{phase.label}</span>
                {#each autopass.companyIds as companyId (companyId)}
                    {@const name = session.actionCompanyName(companyId)}
                    {@const decision = { kind: phase.company, companyId }}
                    {@const on = autopass.passes(decision)}
                    <button
                        class="token"
                        {disabled}
                        aria-pressed={on}
                        aria-label={`${phase.label} autopass ${name}`}
                        title={phase.companyTitle(name)}
                        onclick={() => void autopass.toggle(decision)}
                    >
                        <CompanyToken appearance={session.mapView.stations[companyId]} size={16} />
                    </button>
                {/each}
                {#if autopass.companyIds.length}<span class="divider" aria-hidden="true"
                    ></span>{/if}
                <button
                    class="chip"
                    {disabled}
                    aria-pressed={autopass.passes(phase.shared)}
                    title={phase.sharedTitle}
                    onclick={() => void autopass.toggle(phase.shared)}>{phase.sharedLabel}</button
                >
            </div>
            <HelpPopover label={`What the ${phase.label.toLowerCase()} autopass does`}>
                {#if phase.id === 'mergers'}
                    <p>
                        Passes the merger round choices you pick, {until}. A company you pick
                        neither converts nor merges on its turn; Trades passes on every converted
                        company’s shares.
                    </p>
                    <p>
                        Trades stops and hands the choice back when another player could take your
                        presidency of a converted company by buying one of its shares.
                    </p>
                {:else}
                    <p>
                        Passes the acquisition round choices you pick, {until}. A company you pick
                        is not offered for sale; Bids passes in every acquisition auction.
                    </p>
                {/if}
            </HelpPopover>
            {#if autopass.stopReason && autopass.stoppedPhase === phase.id}
                <span class="connector" aria-hidden="true">›</span>
                <span class="stop-notice" role="status"
                    ><StopNotice
                        subject={mergerAutopassStopSubject(autopass.stopReason, names)}
                        reason={mergerAutopassStopText(autopass.stopReason, names)}
                        resume={autopass.canResume ? () => void autopass.resume() : undefined}
                        {disabled}
                    /></span
                >
            {/if}
        </div>
    {/each}
{/if}

<style>
    .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        min-height: 26px;
    }
    .pill {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 2px;
        border-radius: 999px;
        background: var(--rail-surface-inset, #1b232d);
    }
    /* Wide as "Mergers", so the tokens of both rows line up under Autorun's. */
    .pill-label {
        box-sizing: border-box;
        min-width: 6.6em;
        padding: 3px 6px 3px 10px;
        line-height: 16px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--rail-muted, #7f8e9e);
    }
    .pill-label.on {
        color: var(--rail-text, #e3e9ef);
    }
    .token,
    .chip {
        border: 2px solid transparent;
        border-radius: 999px;
        background: transparent;
        cursor: pointer;
    }
    .token {
        padding: 1px;
        line-height: 0;
        opacity: 0.4;
    }
    .chip {
        padding: 1px 8px;
        font: inherit;
        line-height: 16px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--rail-muted, #7f8e9e);
    }
    .token:disabled,
    .chip:disabled {
        cursor: default;
    }
    .token:focus-visible,
    .chip:focus-visible {
        outline: 2px solid var(--rail-focus, #b8cddd);
        outline-offset: 1px;
    }
    .token[aria-pressed='true'],
    .chip[aria-pressed='true'] {
        border-color: var(--rail-positive-hover, #35916a);
        opacity: 1;
    }
    .chip[aria-pressed='true'] {
        color: var(--rail-text, #e3e9ef);
    }
    .token:hover:not(:disabled) {
        opacity: 1;
    }
    .chip:hover:not(:disabled) {
        color: var(--rail-text, #e3e9ef);
    }
    .divider {
        width: 1px;
        height: 14px;
        margin: 0 4px;
        background: var(--rail-border, #485666);
    }
    p {
        margin: 0 0 6px;
    }
    p:last-child {
        margin-bottom: 0;
    }
</style>
