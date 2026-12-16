<script lang="ts">
    import type { SizedCompanySessionView } from '../session/sizedCompanySession.svelte.js'
    import { mergerAutopassStopText } from '../session/mergerAutopassModule.svelte.js'
    import HelpPopover from '../table/HelpPopover.svelte'
    import StopNotice from '../table/StopNotice.svelte'
    import SlidingToggle from '../table/SlidingToggle.svelte'
    let { session }: { session: SizedCompanySessionView } = $props()
    const autopass = $derived(session.mergerAutopass)
    const disabled = $derived(session.busy || session.isViewingHistory || !autopass.canDeclare)
    const until = $derived(
        autopass.endsThisRound
            ? 'until the acquisition round ends'
            : 'through the next merger and acquisition rounds'
    )
    // Chosen but not yet enabled, as the stock round's Autopass is before its Enable.
    let selected = $state(false)
    function enable() {
        selected = false
        void autopass.set(true)
    }
</script>

{#if autopass.shown}
    <div class="row" role="group" aria-label="Merger autopass">
        <div class="segment" role="group" aria-label="Merger autopass kind">
            <SlidingToggle count={1} selectedIndex={autopass.on || selected ? 0 : -1}>
                <button
                    disabled={disabled || autopass.on}
                    aria-pressed={autopass.on || selected}
                    onclick={() => (selected = !selected)}>M&amp;A Autopass</button
                >
            </SlidingToggle>
        </div>
        {#if autopass.on}
            <span class="summary">Passing {until}</span>
            <button class="commit muted" {disabled} onclick={() => void autopass.set(false)}
                >Cancel</button
            >
        {:else if selected}
            <button class="commit" {disabled} onclick={enable}>Enable</button>
        {:else if autopass.stopReason}
            <span class="connector" aria-hidden="true">›</span>
            <span class="stop-notice" role="status"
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
    .summary {
        color: var(--rail-text, #e3e9ef);
    }
    p {
        margin: 0 0 6px;
    }
    p:last-child {
        margin-bottom: 0;
    }
</style>
