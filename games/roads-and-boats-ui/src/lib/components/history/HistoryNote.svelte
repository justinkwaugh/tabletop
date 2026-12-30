<script lang="ts">
    import { ActionSource } from '@tabletop/common'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionWords } from '$lib/words/actionWords.js'
    import Name from '../ui/Name.svelte'
    import EntryLine from './EntryLine.svelte'

    // What has just happened, while the reader steps through the game. Its height never changes,
    // so that the map under it stays still.
    const session = getGameSession()

    const entries = $derived(historyEntries(session.latestStep))
    const last = $derived(
        session.latestStep.findLast(
            (action) => action.source === ActionSource.User && actionWords(action) !== undefined
        )
    )
    const words = $derived(last && actionWords(last))
</script>

<div class="note" class:small={session.compact}>
    <div class="told">
        {#each entries as entry (entry.id)}<EntryLine {entry} brief />{:else}
            {#if last?.playerId !== undefined && words}
                <p><Name playerId={last.playerId} /> {words[0].toLowerCase() + words.slice(1)}</p>
            {:else}<p>The game is about to begin</p>{/if}
        {/each}
    </div>
</div>

<style>
    .note {
        display: flex;
        flex: none;
        width: 100%;
        height: 53px;
        overflow: hidden auto;
        font-size: 17px;
        font-weight: 500;
        line-height: 1.2;
        scrollbar-width: thin;
        scrollbar-color: var(--rb-off) transparent;
    }

    .small {
        height: 56px;
        font-size: 16px;
    }

    .told {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 9px;
        margin-block: auto;
    }

    .small .told {
        row-gap: 0;
    }

    .told > :global(.entry + .entry)::before {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--rb-ink);
        content: '';
    }

    p {
        margin: 0;
    }
</style>
