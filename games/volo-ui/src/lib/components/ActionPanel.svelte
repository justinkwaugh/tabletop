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

    const prompt = $derived.by(() => {
        if (session.canKeep) return 'Choose the region to keep'
        if (session.heldLine.length > 0) {
            if (session.destinations.length === 0) return 'Tap the far end of the line'
            return session.heldLine.length > 1 ? 'Choose where they fly' : 'Choose where it flies'
        }
        if (session.canAdd && session.canFly) return 'Add a bird or fly'
        if (session.canAdd) return 'Add a bird'
        if (session.canFly) return 'Choose birds to fly'
        if (session.canPass) return 'No move left'
        return undefined
    })

    // Pass finishes the sentence when there is something else to do, and stands alone when not.
    const passAlone = $derived(!session.canKeep && !session.canAdd && !session.canFly)
</script>

<!-- One row: the last move while you wait, the prompt on your turn. -->
<div class="panel" {@attach holdTallest}>
    {#if ended}
        <GameEndPanel />
    {:else if session.isViewingHistory || !prompt}
        {#if lastEntry}
            <HistoryEntryLine entry={lastEntry} brief />
        {:else}
            <span>{session.isViewingHistory ? 'The game begins' : 'Waiting for turn'}</span>
        {/if}
    {:else}
        <span>{prompt}</span>
        {#if session.canPass}
            {#if !passAlone}<span>or</span>{/if}
            <button type="button" class="pass" onclick={() => session.pass()}>Pass</button>
        {/if}
    {/if}
</div>

<style>
    .panel {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 4px 8px;
        min-height: 50px;
        padding: 4px 16px;
        text-align: center;
        font-size: 18px;
        letter-spacing: 0.02em;
        color: var(--volo-ink);
    }

    .pass {
        border-radius: 8px;
        padding: 0 8px;
        border: 2px solid var(--volo-ink);
        font-size: inherit;
    }

    @media (hover: hover) {
        .pass:hover {
            background: var(--volo-panel-hover);
        }
    }

    @media (max-width: 639px) {
        .panel {
            font-size: 16px;
        }
    }
</style>
