<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'
    import { holdTallest } from './holdTallest.js'
    import GameEndPanel from './GameEndPanel.svelte'

    const session = getGameSession()

    // The ending takes the panel's place, so the height it holds keeps the board still.
    const ended = $derived(session.gameState.result !== undefined && !session.isViewingHistory)

    const lastEntry = $derived(historyEntries(session.actions).at(-1))
    const acting = $derived(session.canPlace || session.canBridge || session.canPass)
</script>

<!-- One row: the last move while you wait, the prompt on your turn, the winner at the end. -->
<div class="panel" {@attach holdTallest}>
    {#if ended}
        <GameEndPanel />
    {:else if session.isViewingHistory || !acting}
        {#if lastEntry}
            <HistoryEntryLine entry={lastEntry} brief />
        {:else}
            <span>{session.isViewingHistory ? 'The game begins' : 'Waiting for turn'}</span>
        {/if}
    {:else if session.secondTile}
        <span>Place your second tile</span>
    {:else if session.bridgeFrom !== undefined}
        <span>Choose a tile to bridge to</span>
    {:else if session.canSwap}
        <span
            >Place two red tiles or <button
                type="button"
                class="inline"
                onclick={() => session.swapColors()}>Swap</button
            ></span
        >
    {:else if session.canPass}
        <span
            >Build a bridge or <button type="button" class="inline" onclick={() => session.pass()}
                >Pass</button
            ></span
        >
    {:else if session.canBridge}
        <span>Place two tiles or build a bridge</span>
    {:else}
        <span>Place two tiles</span>
    {/if}
</div>

<style>
    /* 42px holds the ending's two lines inside the card's coping. */
    .panel {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 4px 8px;
        min-height: 42px;
        padding: 0 16px;
        text-align: center;
        font-size: 18px;
        font-weight: 600;
        letter-spacing: 0.02em;
    }

    .inline {
        padding: 0 8px;
        margin-left: 2px;
        border-radius: 8px;
        font-size: inherit;
        font-weight: 600;
        color: var(--ponte-ink);
        text-shadow: none;
        background: var(--ponte-panel-inset);
        box-shadow:
            inset 0 0 0 1.5px var(--ponte-toggle-on),
            0 1px 2px rgb(60 40 20 / 0.25);
    }

    @media (hover: hover) {
        .inline:hover {
            background: var(--ponte-panel-hover);
        }
    }

    @media (max-width: 639px) {
        /* Medium and unspaced, so the longest prompt keeps to one line 320 wide. */
        .panel {
            font-size: 16px;
            font-weight: 500;
            letter-spacing: 0;
            padding: 0 8px;
        }
    }
</style>
