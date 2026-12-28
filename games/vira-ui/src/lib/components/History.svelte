<script lang="ts">
    import type { HandResult } from '@tabletop/vira'
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { firstDealLine } from '$lib/utils/actionDescription.js'
    import { historyEntries } from '$lib/utils/history.js'
    import ActionText from './ActionText.svelte'
    import HandSummary from './HandSummary.svelte'

    const gameSession = getGameSession()
    const names = $derived(gameSession.names)
    const entries = $derived(
        historyEntries(gameSession.actions, names, gameSession.consultableActionIds)
    )

    const firstDeal = $derived(firstDealLine(gameSession.actions, gameSession.gameState, names))

    let opened: HandResult | undefined = $state()
    let dialog: HTMLDialogElement | undefined = $state()

    function open(result: HandResult) {
        opened = result
        dialog?.showModal()
    }

    function close() {
        dialog?.close()
    }

    // A click on the backdrop, outside the summary, closes it.
    function onDialogClick(event: MouseEvent) {
        if (event.target === dialog) {
            close()
        }
    }

    function seatColor(playerId: string | undefined): string {
        return playerId ? gameSession.colors.getPlayerBgColorValue(playerId) : 'transparent'
    }
</script>

<ol class="history">
    {#each entries as entry (entry.key)}
        {#if entry.kind === 'call'}
            <li class="entry called"><CalledGameDescription action={entry.action} /></li>
        {:else}
            {#if entry.deal !== undefined}
                <li class="deal">Hand {entry.deal}</li>
            {/if}
            <li class="entry" style:--seat={seatColor(entry.playerId)}>
                {#if entry.handResult}
                    {@const result = entry.handResult}
                    <button
                        type="button"
                        class="hand-end"
                        aria-haspopup="dialog"
                        onclick={() => open(result)}><ActionText line={entry} />.</button
                    >
                {:else}
                    <ActionText line={entry} />.
                {/if}
            </li>
            {#if entry.leadsTrick}
                <li class="trick-break" aria-hidden="true"></li>
            {/if}
        {/if}
    {/each}
    {#if gameSession.hasCompleteHistory}
        <li class="deal">Hand 1</li>
        {#if firstDeal}
            <li class="entry" style:--seat={seatColor(undefined)}>
                <ActionText line={firstDeal} />.
            </li>
        {/if}
    {:else}
        <li class="deal loading">Reading earlier history…</li>
    {/if}
</ol>

<dialog
    bind:this={dialog}
    class="hand-dialog"
    aria-label="Hand summary"
    onclick={onDialogClick}
    onclose={() => (opened = undefined)}
>
    {#if opened}
        <HandSummary result={opened} onclose={close} />
    {/if}
</dialog>

<style>
    .history {
        display: flex;
        flex-direction: column;
        gap: 3px;
        padding: 4px 8px;
        font-size: 0.85rem;
    }

    .entry {
        padding-left: 8px;
        border-left: 3px solid var(--seat);
    }

    .called {
        --seat: transparent;
        font-weight: 600;
        color: #e8c35a;
    }

    /* Below a trick's lead, so each trick sits between hairlines. */
    .trick-break {
        height: 1px;
        margin: 3px 0;
        background: rgb(241 231 207 / 0.15);
    }

    /* A hand's result reads as history text, underlined as a link to its summary. */
    .hand-end {
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: inherit;
        text-decoration: underline dotted rgb(241 231 207 / 0.6);
        text-underline-offset: 3px;
        cursor: pointer;
    }

    .hand-end:hover {
        color: #e8c35a;
    }

    .hand-end:focus-visible {
        outline: 1px solid rgb(232 195 90 / 0.7);
        outline-offset: 2px;
    }

    .hand-dialog {
        --summary-width: min(720px, calc(100vw - 16px));
        --summary-height: calc(100dvh - 32px);
        max-width: none;
        max-height: none;
        margin: auto;
        padding: 0;
        border: 0;
        background: none;
        overflow: visible;
    }

    @media (max-width: 640px) {
        .hand-dialog {
            --summary-scale: 0.78;
        }
    }

    .hand-dialog::backdrop {
        background: rgb(0 0 0 / 0.55);
    }

    .deal {
        margin-top: 6px;
        font-size: 0.75rem;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        opacity: 0.7;
    }
</style>
