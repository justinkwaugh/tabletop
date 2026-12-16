<script lang="ts">
    import type { SizedCompanySessionView } from '../session/sizedCompanySession.svelte.js'
    import { mergerAutopassStopText } from '../session/mergerAutopassModule.svelte.js'
    import HelpPopover from '../table/HelpPopover.svelte'
    import StopNotice from '../table/StopNotice.svelte'
    import SwitchTrack from '../table/SwitchTrack.svelte'
    let { session }: { session: SizedCompanySessionView } = $props()
    const autopass = $derived(session.mergerAutopass)
    const disabled = $derived(session.busy || session.isViewingHistory || !autopass.canDeclare)
    const until = $derived(
        autopass.endsThisRound
            ? 'until the acquisition round ends'
            : 'through the next merger and acquisition rounds'
    )
</script>

{#if autopass.shown}
    <div class="row" role="group" aria-label="Merger autopass">
        <button
            class="switch"
            role="switch"
            aria-checked={autopass.on}
            {disabled}
            onclick={() => void autopass.set(!autopass.on)}
            ><SwitchTrack on={autopass.on} />Autopass M&amp;A</button
        >
        {#if autopass.on}
            <span class="summary">Passing your choices {until}</span>
        {:else if autopass.stopReason}
            <span class="notice" role="status"
                ><StopNotice
                    subject="M&A autopass"
                    reason={mergerAutopassStopText(autopass.stopReason, {
                        companyName: (id) => session.actionCompanyName(id),
                        playerName: (id) => session.getPlayerName(id)
                    })}
                    resume={autopass.canResume ? () => void autopass.set(true) : undefined}
                    {disabled}
                /></span
            >
        {/if}
        <HelpPopover label="What the M&A autopass does">
            <p>
                Passes each of your merger and acquisition choices {until}: your companies don’t
                convert, merge or go up for sale, and you trade no converted shares and bid in no
                auction.
            </p>
            <p>
                It stops and hands the choice back when another player could take your presidency of
                a converted company by buying one of its shares.
            </p>
        </HelpPopover>
    </div>
{/if}

<style>
    .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        min-height: 26px;
    }
    .switch {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 0;
        border: 0;
        background: transparent;
        font: inherit;
        line-height: 16px;
        color: var(--rail-muted, #7f8e9e);
        cursor: pointer;
    }
    .switch[aria-checked='true'] {
        color: var(--rail-text, #e3e9ef);
    }
    .switch:disabled {
        opacity: 0.45;
        cursor: default;
    }
    .summary {
        color: var(--rail-text, #e3e9ef);
    }
    .notice {
        color: var(--rail-muted, #7f8e9e);
    }
    p {
        margin: 0 0 6px;
    }
    p:last-child {
        margin-bottom: 0;
    }
</style>
